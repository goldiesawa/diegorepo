import { Platform } from 'react-native';

// Conditionally import SQLite only on mobile
let SQLite: any = null;
let db: any = null;

if (Platform.OS !== 'web') {
  SQLite = require('expo-sqlite');
  db = SQLite.openDatabaseSync('medsupply.db');
}

// Initialize database tables
export const initDatabase = async () => {
  if (Platform.OS === 'web') {
    console.log('Database initialization skipped on web');
    return;
  }
  
  try {
    // Users table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT,
        password TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT
      );
    `);

    // Deliveries table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS deliveries (
        id TEXT PRIMARY KEY,
        delivery_code TEXT NOT NULL,
        supply_list TEXT,
        driver_id TEXT,
        driver_name TEXT,
        clinic_id TEXT,
        clinic_name TEXT,
        status TEXT DEFAULT 'pending',
        created_at TEXT,
        updated_at TEXT,
        expected_delivery_date TEXT,
        synced INTEGER DEFAULT 0
      );
    `);

    // Delivery logs table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS delivery_logs (
        id TEXT PRIMARY KEY,
        delivery_id TEXT NOT NULL,
        type TEXT NOT NULL,
        gps_lat REAL,
        gps_lng REAL,
        timestamp TEXT,
        photo_base64 TEXT,
        note TEXT,
        exif_data TEXT,
        synced INTEGER DEFAULT 0
      );
    `);

    // Clinics table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS clinics (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        district TEXT,
        province TEXT,
        gps_lat REAL,
        gps_lng REAL,
        contact_person TEXT,
        phone TEXT,
        synced INTEGER DEFAULT 0
      );
    `);

    // Sign-offs table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS sign_offs (
        id TEXT PRIMARY KEY,
        delivery_id TEXT NOT NULL,
        officer_name TEXT NOT NULL,
        officer_position TEXT NOT NULL,
        signature_base64 TEXT NOT NULL,
        gps_lat REAL,
        gps_lng REAL,
        remarks TEXT,
        timestamp TEXT,
        synced INTEGER DEFAULT 0
      );
    `);

    // Sync queue table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        local_timestamp TEXT,
        synced INTEGER DEFAULT 0
      );
    `);

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Database initialization error:', error);
    throw error;
  }
};

