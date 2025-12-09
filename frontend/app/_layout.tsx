import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { SyncService } from '../services/syncService';
import { initDatabase } from '../utils/database';

export default function RootLayout() {
  useEffect(() => {
    // Initialize database and sync service
    (async () => {
      try {
        await initDatabase();
        await SyncService.initialize();
      } catch (error) {
        console.error('Initialization error:', error);
      }
    })();
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="register" />
      <Stack.Screen name="driver/home" />
      <Stack.Screen name="clinic/home" />
      <Stack.Screen name="admin/dashboard" />
    </Stack>
  );
}
