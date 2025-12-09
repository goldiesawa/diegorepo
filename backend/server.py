from fastapi import FastAPI, APIRouter, HTTPException, File, UploadFile
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime
from bson import ObjectId
import base64

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection with production-ready configuration
mongo_url = os.getenv('MONGO_URL', 'mongodb://localhost:27017')
db_name = os.getenv('DB_NAME', 'test_database')

# Configure MongoDB client with timeout and retry settings for production
client = AsyncIOMotorClient(
    mongo_url,
    serverSelectionTimeoutMS=5000,  # 5 second timeout
    connectTimeoutMS=10000,  # 10 second connection timeout
    socketTimeoutMS=10000,  # 10 second socket timeout
    maxPoolSize=50,
    minPoolSize=10
)
db = client[db_name]

# Create the main app
app = FastAPI(title="MedSupply Tracker API", version="1.0.0")
api_router = APIRouter(prefix="/api")

# Helper function to convert ObjectId to string recursively
def serialize_doc(doc):
    if doc is None:
        return None
    if isinstance(doc, list):
        return [serialize_doc(item) for item in doc]
    if isinstance(doc, dict):
        result = {}
        for key, value in doc.items():
            if key == '_id' and value is not None:
                result[key] = str(value)
            elif isinstance(value, (dict, list)):
                result[key] = serialize_doc(value)
            elif hasattr(value, '__dict__'):  # Handle ObjectId and similar objects
                result[key] = str(value)
            else:
                result[key] = value
        return result
    return doc

# ==================== MODELS ====================

class User(BaseModel):
    id: Optional[str] = None
    name: str
    email: Optional[str] = None  # Optional - can register with phone only
    phone: Optional[str] = None  # Optional - can register with email only
    password: str
    role: str  # driver, clinic_officer, admin
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserLogin(BaseModel):
    email_or_phone: str  # Can be either email or phone number
    password: str

class Clinic(BaseModel):
    id: Optional[str] = None
    name: str
    district: str
    province: str
    gps_lat: float
    gps_lng: float
    contact_person: Optional[str] = None
    phone: Optional[str] = None

class Delivery(BaseModel):
    id: Optional[str] = None
    delivery_code: str
    supply_list: List[Dict[str, Any]]
    driver_id: str
    driver_name: Optional[str] = None
    clinic_id: str
    clinic_name: Optional[str] = None
    status: str = "pending"  # pending, in_progress, arrived, delivered, signed_off
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    expected_delivery_date: Optional[str] = None

class DeliveryLog(BaseModel):
    id: Optional[str] = None
    delivery_id: str
    type: str  # start, photo, checkpoint, arrived, delivered
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    photo_base64: Optional[str] = None
    note: Optional[str] = None
    exif_data: Optional[Dict[str, Any]] = None

class SignOff(BaseModel):
    id: Optional[str] = None
    delivery_id: str
    officer_name: str
    officer_position: str
    signature_base64: str
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None
    remarks: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class SyncBatch(BaseModel):
    delivery_logs: List[DeliveryLog] = []
    sign_offs: List[SignOff] = []
    status_updates: List[Dict[str, Any]] = []

# ==================== USER ROUTES ====================

@api_router.post("/auth/register")
async def register_user(user: User):
    # Validate that at least email or phone is provided
    if not user.email and not user.phone:
        raise HTTPException(status_code=400, detail="Either email or phone number is required")
    
    # Check if user exists by email or phone
    query = []
    if user.email:
        query.append({"email": user.email})
    if user.phone:
        query.append({"phone": user.phone})
    
    existing = await db.users.find_one({"$or": query})
    if existing:
        raise HTTPException(status_code=400, detail="User with this email or phone already exists")
    
    user_dict = user.model_dump(exclude={"id"})
    result = await db.users.insert_one(user_dict)
    user_dict["_id"] = str(result.inserted_id)
    return serialize_doc(user_dict)

@api_router.post("/auth/login")
async def login_user(login: UserLogin):
    # Try to find user by email or phone
    user = await db.users.find_one({
        "$or": [
            {"email": login.email_or_phone, "password": login.password},
            {"phone": login.email_or_phone, "password": login.password}
        ]
    })
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return serialize_doc(user)

@api_router.get("/users/{user_id}")
async def get_user(user_id: str):
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return serialize_doc(user)