// Database operations
export const dbOperations = {
  // Get all deliveries for a driver
  getDeliveriesByDriver: async (driverId: string) => {
    if (Platform.OS === 'web' || !db) {
      console.log('Database operations not available on web');
      return [];
    }
    try {
      const result = await db.getAllAsync(
        'SELECT * FROM deliveries WHERE driver_id = ? ORDER BY created_at DESC',
        [driverId]
      );
      return result.map((row: any) => ({
        ...row,
        supply_list: row.supply_list ? JSON.parse(row.supply_list) : [],
      }));
    } catch (error) {
      console.error('Error fetching deliveries:', error);
      return [];
    }
  },

  // Save delivery locally
  saveDelivery: async (delivery: any) => {
    try {
      await db.runAsync(
        `INSERT OR REPLACE INTO deliveries 
        (id, delivery_code, supply_list, driver_id, driver_name, clinic_id, clinic_name, status, created_at, updated_at, expected_delivery_date, synced) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          delivery.id,
          delivery.delivery_code,
          JSON.stringify(delivery.supply_list),
          delivery.driver_id,
          delivery.driver_name,
          delivery.clinic_id,
          delivery.clinic_name,
          delivery.status,
          delivery.created_at,
          delivery.updated_at,
          delivery.expected_delivery_date,
          delivery.synced || 0
        ]
      );
      console.log('Delivery saved locally');
    } catch (error) {
      console.error('Error saving delivery:', error);
      throw error;
    }
  },

  // Save delivery log
  saveDeliveryLog: async (log: any) => {
    try {
      const id = log.id || `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      await db.runAsync(
        `INSERT INTO delivery_logs 
        (id, delivery_id, type, gps_lat, gps_lng, timestamp, photo_base64, note, exif_data, synced) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          log.delivery_id,
          log.type,
          log.gps_lat,
          log.gps_lng,
          log.timestamp,
          log.photo_base64,
          log.note,
          log.exif_data ? JSON.stringify(log.exif_data) : null,
          0
        ]
      );
      return id;
    } catch (error) {
      console.error('Error saving delivery log:', error);
      throw error;
    }
  },

  // Get delivery logs
  getDeliveryLogs: async (deliveryId: string) => {
    try {
      const result = await db.getAllAsync(
        'SELECT * FROM delivery_logs WHERE delivery_id = ? ORDER BY timestamp ASC',
        [deliveryId]
      );
      return result;
    } catch (error) {
      console.error('Error fetching delivery logs:', error);
      return [];
    }
  },

  // Update delivery status
  updateDeliveryStatus: async (deliveryId: string, status: string) => {
    try {
      await db.runAsync(
        'UPDATE deliveries SET status = ?, updated_at = ?, synced = 0 WHERE id = ?',
        [status, new Date().toISOString(), deliveryId]
      );
      
      // Add to sync queue
      await db.runAsync(
        'INSERT INTO sync_queue (type, payload, local_timestamp, synced) VALUES (?, ?, ?, ?)',
        ['status_update', JSON.stringify({ delivery_id: deliveryId, status }), new Date().toISOString(), 0]
      );
    } catch (error) {
      console.error('Error updating delivery status:', error);
      throw error;
    }
  },

  // Save sign-off
  saveSignOff: async (signOff: any) => {
    try {
      const id = signOff.id || `signoff_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      await db.runAsync(
        `INSERT INTO sign_offs 
        (id, delivery_id, officer_name, officer_position, signature_base64, gps_lat, gps_lng, remarks, timestamp, synced) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          signOff.delivery_id,
          signOff.officer_name,
          signOff.officer_position,
          signOff.signature_base64,
          signOff.gps_lat,
          signOff.gps_lng,
          signOff.remarks,
          signOff.timestamp,
          0
        ]
      );

      // Update delivery status
      await db.runAsync(
        'UPDATE deliveries SET status = ?, updated_at = ? WHERE id = ?',
        ['signed_off', new Date().toISOString(), signOff.delivery_id]
      );

      return id;
    } catch (error) {
      console.error('Error saving sign-off:', error);
      throw error;
    }
  },

  // Get sign-off for delivery
  getSignOff: async (deliveryId: string) => {
    try {
      const result = await db.getFirstAsync(
        'SELECT * FROM sign_offs WHERE delivery_id = ?',
        [deliveryId]
      );
      return result;
    } catch (error) {
      console.error('Error fetching sign-off:', error);
      return null;
    }
  },

  // Get unsynced items count
  getUnsyncedCount: async () => {
    try {
      const logs = await db.getFirstAsync('SELECT COUNT(*) as count FROM delivery_logs WHERE synced = 0');
      const signOffs = await db.getFirstAsync('SELECT COUNT(*) as count FROM sign_offs WHERE synced = 0');
      const queue = await db.getFirstAsync('SELECT COUNT(*) as count FROM sync_queue WHERE synced = 0');
      
      return ((logs as any)?.count || 0) + ((signOffs as any)?.count || 0) + ((queue as any)?.count || 0);
    } catch (error) {
      console.error('Error getting unsynced count:', error);
      return 0;
    }
  },

  // Get all unsynced data
  getUnsyncedData: async () => {
    try {
      const logs = await db.getAllAsync('SELECT * FROM delivery_logs WHERE synced = 0');
      const signOffs = await db.getAllAsync('SELECT * FROM sign_offs WHERE synced = 0');
      const statusUpdates = await db.getAllAsync('SELECT * FROM sync_queue WHERE synced = 0');

      return {
        delivery_logs: logs.map((log: any) => ({
          ...log,
          exif_data: log.exif_data ? JSON.parse(log.exif_data) : null,
        })),
        sign_offs: signOffs,
        status_updates: statusUpdates.map((item: any) => JSON.parse(item.payload)),
      };
    } catch (error) {
      console.error('Error getting unsynced data:', error);
      return { delivery_logs: [], sign_offs: [], status_updates: [] };
    }
  },

  // Mark items as synced
  markAsSynced: async () => {
    try {
      await db.runAsync('UPDATE delivery_logs SET synced = 1 WHERE synced = 0');
      await db.runAsync('UPDATE sign_offs SET synced = 1 WHERE synced = 0');
      await db.runAsync('UPDATE sync_queue SET synced = 1 WHERE synced = 0');
      await db.runAsync('UPDATE deliveries SET synced = 1 WHERE synced = 0');
      console.log('All items marked as synced');
    } catch (error) {
      console.error('Error marking as synced:', error);
    }
  },
};

export default db;
