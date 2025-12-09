#!/usr/bin/env python3
"""
MedSupply Tracker Backend API Test Suite
Tests all backend endpoints with comprehensive scenarios
"""

import requests
import json
import base64
from datetime import datetime
import sys

# Base URL from frontend environment
BASE_URL = "https://medrouteapp.preview.emergentagent.com/api"

# Test credentials from review request
TEST_ACCOUNTS = {
    "driver": {"email": "driver@test.com", "password": "driver123"},
    "officer": {"email": "officer@test.com", "password": "officer123"},
    "admin": {"email": "admin@test.com", "password": "admin123"}
}

# Global variables to store test data
test_data = {
    "users": {},
    "deliveries": [],
    "delivery_logs": [],
    "sign_offs": [],
    "clinics": []
}

def log_test(test_name, status, details=""):
    """Log test results"""
    status_symbol = "✅" if status == "PASS" else "❌"
    print(f"{status_symbol} {test_name}")
    if details:
        print(f"   {details}")
    if status == "FAIL":
        print()

def make_request(method, endpoint, data=None, headers=None):
    """Make HTTP request with error handling"""
    url = f"{BASE_URL}{endpoint}"
    try:
        if method == "GET":
            response = requests.get(url, headers=headers, timeout=30)
        elif method == "POST":
            response = requests.post(url, json=data, headers=headers, timeout=30)
        elif method == "PUT":
            response = requests.put(url, json=data, headers=headers, timeout=30)
        elif method == "PATCH":
            response = requests.patch(url, json=data, headers=headers, timeout=30)
        
        return response
    except requests.exceptions.RequestException as e:
        print(f"❌ Request failed: {e}")
        return None

