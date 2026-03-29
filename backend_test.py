#!/usr/bin/env python3
"""
TicketxChange Backend API Testing Suite
Tests all backend endpoints for the ticket resale marketplace
"""

import requests
import sys
import json
from datetime import datetime

class TicketxChangeAPITester:
    def __init__(self, base_url="https://d34c05b5-1e24-46d9-903c-ff8788851ba2.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.user_id = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []
        self.admin_phone = "+919999999999"
        
    def log(self, message):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")
        
    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        if headers:
            test_headers.update(headers)

        self.tests_run += 1
        self.log(f"🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers, timeout=30)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                self.log(f"✅ {name} - Status: {response.status_code}")
                try:
                    return True, response.json()
                except:
                    return True, response.text
            else:
                self.log(f"❌ {name} - Expected {expected_status}, got {response.status_code}")
                self.log(f"   Response: {response.text[:200]}")
                self.failed_tests.append({
                    "test": name,
                    "expected": expected_status,
                    "actual": response.status_code,
                    "response": response.text[:200]
                })
                return False, {}

        except Exception as e:
            self.log(f"❌ {name} - Error: {str(e)}")
            self.failed_tests.append({
                "test": name,
                "error": str(e)
            })
            return False, {}

    def test_health_check(self):
        """Test API health endpoint"""
        success, response = self.run_test(
            "Health Check",
            "GET",
            "/api/health",
            200
        )
        return success and response.get('status') == 'ok'

    def test_categories(self):
        """Test categories endpoint"""
        success, response = self.run_test(
            "Get Categories",
            "GET", 
            "/api/categories",
            200
        )
        if success:
            categories = response.get('categories', [])
            expected_categories = ['concert', 'sports', 'festival', 'comedy', 'theatre', 'conference', 'other']
            found_categories = [cat.get('id') for cat in categories]
            return all(cat in found_categories for cat in expected_categories)
        return False

    def test_cities(self):
        """Test cities endpoint"""
        success, response = self.run_test(
            "Get Cities",
            "GET",
            "/api/cities", 
            200
        )
        if success:
            cities = response.get('cities', [])
            expected_cities = ['Mumbai', 'Delhi', 'Bangalore', 'Pune']
            return any(city in cities for city in expected_cities)
        return False

    def test_tickets_list(self):
        """Test tickets listing endpoint"""
        success, response = self.run_test(
            "Get Tickets List",
            "GET",
            "/api/tickets",
            200
        )
        if success:
            tickets = response.get('tickets', [])
            self.log(f"   Found {len(tickets)} tickets")
            return len(tickets) >= 6  # Should have 6 seeded tickets
        return False

    def test_trending_tickets(self):
        """Test trending tickets endpoint"""
        success, response = self.run_test(
            "Get Trending Tickets",
            "GET",
            "/api/tickets/trending",
            200
        )
        if success:
            tickets = response.get('tickets', [])
            self.log(f"   Found {len(tickets)} trending tickets")
            return len(tickets) > 0
        return False

    def test_send_otp(self, phone):
        """Test OTP sending"""
        success, response = self.run_test(
            "Send OTP",
            "POST",
            "/api/auth/send-otp",
            200,
            data={"phone": phone}
        )
        if success:
            status = response.get('status')
            demo = response.get('demo', False)
            self.log(f"   OTP Status: {status}, Demo mode: {demo}")
            return status in ['pending', 'approved'] or demo
        return False

    def test_verify_otp(self, phone, otp_code="123456"):
        """Test OTP verification"""
        success, response = self.run_test(
            "Verify OTP",
            "POST",
            "/api/auth/verify-otp",
            200,
            data={"phone": phone, "code": otp_code}
        )
        if success:
            self.token = response.get('token')
            user = response.get('user', {})
            self.user_id = user.get('id')
            self.log(f"   Logged in as: {user.get('phone')} (Role: {user.get('role', 'user')})")
            return bool(self.token and self.user_id)
        return False

    def test_auth_me(self):
        """Test get current user endpoint"""
        if not self.token:
            return False
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "/api/auth/me",
            200
        )
        if success:
            user = response.get('user', {})
            trust_score = user.get('trust_score', {})
            self.log(f"   User trust score: {trust_score.get('score', 0)}")
            return bool(user.get('id'))
        return False

    def test_create_ticket(self):
        """Test ticket creation"""
        if not self.token:
            return False
        
        ticket_data = {
            "event_name": "Test Concert",
            "event_date": "2026-06-15T20:00:00",
            "venue": "Test Venue",
            "city": "Mumbai",
            "seat_details": "Row A, Seat 1",
            "original_price": 2000,
            "selling_price": 1800,
            "selling_type": "fixed",
            "description": "Test ticket for automated testing",
            "category": "concert",
            "images": []
        }
        
        success, response = self.run_test(
            "Create Ticket",
            "POST",
            "/api/tickets",
            200,
            data=ticket_data
        )
        if success:
            ticket_id = response.get('id')
            fraud_check = response.get('fraud_check', {})
            self.log(f"   Created ticket ID: {ticket_id}")
            self.log(f"   Fraud score: {fraud_check.get('risk_score', 0)}")
            return bool(ticket_id)
        return False

    def test_get_ticket_detail(self, ticket_id=None):
        """Test getting ticket details"""
        # If no ticket_id provided, try to get one from tickets list
        if not ticket_id:
            success, response = self.run_test("Get Tickets for Detail Test", "GET", "/api/tickets", 200)
            if success and response.get('tickets'):
                ticket_id = response['tickets'][0].get('id')
            else:
                return False
                
        success, response = self.run_test(
            "Get Ticket Detail",
            "GET",
            f"/api/tickets/{ticket_id}",
            200
        )
        if success:
            ticket = response
            seller_trust = ticket.get('seller_trust', {})
            self.log(f"   Ticket: {ticket.get('event_name')} - ₹{ticket.get('selling_price')}")
            self.log(f"   Seller trust: {seller_trust.get('score', 0)}")
            return bool(ticket.get('id'))
        return False

    def test_upload_image(self):
        """Test image upload endpoint"""
        if not self.token:
            return False
            
        # Create a small test image data
        test_image_data = b"fake_image_data_for_testing"
        files = {'file': ('test.jpg', test_image_data, 'image/jpeg')}
        
        url = f"{self.base_url}/api/upload/ticket-image"
        headers = {'Authorization': f'Bearer {self.token}'}
        
        try:
            response = requests.post(url, files=files, headers=headers, timeout=30)
            success = response.status_code == 200
            if success:
                self.tests_passed += 1
                result = response.json()
                self.log(f"✅ Upload Image - Status: {response.status_code}")
                self.log(f"   Image URL: {result.get('url', '')[:50]}...")
                return bool(result.get('url'))
            else:
                self.log(f"❌ Upload Image - Status: {response.status_code}")
                self.failed_tests.append({
                    "test": "Upload Image",
                    "expected": 200,
                    "actual": response.status_code,
                    "response": response.text[:200]
                })
                return False
        except Exception as e:
            self.log(f"❌ Upload Image - Error: {str(e)}")
            self.failed_tests.append({"test": "Upload Image", "error": str(e)})
            return False
        finally:
            self.tests_run += 1

    def test_websocket_connection(self):
        """Test WebSocket connection (basic connectivity)"""
        if not self.user_id:
            return False
            
        try:
            import websocket
            ws_url = f"{self.base_url.replace('https://', 'wss://').replace('http://', 'ws://')}/api/ws/chat/{self.user_id}"
            
            def on_open(ws):
                self.log("✅ WebSocket Connected")
                ws.send(json.dumps({"type": "ping"}))
                
            def on_message(ws, message):
                data = json.loads(message)
                if data.get('type') == 'pong':
                    self.log("✅ WebSocket Ping/Pong successful")
                    ws.close()
                    
            def on_error(ws, error):
                self.log(f"❌ WebSocket Error: {error}")
                
            ws = websocket.WebSocketApp(ws_url, on_open=on_open, on_message=on_message, on_error=on_error)
            ws.run_forever(timeout=5)
            return True
            
        except ImportError:
            self.log("⚠️  WebSocket test skipped (websocket-client not installed)")
            return True  # Don't fail the test if library not available
        except Exception as e:
            self.log(f"❌ WebSocket test failed: {str(e)}")
            return False

    def test_admin_endpoints(self):
        """Test admin endpoints if user is admin"""
        if not self.token:
            return False
            
        # Check if current user is admin
        success, response = self.run_test("Check Admin Access", "GET", "/api/auth/me", 200)
        if not success or response.get('user', {}).get('role') != 'admin':
            self.log("⚠️  Skipping admin tests - user is not admin")
            return True
            
        # Test admin stats
        success, response = self.run_test(
            "Admin Stats",
            "GET",
            "/api/admin/stats",
            200
        )
        if success:
            stats = response
            self.log(f"   Total users: {stats.get('total_users', 0)}")
            self.log(f"   Total tickets: {stats.get('total_tickets', 0)}")
            self.log(f"   Active tickets: {stats.get('active_tickets', 0)}")
            return True
        return False

    def run_all_tests(self):
        """Run all API tests"""
        self.log("🚀 Starting TicketxChange API Tests")
        self.log(f"📍 Testing against: {self.base_url}")
        
        # Basic API tests
        self.test_health_check()
        self.test_categories()
        self.test_cities()
        self.test_tickets_list()
        self.test_trending_tickets()
        
        # Test with regular user
        test_phone = "+919876543210"
        if self.test_send_otp(test_phone):
            if self.test_verify_otp(test_phone):
                self.test_auth_me()
                self.test_create_ticket()
                self.test_get_ticket_detail()
                self.test_upload_image()
                self.test_websocket_connection()
        
        # Test with admin user
        if self.test_send_otp(self.admin_phone):
            if self.test_verify_otp(self.admin_phone):
                self.test_admin_endpoints()
        
        # Print results
        self.log("\n" + "="*50)
        self.log(f"📊 Test Results: {self.tests_passed}/{self.tests_run} passed")
        
        if self.failed_tests:
            self.log("\n❌ Failed Tests:")
            for failure in self.failed_tests:
                self.log(f"   • {failure.get('test', 'Unknown')}")
                if 'error' in failure:
                    self.log(f"     Error: {failure['error']}")
                elif 'expected' in failure:
                    self.log(f"     Expected: {failure['expected']}, Got: {failure['actual']}")
        
        success_rate = (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0
        self.log(f"\n🎯 Success Rate: {success_rate:.1f}%")
        
        return self.tests_passed == self.tests_run

def main():
    tester = TicketxChangeAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())