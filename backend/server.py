from dotenv import load_dotenv
load_dotenv()

import os
import re
import json
import uuid
import secrets
import hashlib
from datetime import datetime, timezone, timedelta
from typing import Optional
from bson import ObjectId

import jwt
import bcrypt
import httpx
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, UploadFile, File, Form, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from twilio.rest import Client as TwilioClient

# ─── Config ───
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME", "ticketxchange")
JWT_SECRET = os.environ.get("JWT_SECRET")
JWT_ALGORITHM = "HS256"

TWILIO_SID = os.environ.get("TWILIO_ACCOUNT_SID")
TWILIO_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN")
TWILIO_VERIFY_SID = os.environ.get("TWILIO_VERIFY_SERVICE_SID")

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY")

ADMIN_PHONE = os.environ.get("ADMIN_PHONE", "+919999999999")

# ─── App Init ───
app = FastAPI(title="TicketxChange API", version="1.0.0")

def get_real_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

limiter = Limiter(key_func=get_real_client_ip)
app.state.limiter = limiter

@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"detail": "Too many requests. Please try again later."},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "true",
        }
    )

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "true",
        }
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── DB ───
mongo_client = AsyncIOMotorClient(MONGO_URL)
db = mongo_client[DB_NAME]

# ─── Twilio ───
twilio_client = None
if TWILIO_SID and TWILIO_TOKEN:
    twilio_client = TwilioClient(TWILIO_SID, TWILIO_TOKEN)

# ─── Helper: Serialize MongoDB doc ───
def serialize_doc(doc):
    if doc is None:
        return None
    doc = dict(doc)
    if "_id" in doc:
        doc["id"] = str(doc["_id"])
        del doc["_id"]
    for k, v in doc.items():
        if isinstance(v, ObjectId):
            doc[k] = str(v)
        elif isinstance(v, datetime):
            doc[k] = v.isoformat()
    return doc

def serialize_docs(docs):
    return [serialize_doc(d) for d in docs]

