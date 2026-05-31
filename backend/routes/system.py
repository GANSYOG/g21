from fastapi import APIRouter, HTTPException, Request
from typing import Optional
from datetime import datetime, timezone
from bson import ObjectId
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["system"])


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


# ═══════════════════════════════════════
# SOCIETY & FLAT MANAGEMENT
# ═══════════════════════════════════════
@router.get("/society")
async def get_society(request: Request):
    db = request.app.state.db
    society = await db.societies.find_one()
    if not society:
        return None
    return serialize_doc(society)


@router.get("/flats")
async def get_flats(request: Request):
    db = request.app.state.db
    flats = await db.flats.find().sort("flat_number", 1).to_list(500)
    return [serialize_doc(f) for f in flats]


@router.get("/flats/{flat_id}/members")
async def get_flat_members(request: Request, flat_id: str):
    db = request.app.state.db
    members = await db.flat_members.find({"flat_id": flat_id}).to_list(100)
    if not members:
        return []
    # Batch query: fetch all users in one go instead of N+1
    user_ids = [ObjectId(m["user_id"]) for m in members]
    users = await db.users.find({"_id": {"$in": user_ids}}, {"password_hash": 0}).to_list(100)
    user_map = {str(u["_id"]): u for u in users}
    result = []
    for m in members:
        user = user_map.get(m["user_id"])
        if user:
            user_data = serialize_doc(user)
            user_data["member_type"] = m.get("member_type", "resident")
            result.append(user_data)
    return result


@router.get("/users")
async def get_users(request: Request, role: Optional[str] = None):
    from auth_utils import get_current_user, require_role
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    query = {}
    if role:
        query["role"] = role
    users = await db.users.find(query, {"password_hash": 0}).to_list(500)
    return [serialize_doc(u) for u in users]


