import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SyncService, SyncStatus } from '../services/syncService';

export default function SyncIndicator() {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ syncing: false, pending: 0 });

  useEffect(() => {
    SyncService.onSyncStatusChange(setSyncStatus);
  }, []);

  const handleManualSync = async () => {
    await SyncService.syncData();
  };

  if (syncStatus.pending === 0 && !syncStatus.syncing) {
    return (
      <View style={styles.container}>
        <Ionicons name="cloud-done-outline" size={20} color="#4CAF50" />
        <Text style={styles.syncedText}>All synced</Text>
      </View>
    );
  }

  return (
    <TouchableOpacity style={styles.container} onPress={handleManualSync} disabled={syncStatus.syncing}>
      {syncStatus.syncing ? (
        <>
          <ActivityIndicator size="small" color="#2196F3" />
          <Text style={styles.syncingText}>Syncing...</Text>
        </>
      ) : (
        <>
          <Ionicons name="cloud-offline-outline" size={20} color="#FF9800" />
          <Text style={styles.pendingText}>Pending: {syncStatus.pending}</Text>
          <Ionicons name="sync-outline" size={16} color="#2196F3" style={{ marginLeft: 8 }} />
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  syncedText: {
    marginLeft: 4,
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: '600',
  },
  syncingText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#2196F3',
    fontWeight: '600',
  },
  pendingText: {
    marginLeft: 4,
    fontSize: 14,
    color: '#FF9800',
    fontWeight: '600',
  },
});