# ==================== CLINIC ROUTES ====================

@api_router.post("/clinics")
async def create_clinic(clinic: Clinic):
    clinic_dict = clinic.model_dump(exclude={"id"})
    result = await db.clinics.insert_one(clinic_dict)
    clinic_dict["_id"] = str(result.inserted_id)
    return serialize_doc(clinic_dict)

@api_router.get("/clinics")
async def get_clinics():
    clinics = await db.clinics.find().to_list(1000)
    return [serialize_doc(clinic) for clinic in clinics]

@api_router.get("/clinics/{clinic_id}")
async def get_clinic(clinic_id: str):
    clinic = await db.clinics.find_one({"_id": ObjectId(clinic_id)})
    if not clinic:
        raise HTTPException(status_code=404, detail="Clinic not found")
    return serialize_doc(clinic)

# ==================== DELIVERY ROUTES ====================

@api_router.post("/deliveries")
async def create_delivery(delivery: Delivery):
    delivery_dict = delivery.model_dump(exclude={"id"})
    result = await db.deliveries.insert_one(delivery_dict)
    delivery_dict["_id"] = str(result.inserted_id)
    return serialize_doc(delivery_dict)

@api_router.get("/deliveries")
async def get_deliveries(driver_id: Optional[str] = None, status: Optional[str] = None):
    query = {}
    if driver_id:
        query["driver_id"] = driver_id
    if status:
        query["status"] = status
    
    deliveries = await db.deliveries.find(query).to_list(1000)
    return [serialize_doc(delivery) for delivery in deliveries]

@api_router.get("/deliveries/{delivery_id}")
async def get_delivery(delivery_id: str):
    delivery = await db.deliveries.find_one({"_id": ObjectId(delivery_id)})
    if not delivery:
        raise HTTPException(status_code=404, detail="Delivery not found")
    return serialize_doc(delivery)

