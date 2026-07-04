from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timezone
from bson import ObjectId
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/community", tags=["community"])


def serialize_doc(doc):
    if doc is None:
        return None
    doc["id"] = str(doc["_id"])
    del doc["_id"]
    for key, val in doc.items():
        if isinstance(val, ObjectId):
            doc[key] = str(val)
        if isinstance(val, datetime):
            doc[key] = val.isoformat()
    return doc


# ─── Models ───
class BuildingCreate(BaseModel):
    name: str
    floors: int = 1
    flats_per_floor: int = 4

class ParkingSpotCreate(BaseModel):
    spot_number: str
    spot_type: str = "car"  # car, bike, ev
    flat_id: str = ""
    flat_number: str = ""
    vehicle_number: str = ""

class StaffCreate(BaseModel):
    name: str
    phone: str = ""
    role: str = "watchman"  # watchman, cleaner, plumber, electrician, gardener, other
    shift: str = "day"  # day, night, full
    salary: float = 0

class VendorCreate(BaseModel):
    name: str
    service_type: str  # security, cleaning, maintenance, plumbing, electrical, elevator, pest_control, other
    contact_person: str = ""
    phone: str = ""
    email: str = ""
    contract_amount: float = 0
    contract_start: str = ""
    contract_end: str = ""

class AssetCreate(BaseModel):
    name: str
    category: str  # generator, pump, elevator, gym_equipment, cctv, fire_safety, furniture, other
    location: str = ""
    purchase_date: str = ""
    purchase_cost: float = 0
    status: str = "active"  # active, maintenance, retired
    warranty_end: str = ""

class FacilityCreate(BaseModel):
    name: str
    facility_type: str  # gym, pool, clubhouse, party_hall, court, garden, other
    capacity: int = 0
    booking_fee: float = 0
    available: bool = True
    timings: str = ""

class BookingCreate(BaseModel):
    facility_id: str
    date: str
    start_time: str
    end_time: str
    purpose: str = ""

class DocumentCreate(BaseModel):
    title: str
    doc_type: str  # notice, minutes, rule, circular, agreement, other
    content: str = ""
    category: str = "general"


# ═══════════════════════════════════════
# BUILDINGS
# ═══════════════════════════════════════
@router.get("/buildings")
async def get_buildings(request: Request):
    db = request.app.state.db
    buildings = await db.buildings.find().sort("name", 1).to_list(100)
    return [serialize_doc(b) for b in buildings]


