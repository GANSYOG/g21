from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response
from starlette.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime, timezone, timedelta
from bson import ObjectId
import os
import logging
import sys

# Add backend to path for imports
sys.path.insert(0, str(ROOT_DIR))

from database import db, client
from auth_utils import (
    hash_password, verify_password,
    create_access_token, create_refresh_token,
    get_current_user, require_role, log_audit
)
from routes.finance import router as finance_router
from routes.operations import router as operations_router
from routes.system import router as system_router
from routes.ai import router as ai_router
from routes.community import router as community_router

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = FastAPI(title="Society OS V3 API")

# Store db reference on app state for route access
app.state.db = db

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Auth Router ───
auth_router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str
    password: str

class RegisterRequest(BaseModel):
    name: str
    email: str
    phone: str = ""
    password: str
    role: str = "resident"


@auth_router.post("/register")
async def register(request: Request, response: Response, body: RegisterRequest):
    email = body.email.lower().strip()

    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    # Only admins can create non-resident accounts
    if body.role != "resident":
        try:
            current_user = await get_current_user(request, db)
            require_role("admin")(current_user)
        except Exception:
            raise HTTPException(status_code=403, detail="Only admins can create non-resident accounts")

    user_doc = {
        "name": body.name,
        "email": email,
        "phone": body.phone,
        "password_hash": hash_password(body.password),
        "role": body.role,
        "status": "active",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.users.insert_one(user_doc)
    user_id = str(result.inserted_id)

    access_token = create_access_token(user_id, email, body.role)
    refresh_token = create_refresh_token(user_id)

    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=86400, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")

    await log_audit(db, user_id, email, "user_registered", "user", user_id)

    return {
        "id": user_id,
        "name": body.name,
        "email": email,
        "phone": body.phone,
        "role": body.role,
        "status": "active",
        "access_token": access_token,
        "refresh_token": refresh_token
    }


@auth_router.post("/login")
async def login(request: Request, response: Response, body: LoginRequest):
    email = body.email.lower().strip()

    # Brute force check
    client_ip = request.client.host if request.client else "unknown"
    identifier = f"{client_ip}:{email}"

    attempt = await db.login_attempts.find_one({"identifier": identifier})
    if attempt and attempt.get("count", 0) >= 5:
        lockout_time = attempt.get("locked_until")
        if lockout_time and datetime.now(timezone.utc).isoformat() < lockout_time:
            raise HTTPException(status_code=429, detail="Too many login attempts. Try again in 15 minutes.")
        else:
            await db.login_attempts.delete_one({"identifier": identifier})

    user = await db.users.find_one({"email": email})
    if not user:
        await _increment_login_attempts(identifier)
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not verify_password(body.password, user["password_hash"]):
        await _increment_login_attempts(identifier)
        raise HTTPException(status_code=401, detail="Invalid email or password")

    # Clear failed attempts
    await db.login_attempts.delete_one({"identifier": identifier})

    user_id = str(user["_id"])
    access_token = create_access_token(user_id, email, user["role"])
    refresh_token = create_refresh_token(user_id)

    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=86400, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")

    return {
        "id": user_id,
        "name": user["name"],
        "email": user["email"],
        "phone": user.get("phone", ""),
        "role": user["role"],
        "status": user.get("status", "active"),
        "access_token": access_token,
        "refresh_token": refresh_token
    }


async def _increment_login_attempts(identifier: str):
    attempt = await db.login_attempts.find_one({"identifier": identifier})
    if attempt:
        new_count = attempt.get("count", 0) + 1
        update = {"$set": {"count": new_count}}
        if new_count >= 5:
            update["$set"]["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": identifier}, update)
    else:
        await db.login_attempts.insert_one({"identifier": identifier, "count": 1})


