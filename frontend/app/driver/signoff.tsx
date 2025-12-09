import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import SignatureCanvas from 'react-native-signature-canvas';
import * as Location from 'expo-location';
import { dbOperations } from '../../utils/database';
import { SyncService } from '../../services/syncService';

export default function SignOffScreen() {
  const router = useRouter();
  const { deliveryId } = useLocalSearchParams();
  const [officerName, setOfficerName] = useState('');
  const [officerPosition, setOfficerPosition] = useState('');
  const [remarks, setRemarks] = useState('');
  const [signature, setSignature] = useState('');
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState<any>(null);

  useEffect(() => {
    getCurrentLocation();
  }, []);

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      setLocation(location);
    } catch (error) {
      console.error('Location error:', error);
    }
  };

  const handleSignature = (signature: string) => {
    setSignature(signature);
  };

  const handleSubmit = async () => {
    if (!officerName.trim()) {
      Alert.alert('Error', 'Please enter officer name');
      return;
    }

    if (!officerPosition.trim()) {
      Alert.alert('Error', 'Please enter officer position');
      return;
    }

    if (!signature) {
      Alert.alert('Error', 'Please provide signature');
      return;
    }

    if (!location) {
      Alert.alert('Error', 'GPS location not available');
      return;
    }

    setLoading(true);
    try {
      await dbOperations.saveSignOff({
        delivery_id: deliveryId,
        officer_name: officerName,
        officer_position: officerPosition,
        signature_base64: signature,
        gps_lat: location.coords.latitude,
        gps_lng: location.coords.longitude,
        remarks: remarks || null,
        timestamp: new Date().toISOString()
      });

      Alert.alert('Success', 'Sign-off completed successfully!', [
        {
          text: 'OK',
          onPress: () => {
            SyncService.syncData();
            router.back();
          }
        }
      ]);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to complete sign-off');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setSignature('');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sign-Off Form</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.infoCard}>
            <Ionicons name="information-circle-outline" size={24} color="#2196F3" />
            <Text style={styles.infoText}>
              The clinic medical officer must complete this form to confirm receipt of supplies.
            </Text>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.label}>Officer Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter full name"
              value={officerName}
              onChangeText={setOfficerName}
              placeholderTextColor="#999"
            />

            <Text style={styles.label}>Officer Position *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Medical Officer, Nurse"
              value={officerPosition}
              onChangeText={setOfficerPosition}
              placeholderTextColor="#999"
            />

            <Text style={styles.label}>Remarks (Optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Any additional comments"
              value={remarks}
              onChangeText={setRemarks}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              placeholderTextColor="#999"
            />

            <Text style={styles.label}>Digital Signature *</Text>
            <View style={styles.signatureContainer}>
              <SignatureCanvas
                onOK={handleSignature}
                descriptionText="Sign above"
                clearText="Clear"
                confirmText="Save"
                webStyle={`.m-signature-pad {box-shadow: none; border: 2px solid #e0e0e0; border-radius: 8px;} .m-signature-pad--body {border: none;} .m-signature-pad--footer {display: none;}`}
                autoClear={false}
                imageType="image/png"
              />
            </View>

            {signature && (
              <View style={styles.signaturePreview}>
                <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                <Text style={styles.signatureText}>Signature captured</Text>
                <TouchableOpacity onPress={handleClear}>
                  <Text style={styles.clearText}>Clear</Text>
                </TouchableOpacity>
              </View>
            )}

            {location && (
              <View style={styles.gpsInfo}>
                <Ionicons name="location-outline" size={20} color="#4CAF50" />
                <Text style={styles.gpsText}>
                  GPS: {location.coords.latitude.toFixed(6)}, {location.coords.longitude.toFixed(6)}
                </Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={24} color="#fff" />
                <Text style={styles.submitButtonText}>Complete Sign-Off</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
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
  keyboardView: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#1976D2',
    lineHeight: 20,
  },
  formCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  textArea: {
    minHeight: 100,
  },
  signatureContainer: {
    height: 200,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  signaturePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  signatureText: {
    flex: 1,
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: '600',
  },
  clearText: {
    fontSize: 14,
    color: '#f44336',
    fontWeight: '600',
  },
  gpsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    padding: 12,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    gap: 8,
  },
  gpsText: {
    flex: 1,
    fontSize: 12,
    color: '#666',
    fontFamily: 'monospace',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    padding: 16,
    borderRadius: 12,
    gap: 8,
    marginBottom: 24,
  },
  submitButtonDisabled: {
    backgroundColor: '#A5D6A7',
  },
  submitButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
});