# ═══════════════════════════════════════
# DASHBOARD
# ═══════════════════════════════════════
@router.get("/dashboard/stats")
async def get_dashboard_stats(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    # Finance stats
    total_bills = await db.bills.count_documents({})
    pending_bills = await db.bills.count_documents({"status": "pending"})
    overdue_bills = await db.bills.count_documents({"status": "overdue"})
    paid_bills = await db.bills.count_documents({"status": "paid"})

    # Sum amounts
    pipeline_total = [{"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
    pipeline_collected = [{"$match": {"status": "paid"}}, {"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
    pipeline_pending_amt = [{"$match": {"status": {"$in": ["pending", "overdue", "partial"]}}}, {"$group": {"_id": None, "total": {"$sum": {"$subtract": ["$amount", {"$ifNull": ["$paid_amount", 0]}]}}}}]

    total_billed = await db.bills.aggregate(pipeline_total).to_list(1)
    total_collected = await db.bills.aggregate(pipeline_collected).to_list(1)
    total_pending_amt = await db.bills.aggregate(pipeline_pending_amt).to_list(1)

    # Visitors today
    visitors_today = await db.visitors.count_documents({
        "created_at": {"$gte": today}
    })
    active_visitors = await db.visitors.count_documents({"status": "checked_in"})

    # Complaints
    open_complaints = await db.complaints.count_documents({"status": {"$in": ["created", "assigned", "in_progress"]}})
    resolved_complaints = await db.complaints.count_documents({"status": {"$in": ["resolved", "closed"]}})

    # Events
    upcoming_events = await db.events.count_documents({"status": {"$in": ["pending", "approved"]}, "start_time": {"$gte": today}})
    pending_approvals = await db.events.count_documents({"status": "pending"})

    # Funds
    funds = await db.funds.find().to_list(100)
    fund_data = {f.get("fund_type", "other"): f.get("balance", 0) for f in funds}

    # Expenses
    total_expenses_pipeline = [{"$match": {"status": "approved"}}, {"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
    total_expenses = await db.expenses.aggregate(total_expenses_pipeline).to_list(1)
    pending_expenses = await db.expenses.count_documents({"status": "pending"})

    # Recent notifications
    notifs = await db.notifications.find({"read": False}).sort("created_at", -1).to_list(10)

    # Defaulters (overdue bills grouped by flat)
    defaulter_pipeline = [
        {"$match": {"status": "overdue"}},
        {"$group": {"_id": "$flat_number", "count": {"$sum": 1}, "total_due": {"$sum": {"$subtract": ["$amount", {"$ifNull": ["$paid_amount", 0]}]}}}},
        {"$sort": {"total_due": -1}},
        {"$limit": 10}
    ]
    defaulters = await db.bills.aggregate(defaulter_pipeline).to_list(10)

    return {
        "finance": {
            "total_billed": total_billed[0]["total"] if total_billed else 0,
            "total_collected": total_collected[0]["total"] if total_collected else 0,
            "total_pending": total_pending_amt[0]["total"] if total_pending_amt else 0,
            "total_bills": total_bills,
            "pending_bills": pending_bills,
            "overdue_bills": overdue_bills,
            "paid_bills": paid_bills,
            "funds": fund_data,
            "total_expenses": total_expenses[0]["total"] if total_expenses else 0,
            "pending_expenses": pending_expenses
        },
        "visitors": {
            "today": visitors_today,
            "active": active_visitors
        },
        "complaints": {
            "open": open_complaints,
            "resolved": resolved_complaints
        },
        "events": {
            "upcoming": upcoming_events,
            "pending_approvals": pending_approvals
        },
        "defaulters": [{"flat_number": d["_id"], "count": d["count"], "total_due": d["total_due"]} for d in defaulters],
        "unread_notifications": len(notifs),
        "recent_notifications": [serialize_doc(n) for n in notifs]
    }


@router.get("/dashboard/insights")
async def get_dashboard_insights(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    insights = []

    # Check overdue bills
    overdue_count = await db.bills.count_documents({"status": "overdue"})
    if overdue_count > 0:
        overdue_pipeline = [
            {"$match": {"status": "overdue"}},
            {"$group": {"_id": None, "total": {"$sum": {"$subtract": ["$amount", {"$ifNull": ["$paid_amount", 0]}]}}}}
        ]
        overdue_amount = await db.bills.aggregate(overdue_pipeline).to_list(1)
        amt = overdue_amount[0]["total"] if overdue_amount else 0
        insights.append({
            "type": "alert",
            "icon": "alert-circle",
            "title": f"{overdue_count} Defaulters",
            "message": f"₹{amt:,.0f} overdue — Send reminders",
            "action": "view_defaulters",
            "priority": "high"
        })

    # Pending expenses
    pending_exp = await db.expenses.count_documents({"status": "pending"})
    if pending_exp > 0:
        insights.append({
            "type": "action",
            "icon": "cash",
            "title": f"{pending_exp} Pending Expenses",
            "message": "Review and approve pending expenses",
            "action": "view_expenses",
            "priority": "medium"
        })

    # Open complaints
    open_complaints = await db.complaints.count_documents({"status": {"$in": ["created", "assigned"]}})
    if open_complaints > 0:
        insights.append({
            "type": "warning",
            "icon": "clipboard-list",
            "title": f"{open_complaints} Open Complaints",
            "message": "Complaints need attention",
            "action": "view_complaints",
            "priority": "medium"
        })

    # Pending event approvals
    pending_events = await db.events.count_documents({"status": "pending"})
    if pending_events > 0:
        insights.append({
            "type": "info",
            "icon": "calendar",
            "title": f"{pending_events} Events Awaiting Approval",
            "message": "Review and approve upcoming events",
            "action": "view_events",
            "priority": "low"
        })

    # Expense anomaly detection (simple: check if any single expense > 50% of total)
    expense_pipeline = [
        {"$match": {"status": "approved"}},
        {"$group": {"_id": "$category", "total": {"$sum": "$amount"}, "count": {"$sum": 1}}},
        {"$sort": {"total": -1}}
    ]
    expense_breakdown = await db.expenses.aggregate(expense_pipeline).to_list(20)
    if len(expense_breakdown) > 1:
        total_exp = sum(e["total"] for e in expense_breakdown)
        if total_exp > 0 and expense_breakdown[0]["total"] > total_exp * 0.5:
            insights.append({
                "type": "warning",
                "icon": "trending-up",
                "title": f"High {expense_breakdown[0]['_id']} Expenses",
                "message": f"₹{expense_breakdown[0]['total']:,.0f} ({expense_breakdown[0]['total']/total_exp*100:.0f}% of total) — View breakdown",
                "action": "view_expense_breakdown",
                "priority": "medium"
            })

    # Collection rate
    total_pipeline = [{"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
    paid_pipeline = [{"$match": {"status": "paid"}}, {"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
    total_billed = await db.bills.aggregate(total_pipeline).to_list(1)
    total_paid = await db.bills.aggregate(paid_pipeline).to_list(1)
    if total_billed and total_billed[0]["total"] > 0:
        rate = (total_paid[0]["total"] if total_paid else 0) / total_billed[0]["total"] * 100
        if rate < 70:
            insights.append({
                "type": "alert",
                "icon": "percent",
                "title": f"Collection Rate: {rate:.0f}%",
                "message": "Below target — Consider follow-ups",
                "action": "view_defaulters",
                "priority": "high"
            })

    return insights


# ═══════════════════════════════════════
# NOTIFICATIONS
# ═══════════════════════════════════════
@router.get("/notifications")
async def get_notifications(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    notifs = await db.notifications.find(
        {"$or": [{"user_id": user["id"]}, {"user_id": "all_admin"}, {"user_id": "all"}]}
    ).sort("created_at", -1).to_list(100)
    return [serialize_doc(n) for n in notifs]


@router.put("/notifications/{notif_id}/read")
async def mark_notification_read(request: Request, notif_id: str):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    await db.notifications.update_one(
        {"_id": ObjectId(notif_id)},
        {"$set": {"read": True}}
    )
    return {"message": "Marked as read"}


@router.put("/notifications/read-all")
async def mark_all_notifications_read(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    await db.notifications.update_many(
        {"$or": [{"user_id": user["id"]}, {"user_id": "all_admin"}, {"user_id": "all"}]},
        {"$set": {"read": True}}
    )
    return {"message": "All marked as read"}


# ═══════════════════════════════════════
# AUDIT LOGS
# ═══════════════════════════════════════
@router.get("/audit-logs")
async def get_audit_logs(request: Request, entity_type: Optional[str] = None):
    from auth_utils import get_current_user, require_role
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin")(user)

    query = {}
    if entity_type:
        query["entity_type"] = entity_type
    logs = await db.audit_logs.find(query).sort("timestamp", -1).to_list(200)
    return [serialize_doc(l) for l in logs]


# ═══════════════════════════════════════
# AUTOMATION ENGINE
# ═══════════════════════════════════════
@router.get("/automation/rules")
async def get_automation_rules(request: Request):
    from auth_utils import get_current_user, require_role
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin")(user)

    rules = await db.automation_rules.find().to_list(100)
    return [serialize_doc(r) for r in rules]


@router.post("/automation/run")
async def run_automation(request: Request):
    """Manually trigger automation checks"""
    from auth_utils import get_current_user, require_role
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    results = []

    # Rule 1: Mark overdue bills
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    overdue_result = await db.bills.update_many(
        {"status": {"$in": ["pending", "partial"]}, "due_date": {"$lt": today}},
        {"$set": {"status": "overdue", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    if overdue_result.modified_count > 0:
        results.append(f"Marked {overdue_result.modified_count} bills as overdue")

    # Rule 2: Escalate old complaints (>3 days without update)
    from datetime import timedelta
    three_days_ago = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
    old_complaints = await db.complaints.find({
        "status": {"$in": ["created", "assigned"]},
        "updated_at": {"$lt": three_days_ago}
    }).to_list(100)

    for complaint in old_complaints:
        if complaint.get("priority") != "urgent":
            await db.complaints.update_one(
                {"_id": complaint["_id"]},
                {"$set": {"priority": "urgent", "updated_at": datetime.now(timezone.utc).isoformat()}}
            )
            await db.notifications.insert_one({
                "user_id": "all_admin",
                "title": "Complaint Escalated",
                "message": f"Complaint '{complaint.get('title', '')}' escalated to urgent due to no updates",
                "type": "alert",
                "read": False,
                "reference_type": "complaint",
                "reference_id": str(complaint["_id"]),
                "created_at": datetime.now(timezone.utc).isoformat()
            })
    if old_complaints:
        results.append(f"Escalated {len(old_complaints)} stale complaints")

    if not results:
        results.append("No automation actions needed")

    return {"results": results}