@auth_router.get("/me")
async def get_me(request: Request):
    user = await get_current_user(request, db)

    # Get flat info if resident
    flat_info = None
    member = await db.flat_members.find_one({"user_id": user["id"]})
    if member:
        flat = await db.flats.find_one({"_id": ObjectId(member["flat_id"])})
        if flat:
            flat_info = {"flat_id": str(flat["_id"]), "flat_number": flat["flat_number"]}

    return {
        **user,
        "flat_info": flat_info
    }


@auth_router.post("/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"message": "Logged out"}


@auth_router.post("/refresh")
async def refresh_token(request: Request, response: Response):
    import jwt as pyjwt
    token = request.cookies.get("refresh_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="No refresh token")

    try:
        payload = pyjwt.decode(token, os.environ["JWT_SECRET"], algorithms=["HS256"])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")

        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")

        user_id = str(user["_id"])
        access_token = create_access_token(user_id, user["email"], user["role"])

        response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=86400, path="/")

        return {"access_token": access_token}
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")


# ─── Include all routers ───
app.include_router(auth_router)
app.include_router(finance_router)
app.include_router(operations_router)
app.include_router(system_router)
app.include_router(ai_router)
app.include_router(community_router)


# ─── Health check ───
@app.get("/api")
async def root():
    return {"message": "Society OS V3 API", "status": "running"}


# ─── Startup: Seed data + indexes ───
@app.on_event("startup")
async def startup():
    logger.info("Starting Society OS V3...")

    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.login_attempts.create_index("identifier")
    await db.flats.create_index("flat_number")
    await db.bills.create_index([("flat_id", 1), ("status", 1)])
    await db.visitors.create_index([("flat_id", 1), ("status", 1)])
    await db.complaints.create_index([("status", 1)])
    await db.notifications.create_index([("user_id", 1), ("read", 1)])
    await db.audit_logs.create_index([("timestamp", -1)])

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@societyos.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")

    existing_admin = await db.users.find_one({"email": admin_email})
    if not existing_admin:
        await db.users.insert_one({
            "name": "Admin",
            "email": admin_email,
            "phone": "9999999999",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        logger.info(f"Admin seeded: {admin_email}")
    elif not verify_password(admin_password, existing_admin["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}}
        )
        logger.info("Admin password updated")

    # Seed society
    society = await db.societies.find_one()
    if not society:
        society_result = await db.societies.insert_one({
            "name": "Green Valley Residency",
            "address": "123 Green Valley Road, Bangalore",
            "total_flats": 10,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        society_id = str(society_result.inserted_id)
        logger.info("Society seeded: Green Valley Residency")

        # Seed flats
        flat_ids = {}
        for i in range(1, 11):
            flat_number = f"A-{100 + i}"
            result = await db.flats.insert_one({
                "society_id": society_id,
                "flat_number": flat_number,
                "floor": (i - 1) // 2 + 1,
                "type": "2BHK" if i <= 6 else "3BHK",
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            flat_ids[flat_number] = str(result.inserted_id)
        logger.info("10 flats seeded")

        # Seed committee member
        committee_result = await db.users.insert_one({
            "name": "Rajesh Kumar",
            "email": "committee@greenvalley.com",
            "phone": "9888888888",
            "password_hash": hash_password("committee123"),
            "role": "committee",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        committee_id = str(committee_result.inserted_id)

        # Seed residents
        resident1_result = await db.users.insert_one({
            "name": "John Doe",
            "email": "john@greenvalley.com",
            "phone": "9777777777",
            "password_hash": hash_password("resident123"),
            "role": "resident",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        resident1_id = str(resident1_result.inserted_id)

        resident2_result = await db.users.insert_one({
            "name": "Priya Sharma",
            "email": "priya@greenvalley.com",
            "phone": "9666666666",
            "password_hash": hash_password("resident123"),
            "role": "resident",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        resident2_id = str(resident2_result.inserted_id)

        # Seed guard
        guard_result = await db.users.insert_one({
            "name": "Ramesh Security",
            "email": "guard@greenvalley.com",
            "phone": "9555555555",
            "password_hash": hash_password("guard123"),
            "role": "guard",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        guard_id = str(guard_result.inserted_id)

        # Map residents to flats
        await db.flat_members.insert_one({"flat_id": flat_ids["A-101"], "user_id": resident1_id, "member_type": "owner"})
        await db.flat_members.insert_one({"flat_id": flat_ids["A-102"], "user_id": resident2_id, "member_type": "owner"})
        await db.flat_members.insert_one({"flat_id": flat_ids["A-103"], "user_id": committee_id, "member_type": "owner"})

        # Seed maintenance fund
        await db.funds.insert_one({
            "fund_type": "maintenance",
            "balance": 250000,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })
        await db.funds.insert_one({
            "fund_type": "sinking",
            "balance": 500000,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })

        # Seed sample bills
        for flat_num, fid in [("A-101", flat_ids["A-101"]), ("A-102", flat_ids["A-102"])]:
            # Current month bill - pending
            await db.bills.insert_one({
                "flat_id": fid,
                "flat_number": flat_num,
                "bill_type": "maintenance",
                "amount": 5000,
                "paid_amount": 0,
                "due_date": (datetime.now(timezone.utc) + timedelta(days=15)).strftime("%Y-%m-%d"),
                "description": f"Monthly maintenance for {flat_num}",
                "status": "pending",
                "created_by": "system",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat()
            })
            # Last month bill - overdue
            await db.bills.insert_one({
                "flat_id": fid,
                "flat_number": flat_num,
                "bill_type": "maintenance",
                "amount": 5000,
                "paid_amount": 0,
                "due_date": (datetime.now(timezone.utc) - timedelta(days=20)).strftime("%Y-%m-%d"),
                "description": f"Monthly maintenance for {flat_num} (last month)",
                "status": "overdue",
                "created_by": "system",
                "created_at": (datetime.now(timezone.utc) - timedelta(days=30)).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat()
            })

        # Seed sample ledger entries
        await db.ledger.insert_one({
            "type": "credit",
            "amount": 50000,
            "source": "initial_balance",
            "reference_id": None,
            "description": "Initial fund deposit",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

        # Seed sample expenses
        await db.expenses.insert_one({
            "category": "maintenance",
            "amount": 15000,
            "vendor": "CleanPro Services",
            "description": "Monthly cleaning contract",
            "status": "approved",
            "created_by": committee_id,
            "created_by_name": "Rajesh Kumar",
            "approved_by": "system",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })
        await db.expenses.insert_one({
            "category": "repairs",
            "amount": 8500,
            "vendor": "ElectriFix",
            "description": "Elevator repair work",
            "status": "pending",
            "created_by": committee_id,
            "created_by_name": "Rajesh Kumar",
            "approved_by": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })

        # Seed sample complaint
        await db.complaints.insert_one({
            "flat_id": flat_ids["A-101"],
            "flat_number": "A-101",
            "category": "plumbing",
            "title": "Water leakage in bathroom",
            "description": "There is continuous water leakage from the ceiling in the master bathroom",
            "priority": "high",
            "status": "created",
            "assigned_to": None,
            "assigned_to_name": None,
            "sla_deadline": None,
            "created_by": resident1_id,
            "created_by_name": "John Doe",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })

        # Seed sample visitor
        await db.visitors.insert_one({
            "flat_id": flat_ids["A-101"],
            "flat_number": "A-101",
            "name": "Amazon Delivery",
            "phone": "9444444444",
            "visitor_type": "delivery",
            "purpose": "Package delivery",
            "expected_time": datetime.now(timezone.utc).isoformat(),
            "status": "expected",
            "entry_time": None,
            "exit_time": None,
            "created_by": resident1_id,
            "created_by_name": "John Doe",
            "approved_by": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })

        # Seed automation rules
        await db.automation_rules.insert_many([
            {
                "trigger": "payment.overdue",
                "condition_field": "days_overdue",
                "condition_operator": ">",
                "condition_value": 15,
                "actions": ["add_penalty", "notify_user"],
                "enabled": True,
                "description": "Add 10% penalty and notify user for bills overdue > 15 days",
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "trigger": "complaint.stale",
                "condition_field": "days_without_update",
                "condition_operator": ">",
                "condition_value": 3,
                "actions": ["escalate_priority", "notify_admin"],
                "enabled": True,
                "description": "Escalate complaints with no updates for 3+ days",
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "trigger": "event.created",
                "condition_field": "guests",
                "condition_operator": ">",
                "condition_value": 20,
                "actions": ["require_approval", "notify_neighbors"],
                "enabled": True,
                "description": "Require approval for events with 20+ guests",
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "trigger": "expense.approved",
                "condition_field": "amount",
                "condition_operator": ">",
                "condition_value": 0,
                "actions": ["update_fund", "create_ledger_entry"],
                "enabled": True,
                "description": "Update fund balance when expense is approved",
                "created_at": datetime.now(timezone.utc).isoformat()
            }
        ])

        logger.info("All seed data created successfully")

    # Seed community data (parking, staff, vendors, assets, facilities) if empty
    if await db.parking.count_documents({}) == 0:
        parking_spots = []
        for i in range(1, 21):
            parking_spots.append({
                "spot_number": f"P-{i:03d}",
                "spot_type": "car" if i <= 14 else ("bike" if i <= 18 else "ev"),
                "flat_id": "", "flat_number": "",
                "vehicle_number": "",
                "status": "available",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            })
        # Assign some spots
        flats = await db.flats.find().limit(4).to_list(4)
        for i, flat in enumerate(flats):
            parking_spots[i]["flat_id"] = str(flat["_id"])
            parking_spots[i]["flat_number"] = flat["flat_number"]
            parking_spots[i]["vehicle_number"] = f"KA-01-AB-{1000+i}"
            parking_spots[i]["status"] = "occupied"
        await db.parking.insert_many(parking_spots)

        # Seed staff
        await db.staff.insert_many([
            {"name": "Ramu Singh", "phone": "9111111111", "role": "watchman", "shift": "day", "salary": 15000, "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Shyam Yadav", "phone": "9222222222", "role": "watchman", "shift": "night", "salary": 15000, "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Lata Devi", "phone": "9333333333", "role": "cleaner", "shift": "day", "salary": 12000, "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Mohan Das", "phone": "9444444444", "role": "gardener", "shift": "day", "salary": 10000, "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
        ])

        # Seed vendors
        await db.vendors.insert_many([
            {"name": "SecureGuard Services", "service_type": "security", "contact_person": "Vikram Patel", "phone": "9876543210", "email": "info@secureguard.in", "contract_amount": 50000, "contract_start": "2026-01-01", "contract_end": "2026-12-31", "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "CleanPro Services", "service_type": "cleaning", "contact_person": "Anita Sharma", "phone": "9876543211", "email": "clean@cleanpro.in", "contract_amount": 35000, "contract_start": "2026-01-01", "contract_end": "2026-12-31", "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "LiftTech Elevators", "service_type": "elevator", "contact_person": "Rajesh M", "phone": "9876543212", "email": "support@lifttech.in", "contract_amount": 25000, "contract_start": "2026-01-01", "contract_end": "2026-12-31", "status": "active", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
        ])

        # Seed assets
        await db.assets.insert_many([
            {"name": "Diesel Generator 125KVA", "category": "generator", "location": "Basement", "purchase_date": "2023-06-15", "purchase_cost": 850000, "status": "active", "warranty_end": "2028-06-15", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Water Pump Motor", "category": "pump", "location": "Terrace", "purchase_date": "2024-01-10", "purchase_cost": 45000, "status": "active", "warranty_end": "2027-01-10", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "CCTV System (16 Cameras)", "category": "cctv", "location": "All floors", "purchase_date": "2024-03-20", "purchase_cost": 120000, "status": "active", "warranty_end": "2027-03-20", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Fire Extinguishers (20 units)", "category": "fire_safety", "location": "All floors", "purchase_date": "2025-01-01", "purchase_cost": 30000, "status": "active", "warranty_end": "2030-01-01", "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()},
        ])

        # Seed facilities
        await db.facilities.insert_many([
            {"name": "Community Gym", "facility_type": "gym", "capacity": 15, "booking_fee": 0, "available": True, "timings": "6 AM - 10 PM", "created_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Party Hall", "facility_type": "party_hall", "capacity": 100, "booking_fee": 5000, "available": True, "timings": "10 AM - 10 PM", "created_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Children's Play Area", "facility_type": "garden", "capacity": 30, "booking_fee": 0, "available": True, "timings": "6 AM - 8 PM", "created_at": datetime.now(timezone.utc).isoformat()},
            {"name": "Badminton Court", "facility_type": "court", "capacity": 4, "booking_fee": 200, "available": True, "timings": "6 AM - 9 PM", "created_at": datetime.now(timezone.utc).isoformat()},
        ])

        # Seed documents
        await db.documents.insert_many([
            {"title": "Society Bylaws 2026", "doc_type": "rule", "content": "All residents must follow the community guidelines...", "category": "governance", "created_by": "system", "created_by_name": "Admin", "created_at": datetime.now(timezone.utc).isoformat()},
            {"title": "Annual General Meeting Minutes", "doc_type": "minutes", "content": "AGM held on Jan 15, 2026. Key decisions...", "category": "meetings", "created_by": "system", "created_by_name": "Admin", "created_at": datetime.now(timezone.utc).isoformat()},
        ])

        # Seed building
        society = await db.societies.find_one()
        if society:
            await db.buildings.insert_one({
                "society_id": str(society["_id"]),
                "name": "Tower A",
                "floors": 5,
                "flats_per_floor": 2,
                "total_flats": 10,
                "created_at": datetime.now(timezone.utc).isoformat(),
            })

        logger.info("Community seed data created")

    # Write test credentials
    os.makedirs("/app/memory", exist_ok=True)
    with open("/app/memory/test_credentials.md", "w") as f:
        f.write("# Society OS V3 - Test Credentials\n\n")
        f.write("## Admin\n")
        f.write(f"- Email: {os.environ.get('ADMIN_EMAIL', 'admin@societyos.com')}\n")
        f.write(f"- Password: {os.environ.get('ADMIN_PASSWORD', 'admin123')}\n")
        f.write("- Role: admin\n\n")
        f.write("## Committee Member\n")
        f.write("- Email: committee@greenvalley.com\n")
        f.write("- Password: committee123\n")
        f.write("- Role: committee\n\n")
        f.write("## Resident 1\n")
        f.write("- Email: john@greenvalley.com\n")
        f.write("- Password: resident123\n")
        f.write("- Role: resident\n")
        f.write("- Flat: A-101\n\n")
        f.write("## Resident 2\n")
        f.write("- Email: priya@greenvalley.com\n")
        f.write("- Password: resident123\n")
        f.write("- Role: resident\n")
        f.write("- Flat: A-102\n\n")
        f.write("## Guard\n")
        f.write("- Email: guard@greenvalley.com\n")
        f.write("- Password: guard123\n")
        f.write("- Role: guard\n\n")
        f.write("## Auth Endpoints\n")
        f.write("- POST /api/auth/login\n")
        f.write("- POST /api/auth/register\n")
        f.write("- GET /api/auth/me\n")
        f.write("- POST /api/auth/logout\n")
        f.write("- POST /api/auth/refresh\n")

    logger.info("Society OS V3 startup complete!")


@app.on_event("shutdown")
async def shutdown():
    client.close()
