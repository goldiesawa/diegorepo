import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import os
from dotenv import load_dotenv
from datetime import datetime
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection with environment variable fallbacks
mongo_url = os.getenv('MONGO_URL', 'mongodb://localhost:27017')
db_name = os.getenv('DB_NAME', 'test_database')
client = AsyncIOMotorClient(mongo_url)
db = client[db_name]

async def seed_database():
    print("Seeding database...")
    
    # Clear existing data
    await db.users.delete_many({})
    await db.clinics.delete_many({})
    await db.deliveries.delete_many({})
    await db.delivery_logs.delete_many({})
    await db.sign_offs.delete_many({})
    
    print("Cleared existing data")
    
    # Create users
    users = [
        {
            "name": "John Driver",
            "email": "driver@test.com",
            "phone": "+675 7123 4567",
            "password": "driver123",
            "role": "driver",
            "created_at": datetime.utcnow()
        },
        {
            "name": "Sarah Medical Officer",
            "email": "officer@test.com",
            "phone": "+675 7234 5678",
            "password": "officer123",
            "role": "clinic_officer",
            "created_at": datetime.utcnow()
        },
        {
            "name": "Admin User",
            "email": "admin@test.com",
            "phone": "+675 7345 6789",
            "password": "admin123",
            "role": "admin",
            "created_at": datetime.utcnow()
        }
    ]
    
    user_results = await db.users.insert_many(users)
    driver_id = str(user_results.inserted_ids[0])
    print(f"Created {len(users)} users")
    
    # Create clinics
    clinics = [
        {
            "name": "Port Moresby General Hospital",
            "district": "National Capital District",
            "province": "National Capital",
            "gps_lat": -9.4438,
            "gps_lng": 147.1803,
            "contact_person": "Dr. Smith",
            "phone": "+675 324 8200"
        },
        {
            "name": "Goroka Base Hospital",
            "district": "Goroka",
            "province": "Eastern Highlands",
            "gps_lat": -6.0819,
            "gps_lng": 145.3906,
            "contact_person": "Dr. Johnson",
            "phone": "+675 732 1200"
        },
        {
            "name": "Madang General Hospital",
            "district": "Madang",
            "province": "Madang",
            "gps_lat": -5.2245,
            "gps_lng": 145.7957,
            "contact_person": "Dr. Williams",
            "phone": "+675 422 2200"
        }
    ]
    
    clinic_results = await db.clinics.insert_many(clinics)
    clinic_ids = [str(cid) for cid in clinic_results.inserted_ids]
    print(f"Created {len(clinics)} clinics")
    
    # Create deliveries
    deliveries = [
        {
            "delivery_code": "DEL-2024-001",
            "supply_list": [
                {"name": "Paracetamol 500mg", "quantity": 1000},
                {"name": "Amoxicillin 250mg", "quantity": 500},
                {"name": "Bandages (10cm)", "quantity": 200},
                {"name": "Syringes (5ml)", "quantity": 300}
            ],
            "driver_id": driver_id,
            "driver_name": "John Driver",
            "clinic_id": clinic_ids[0],
            "clinic_name": "Port Moresby General Hospital",
            "status": "pending",
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "expected_delivery_date": "2024-12-15"
        },
        {
            "delivery_code": "DEL-2024-002",
            "supply_list": [
                {"name": "IV Fluids (1L)", "quantity": 100},
                {"name": "Gauze Pads", "quantity": 500},
                {"name": "Surgical Gloves", "quantity": 200}
            ],
            "driver_id": driver_id,
            "driver_name": "John Driver",
            "clinic_id": clinic_ids[1],
            "clinic_name": "Goroka Base Hospital",
            "status": "in_progress",
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "expected_delivery_date": "2024-12-16"
        },
        {
            "delivery_code": "DEL-2024-003",
            "supply_list": [
                {"name": "Malaria Test Kits", "quantity": 150},
                {"name": "Mosquito Nets", "quantity": 100},
                {"name": "Anti-malarial Drugs", "quantity": 300}
            ],
            "driver_id": driver_id,
            "driver_name": "John Driver",
            "clinic_id": clinic_ids[2],
            "clinic_name": "Madang General Hospital",
            "status": "arrived",
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "expected_delivery_date": "2024-12-17"
        }
    ]
    
    delivery_results = await db.deliveries.insert_many(deliveries)
    delivery_ids = [str(did) for did in delivery_results.inserted_ids]
    print(f"Created {len(deliveries)} deliveries")
    
    # Create some delivery logs for the in-progress delivery
    logs = [
        {
            "delivery_id": delivery_ids[1],
            "type": "start",
            "gps_lat": -9.4438,
            "gps_lng": 147.1803,
            "timestamp": datetime.utcnow(),
            "note": "Journey started from warehouse",
            "photo_base64": None,
            "exif_data": None
        },
        {
            "delivery_id": delivery_ids[1],
            "type": "checkpoint",
            "gps_lat": -9.3000,
            "gps_lng": 147.2000,
            "timestamp": datetime.utcnow(),
            "note": "Passing through checkpoint, all supplies secure",
            "photo_base64": None,
            "exif_data": None
        }
    ]
    
    await db.delivery_logs.insert_many(logs)
    print(f"Created {len(logs)} delivery logs")
    
    print("✅ Database seeded successfully!")
    print("\nTest Accounts:")
    print("  Driver: driver@test.com / driver123")
    print("  Clinic Officer: officer@test.com / officer123")
    print("  Admin: admin@test.com / admin123")

if __name__ == "__main__":
    asyncio.run(seed_database())
