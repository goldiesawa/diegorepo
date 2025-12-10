import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { dbOperations } from '../../utils/database';
import { SyncService } from '../../services/syncService';
import axios from 'axios';

const EXPO_PUBLIC_BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const API_URL = `${EXPO_PUBLIC_BACKEND_URL}/api`;

export default function DeliveryDetail() {
  const router = useRouter();
  const { deliveryId } = useLocalSearchParams();
  const [delivery, setDelivery] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [currentNote, setCurrentNote] = useState('');
  const [location, setLocation] = useState<any>(null);

  useEffect(() => {
    loadDeliveryData();
    getCurrentLocation();
  }, [deliveryId]);

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required for GPS tracking');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      setLocation(location);
    } catch (error) {
      console.error('Location error:', error);
    }
  };

  const loadDeliveryData = async () => {
    try {
      // Try to load from API first (works on web)
      const response = await axios.get(`${API_URL}/deliveries/${deliveryId}`);
      setDelivery(response.data);

      const logsResponse = await axios.get(`${API_URL}/delivery-logs/${deliveryId}`);
      setLogs(logsResponse.data);
    } catch (error) {
      console.error('Load delivery error:', error);
      // Fallback to local database if API fails
      try {
        const allDeliveries = await dbOperations.getDeliveriesByDriver('');
        const foundDelivery = allDeliveries.find((d: any) => d.id === deliveryId);
        setDelivery(foundDelivery);

        const deliveryLogs = await dbOperations.getDeliveryLogs(deliveryId as string);
        setLogs(deliveryLogs);
      } catch (dbError) {
        console.error('Both API and database failed:', dbError);
      }
    }
  };

  const handleStartJourney = async () => {
    if (!location) {
      Alert.alert('Error', 'GPS location not available. Please enable location services.');
      return;
    }

    setLoading(true);
    try {
      // Update delivery status via API
      await axios.patch(`${API_URL}/deliveries/${deliveryId}/status`, {
        status: 'in_progress'
      });

      // Log journey start via API
      await axios.post(`${API_URL}/delivery-logs`, {
        delivery_id: deliveryId,
        type: 'start',
        gps_lat: location.coords.latitude,
        gps_lng: location.coords.longitude,
        timestamp: new Date().toISOString(),
        note: 'Journey started'
      });

      Alert.alert('Success', 'Journey started! GPS location recorded.');
      await loadDeliveryData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to start journey');
    } finally {
      setLoading(false);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera permission is required to take photos');
        return;
      }

      const { status: mediaStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (mediaStatus !== 'granted') {
        Alert.alert('Permission Denied', 'Media library permission is required');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.7,
        base64: true,
        exif: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        
        // Get current location
        await getCurrentLocation();

        // Extract GPS from EXIF if available, otherwise use current location
        let gpsLat = location?.coords.latitude;
        let gpsLng = location?.coords.longitude;
        const exifData = asset.exif;

        if (exifData && exifData.GPSLatitude && exifData.GPSLongitude) {
          gpsLat = exifData.GPSLatitude;
          gpsLng = exifData.GPSLongitude;
        }

        setLoading(true);

        // Save photo log with base64 data
        await dbOperations.saveDeliveryLog({
          delivery_id: deliveryId,
          type: 'photo',
          gps_lat: gpsLat,
          gps_lng: gpsLng,
          timestamp: new Date().toISOString(),
          photo_base64: `data:image/jpeg;base64,${asset.base64}`,
          note: 'Delivery photo captured',
          exif_data: exifData
        });

        Alert.alert('Success', 'Photo captured with GPS metadata!');
        await loadDeliveryData();
        await SyncService.syncData();
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to capture photo');
    } finally {
      setLoading(false);
    }
  };

  const handleAddNote = async () => {
    if (!currentNote.trim()) {
      Alert.alert('Error', 'Please enter a note');
      return;
    }

    if (!location) {
      Alert.alert('Error', 'GPS location not available');
      return;
    }

    setLoading(true);
    try {
      await dbOperations.saveDeliveryLog({
        delivery_id: deliveryId,
        type: 'checkpoint',
        gps_lat: location.coords.latitude,
        gps_lng: location.coords.longitude,
        timestamp: new Date().toISOString(),
        note: currentNote
      });

      setNoteModalVisible(false);
      setCurrentNote('');
      Alert.alert('Success', 'Note added!');
      await loadDeliveryData();
      await SyncService.syncData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to add note');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkArrived = async () => {
    if (!location) {
      Alert.alert('Error', 'GPS location not available');
      return;
    }

    setLoading(true);
    try {
      await dbOperations.updateDeliveryStatus(deliveryId as string, 'arrived');

      await dbOperations.saveDeliveryLog({
        delivery_id: deliveryId,
        type: 'arrived',
        gps_lat: location.coords.latitude,
        gps_lng: location.coords.longitude,
        timestamp: new Date().toISOString(),
        note: 'Arrived at clinic'
      });

      Alert.alert('Success', 'Arrival recorded!');
      await loadDeliveryData();
      await SyncService.syncData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to mark arrival');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestSignOff = () => {
    router.push({ pathname: '/driver/signoff', params: { deliveryId } });
  };

  if (!delivery) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#2196F3" />
      </SafeAreaView>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return '#FF9800';
      case 'in_progress': return '#2196F3';
      case 'arrived': return '#9C27B0';
      case 'delivered': return '#4CAF50';
      case 'signed_off': return '#4CAF50';
      default: return '#757575';
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{delivery.delivery_code}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        <View style={[styles.statusCard, { backgroundColor: getStatusColor(delivery.status) }]}>
          <Text style={styles.statusCardTitle}>Status</Text>
          <Text style={styles.statusCardValue}>{delivery.status.replace('_', ' ').toUpperCase()}</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.cardTitle}>Delivery Information</Text>
          <View style={styles.infoRow}>
            <Ionicons name="medical-outline" size={20} color="#666" />
            <Text style={styles.infoLabel}>Clinic:</Text>
            <Text style={styles.infoValue}>{delivery.clinic_name}</Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="list-outline" size={20} color="#666" />
            <Text style={styles.infoLabel}>Items:</Text>
            <Text style={styles.infoValue}>{delivery.supply_list?.length || 0}</Text>
          </View>
          {delivery.expected_delivery_date && (
            <View style={styles.infoRow}>
              <Ionicons name="calendar-outline" size={20} color="#666" />
              <Text style={styles.infoLabel}>Expected:</Text>
              <Text style={styles.infoValue}>{delivery.expected_delivery_date}</Text>
            </View>
          )}
        </View>

        {delivery.supply_list && delivery.supply_list.length > 0 && (
          <View style={styles.infoCard}>
            <Text style={styles.cardTitle}>Supply List</Text>
            {delivery.supply_list.map((item: any, index: number) => (
              <View key={index} style={styles.supplyItem}>
                <Text style={styles.supplyName}>{item.name || item}</Text>
                {item.quantity && (
                  <Text style={styles.supplyQuantity}>Qty: {item.quantity}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        {logs.length > 0 && (
          <View style={styles.infoCard}>
            <Text style={styles.cardTitle}>Journey Log ({logs.length})</Text>
            {logs.map((log: any, index: number) => (
              <View key={index} style={styles.logItem}>
                <View style={styles.logHeader}>
                  <Text style={styles.logType}>{log.type.toUpperCase()}</Text>
                  <Text style={styles.logTime}>
                    {new Date(log.timestamp).toLocaleString()}
                  </Text>
                </View>
                {log.note && <Text style={styles.logNote}>{log.note}</Text>}
                {log.gps_lat && log.gps_lng && (
                  <Text style={styles.logGPS}>
                    GPS: {log.gps_lat.toFixed(6)}, {log.gps_lng.toFixed(6)}
                  </Text>
                )}
                {log.photo_base64 && (
                  <Image source={{ uri: log.photo_base64 }} style={styles.logPhoto} />
                )}
              </View>
            ))}
          </View>
        )}

        <View style={styles.actionsCard}>
          <Text style={styles.cardTitle}>Actions</Text>
          
          {delivery.status === 'pending' && (
            <TouchableOpacity
              style={[styles.actionButton, styles.primaryButton]}
              onPress={handleStartJourney}
              disabled={loading}
            >
              <Ionicons name="play-circle-outline" size={24} color="#fff" />
              <Text style={styles.actionButtonText}>Start Journey</Text>
            </TouchableOpacity>
          )}

          {delivery.status === 'in_progress' && (
            <>
              <TouchableOpacity
                style={[styles.actionButton, styles.secondaryButton]}
                onPress={handleTakePhoto}
                disabled={loading}
              >
                <Ionicons name="camera-outline" size={24} color="#2196F3" />
                <Text style={[styles.actionButtonText, { color: '#2196F3' }]}>Take Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.secondaryButton]}
                onPress={() => setNoteModalVisible(true)}
                disabled={loading}
              >
                <Ionicons name="create-outline" size={24} color="#2196F3" />
                <Text style={[styles.actionButtonText, { color: '#2196F3' }]}>Add Note</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.primaryButton]}
                onPress={handleMarkArrived}
                disabled={loading}
              >
                <Ionicons name="location-outline" size={24} color="#fff" />
                <Text style={styles.actionButtonText}>Mark Arrived</Text>
              </TouchableOpacity>
            </>
          )}

          {delivery.status === 'arrived' && (
            <TouchableOpacity
              style={[styles.actionButton, styles.primaryButton]}
              onPress={handleRequestSignOff}
              disabled={loading}
            >
              <Ionicons name="checkmark-circle-outline" size={24} color="#fff" />
              <Text style={styles.actionButtonText}>Request Sign-Off</Text>
            </TouchableOpacity>
          )}

          {delivery.status === 'signed_off' && (
            <View style={styles.completedBadge}>
              <Ionicons name="checkmark-circle" size={48} color="#4CAF50" />
              <Text style={styles.completedText}>Delivery Completed</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Note Modal */}
      <Modal
        visible={noteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNoteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Note</Text>
              <TouchableOpacity onPress={() => setNoteModalVisible(false)}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.noteInput}
              placeholder="Enter your note here..."
              value={currentNote}
              onChangeText={setCurrentNote}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <TouchableOpacity
              style={[styles.actionButton, styles.primaryButton]}
              onPress={handleAddNote}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={24} color="#fff" />
                  <Text style={styles.actionButtonText}>Save Note</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
  },
  statusCard: {
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  statusCardTitle: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
  },
  statusCardValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  supplyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  supplyName: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  supplyQuantity: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  logItem: {
    padding: 12,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    marginBottom: 8,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  logType: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#2196F3',
  },
  logTime: {
    fontSize: 12,
    color: '#999',
  },
  logNote: {
    fontSize: 14,
    color: '#333',
    marginVertical: 4,
  },
  logGPS: {
    fontSize: 12,
    color: '#666',
    fontFamily: 'monospace',
  },
  logPhoto: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginTop: 8,
  },
  actionsCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    gap: 8,
  },
  primaryButton: {
    backgroundColor: '#2196F3',
  },
  secondaryButton: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#2196F3',
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  completedBadge: {
    alignItems: 'center',
    padding: 24,
  },
  completedText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginTop: 8,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  noteInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#333',
    marginBottom: 16,
    minHeight: 120,
  },
});