def test_authentication():
    """Test user authentication endpoints"""
    print("\n=== AUTHENTICATION TESTS ===")
    
    # Test 1: Register new driver user
    new_user_data = {
        "name": "Test Driver New",
        "email": "newdriver@test.com",
        "phone": "+675 123 4567",
        "password": "newdriver123",
        "role": "driver"
    }
    
    response = make_request("POST", "/auth/register", new_user_data)
    if response and response.status_code == 200:
        user_data = response.json()
        test_data["users"]["new_driver"] = user_data
        log_test("Register new driver user", "PASS", f"User ID: {user_data.get('_id')}")
    else:
        log_test("Register new driver user", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2-4: Login with test accounts
    for role, credentials in TEST_ACCOUNTS.items():
        response = make_request("POST", "/auth/login", credentials)
        if response and response.status_code == 200:
            user_data = response.json()
            test_data["users"][role] = user_data
            log_test(f"Login {role} account", "PASS", f"User: {user_data.get('name', 'Unknown')}")
        else:
            log_test(f"Login {role} account", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    
    # Test 5: Invalid credentials
    invalid_creds = {"email": "invalid@test.com", "password": "wrongpass"}
    response = make_request("POST", "/auth/login", invalid_creds)
    if response and response.status_code == 401:
        log_test("Invalid credentials rejection", "PASS", "Correctly rejected invalid login")
    else:
        log_test("Invalid credentials rejection", "FAIL", f"Expected 401, got {response.status_code if response else 'No response'}")

def test_clinics():
    """Test clinic endpoints"""
    print("\n=== CLINICS TESTS ===")
    
    # Test 1: Get all clinics
    response = make_request("GET", "/clinics")
    if response and response.status_code == 200:
        clinics = response.json()
        test_data["clinics"] = clinics
        log_test("Get all clinics", "PASS", f"Found {len(clinics)} clinics")
        
        # Test 2: Get specific clinic by ID
        if clinics:
            clinic_id = clinics[0]["_id"]
            response = make_request("GET", f"/clinics/{clinic_id}")
            if response and response.status_code == 200:
                clinic_data = response.json()
                log_test("Get specific clinic by ID", "PASS", f"Clinic: {clinic_data.get('name')}")
            else:
                log_test("Get specific clinic by ID", "FAIL", f"Status: {response.status_code if response else 'No response'}")
        else:
            log_test("Get specific clinic by ID", "FAIL", "No clinics available for testing")
    else:
        log_test("Get all clinics", "FAIL", f"Status: {response.status_code if response else 'No response'}")

def test_deliveries():
    """Test delivery endpoints"""
    print("\n=== DELIVERIES TESTS ===")
    
    # Test 1: Get all deliveries
    response = make_request("GET", "/deliveries")
    if response and response.status_code == 200:
        deliveries = response.json()
        test_data["deliveries"] = deliveries
        log_test("Get all deliveries", "PASS", f"Found {len(deliveries)} deliveries")
        
        # Test 2: Get deliveries by driver ID
        if "driver" in test_data["users"] and deliveries:
            driver_id = test_data["users"]["driver"]["_id"]
            response = make_request("GET", f"/deliveries?driver_id={driver_id}")
            if response and response.status_code == 200:
                driver_deliveries = response.json()
                log_test("Get deliveries by driver ID", "PASS", f"Found {len(driver_deliveries)} deliveries for driver")
            else:
                log_test("Get deliveries by driver ID", "FAIL", f"Status: {response.status_code if response else 'No response'}")
        
        # Test 3: Get specific delivery by ID
        if deliveries:
            delivery_id = deliveries[0]["_id"]
            response = make_request("GET", f"/deliveries/{delivery_id}")
            if response and response.status_code == 200:
                delivery_data = response.json()
                log_test("Get specific delivery by ID", "PASS", f"Delivery: {delivery_data.get('delivery_code')}")
                
                # Test 4: Update delivery status
                status_update = {"status": "in_progress"}
                response = make_request("PATCH", f"/deliveries/{delivery_id}/status", status_update)
                if response and response.status_code == 200:
                    log_test("Update delivery status", "PASS", "Status updated to in_progress")
                    
                    # Verify status was updated
                    response = make_request("GET", f"/deliveries/{delivery_id}")
                    if response and response.status_code == 200:
                        updated_delivery = response.json()
                        if updated_delivery.get("status") == "in_progress":
                            log_test("Verify status update", "PASS", "Status correctly updated")
                        else:
                            log_test("Verify status update", "FAIL", f"Status is {updated_delivery.get('status')}, expected in_progress")
                else:
                    log_test("Update delivery status", "FAIL", f"Status: {response.status_code if response else 'No response'}")
            else:
                log_test("Get specific delivery by ID", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    else:
        log_test("Get all deliveries", "FAIL", f"Status: {response.status_code if response else 'No response'}")

def test_delivery_logs():
    """Test delivery logs endpoints"""
    print("\n=== DELIVERY LOGS TESTS ===")
    
    if not test_data["deliveries"]:
        log_test("Delivery logs tests", "FAIL", "No deliveries available for testing")
        return
    
    delivery_id = test_data["deliveries"][0]["_id"]
    
    # Test 1: Create GPS log
    gps_log_data = {
        "delivery_id": delivery_id,
        "type": "checkpoint",
        "gps_lat": -6.314993,
        "gps_lng": 143.95555,
        "note": "Checkpoint at Wewak junction"
    }
    
    response = make_request("POST", "/delivery-logs", gps_log_data)
    if response and response.status_code == 200:
        log_data = response.json()
        test_data["delivery_logs"].append(log_data)
        log_test("Create GPS delivery log", "PASS", f"Log ID: {log_data.get('_id')}")
    else:
        log_test("Create GPS delivery log", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Create photo log with base64 data
    # Small test base64 image (1x1 pixel PNG)
    test_base64_image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
    
    photo_log_data = {
        "delivery_id": delivery_id,
        "type": "photo",
        "gps_lat": -6.315000,
        "gps_lng": 143.955600,
        "photo_base64": test_base64_image,
        "note": "Photo at delivery location",
        "exif_data": {"camera": "test", "timestamp": "2024-01-15T10:30:00Z"}
    }
    
    response = make_request("POST", "/delivery-logs", photo_log_data)
    if response and response.status_code == 200:
        log_data = response.json()
        test_data["delivery_logs"].append(log_data)
        log_test("Create photo delivery log", "PASS", f"Photo log ID: {log_data.get('_id')}")
    else:
        log_test("Create photo delivery log", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    
    # Test 3: Get all logs for delivery
    response = make_request("GET", f"/delivery-logs/{delivery_id}")
    if response and response.status_code == 200:
        logs = response.json()
        log_test("Get delivery logs", "PASS", f"Found {len(logs)} logs for delivery")
    else:
        log_test("Get delivery logs", "FAIL", f"Status: {response.status_code if response else 'No response'}")

def test_sign_offs():
    """Test sign-off endpoints"""
    print("\n=== SIGN-OFF TESTS ===")
    
    if not test_data["deliveries"]:
        log_test("Sign-off tests", "FAIL", "No deliveries available for testing")
        return
    
    delivery_id = test_data["deliveries"][0]["_id"]
    
    # Test 1: Create sign-off
    # Small test base64 signature (1x1 pixel PNG)
    test_signature = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
    
    sign_off_data = {
        "delivery_id": delivery_id,
        "officer_name": "Dr. Sarah Wilson",
        "officer_position": "Chief Medical Officer",
        "signature_base64": test_signature,
        "gps_lat": -6.315100,
        "gps_lng": 143.955700,
        "remarks": "All supplies received in good condition. Vaccines properly refrigerated."
    }
    
    response = make_request("POST", "/sign-offs", sign_off_data)
    if response and response.status_code == 200:
        sign_off_result = response.json()
        test_data["sign_offs"].append(sign_off_result)
        log_test("Create sign-off", "PASS", f"Sign-off ID: {sign_off_result.get('_id')}")
        
        # Test 2: Verify delivery status changed to signed_off
        response = make_request("GET", f"/deliveries/{delivery_id}")
        if response and response.status_code == 200:
            delivery = response.json()
            if delivery.get("status") == "signed_off":
                log_test("Verify delivery status after sign-off", "PASS", "Status correctly updated to signed_off")
            else:
                log_test("Verify delivery status after sign-off", "FAIL", f"Status is {delivery.get('status')}, expected signed_off")
        
        # Test 3: Get sign-off details
        response = make_request("GET", f"/sign-offs/{delivery_id}")
        if response and response.status_code == 200:
            sign_off_details = response.json()
            log_test("Get sign-off details", "PASS", f"Officer: {sign_off_details.get('officer_name')}")
        else:
            log_test("Get sign-off details", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    else:
        log_test("Create sign-off", "FAIL", f"Status: {response.status_code if response else 'No response'}")

def test_offline_sync():
    """Test offline sync bulk endpoint"""
    print("\n=== OFFLINE SYNC TESTS ===")
    
    if not test_data["deliveries"]:
        log_test("Offline sync tests", "FAIL", "No deliveries available for testing")
        return
    
    delivery_id = test_data["deliveries"][-1]["_id"] if len(test_data["deliveries"]) > 1 else test_data["deliveries"][0]["_id"]
    
    # Test bulk sync with multiple items
    sync_data = {
        "delivery_logs": [
            {
                "delivery_id": delivery_id,
                "type": "start",
                "gps_lat": -6.310000,
                "gps_lng": 143.950000,
                "note": "Started journey from depot"
            },
            {
                "delivery_id": delivery_id,
                "type": "checkpoint",
                "gps_lat": -6.312000,
                "gps_lng": 143.952000,
                "note": "Passed checkpoint 1"
            }
        ],
        "sign_offs": [
            {
                "delivery_id": delivery_id,
                "officer_name": "Nurse Mary Johnson",
                "officer_position": "Head Nurse",
                "signature_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
                "gps_lat": -6.315200,
                "gps_lng": 143.955800,
                "remarks": "Bulk sync test sign-off"
            }
        ],
        "status_updates": [
            {
                "delivery_id": delivery_id,
                "status": "delivered"
            }
        ]
    }
    
    response = make_request("POST", "/sync", sync_data)
    if response and response.status_code == 200:
        sync_result = response.json()
        if sync_result.get("success"):
            results = sync_result.get("results", {})
            log_test("Bulk offline sync", "PASS", 
                    f"Synced {len(results.get('delivery_logs', []))} logs, "
                    f"{len(results.get('sign_offs', []))} sign-offs, "
                    f"{len(results.get('status_updates', []))} status updates")
        else:
            log_test("Bulk offline sync", "FAIL", "Sync returned success=false")
    else:
        log_test("Bulk offline sync", "FAIL", f"Status: {response.status_code if response else 'No response'}")

def test_admin_dashboard():
    """Test admin dashboard endpoints"""
    print("\n=== ADMIN DASHBOARD TESTS ===")
    
    # Test 1: Get dashboard stats
    response = make_request("GET", "/admin/dashboard")
    if response and response.status_code == 200:
        stats = response.json()
        required_fields = ["total_deliveries", "pending_deliveries", "in_progress", "completed"]
        if all(field in stats for field in required_fields):
            log_test("Get dashboard stats", "PASS", 
                    f"Total: {stats['total_deliveries']}, "
                    f"Pending: {stats['pending_deliveries']}, "
                    f"In Progress: {stats['in_progress']}, "
                    f"Completed: {stats['completed']}")
        else:
            log_test("Get dashboard stats", "FAIL", f"Missing required fields in response")
    else:
        log_test("Get dashboard stats", "FAIL", f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Get deliveries with logs
    response = make_request("GET", "/admin/deliveries-with-logs")
    if response and response.status_code == 200:
        deliveries_with_logs = response.json()
        log_test("Get deliveries with logs", "PASS", f"Found {len(deliveries_with_logs)} deliveries with nested logs")
        
        # Verify structure
        if deliveries_with_logs:
            first_delivery = deliveries_with_logs[0]
            has_logs = "logs" in first_delivery
            has_sign_off = "sign_off" in first_delivery
            log_test("Verify nested data structure", "PASS" if has_logs else "FAIL", 
                    f"Logs: {'✓' if has_logs else '✗'}, Sign-off: {'✓' if has_sign_off else '✗'}")
    else:
        log_test("Get deliveries with logs", "FAIL", f"Status: {response.status_code if response else 'No response'}")

def run_all_tests():
    """Run all test suites"""
    print("🧪 MedSupply Tracker Backend API Test Suite")
    print("=" * 50)
    
    # Run tests in priority order
    test_authentication()
    test_clinics()
    test_deliveries()
    test_delivery_logs()
    test_sign_offs()
    test_offline_sync()
    test_admin_dashboard()
    
    print("\n" + "=" * 50)
    print("✅ Test suite completed!")
    print(f"📊 Test data collected: {len(test_data['users'])} users, {len(test_data['deliveries'])} deliveries")

if __name__ == "__main__":
    run_all_tests()