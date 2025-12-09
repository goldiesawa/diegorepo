import axios from 'axios';
import NetInfo from '@react-native-community/netinfo';
import { dbOperations } from '../utils/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

const EXPO_PUBLIC_BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const API_URL = `${EXPO_PUBLIC_BACKEND_URL}/api`;

export class SyncService {
  private static isSync ing = false;
  private static syncCallbacks: ((status: SyncStatus) => void)[] = [];

  static onSyncStatusChange(callback: (status: SyncStatus) => void) {
    this.syncCallbacks.push(callback);
  }

  private static notifySyncStatus(status: SyncStatus) {
    this.syncCallbacks.forEach(cb => cb(status));
  }

  // Initialize sync service with network listener
  static async initialize() {
    NetInfo.addEventListener(async (state) => {
      if (state.isConnected && !this.isSyncing) {
        await this.syncData();
      }
    });
  }

  // Manual sync trigger
  static async syncData(): Promise<boolean> {
    if (this.isSyncing) {
      console.log('Sync already in progress');
      return false;
    }

    const netInfo = await NetInfo.fetch();
    if (!netInfo.isConnected) {
      console.log('No internet connection');
      this.notifySyncStatus({ syncing: false, pending: await dbOperations.getUnsyncedCount() });
      return false;
    }

    this.isSyncing = true;
    this.notifySyncStatus({ syncing: true, pending: await dbOperations.getUnsyncedCount() });

    try {
      const userData = await AsyncStorage.getItem('user');
      if (!userData) return false;

      // Get unsynced data
      const unsyncedData = await dbOperations.getUnsyncedData();

      if (
        unsyncedData.delivery_logs.length === 0 &&
        unsyncedData.sign_offs.length === 0 &&
        unsyncedData.status_updates.length === 0
      ) {
        console.log('No data to sync');
        this.notifySyncStatus({ syncing: false, pending: 0 });
        this.isSyncing = false;
        return true;
      }

      // Sync to server
      const response = await axios.post(`${API_URL}/sync`, unsyncedData);

      if (response.data.success) {
        // Mark as synced in local database
        await dbOperations.markAsSynced();
        console.log('Sync successful');
        this.notifySyncStatus({ syncing: false, pending: 0 });
        return true;
      }
    } catch (error: any) {
      console.error('Sync error:', error.message);
      this.notifySyncStatus({ syncing: false, pending: await dbOperations.getUnsyncedCount() });
    } finally {
      this.isSyncing = false;
    }

    return false;
  }

  // Download deliveries for driver
  static async downloadDeliveries(driverId: string) {
    try {
      const response = await axios.get(`${API_URL}/deliveries`, {
        params: { driver_id: driverId }
      });

      // Save to local database
      for (const delivery of response.data) {
        await dbOperations.saveDelivery({ ...delivery, synced: 1 });
      }

      console.log(`Downloaded ${response.data.length} deliveries`);
      return response.data;
    } catch (error) {
      console.error('Download deliveries error:', error);
      return [];
    }
  }
}

export interface SyncStatus {
  syncing: boolean;
  pending: number;
}
