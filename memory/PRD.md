# TicketxChange - PRD (Product Requirements Document)

## Original Problem Statement
Build a production-ready mobile-first startup application - TicketxChange, a secure ticket resale marketplace for India. Target: Gen Z, college crowd with UPI-first payments and mobile-first UX.

## Architecture
- **Frontend**: React 18 (mobile-first PWA) with Tailwind CSS, Framer Motion, React Router
- **Backend**: FastAPI (Python) with Motor (async MongoDB)
- **Database**: MongoDB (ticketxchange)
- **Auth**: Twilio Verify API (OTP) + JWT tokens
- **File Storage**: Supabase Storage (fallback: base64 data URLs)
- **Payments**: Simulated escrow (Razorpay-compatible structure)
- **Chat**: WebSocket-based real-time messaging
- **Fraud Detection**: Rule-based (duplicate detection, price anomalies, new user flagging)

## User Personas
1. **Buyer**: Browse events, search/filter, purchase tickets, negotiate via chat
2. **Seller**: List tickets (fixed/auction), manage listings, receive payments
3. **Admin**: Moderate flagged listings, manage users, view transactions

## Core Requirements
- OTP-based phone login with demo fallback
- Ticket marketplace with search, filters, categories
- Fixed price & auction selling modes
- Escrow-based payment flow (simulated)
- Real-time WebSocket chat with contact info filtering
- Trust score system (ratings, transaction history, verification)
- Rule-based fraud detection
- Admin dashboard with moderation tools

## What's Been Implemented (Jan 29, 2026)

### Backend APIs (FastAPI)
- Auth: send-otp, verify-otp, me, logout (Twilio + demo fallback)
- Tickets: CRUD, search with filters, trending, my-listings
- Bidding: place bid, get bids for ticket
- Chat: conversations, messages, send (with contact filtering)
- Payments: create-order, verify, history, release (admin)
- Admin: stats, flagged, approve/reject, ban/unban, users, transactions
- Upload: ticket-image (Supabase Storage + base64 fallback)
- Trust Score: automatic calculation based on transactions, ratings
- Fraud Detection: duplicate images, price anomalies, new seller detection
- WebSocket: real-time chat + auction bid updates
- Seed Data: 6 demo tickets across concerts, sports, festivals, comedy

### Frontend Screens (React)
- Login (OTP with demo mode indicator)
- Home Feed (trending + all tickets grid)
- Search & Filters (city, category, price, sort, type)
- Ticket Detail (price, seller trust, seat details, bids)
- Sell Ticket (3-step flow: images/info, venue/pricing, review)
- Chat (conversations list + message view with offers)
- Checkout (order review, simulated payment, escrow confirmation)
- Profile (edit name/email/city, listings, orders, trust badge)
- Admin Dashboard (stats, flagged tickets, transactions, users)
- Bottom Tab Navigation (Home, Search, Sell, Chat, Profile)

### Design
- Dark theme (#000 bg, #CCFF00 brand, #0055FF trust)
- Outfit + Manrope + JetBrains Mono fonts
- Framer Motion page transitions
- Touch-optimized bottom navigation
- Mobile-first responsive layout

## Prioritized Backlog

### P0 (Critical for Production)
- [ ] Upgrade Twilio to paid account for real OTP
- [ ] Integrate Razorpay for real payments
- [ ] Supabase Storage bucket configuration (create "tickets" bucket)
- [ ] PWA service worker for offline support

### P1 (Important)
- [ ] Auction countdown timer (real-time)
- [ ] Push notifications for new bids/messages
- [ ] Image compression before upload
- [ ] Proper error boundary handling
- [ ] Rate limiting on frontend

### P2 (Nice to Have)
- [ ] Dark/Light mode toggle
- [ ] Share ticket via link
- [ ] Favorite/wishlist functionality
- [ ] Advanced fraud detection with OpenAI
- [ ] Email notifications via SendGrid
- [ ] Recommendation engine
- [ ] Payment receipt generation
- [ ] Multi-language support (Hindi, etc.)

## Next Tasks
1. Configure Supabase Storage bucket for ticket images
2. Integrate Razorpay when keys are available
3. Add real-time auction countdown timers
4. Implement push notifications
5. Add light mode toggle
6. Add referral/viral growth features
