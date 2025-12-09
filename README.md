# MedSupply Tracker - Offline-First Delivery Tracking App

A comprehensive mobile application built for tracking medical supply deliveries in rural Papua New Guinea (PNG) where internet connectivity is unreliable. This app enables drivers to track deliveries with GPS-tagged photos, works 100% offline, and syncs automatically when connectivity returns.

## 🎯 Key Features

### ✅ Offline-First Architecture
- **100% offline functionality** - All features work without internet
- **Local SQLite database** - Stores deliveries, logs, photos, and signatures locally
- **Auto-sync** - Automatically uploads data when network connection is restored
- **Sync queue** - Tracks all pending uploads with sync status indicator

### 📸 GPS Photo Capture
- **EXIF metadata extraction** - Automatically extracts GPS coordinates from photos
- **Fallback GPS** - Uses current location if EXIF data unavailable
- **Base64 storage** - Photos stored in base64 format for offline compatibility
- **Timestamp tracking** - Automatic timestamp capture for all photos

### 🚚 Driver Features
- **Delivery list** - View all assigned deliveries
- **Journey tracking** - Start journey, mark arrival, add checkpoints
- **Photo capture** - Take photos with automatic GPS tagging
- **Add notes** - Add text notes at any checkpoint
- **Status updates** - Update delivery status (pending → in progress → arrived → delivered)

### ✍️ Clinic Officer Sign-Off
- **Digital signature** - Touch-screen signature capture
- **Officer details** - Name, position, and remarks
- **GPS verification** - Automatic GPS capture at sign-off location
- **Status locking** - Sign-off locks delivery from further edits

### 📊 Admin Dashboard
- **Real-time stats** - View total, pending, in-progress, and completed deliveries
- **Delivery monitoring** - See all deliveries with full journey logs
- **Photo gallery** - View all captured photos with GPS metadata
- **Sign-off verification** - Review all clinic sign-offs

## 📱 Test Accounts

The seed script creates three test accounts:

| Role | Email | Password |
|------|-------|----------|
| Driver | driver@test.com | driver123 |
| Clinic Officer | officer@test.com | officer123 |
| Admin | admin@test.com | admin123 |

## 🚀 Getting Started

Run the seed script to populate test data:
```bash
cd /app/backend
python seed_data.py
```

The app is already running! Access the Expo preview or scan the QR code with Expo Go app on your mobile device.
