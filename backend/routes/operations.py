from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
from bson import ObjectId
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["operations"])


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


# ─── VISITOR MODELS ───
class VisitorCreate(BaseModel):
    flat_id: str
    flat_number: str
    name: str
    phone: str = ""
    visitor_type: str = "guest"  # guest, delivery, service, cab
    purpose: str = ""
    expected_time: str = ""

class ComplaintCreate(BaseModel):
    flat_id: str = ""
    flat_number: str = ""
    category: str = "other"  # plumbing, electrical, cleanliness, noise, parking, security, other
    title: str
    description: str = ""
    priority: str = "medium"  # low, medium, high, urgent

class EventCreate(BaseModel):
    flat_id: str = ""
    flat_number: str = ""
    title: str
    description: str = ""
    event_type: str = "flat_event"  # flat_event, society_event
    guests: int = 0
    start_time: str = ""
    end_time: str = ""


# ═══════════════════════════════════════
# VISITORS
# ═══════════════════════════════════════
@router.get("/visitors")
async def get_visitors(request: Request, status: Optional[str] = None, flat_id: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if status:
        query["status"] = status
    if flat_id:
        query["flat_id"] = flat_id
    visitors = await db.visitors.find(query).sort("created_at", -1).to_list(500)
    return [serialize_doc(v) for v in visitors]


@router.post("/visitors")
async def create_visitor(request: Request, visitor: VisitorCreate):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    visitor_doc = {
        "flat_id": visitor.flat_id,
        "flat_number": visitor.flat_number,
        "name": visitor.name,
        "phone": visitor.phone,
        "visitor_type": visitor.visitor_type,
        "purpose": visitor.purpose,
        "expected_time": visitor.expected_time,
        "status": "expected",  # expected, checked_in, checked_out, rejected
        "entry_time": None,
        "exit_time": None,
        "created_by": user["id"],
        "created_by_name": user.get("name", ""),
        "approved_by": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.visitors.insert_one(visitor_doc)
    visitor_doc["id"] = str(result.inserted_id)
    visitor_doc.pop("_id", None)

    # Notify flat residents
    await db.notifications.insert_one({
        "user_id": visitor.flat_id,
        "title": "Visitor Expected",
        "message": f"{visitor.name} ({visitor.visitor_type}) is expected at {visitor.flat_number}",
        "type": "info",
        "read": False,
        "reference_type": "visitor",
        "reference_id": visitor_doc["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    await log_audit(db, user["id"], user["email"], "visitor_created", "visitor", visitor_doc["id"])
    return visitor_doc


@router.put("/visitors/{visitor_id}/checkin")
async def checkin_visitor(request: Request, visitor_id: str):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    visitor = await db.visitors.find_one({"_id": ObjectId(visitor_id)})
    if not visitor:
        raise HTTPException(status_code=404, detail="Visitor not found")

    await db.visitors.update_one(
        {"_id": ObjectId(visitor_id)},
        {"$set": {
            "status": "checked_in",
            "entry_time": datetime.now(timezone.utc).isoformat(),
            "approved_by": user["id"],
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    await log_audit(db, user["id"], user["email"], "visitor_checked_in", "visitor", visitor_id)
    updated = await db.visitors.find_one({"_id": ObjectId(visitor_id)})
    return serialize_doc(updated)


@router.put("/visitors/{visitor_id}/checkout")
async def checkout_visitor(request: Request, visitor_id: str):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    visitor = await db.visitors.find_one({"_id": ObjectId(visitor_id)})
    if not visitor:
        raise HTTPException(status_code=404, detail="Visitor not found")

    await db.visitors.update_one(
        {"_id": ObjectId(visitor_id)},
        {"$set": {
            "status": "checked_out",
            "exit_time": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    await log_audit(db, user["id"], user["email"], "visitor_checked_out", "visitor", visitor_id)
    updated = await db.visitors.find_one({"_id": ObjectId(visitor_id)})
    return serialize_doc(updated)


@router.put("/visitors/{visitor_id}/reject")
async def reject_visitor(request: Request, visitor_id: str):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    await db.visitors.update_one(
        {"_id": ObjectId(visitor_id)},
        {"$set": {"status": "rejected", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    await log_audit(db, user["id"], user["email"], "visitor_rejected", "visitor", visitor_id)
    updated = await db.visitors.find_one({"_id": ObjectId(visitor_id)})
    return serialize_doc(updated)


# ═══════════════════════════════════════
# COMPLAINTS
# ═══════════════════════════════════════
@router.get("/complaints")
async def get_complaints(request: Request, status: Optional[str] = None, flat_id: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if status:
        query["status"] = status
    if flat_id:
        query["flat_id"] = flat_id
    complaints = await db.complaints.find(query).sort("created_at", -1).to_list(500)
    return [serialize_doc(c) for c in complaints]


@router.post("/complaints")
async def create_complaint(request: Request, complaint: ComplaintCreate):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    complaint_doc = {
        "flat_id": complaint.flat_id,
        "flat_number": complaint.flat_number,
        "category": complaint.category,
        "title": complaint.title,
        "description": complaint.description,
        "priority": complaint.priority,
        "status": "created",  # created, assigned, in_progress, resolved, closed
        "assigned_to": None,
        "assigned_to_name": None,
        "sla_deadline": None,
        "created_by": user["id"],
        "created_by_name": user.get("name", ""),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.complaints.insert_one(complaint_doc)
    complaint_doc["id"] = str(result.inserted_id)
    complaint_doc.pop("_id", None)

    # Notify admins
    await db.notifications.insert_one({
        "user_id": "all_admin",
        "title": "New Complaint",
        "message": f"{complaint.title} - {complaint.category} from {complaint.flat_number}",
        "type": "warning",
        "read": False,
        "reference_type": "complaint",
        "reference_id": complaint_doc["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    await log_audit(db, user["id"], user["email"], "complaint_created", "complaint", complaint_doc["id"])
    return complaint_doc


@router.put("/complaints/{complaint_id}/assign")
async def assign_complaint(request: Request, complaint_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    body = await request.json()
    assigned_to = body.get("assigned_to", "")
    assigned_to_name = body.get("assigned_to_name", "")

    complaint = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    await db.complaints.update_one(
        {"_id": ObjectId(complaint_id)},
        {"$set": {
            "status": "assigned",
            "assigned_to": assigned_to,
            "assigned_to_name": assigned_to_name,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    await log_audit(db, user["id"], user["email"], "complaint_assigned", "complaint", complaint_id)
    updated = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    return serialize_doc(updated)


@router.put("/complaints/{complaint_id}/status")
async def update_complaint_status(request: Request, complaint_id: str):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    body = await request.json()
    new_status = body.get("status", "")
    valid_statuses = ["created", "assigned", "in_progress", "resolved", "closed"]
    if new_status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")

    complaint = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    await db.complaints.update_one(
        {"_id": ObjectId(complaint_id)},
        {"$set": {"status": new_status, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )

    if new_status == "resolved":
        await db.notifications.insert_one({
            "user_id": complaint.get("created_by", ""),
            "title": "Complaint Resolved",
            "message": f"Your complaint '{complaint.get('title', '')}' has been resolved",
            "type": "success",
            "read": False,
            "reference_type": "complaint",
            "reference_id": complaint_id,
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    await log_audit(db, user["id"], user["email"], "complaint_status_updated", "complaint", complaint_id)
    updated = await db.complaints.find_one({"_id": ObjectId(complaint_id)})
    return serialize_doc(updated)


# ═══════════════════════════════════════
# EVENTS
# ═══════════════════════════════════════
@router.get("/events")
async def get_events(request: Request, status: Optional[str] = None, flat_id: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if status:
        query["status"] = status
    if flat_id:
        query["flat_id"] = flat_id
    events = await db.events.find(query).sort("start_time", -1).to_list(500)
    return [serialize_doc(e) for e in events]


@router.post("/events")
async def create_event(request: Request, event: EventCreate):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    # Calculate risk score based on guests
    risk_score = 0
    if event.guests > 50:
        risk_score = 3  # high
    elif event.guests > 20:
        risk_score = 2  # medium
    elif event.guests > 5:
        risk_score = 1  # low

    needs_approval = risk_score >= 2 or event.event_type == "society_event"

    event_doc = {
        "flat_id": event.flat_id,
        "flat_number": event.flat_number,
        "title": event.title,
        "description": event.description,
        "event_type": event.event_type,
        "guests": event.guests,
        "start_time": event.start_time,
        "end_time": event.end_time,
        "status": "pending" if needs_approval else "approved",
        "risk_score": risk_score,
        "created_by": user["id"],
        "created_by_name": user.get("name", ""),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.events.insert_one(event_doc)
    event_doc["id"] = str(result.inserted_id)
    event_doc.pop("_id", None)

    if needs_approval:
        await db.notifications.insert_one({
            "user_id": "all_admin",
            "title": "Event Approval Required",
            "message": f"Event '{event.title}' with {event.guests} guests needs approval",
            "type": "warning",
            "read": False,
            "reference_type": "event",
            "reference_id": event_doc["id"],
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    await log_audit(db, user["id"], user["email"], "event_created", "event", event_doc["id"])
    return event_doc


@router.put("/events/{event_id}/approve")
async def approve_event(request: Request, event_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    event = await db.events.find_one({"_id": ObjectId(event_id)})
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    await db.events.update_one(
        {"_id": ObjectId(event_id)},
        {"$set": {"status": "approved", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )

    # Notify event creator
    await db.notifications.insert_one({
        "user_id": event.get("created_by", ""),
        "title": "Event Approved",
        "message": f"Your event '{event.get('title', '')}' has been approved",
        "type": "success",
        "read": False,
        "reference_type": "event",
        "reference_id": event_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    await log_audit(db, user["id"], user["email"], "event_approved", "event", event_id)
    updated = await db.events.find_one({"_id": ObjectId(event_id)})
    return serialize_doc(updated)


@router.put("/events/{event_id}/reject")
async def reject_event(request: Request, event_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    event = await db.events.find_one({"_id": ObjectId(event_id)})
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    await db.events.update_one(
        {"_id": ObjectId(event_id)},
        {"$set": {"status": "rejected", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    await log_audit(db, user["id"], user["email"], "event_rejected", "event", event_id)
    updated = await db.events.find_one({"_id": ObjectId(event_id)})
    return serialize_doc(updated)
