from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, timezone, timedelta
from bson import ObjectId
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/finance", tags=["finance"])


# ─── Pydantic Models ───
class BillCreate(BaseModel):
    flat_id: str
    flat_number: str
    bill_type: str = "maintenance"  # maintenance, water, electricity, parking, penalty
    amount: float
    due_date: str  # ISO date string
    description: str = ""

class PaymentCreate(BaseModel):
    bill_id: str
    amount: float
    method: str = "online"  # cash, online, cheque, upi

class ExpenseCreate(BaseModel):
    category: str  # maintenance, repairs, utilities, security, cleaning, other
    amount: float
    vendor: str
    description: str = ""

class FundCreate(BaseModel):
    fund_type: str  # maintenance, sinking, reserve
    initial_balance: float = 0.0


def get_db_and_user(request: Request):
    return request.app.state.db, None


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


# ─── BILLS ───
@router.get("/bills")
async def get_bills(request: Request, status: Optional[str] = None, flat_id: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if status:
        query["status"] = status
    if flat_id:
        query["flat_id"] = flat_id
    bills = await db.bills.find(query).sort("due_date", -1).to_list(500)
    return [serialize_doc(b) for b in bills]


@router.post("/bills")
async def create_bill(request: Request, bill: BillCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    bill_doc = {
        "flat_id": bill.flat_id,
        "flat_number": bill.flat_number,
        "bill_type": bill.bill_type,
        "amount": bill.amount,
        "paid_amount": 0,
        "due_date": bill.due_date,
        "description": bill.description,
        "status": "pending",  # pending, partial, paid, overdue
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.bills.insert_one(bill_doc)
    bill_doc["id"] = str(result.inserted_id)
    bill_doc.pop("_id", None)

    await log_audit(db, user["id"], user["email"], "bill_created", "bill", bill_doc["id"], after=bill_doc)
    return bill_doc


@router.get("/bills/{bill_id}")
async def get_bill(request: Request, bill_id: str):
    db = request.app.state.db
    bill = await db.bills.find_one({"_id": ObjectId(bill_id)})
    if not bill:
        raise HTTPException(status_code=404, detail="Bill not found")
    return serialize_doc(bill)


@router.put("/bills/{bill_id}")
async def update_bill(request: Request, bill_id: str, bill: BillCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    existing = await db.bills.find_one({"_id": ObjectId(bill_id)})
    if not existing:
        raise HTTPException(status_code=404, detail="Bill not found")

    update_data = {
        "flat_id": bill.flat_id,
        "flat_number": bill.flat_number,
        "bill_type": bill.bill_type,
        "amount": bill.amount,
        "due_date": bill.due_date,
        "description": bill.description,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await db.bills.update_one({"_id": ObjectId(bill_id)}, {"$set": update_data})
    await log_audit(db, user["id"], user["email"], "bill_updated", "bill", bill_id)
    updated = await db.bills.find_one({"_id": ObjectId(bill_id)})
    return serialize_doc(updated)


# ─── PAYMENTS ───
@router.get("/payments")
async def get_payments(request: Request, bill_id: Optional[str] = None, flat_id: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if bill_id:
        query["bill_id"] = bill_id
    if flat_id:
        query["flat_id"] = flat_id
    payments = await db.payments.find(query).sort("created_at", -1).to_list(500)
    return [serialize_doc(p) for p in payments]


@router.post("/payments")
async def create_payment(request: Request, payment: PaymentCreate):
    from auth_utils import get_current_user, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)

    bill = await db.bills.find_one({"_id": ObjectId(payment.bill_id)})
    if not bill:
        raise HTTPException(status_code=404, detail="Bill not found")

    if bill["status"] == "paid":
        raise HTTPException(status_code=400, detail="Bill already paid")

    payment_doc = {
        "bill_id": payment.bill_id,
        "flat_id": bill["flat_id"],
        "flat_number": bill.get("flat_number", ""),
        "amount": payment.amount,
        "method": payment.method,
        "status": "completed",
        "paid_by": user["id"],
        "paid_by_name": user.get("name", ""),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.payments.insert_one(payment_doc)
    payment_doc["id"] = str(result.inserted_id)
    payment_doc.pop("_id", None)

    # Update bill paid amount and status
    new_paid = bill.get("paid_amount", 0) + payment.amount
    new_status = "paid" if new_paid >= bill["amount"] else "partial"
    await db.bills.update_one(
        {"_id": ObjectId(payment.bill_id)},
        {"$set": {"paid_amount": new_paid, "status": new_status, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )

    # Create ledger entry
    ledger_entry = {
        "type": "credit",
        "amount": payment.amount,
        "source": "payment",
        "reference_id": payment_doc["id"],
        "description": f"Payment for bill {bill.get('flat_number', '')} - {bill.get('bill_type', 'maintenance')}",
        "flat_id": bill["flat_id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.ledger.insert_one(ledger_entry)

    # Update maintenance fund
    await db.funds.update_one(
        {"fund_type": "maintenance"},
        {"$inc": {"balance": payment.amount}, "$set": {"updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )

    # Create notification for admin
    await db.notifications.insert_one({
        "user_id": "all_admin",
        "title": "Payment Received",
        "message": f"₹{payment.amount} received from {bill.get('flat_number', '')} for {bill.get('bill_type', '')}",
        "type": "success",
        "read": False,
        "reference_type": "payment",
        "reference_id": payment_doc["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    await log_audit(db, user["id"], user["email"], "payment_created", "payment", payment_doc["id"], after=payment_doc)
    return payment_doc


# ─── LEDGER ───
@router.get("/ledger")
async def get_ledger(request: Request, ledger_type: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if ledger_type:
        query["type"] = ledger_type
    entries = await db.ledger.find(query).sort("created_at", -1).to_list(500)
    return [serialize_doc(e) for e in entries]


# ─── FUNDS ───
@router.get("/funds")
async def get_funds(request: Request):
    db = request.app.state.db
    funds = await db.funds.find().to_list(100)
    return [serialize_doc(f) for f in funds]


@router.post("/funds")
async def create_fund(request: Request, fund: FundCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin")(user)

    existing = await db.funds.find_one({"fund_type": fund.fund_type})
    if existing:
        raise HTTPException(status_code=400, detail="Fund type already exists")

    fund_doc = {
        "fund_type": fund.fund_type,
        "balance": fund.initial_balance,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.funds.insert_one(fund_doc)
    fund_doc["id"] = str(result.inserted_id)
    fund_doc.pop("_id", None)
    await log_audit(db, user["id"], user["email"], "fund_created", "fund", fund_doc["id"])
    return fund_doc


# ─── EXPENSES ───
@router.get("/expenses")
async def get_expenses(request: Request, status: Optional[str] = None, category: Optional[str] = None):
    db = request.app.state.db
    query = {}
    if status:
        query["status"] = status
    if category:
        query["category"] = category
    expenses = await db.expenses.find(query).sort("created_at", -1).to_list(500)
    return [serialize_doc(e) for e in expenses]


@router.post("/expenses")
async def create_expense(request: Request, expense: ExpenseCreate):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    expense_doc = {
        "category": expense.category,
        "amount": expense.amount,
        "vendor": expense.vendor,
        "description": expense.description,
        "status": "pending",  # pending, approved, rejected
        "created_by": user["id"],
        "created_by_name": user.get("name", ""),
        "approved_by": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.expenses.insert_one(expense_doc)
    expense_doc["id"] = str(result.inserted_id)
    expense_doc.pop("_id", None)

    await log_audit(db, user["id"], user["email"], "expense_created", "expense", expense_doc["id"], after=expense_doc)
    return expense_doc


@router.put("/expenses/{expense_id}/approve")
async def approve_expense(request: Request, expense_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin")(user)

    expense = await db.expenses.find_one({"_id": ObjectId(expense_id)})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    await db.expenses.update_one(
        {"_id": ObjectId(expense_id)},
        {"$set": {"status": "approved", "approved_by": user["id"], "updated_at": datetime.now(timezone.utc).isoformat()}}
    )

    # Debit from maintenance fund
    ledger_entry = {
        "type": "debit",
        "amount": expense["amount"],
        "source": "expense",
        "reference_id": expense_id,
        "description": f"Expense: {expense['category']} - {expense.get('vendor', '')}",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.ledger.insert_one(ledger_entry)

    await db.funds.update_one(
        {"fund_type": "maintenance"},
        {"$inc": {"balance": -expense["amount"]}, "$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
    )

    await log_audit(db, user["id"], user["email"], "expense_approved", "expense", expense_id)
    updated = await db.expenses.find_one({"_id": ObjectId(expense_id)})
    return serialize_doc(updated)


@router.put("/expenses/{expense_id}/reject")
async def reject_expense(request: Request, expense_id: str):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin")(user)

    expense = await db.expenses.find_one({"_id": ObjectId(expense_id)})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    await db.expenses.update_one(
        {"_id": ObjectId(expense_id)},
        {"$set": {"status": "rejected", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    await log_audit(db, user["id"], user["email"], "expense_rejected", "expense", expense_id)
    updated = await db.expenses.find_one({"_id": ObjectId(expense_id)})
    return serialize_doc(updated)


# ─── GENERATE BILLS (bulk) ───
@router.post("/bills/generate")
async def generate_monthly_bills(request: Request):
    from auth_utils import get_current_user, require_role, log_audit
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    body = await request.json()
    amount = body.get("amount", 5000)
    bill_type = body.get("bill_type", "maintenance")
    due_date = body.get("due_date", (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d"))

    flats = await db.flats.find().to_list(500)
    created = []
    for flat in flats:
        bill_doc = {
            "flat_id": str(flat["_id"]),
            "flat_number": flat["flat_number"],
            "bill_type": bill_type,
            "amount": amount,
            "paid_amount": 0,
            "due_date": due_date,
            "description": f"Monthly {bill_type} for {flat['flat_number']}",
            "status": "pending",
            "created_by": user["id"],
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        result = await db.bills.insert_one(bill_doc)
        bill_doc["id"] = str(result.inserted_id)
        bill_doc.pop("_id", None)
        created.append(bill_doc)

    await log_audit(db, user["id"], user["email"], "bills_generated", "bill", None, after={"count": len(created)})
    return {"message": f"{len(created)} bills generated", "bills": created}


# ─── CHECK OVERDUE BILLS ───
@router.post("/bills/check-overdue")
async def check_overdue_bills(request: Request):
    from auth_utils import get_current_user, require_role
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    result = await db.bills.update_many(
        {"status": {"$in": ["pending", "partial"]}, "due_date": {"$lt": today}},
        {"$set": {"status": "overdue", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    return {"message": f"{result.modified_count} bills marked as overdue"}