@api_router.put("/deliveries/{delivery_id}")
async def update_delivery(delivery_id: str, delivery: Delivery):
    delivery_dict = delivery.model_dump(exclude={"id"})
    delivery_dict["updated_at"] = datetime.utcnow()
    result = await db.deliveries.update_one(
        {"_id": ObjectId(delivery_id)},
        {"$set": delivery_dict}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Delivery not found")
    return {"success": True}

@api_router.patch("/deliveries/{delivery_id}/status")
async def update_delivery_status(delivery_id: str, status: Dict[str, str]):
    result = await db.deliveries.update_one(
        {"_id": ObjectId(delivery_id)},
        {"$set": {"status": status["status"], "updated_at": datetime.utcnow()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Delivery not found")
    return {"success": True}

# ==================== DELIVERY LOG ROUTES ====================

@api_router.post("/delivery-logs")
async def create_delivery_log(log: DeliveryLog):
    log_dict = log.model_dump(exclude={"id"})
    result = await db.delivery_logs.insert_one(log_dict)
    log_dict["_id"] = str(result.inserted_id)
    return serialize_doc(log_dict)

@api_router.get("/delivery-logs/{delivery_id}")
async def get_delivery_logs(delivery_id: str):
    logs = await db.delivery_logs.find({"delivery_id": delivery_id}).sort("timestamp", 1).to_list(1000)
    return [serialize_doc(log) for log in logs]

# ==================== SIGN-OFF ROUTES ====================

@api_router.post("/sign-offs")
async def create_sign_off(sign_off: SignOff):
    sign_off_dict = sign_off.model_dump(exclude={"id"})
    result = await db.sign_offs.insert_one(sign_off_dict)
    
    # Update delivery status to signed_off
    await db.deliveries.update_one(
        {"_id": ObjectId(sign_off.delivery_id)},
        {"$set": {"status": "signed_off", "updated_at": datetime.utcnow()}}
    )
    
    sign_off_dict["_id"] = str(result.inserted_id)
    return serialize_doc(sign_off_dict)

@api_router.get("/sign-offs/{delivery_id}")
async def get_sign_off(delivery_id: str):
    sign_off = await db.sign_offs.find_one({"delivery_id": delivery_id})
    if not sign_off:
        raise HTTPException(status_code=404, detail="Sign-off not found")
    return serialize_doc(sign_off)

# ==================== SYNC ROUTES ====================

@api_router.post("/sync")
async def sync_offline_data(batch: SyncBatch):
    results = {
        "delivery_logs": [],
        "sign_offs": [],
        "status_updates": []
    }
    
    # Sync delivery logs
    for log in batch.delivery_logs:
        log_dict = log.model_dump(exclude={"id"})
        result = await db.delivery_logs.insert_one(log_dict)
        results["delivery_logs"].append(str(result.inserted_id))
    
    # Sync sign-offs
    for sign_off in batch.sign_offs:
        sign_off_dict = sign_off.model_dump(exclude={"id"})
        result = await db.sign_offs.insert_one(sign_off_dict)
        
        # Update delivery status
        await db.deliveries.update_one(
            {"_id": ObjectId(sign_off.delivery_id)},
            {"$set": {"status": "signed_off", "updated_at": datetime.utcnow()}}
        )
        results["sign_offs"].append(str(result.inserted_id))
    
    # Sync status updates
    for update in batch.status_updates:
        await db.deliveries.update_one(
            {"_id": ObjectId(update["delivery_id"])},
            {"$set": {"status": update["status"], "updated_at": datetime.utcnow()}}
        )
        results["status_updates"].append(update["delivery_id"])
    
    return {"success": True, "results": results}

# ==================== ADMIN DASHBOARD ROUTES ====================

@api_router.get("/admin/dashboard")
async def get_dashboard_data():
    total_deliveries = await db.deliveries.count_documents({})
    pending_deliveries = await db.deliveries.count_documents({"status": "pending"})
    in_progress = await db.deliveries.count_documents({"status": "in_progress"})
    completed = await db.deliveries.count_documents({"status": "signed_off"})
    
    return {
        "total_deliveries": total_deliveries,
        "pending_deliveries": pending_deliveries,
        "in_progress": in_progress,
        "completed": completed
    }

@api_router.get("/admin/deliveries-with-logs")
async def get_deliveries_with_logs():
    # Use aggregation pipeline to avoid N+1 query problem
    pipeline = [
        {
            "$lookup": {
                "from": "delivery_logs",
                "let": {"delivery_id": {"$toString": "$_id"}},
                "pipeline": [
                    {"$match": {"$expr": {"$eq": ["$delivery_id", "$$delivery_id"]}}}
                ],
                "as": "logs"
            }
        },
        {
            "$lookup": {
                "from": "sign_offs",
                "let": {"delivery_id": {"$toString": "$_id"}},
                "pipeline": [
                    {"$match": {"$expr": {"$eq": ["$delivery_id", "$$delivery_id"]}}}
                ],
                "as": "sign_off_array"
            }
        },
        {
            "$addFields": {
                "sign_off": {"$arrayElemAt": ["$sign_off_array", 0]}
            }
        },
        {
            "$project": {
                "sign_off_array": 0
            }
        },
        {"$limit": 1000}
    ]
    
    deliveries = await db.deliveries.aggregate(pipeline).to_list(1000)
    result = []
    for delivery in deliveries:
        delivery_data = serialize_doc(delivery)
        # Serialize nested logs
        if "logs" in delivery_data:
            delivery_data["logs"] = [serialize_doc(log) for log in delivery_data["logs"]]
        # Serialize sign_off if exists
        if "sign_off" in delivery_data and delivery_data["sign_off"]:
            delivery_data["sign_off"] = serialize_doc(delivery_data["sign_off"])
        result.append(delivery_data)
    return result

# Include the router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_db_client():
    """Verify MongoDB connection on startup"""
    try:
        # Test the connection
        await client.admin.command('ping')
        logger.info(f"Successfully connected to MongoDB at {mongo_url}")
        logger.info(f"Using database: {db_name}")
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {e}")
        logger.warning("Application started but MongoDB connection failed. Will retry on first request.")

@app.on_event("shutdown")
async def shutdown_db_client():
    """Close MongoDB connection on shutdown"""
    client.close()
    logger.info("MongoDB connection closed")

# Health check endpoint
@app.get("/health")
async def health_check():
    """Health check endpoint for Kubernetes probes"""
    try:
        # Ping MongoDB to verify connection
        await client.admin.command('ping')
        return {
            "status": "healthy",
            "database": "connected",
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(status_code=503, detail=f"Database connection failed: {str(e)}")