# ─── JWT Helpers ───
def create_access_token(user_id: str, phone: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "phone": phone,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "access"
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        if user.get("banned"):
            raise HTTPException(status_code=403, detail="Account banned")
        return serialize_doc(user)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_admin(request: Request) -> dict:
    user = await get_current_user(request)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ─── Pydantic Models ───
class PhoneRequest(BaseModel):
    phone: str

class VerifyOTPRequest(BaseModel):
    phone: str
    code: str

class UpdateProfileRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    city: Optional[str] = None
    avatar_url: Optional[str] = None

class CreateTicketRequest(BaseModel):
    event_name: str
    event_date: str
    venue: str
    city: str
    seat_details: Optional[str] = ""
    original_price: float
    selling_price: float
    selling_type: str = "fixed"
    description: Optional[str] = ""
    category: Optional[str] = "concert"
    images: list = []

class PlaceBidRequest(BaseModel):
    ticket_id: str
    amount: float

class SendMessageRequest(BaseModel):
    receiver_id: str
    ticket_id: str
    content: str
    message_type: str = "text"
    offer_amount: Optional[float] = None

class CreateOrderRequest(BaseModel):
    ticket_id: str

class VerifyPaymentRequest(BaseModel):
    order_id: str
    payment_id: str
    signature: str

# ─── Contact Info Filter ───
CONTACT_PATTERN = re.compile(
    r'(\+?\d{10,13})|'
    r'(\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b)|'
    r'((?:instagram|insta|ig|telegram|tg|whatsapp|wa)\s*[:\-@]?\s*\S+)',
    re.IGNORECASE
)

def filter_contact_info(text: str) -> str:
    return CONTACT_PATTERN.sub("[contact info removed]", text)

def contains_contact_info(text: str) -> bool:
    return bool(CONTACT_PATTERN.search(text))

# ─── Fraud Detection Service ───
async def check_fraud(ticket_data: dict, seller_id: str) -> dict:
    flags = []
    score = 0

    # Check duplicate uploads
    if ticket_data.get("images"):
        for img_url in ticket_data["images"]:
            existing = await db.tickets.find_one({
                "images": img_url,
                "seller_id": {"$ne": seller_id},
                "status": {"$in": ["active", "sold"]}
            })
            if existing:
                flags.append("Duplicate ticket image detected")
                score += 40

    # Abnormal pricing
    if ticket_data.get("selling_price") and ticket_data.get("original_price"):
        ratio = ticket_data["selling_price"] / max(ticket_data["original_price"], 1)
        if ratio > 5:
            flags.append("Price significantly above face value (>5x)")
            score += 30
        elif ratio < 0.1:
            flags.append("Price suspiciously low (<10% of face value)")
            score += 25

    # New user selling high-value tickets
    seller = await db.users.find_one({"_id": ObjectId(seller_id)})
    if seller:
        tx_count = await db.transactions.count_documents({"seller_id": seller_id, "status": "completed"})
        if tx_count == 0 and ticket_data.get("selling_price", 0) > 5000:
            flags.append("New seller listing high-value ticket")
            score += 20

    # Multiple active listings check
    active_count = await db.tickets.count_documents({"seller_id": seller_id, "status": "active"})
    if active_count > 10:
        flags.append("Seller has unusually many active listings")
        score += 15

    return {"flags": flags, "risk_score": min(score, 100), "flagged": score >= 40}

# ─── Trust Score Calculator ───
async def calculate_trust_score(user_id: str) -> dict:
    # Handle system seller
    if user_id == "system":
        return {
            "score": 100,
            "completed_transactions": 0,
            "cancellation_rate": 0,
            "avg_rating": 5.0,
            "total_ratings": 0,
            "verified": True
        }
    
    completed = await db.transactions.count_documents({
        "$or": [{"buyer_id": user_id}, {"seller_id": user_id}],
        "status": "completed"
    })
    cancelled = await db.transactions.count_documents({
        "$or": [{"buyer_id": user_id}, {"seller_id": user_id}],
        "status": "cancelled"
    })
    total = completed + cancelled
    cancellation_rate = (cancelled / total * 100) if total > 0 else 0

    ratings = await db.ratings.find({"rated_user_id": user_id}).to_list(100)
    avg_rating = sum(r["rating"] for r in ratings) / len(ratings) if ratings else 0

    try:
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        verified = user.get("verified", False) if user else False
    except:
        verified = False

    base_score = 50
    base_score += min(completed * 5, 30)
    base_score += avg_rating * 4 if avg_rating > 0 else 0
    base_score -= cancellation_rate * 0.5
    base_score += 10 if verified else 0

    return {
        "score": round(min(max(base_score, 0), 100)),
        "completed_transactions": completed,
        "cancellation_rate": round(cancellation_rate, 1),
        "avg_rating": round(avg_rating, 1),
        "total_ratings": len(ratings),
        "verified": verified
    }

# ═══════════════════════════════════════════
# AUTH ROUTES
# ═══════════════════════════════════════════

@app.post("/api/auth/send-otp")
async def send_otp(request: Request, body: PhoneRequest):
    phone = body.phone.strip()
    if not phone.startswith("+"):
        phone = "+91" + phone

    # Demo mode for testing (no Twilio client)
    if not twilio_client:
        return {"status": "pending", "demo": True, "message": "Demo mode: use 123456 as OTP"}

    try:
        verification = twilio_client.verify.v2.services(TWILIO_VERIFY_SID).verifications.create(
            to=phone, channel="sms"
        )
        return {"status": verification.status}
    except Exception as e:
        # Fallback to demo mode if Twilio fails (e.g. trial account restriction)
        return {"status": "pending", "demo": True, "message": "Demo mode: use 123456 as OTP", "twilio_error": str(e)}

@app.post("/api/auth/verify-otp")
async def verify_otp(request: Request, body: VerifyOTPRequest):
    phone = body.phone.strip()
    if not phone.startswith("+"):
        phone = "+91" + phone

    is_valid = False

    # Demo OTP bypass (code 123456 always works for testing)
    if body.code == "123456":
        is_valid = True
    elif not twilio_client:
        is_valid = False
    else:
        try:
            check = twilio_client.verify.v2.services(TWILIO_VERIFY_SID).verification_checks.create(
                to=phone, code=body.code
            )
            is_valid = check.status == "approved"
        except Exception as e:
            # If Twilio fails, only demo code works
            is_valid = False

    if not is_valid:
        raise HTTPException(status_code=400, detail="Invalid OTP code")

    # Find or create user
    user = await db.users.find_one({"phone": phone})
    is_new = False
    if not user:
        is_new = True
        role = "admin" if phone == ADMIN_PHONE else "user"
        user_doc = {
            "phone": phone,
            "name": "",
            "email": "",
            "city": "",
            "role": role,
            "avatar_url": "",
            "verified": True,
            "banned": False,
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        }
        result = await db.users.insert_one(user_doc)
        user = await db.users.find_one({"_id": result.inserted_id})

    user_data = serialize_doc(user)
    token = create_access_token(user_data["id"], phone, user_data.get("role", "user"))
    trust = await calculate_trust_score(user_data["id"])
    user_data["trust_score"] = trust

    response = JSONResponse(content={"user": user_data, "token": token, "is_new": is_new})
    response.set_cookie(key="access_token", value=token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    return response

@app.get("/api/auth/me")
async def get_me(request: Request):
    user = await get_current_user(request)
    trust = await calculate_trust_score(user["id"])
    user["trust_score"] = trust
    return {"user": user}

@app.post("/api/auth/logout")
async def logout():
    response = JSONResponse(content={"message": "Logged out"})
    response.delete_cookie("access_token", path="/")
    return response

# ═══════════════════════════════════════════
# USER / PROFILE ROUTES
# ═══════════════════════════════════════════

@app.put("/api/users/profile")
async def update_profile(request: Request, body: UpdateProfileRequest):
    user = await get_current_user(request)
    update_data = {k: v for k, v in body.dict().items() if v is not None}
    if update_data:
        update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
        await db.users.update_one({"_id": ObjectId(user["id"])}, {"$set": update_data})
    updated = await db.users.find_one({"_id": ObjectId(user["id"])})
    return {"user": serialize_doc(updated)}

@app.get("/api/users/{user_id}/trust")
async def get_user_trust(user_id: str):
    trust = await calculate_trust_score(user_id)
    return trust

@app.get("/api/users/{user_id}")
async def get_user_public(user_id: str):
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    data = serialize_doc(user)
    data.pop("email", None)
    trust = await calculate_trust_score(user_id)
    data["trust_score"] = trust
    return data

# ═══════════════════════════════════════════
# FILE UPLOAD (Supabase Storage)
# ═══════════════════════════════════════════

@app.post("/api/upload/ticket-image")
async def upload_ticket_image(request: Request, file: UploadFile = File(...)):
    await get_current_user(request)

    allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"]
    if file.content_type not in allowed:
        raise HTTPException(status_code=400, detail="Invalid file type. Allowed: JPG, PNG, WebP, PDF")

    if file.size and file.size > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large. Max 10MB")

    content = await file.read()
    ext = file.filename.split(".")[-1] if "." in file.filename else "jpg"
    filename = f"tickets/{uuid.uuid4()}.{ext}"

    if SUPABASE_URL and SUPABASE_ANON_KEY:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{SUPABASE_URL}/storage/v1/object/tickets/{filename}",
                headers={
                    "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
                    "apikey": SUPABASE_ANON_KEY,
                    "Content-Type": file.content_type,
                },
                content=content,
                timeout=30,
            )
            if resp.status_code in [200, 201]:
                public_url = f"{SUPABASE_URL}/storage/v1/object/public/tickets/{filename}"
                return {"url": public_url, "filename": filename}
            else:
                # Fallback: store locally
                pass

    # Fallback: base64 data URL
    import base64
    b64 = base64.b64encode(content).decode()
    data_url = f"data:{file.content_type};base64,{b64}"
    return {"url": data_url, "filename": filename}

# ═══════════════════════════════════════════
# TICKET ROUTES
# ═══════════════════════════════════════════

@app.post("/api/tickets")
async def create_ticket(request: Request, body: CreateTicketRequest):
    user = await get_current_user(request)

    ticket_doc = {
        "seller_id": user["id"],
        "seller_name": user.get("name", ""),
        "seller_phone": user.get("phone", ""),
        "event_name": body.event_name,
        "event_date": body.event_date,
        "venue": body.venue,
        "city": body.city,
        "seat_details": body.seat_details,
        "original_price": body.original_price,
        "selling_price": body.selling_price,
        "selling_type": body.selling_type,
        "description": body.description,
        "category": body.category,
        "images": body.images,
        "status": "active",
        "views": 0,
        "highest_bid": 0 if body.selling_type == "auction" else None,
        "auction_end": (datetime.now(timezone.utc) + timedelta(hours=48)).isoformat() if body.selling_type == "auction" else None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    # Fraud check
    fraud = await check_fraud(ticket_doc, user["id"])
    if fraud["flagged"]:
        ticket_doc["status"] = "flagged"
        ticket_doc["fraud_flags"] = fraud["flags"]
        ticket_doc["fraud_score"] = fraud["risk_score"]
        await db.fraud_logs.insert_one({
            "ticket_data": ticket_doc,
            "user_id": user["id"],
            "flags": fraud["flags"],
            "risk_score": fraud["risk_score"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    result = await db.tickets.insert_one(ticket_doc)
    ticket_doc = serialize_doc(await db.tickets.find_one({"_id": result.inserted_id}))
    ticket_doc["fraud_check"] = fraud
    return ticket_doc

@app.get("/api/tickets")
async def list_tickets(
    city: Optional[str] = None,
    category: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    selling_type: Optional[str] = None,
    search: Optional[str] = None,
    sort: Optional[str] = "newest",
    page: int = 1,
    limit: int = 20,
):
    query = {"status": "active"}

    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if category:
        query["category"] = category
    if min_price is not None:
        query.setdefault("selling_price", {})["$gte"] = min_price
    if max_price is not None:
        query.setdefault("selling_price", {})["$lte"] = max_price
    if selling_type:
        query["selling_type"] = selling_type
    if search:
        query["$or"] = [
            {"event_name": {"$regex": search, "$options": "i"}},
            {"venue": {"$regex": search, "$options": "i"}},
            {"description": {"$regex": search, "$options": "i"}},
        ]

    sort_map = {
        "newest": [("created_at", -1)],
        "price_low": [("selling_price", 1)],
        "price_high": [("selling_price", -1)],
        "popular": [("views", -1)],
    }
    sort_order = sort_map.get(sort, [("created_at", -1)])

    skip = (page - 1) * limit
    total = await db.tickets.count_documents(query)
    tickets = await db.tickets.find(query).sort(sort_order).skip(skip).limit(limit).to_list(limit)

    return {
        "tickets": serialize_docs(tickets),
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit,
    }

@app.get("/api/tickets/trending")
async def trending_tickets():
    tickets = await db.tickets.find({"status": "active"}).sort([("views", -1), ("created_at", -1)]).limit(10).to_list(10)
    return {"tickets": serialize_docs(tickets)}

@app.get("/api/tickets/my-listings")
async def my_listings(request: Request):
    user = await get_current_user(request)
    tickets = await db.tickets.find({"seller_id": user["id"]}).sort([("created_at", -1)]).to_list(100)
    return {"tickets": serialize_docs(tickets)}

@app.get("/api/tickets/{ticket_id}")
async def get_ticket(ticket_id: str):
    ticket = await db.tickets.find_one({"_id": ObjectId(ticket_id)})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    # Increment views
    await db.tickets.update_one({"_id": ObjectId(ticket_id)}, {"$inc": {"views": 1}})
    data = serialize_doc(ticket)
    # Get seller trust
    if data.get("seller_id"):
        trust = await calculate_trust_score(data["seller_id"])
        data["seller_trust"] = trust
        if data["seller_id"] == "system":
            data["seller_name"] = "TicketxChange"
        else:
            try:
                seller = await db.users.find_one({"_id": ObjectId(data["seller_id"])})
                if seller:
                    data["seller_name"] = seller.get("name", "Seller")
            except:
                data["seller_name"] = "Seller"
    # Get bids if auction
    if data.get("selling_type") == "auction":
        bids = await db.bids.find({"ticket_id": ticket_id}).sort([("amount", -1)]).limit(10).to_list(10)
        data["bids"] = serialize_docs(bids)
        data["bid_count"] = await db.bids.count_documents({"ticket_id": ticket_id})
    return data

@app.put("/api/tickets/{ticket_id}")
async def update_ticket(request: Request, ticket_id: str, body: CreateTicketRequest):
    user = await get_current_user(request)
    ticket = await db.tickets.find_one({"_id": ObjectId(ticket_id)})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if str(ticket["seller_id"]) != user["id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    update = body.dict()
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.tickets.update_one({"_id": ObjectId(ticket_id)}, {"$set": update})
    updated = await db.tickets.find_one({"_id": ObjectId(ticket_id)})
    return serialize_doc(updated)

@app.delete("/api/tickets/{ticket_id}")
async def delete_ticket(request: Request, ticket_id: str):
    user = await get_current_user(request)
    ticket = await db.tickets.find_one({"_id": ObjectId(ticket_id)})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if str(ticket["seller_id"]) != user["id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    await db.tickets.update_one({"_id": ObjectId(ticket_id)}, {"$set": {"status": "cancelled"}})
    return {"message": "Ticket cancelled"}

# ═══════════════════════════════════════════
# BIDDING ROUTES
# ═══════════════════════════════════════════

@app.post("/api/bids")
async def place_bid(request: Request, body: PlaceBidRequest):
    user = await get_current_user(request)
    ticket = await db.tickets.find_one({"_id": ObjectId(body.ticket_id)})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.get("selling_type") != "auction":
        raise HTTPException(status_code=400, detail="Not an auction listing")
    if ticket.get("status") != "active":
        raise HTTPException(status_code=400, detail="Auction not active")
    if str(ticket.get("seller_id")) == user["id"]:
        raise HTTPException(status_code=400, detail="Cannot bid on your own ticket")

    min_bid = max(ticket.get("highest_bid", 0), ticket.get("original_price", 0) * 0.5)
    if body.amount <= min_bid:
        raise HTTPException(status_code=400, detail=f"Bid must be higher than ₹{min_bid}")

    bid_doc = {
        "ticket_id": body.ticket_id,
        "bidder_id": user["id"],
        "bidder_name": user.get("name", "Anonymous"),
        "amount": body.amount,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.bids.insert_one(bid_doc)
    await db.tickets.update_one(
        {"_id": ObjectId(body.ticket_id)},
        {"$set": {"highest_bid": body.amount, "highest_bidder_id": user["id"]}}
    )

    # Notify via WebSocket
    await broadcast_to_ticket(body.ticket_id, {
        "type": "new_bid",
        "bid": serialize_doc(bid_doc),
        "highest_bid": body.amount,
    })

    return {"message": "Bid placed", "bid": serialize_doc(bid_doc)}

@app.get("/api/bids/ticket/{ticket_id}")
async def get_ticket_bids(ticket_id: str):
    bids = await db.bids.find({"ticket_id": ticket_id}).sort([("amount", -1)]).to_list(50)
    return {"bids": serialize_docs(bids)}

# ═══════════════════════════════════════════
# CHAT / MESSAGING ROUTES
# ═══════════════════════════════════════════

@app.get("/api/chat/conversations")
async def get_conversations(request: Request):
    user = await get_current_user(request)
    convos = await db.conversations.find({
        "$or": [{"user1_id": user["id"]}, {"user2_id": user["id"]}]
    }).sort([("last_message_at", -1)]).to_list(50)

    result = []
    for c in convos:
        other_id = c["user2_id"] if c["user1_id"] == user["id"] else c["user1_id"]
        other_user = await db.users.find_one({"_id": ObjectId(other_id)})
        ticket = await db.tickets.find_one({"_id": ObjectId(c["ticket_id"])}) if c.get("ticket_id") else None
        item = serialize_doc(c)
        item["other_user"] = serialize_doc(other_user) if other_user else {"name": "Unknown"}
        item["ticket"] = serialize_doc(ticket) if ticket else None
        unread = await db.messages.count_documents({"conversation_id": str(c["_id"]), "sender_id": {"$ne": user["id"]}, "read": False})
        item["unread_count"] = unread
        result.append(item)
    return {"conversations": result}

@app.get("/api/chat/messages/{conversation_id}")
async def get_messages(request: Request, conversation_id: str, page: int = 1, limit: int = 50):
    user = await get_current_user(request)
    convo = await db.conversations.find_one({"_id": ObjectId(conversation_id)})
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if user["id"] not in [convo["user1_id"], convo["user2_id"]]:
        raise HTTPException(status_code=403, detail="Not authorized")

    skip = (page - 1) * limit
    messages = await db.messages.find({"conversation_id": conversation_id}).sort([("created_at", -1)]).skip(skip).limit(limit).to_list(limit)
    messages.reverse()

    # Mark as read
    await db.messages.update_many(
        {"conversation_id": conversation_id, "sender_id": {"$ne": user["id"]}, "read": False},
        {"$set": {"read": True}}
    )
    return {"messages": serialize_docs(messages)}

@app.post("/api/chat/send")
async def send_message(request: Request, body: SendMessageRequest):
    user = await get_current_user(request)

    # Filter contact info
    filtered_content = filter_contact_info(body.content)
    had_contact = contains_contact_info(body.content)

    # Find or create conversation
    convo = await db.conversations.find_one({
        "ticket_id": body.ticket_id,
        "$or": [
            {"user1_id": user["id"], "user2_id": body.receiver_id},
            {"user1_id": body.receiver_id, "user2_id": user["id"]},
        ]
    })
    if not convo:
        convo_doc = {
            "user1_id": user["id"],
            "user2_id": body.receiver_id,
            "ticket_id": body.ticket_id,
            "last_message": filtered_content,
            "last_message_at": datetime.now(timezone.utc).isoformat(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        result = await db.conversations.insert_one(convo_doc)
        convo = await db.conversations.find_one({"_id": result.inserted_id})

    convo_id = str(convo["_id"])

    msg_doc = {
        "conversation_id": convo_id,
        "sender_id": user["id"],
        "sender_name": user.get("name", "User"),
        "content": filtered_content,
        "message_type": body.message_type,
        "offer_amount": body.offer_amount,
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.messages.insert_one(msg_doc)

    # Update conversation
    await db.conversations.update_one(
        {"_id": convo["_id"]},
        {"$set": {"last_message": filtered_content, "last_message_at": datetime.now(timezone.utc).isoformat()}}
    )

    # WebSocket notification
    await notify_user(body.receiver_id, {
        "type": "new_message",
        "message": serialize_doc(msg_doc),
        "conversation_id": convo_id,
    })

    result = {"message": serialize_doc(msg_doc)}
    if had_contact:
        result["warning"] = "Contact information was filtered for security"
    return result

# ═══════════════════════════════════════════
# PAYMENT / ESCROW ROUTES (Simulated)
# ═══════════════════════════════════════════

@app.post("/api/payments/create-order")
async def create_order(request: Request, body: CreateOrderRequest):
    user = await get_current_user(request)
    ticket = await db.tickets.find_one({"_id": ObjectId(body.ticket_id)})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.get("status") != "active":
        raise HTTPException(status_code=400, detail="Ticket not available")

    amount = ticket.get("selling_price", 0)
    if ticket.get("selling_type") == "auction":
        amount = ticket.get("highest_bid", amount)

    platform_fee = round(amount * 0.05, 2)
    total = round(amount + platform_fee, 2)

    order_doc = {
        "order_id": f"order_{uuid.uuid4().hex[:16]}",
        "ticket_id": body.ticket_id,
        "buyer_id": user["id"],
        "seller_id": str(ticket.get("seller_id", "")),
        "amount": amount,
        "platform_fee": platform_fee,
        "total": total,
        "currency": "INR",
        "status": "created",
        "payment_id": None,
        "signature": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.orders.insert_one(order_doc)
    return serialize_doc(order_doc)

@app.post("/api/payments/verify")
async def verify_payment(request: Request, body: VerifyPaymentRequest):
    user = await get_current_user(request)
    order = await db.orders.find_one({"order_id": body.order_id})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Simulated verification
    await db.orders.update_one(
        {"order_id": body.order_id},
        {"$set": {
            "status": "held",
            "payment_id": body.payment_id,
            "signature": body.signature,
            "paid_at": datetime.now(timezone.utc).isoformat(),
        }}
    )

    # Update ticket status
    await db.tickets.update_one(
        {"_id": ObjectId(order["ticket_id"])},
        {"$set": {"status": "sold", "buyer_id": user["id"]}}
    )

    # Create transaction
    tx_doc = {
        "order_id": body.order_id,
        "ticket_id": order["ticket_id"],
        "buyer_id": user["id"],
        "seller_id": order.get("seller_id", ""),
        "amount": order["amount"],
        "platform_fee": order.get("platform_fee", 0),
        "status": "held",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.transactions.insert_one(tx_doc)

    return {"message": "Payment verified and held in escrow", "status": "held"}

@app.get("/api/payments/history")
async def payment_history(request: Request):
    user = await get_current_user(request)
    orders = await db.orders.find({
        "$or": [{"buyer_id": user["id"]}, {"seller_id": user["id"]}]
    }).sort([("created_at", -1)]).to_list(50)

    result = []
    for o in orders:
        item = serialize_doc(o)
        ticket = await db.tickets.find_one({"_id": ObjectId(o["ticket_id"])}) if o.get("ticket_id") else None
        item["ticket"] = serialize_doc(ticket) if ticket else None
        result.append(item)
    return {"orders": result}

@app.post("/api/payments/release/{order_id}")
async def release_payment(request: Request, order_id: str):
    admin = await require_admin(request)
    order = await db.orders.find_one({"order_id": order_id})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") != "held":
        raise HTTPException(status_code=400, detail="Payment not in escrow")

    await db.orders.update_one({"order_id": order_id}, {"$set": {"status": "released", "released_at": datetime.now(timezone.utc).isoformat()}})
    await db.transactions.update_one({"order_id": order_id}, {"$set": {"status": "completed"}})
    return {"message": "Payment released to seller"}

# ═══════════════════════════════════════════
# ADMIN ROUTES
# ═══════════════════════════════════════════

@app.get("/api/admin/stats")
async def admin_stats(request: Request):
    await require_admin(request)
    total_users = await db.users.count_documents({})
    total_tickets = await db.tickets.count_documents({})
    active_tickets = await db.tickets.count_documents({"status": "active"})
    flagged_tickets = await db.tickets.count_documents({"status": "flagged"})
    total_transactions = await db.transactions.count_documents({})
    held_amount = 0
    held_orders = await db.orders.find({"status": "held"}).to_list(1000)
    for o in held_orders:
        held_amount += o.get("total", 0)

    return {
        "total_users": total_users,
        "total_tickets": total_tickets,
        "active_tickets": active_tickets,
        "flagged_tickets": flagged_tickets,
        "total_transactions": total_transactions,
        "held_in_escrow": held_amount,
    }

@app.get("/api/admin/flagged")
async def admin_flagged(request: Request):
    await require_admin(request)
    tickets = await db.tickets.find({"status": "flagged"}).sort([("created_at", -1)]).to_list(50)
    return {"tickets": serialize_docs(tickets)}

@app.post("/api/admin/approve/{ticket_id}")
async def admin_approve(request: Request, ticket_id: str):
    await require_admin(request)
    await db.tickets.update_one({"_id": ObjectId(ticket_id)}, {"$set": {"status": "active"}})
    return {"message": "Ticket approved"}

@app.post("/api/admin/reject/{ticket_id}")
async def admin_reject(request: Request, ticket_id: str):
    await require_admin(request)
    await db.tickets.update_one({"_id": ObjectId(ticket_id)}, {"$set": {"status": "rejected"}})
    return {"message": "Ticket rejected"}

@app.post("/api/admin/ban/{user_id}")
async def admin_ban(request: Request, user_id: str):
    await require_admin(request)
    await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"banned": True}})
    return {"message": "User banned"}

@app.post("/api/admin/unban/{user_id}")
async def admin_unban(request: Request, user_id: str):
    await require_admin(request)
    await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"banned": False}})
    return {"message": "User unbanned"}

@app.get("/api/admin/transactions")
async def admin_transactions(request: Request):
    await require_admin(request)
    txs = await db.transactions.find({}).sort([("created_at", -1)]).to_list(100)
    return {"transactions": serialize_docs(txs)}

@app.get("/api/admin/users")
async def admin_users(request: Request):
    await require_admin(request)
    users = await db.users.find({}).sort([("created_at", -1)]).to_list(200)
    result = []
    for u in users:
        data = serialize_doc(u)
        data.pop("password_hash", None)
        result.append(data)
    return {"users": result}

# ═══════════════════════════════════════════
# RATINGS
# ═══════════════════════════════════════════

@app.post("/api/ratings")
async def rate_user(request: Request, rated_user_id: str = Form(...), rating: int = Form(...), comment: str = Form("")):
    user = await get_current_user(request)
    if user["id"] == rated_user_id:
        raise HTTPException(status_code=400, detail="Cannot rate yourself")
    if rating < 1 or rating > 5:
        raise HTTPException(status_code=400, detail="Rating must be 1-5")

    await db.ratings.update_one(
        {"rater_id": user["id"], "rated_user_id": rated_user_id},
        {"$set": {
            "rater_id": user["id"],
            "rated_user_id": rated_user_id,
            "rating": rating,
            "comment": comment,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }},
        upsert=True
    )
    return {"message": "Rating submitted"}

# ═══════════════════════════════════════════
# WEBSOCKET CHAT
# ═══════════════════════════════════════════

active_connections: dict = {}  # user_id -> WebSocket
ticket_subscribers: dict = {}  # ticket_id -> set of user_ids

@app.websocket("/api/ws/chat/{user_id}")
async def websocket_chat(websocket: WebSocket, user_id: str):
    await websocket.accept()
    active_connections[user_id] = websocket
    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "subscribe_ticket":
                tid = data.get("ticket_id")
                if tid:
                    ticket_subscribers.setdefault(tid, set()).add(user_id)
            elif data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        active_connections.pop(user_id, None)
        for tid, subs in ticket_subscribers.items():
            subs.discard(user_id)

async def notify_user(user_id: str, data: dict):
    ws = active_connections.get(user_id)
    if ws:
        try:
            await ws.send_json(data)
        except Exception:
            active_connections.pop(user_id, None)

async def broadcast_to_ticket(ticket_id: str, data: dict):
    subs = ticket_subscribers.get(ticket_id, set())
    for uid in list(subs):
        await notify_user(uid, data)

# ═══════════════════════════════════════════
# SEED DATA & STARTUP
# ═══════════════════════════════════════════

@app.on_event("startup")
async def startup():
    # Create indexes
    await db.users.create_index("phone", unique=True)
    await db.tickets.create_index([("status", 1), ("created_at", -1)])
    await db.tickets.create_index([("city", 1)])
    await db.tickets.create_index([("category", 1)])
    await db.tickets.create_index([("event_name", "text"), ("venue", "text"), ("description", "text")])
    await db.bids.create_index([("ticket_id", 1), ("amount", -1)])
    await db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await db.conversations.create_index([("user1_id", 1), ("user2_id", 1), ("ticket_id", 1)])
    await db.orders.create_index("order_id", unique=True)

    # Seed demo tickets if empty
    count = await db.tickets.count_documents({})
    if count == 0:
        demo_tickets = [
            {
                "seller_id": "system",
                "seller_name": "TicketxChange",
                "event_name": "Arijit Singh Live",
                "event_date": "2026-02-15T19:00:00",
                "venue": "Jawaharlal Nehru Stadium",
                "city": "Delhi",
                "seat_details": "Block A, Row 12, Seat 5",
                "original_price": 5000,
                "selling_price": 4500,
                "selling_type": "fixed",
                "description": "Arijit Singh's biggest concert of the year. Premium seats with amazing view.",
                "category": "concert",
                "images": ["https://images.unsplash.com/photo-1732365903844-38fe8e2654d7?w=800"],
                "status": "active",
                "views": 234,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "seller_id": "system",
                "seller_name": "TicketxChange",
                "event_name": "IPL 2026 Final",
                "event_date": "2026-03-28T20:00:00",
                "venue": "Wankhede Stadium",
                "city": "Mumbai",
                "seat_details": "East Stand, Row 8",
                "original_price": 8000,
                "selling_price": 12000,
                "selling_type": "auction",
                "description": "The biggest cricket final of the year! Don't miss this epic showdown.",
                "category": "sports",
                "images": ["https://images.unsplash.com/photo-1559060680-36abfac01944?w=800"],
                "status": "active",
                "views": 567,
                "highest_bid": 10000,
                "auction_end": (datetime.now(timezone.utc) + timedelta(hours=48)).isoformat(),
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "seller_id": "system",
                "seller_name": "TicketxChange",
                "event_name": "Sunburn Festival",
                "event_date": "2026-04-10T16:00:00",
                "venue": "Vagator Beach",
                "city": "Goa",
                "seat_details": "VIP Lounge Pass",
                "original_price": 6000,
                "selling_price": 5500,
                "selling_type": "fixed",
                "description": "Asia's biggest electronic dance music festival. VIP access included.",
                "category": "festival",
                "images": ["https://images.unsplash.com/photo-1676969609758-b3bdfe8e0b53?w=800"],
                "status": "active",
                "views": 189,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "seller_id": "system",
                "seller_name": "TicketxChange",
                "event_name": "NH7 Weekender",
                "event_date": "2026-03-05T14:00:00",
                "venue": "Mahalaxmi Lawns",
                "city": "Pune",
                "seat_details": "General Admission",
                "original_price": 3500,
                "selling_price": 3000,
                "selling_type": "fixed",
                "description": "India's happiest music festival featuring top indie artists.",
                "category": "festival",
                "images": ["https://images.unsplash.com/photo-1689783101582-98feb9393a57?w=800"],
                "status": "active",
                "views": 145,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "seller_id": "system",
                "seller_name": "TicketxChange",
                "event_name": "Coldplay World Tour",
                "event_date": "2026-05-20T18:30:00",
                "venue": "DY Patil Stadium",
                "city": "Mumbai",
                "seat_details": "Gold Circle, Standing",
                "original_price": 12000,
                "selling_price": 15000,
                "selling_type": "auction",
                "description": "Coldplay returns to India! Once in a lifetime experience.",
                "category": "concert",
                "images": ["https://images.unsplash.com/photo-1732365903844-38fe8e2654d7?w=800"],
                "status": "active",
                "views": 892,
                "highest_bid": 14000,
                "auction_end": (datetime.now(timezone.utc) + timedelta(hours=72)).isoformat(),
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "seller_id": "system",
                "seller_name": "TicketxChange",
                "event_name": "Zakir Khan Stand-up",
                "event_date": "2026-02-28T20:00:00",
                "venue": "Siri Fort Auditorium",
                "city": "Delhi",
                "seat_details": "Row 5, Seat 12",
                "original_price": 1500,
                "selling_price": 1200,
                "selling_type": "fixed",
                "description": "Zakir Khan's latest stand-up special. Prepare to laugh non-stop!",
                "category": "comedy",
                "images": ["https://images.unsplash.com/photo-1559060680-36abfac01944?w=800"],
                "status": "active",
                "views": 98,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        ]
        await db.tickets.insert_many(demo_tickets)

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "TicketxChange API"}

# ─── Seed data endpoint for categories ───
@app.get("/api/categories")
async def get_categories():
    return {
        "categories": [
            {"id": "concert", "name": "Concerts", "icon": "Music"},
            {"id": "sports", "name": "Sports", "icon": "Trophy"},
            {"id": "festival", "name": "Festivals", "icon": "Flame"},
            {"id": "comedy", "name": "Comedy", "icon": "Laugh"},
            {"id": "theatre", "name": "Theatre", "icon": "Drama"},
            {"id": "conference", "name": "Conference", "icon": "Presentation"},
            {"id": "other", "name": "Other", "icon": "Ticket"},
        ]
    }

@app.get("/api/cities")
async def get_cities():
    return {
        "cities": ["Mumbai", "Delhi", "Bangalore", "Pune", "Hyderabad", "Chennai", "Kolkata", "Goa", "Jaipur", "Ahmedabad"]
    }
