# TicketxChange - Test Credentials

## Demo Login (OTP)
- **Phone**: +919999999999 (or any 10-digit number)
- **OTP Code**: `123456` (demo mode - always works)
- **Role**: Admin (for +919999999999), User (for other numbers)

## Auth Flow
1. Enter phone number on login page
2. Click "Continue" to receive OTP
3. If Twilio trial limits apply, DEMO MODE activates automatically
4. Use OTP code `123456` to verify

## API Endpoints
- Backend: https://d34c05b5-1e24-46d9-903c-ff8788851ba2.preview.emergentagent.com
- Health: GET /api/health
- Auth: POST /api/auth/send-otp, POST /api/auth/verify-otp
- Tickets: GET /api/tickets, POST /api/tickets
- Chat: GET /api/chat/conversations, WebSocket /api/ws/chat/{user_id}
- Admin: GET /api/admin/stats (admin role required)

## Environment
- MongoDB: localhost:27017, DB: ticketxchange
- Twilio: Trial account (demo fallback enabled)
- Payments: SIMULATED (not real Razorpay)