@router.post("/buildings")
async def create_building(request: Request, body: BuildingCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin")(user)

    society = await db.societies.find_one()
    building_doc = {
        "society_id": str(society["_id"]) if society else "",
        "name": body.name,
        "floors": body.floors,
        "flats_per_floor": body.flats_per_floor,
        "total_flats": body.floors * body.flats_per_floor,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.buildings.insert_one(building_doc)
    building_doc["id"] = str(result.inserted_id)
    building_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "building_created", "building", building_doc["id"])
    return building_doc


# ═══════════════════════════════════════
# PARKING
# ═══════════════════════════════════════
@router.get("/parking")
async def get_parking(request: Request):
    db = request.app.state.db
    spots = await db.parking.find().sort("spot_number", 1).to_list(500)
    return [serialize_doc(s) for s in spots]


@router.post("/parking")
async def create_parking_spot(request: Request, body: ParkingSpotCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    spot_doc = {
        "spot_number": body.spot_number,
        "spot_type": body.spot_type,
        "flat_id": body.flat_id,
        "flat_number": body.flat_number,
        "vehicle_number": body.vehicle_number,
        "status": "occupied" if body.flat_id else "available",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.parking.insert_one(spot_doc)
    spot_doc["id"] = str(result.inserted_id)
    spot_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "parking_created", "parking", spot_doc["id"])
    return spot_doc


@router.put("/parking/{spot_id}/assign")
async def assign_parking(request: Request, spot_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    body = await request.json()
    await db.parking.update_one(
        {"_id": ObjectId(spot_id)},
        {"$set": {
            "flat_id": body.get("flat_id", ""),
            "flat_number": body.get("flat_number", ""),
            "vehicle_number": body.get("vehicle_number", ""),
            "status": "occupied",
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    await log_audit(db, user["id"], user["email"], "parking_assigned", "parking", spot_id)
    updated = await db.parking.find_one({"_id": ObjectId(spot_id)})
    return serialize_doc(updated)


@router.put("/parking/{spot_id}/release")
async def release_parking(request: Request, spot_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    await db.parking.update_one(
        {"_id": ObjectId(spot_id)},
        {"$set": {"flat_id": "", "flat_number": "", "vehicle_number": "", "status": "available", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    await log_audit(db, user["id"], user["email"], "parking_released", "parking", spot_id)
    updated = await db.parking.find_one({"_id": ObjectId(spot_id)})
    return serialize_doc(updated)


# ═══════════════════════════════════════
# STAFF
# ═══════════════════════════════════════
@router.get("/staff")
async def get_staff(request: Request):
    db = request.app.state.db
    staff = await db.staff.find().sort("name", 1).to_list(200)
    return [serialize_doc(s) for s in staff]


@router.post("/staff")
async def create_staff(request: Request, body: StaffCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    staff_doc = {
        "name": body.name, "phone": body.phone, "role": body.role,
        "shift": body.shift, "salary": body.salary,
        "status": "active",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.staff.insert_one(staff_doc)
    staff_doc["id"] = str(result.inserted_id)
    staff_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "staff_created", "staff", staff_doc["id"])
    return staff_doc


# ═══════════════════════════════════════
# VENDORS
# ═══════════════════════════════════════
@router.get("/vendors")
async def get_vendors(request: Request):
    db = request.app.state.db
    vendors = await db.vendors.find().sort("name", 1).to_list(200)
    return [serialize_doc(v) for v in vendors]


@router.post("/vendors")
async def create_vendor(request: Request, body: VendorCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    vendor_doc = {
        "name": body.name, "service_type": body.service_type,
        "contact_person": body.contact_person, "phone": body.phone,
        "email": body.email, "contract_amount": body.contract_amount,
        "contract_start": body.contract_start, "contract_end": body.contract_end,
        "status": "active",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.vendors.insert_one(vendor_doc)
    vendor_doc["id"] = str(result.inserted_id)
    vendor_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "vendor_created", "vendor", vendor_doc["id"])
    return vendor_doc


# ═══════════════════════════════════════
# ASSETS
# ═══════════════════════════════════════
@router.get("/assets")
async def get_assets(request: Request):
    db = request.app.state.db
    assets = await db.assets.find().sort("name", 1).to_list(500)
    return [serialize_doc(a) for a in assets]


@router.post("/assets")
async def create_asset(request: Request, body: AssetCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    asset_doc = {
        "name": body.name, "category": body.category, "location": body.location,
        "purchase_date": body.purchase_date, "purchase_cost": body.purchase_cost,
        "status": body.status, "warranty_end": body.warranty_end,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.assets.insert_one(asset_doc)
    asset_doc["id"] = str(result.inserted_id)
    asset_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "asset_created", "asset", asset_doc["id"])
    return asset_doc


# ═══════════════════════════════════════
# FACILITIES & BOOKINGS
# ═══════════════════════════════════════
@router.get("/facilities")
async def get_facilities(request: Request):
    db = request.app.state.db
    facilities = await db.facilities.find().sort("name", 1).to_list(100)
    return [serialize_doc(f) for f in facilities]


@router.post("/facilities")
async def create_facility(request: Request, body: FacilityCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    facility_doc = {
        "name": body.name, "facility_type": body.facility_type,
        "capacity": body.capacity, "booking_fee": body.booking_fee,
        "available": body.available, "timings": body.timings,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.facilities.insert_one(facility_doc)
    facility_doc["id"] = str(result.inserted_id)
    facility_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "facility_created", "facility", facility_doc["id"])
    return facility_doc


@router.get("/bookings")
async def get_bookings(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)
    bookings = await db.bookings.find().sort("date", -1).to_list(200)
    return [serialize_doc(b) for b in bookings]


@router.post("/bookings")
async def create_booking(request: Request, body: BookingCreate):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    facility = await db.facilities.find_one({"_id": ObjectId(body.facility_id)})
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found")

    # Check for conflicts
    conflict = await db.bookings.find_one({
        "facility_id": body.facility_id,
        "date": body.date,
        "status": {"$ne": "cancelled"},
        "$or": [
            {"start_time": {"$lt": body.end_time}, "end_time": {"$gt": body.start_time}}
        ]
    })
    if conflict:
        raise HTTPException(status_code=409, detail="Time slot already booked")

    booking_doc = {
        "facility_id": body.facility_id,
        "facility_name": facility.get("name", ""),
        "date": body.date,
        "start_time": body.start_time,
        "end_time": body.end_time,
        "purpose": body.purpose,
        "booked_by": user["id"],
        "booked_by_name": user.get("name", ""),
        "fee": facility.get("booking_fee", 0),
        "status": "confirmed",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.bookings.insert_one(booking_doc)
    booking_doc["id"] = str(result.inserted_id)
    booking_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "booking_created", "booking", booking_doc["id"])
    return booking_doc


# ═══════════════════════════════════════
# DOCUMENTS / NOTICES
# ═══════════════════════════════════════
@router.get("/documents")
async def get_documents(request: Request, doc_type: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if doc_type:
        query["doc_type"] = doc_type
    docs = await db.documents.find(query).sort("created_at", -1).to_list(200)
    return [serialize_doc(d) for d in docs]


@router.post("/documents")
async def create_document(request: Request, body: DocumentCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    doc = {
        "title": body.title,
        "doc_type": body.doc_type,
        "content": body.content,
        "category": body.category,
        "created_by": user["id"],
        "created_by_name": user.get("name", ""),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.documents.insert_one(doc)
    doc["id"] = str(result.inserted_id)
    doc.pop("_id", None)

    # Notify all
    await db.notifications.insert_one({
        "user_id": "all",
        "title": f"New {body.doc_type}: {body.title}",
        "message": body.content[:100] if body.content else "New document posted",
        "type": "info",
        "read": False,
        "reference_type": "document",
        "reference_id": doc["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    await log_audit(db, user["id"], user["email"], "document_created", "document", doc["id"])
    return doc
