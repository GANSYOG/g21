from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timezone
from bson import ObjectId
import os
import requests
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/ai", tags=["ai"])

OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions"


def get_ai_config():
    return {
        "api_key": os.environ.get("OPENROUTER_API_KEY", ""),
        "model": os.environ.get("OPENROUTER_MODEL", "nvidia/nemotron-3-ultra-550b-a55b:free"),
    }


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


def call_openrouter(messages: list, model: str = None) -> str:
    config = get_ai_config()
    if not config["api_key"]:
        raise HTTPException(status_code=500, detail="OpenRouter API key not configured")

    try:
        response = requests.post(
            OPENROUTER_API_URL,
            headers={
                "Authorization": f"Bearer {config['api_key']}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://societyos.app",
            },
            json={
                "model": model or config["model"],
                "messages": messages,
                "max_tokens": 1500,
                "temperature": 0.7,
            },
            timeout=60
        )
        data = response.json()
        if "error" in data:
            logger.error(f"OpenRouter error: {data['error']}")
            raise HTTPException(status_code=502, detail=f"AI service error: {data['error'].get('message', 'Unknown error')}")
        return data["choices"][0]["message"]["content"]
    except requests.exceptions.Timeout:
        raise HTTPException(status_code=504, detail="AI service timeout")
    except requests.exceptions.RequestException as e:
        logger.error(f"OpenRouter request failed: {e}")
        raise HTTPException(status_code=502, detail="AI service unavailable")


class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[str] = None


class AnalyzeRequest(BaseModel):
    analysis_type: str  # finance, complaints, visitors, expenses, general
    context: Optional[str] = ""


# ═══════════════════════════════════════
# AI CHAT ASSISTANT
# ═══════════════════════════════════════
@router.post("/chat")
async def ai_chat(request: Request, body: ChatRequest):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    # Get or create conversation
    conversation_id = body.conversation_id
    history = []

    if conversation_id:
        conv = await db.ai_conversations.find_one({"_id": ObjectId(conversation_id), "user_id": user["id"]})
        if conv:
            history = conv.get("messages", [])[-10:]  # Last 10 messages for context

    # Build system prompt with society context
    society = await db.societies.find_one()
    society_name = society["name"] if society else "Society"

    system_prompt = f"""You are the AI Assistant for {society_name} - a residential society management system called Society OS. 
You help society administrators, committee members, residents, and guards with:
- Financial queries (bills, payments, expenses, fund management)
- Visitor management and security
- Complaint tracking and resolution
- Event planning and facility management
- Parking and asset management
- General society operations

The current user is {user.get('name', 'User')} with role: {user.get('role', 'resident')}.
Be concise, helpful, and action-oriented. If the user asks about data, suggest they check the relevant section of the app.
Format responses with clear structure using bullet points when listing items."""

    messages = [{"role": "system", "content": system_prompt}]
    messages.extend(history)
    messages.append({"role": "user", "content": body.message})

    # Call AI
    ai_response = call_openrouter(messages)

    # Save conversation
    new_messages = history + [
        {"role": "user", "content": body.message},
        {"role": "assistant", "content": ai_response}
    ]

    if conversation_id:
        await db.ai_conversations.update_one(
            {"_id": ObjectId(conversation_id)},
            {"$set": {"messages": new_messages, "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
    else:
        result = await db.ai_conversations.insert_one({
            "user_id": user["id"],
            "messages": new_messages,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        })
        conversation_id = str(result.inserted_id)

    return {
        "response": ai_response,
        "conversation_id": conversation_id,
    }


# ═══════════════════════════════════════
# AI-POWERED INSIGHTS
# ═══════════════════════════════════════
@router.get("/insights")
async def get_ai_insights(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    # Gather society data for analysis
    total_bills = await db.bills.count_documents({})
    overdue_bills = await db.bills.count_documents({"status": "overdue"})
    pending_bills = await db.bills.count_documents({"status": "pending"})
    paid_bills = await db.bills.count_documents({"status": "paid"})

    overdue_pipeline = [
        {"$match": {"status": "overdue"}},
        {"$group": {"_id": None, "total": {"$sum": {"$subtract": ["$amount", {"$ifNull": ["$paid_amount", 0]}]}}}}
    ]
    overdue_amount = await db.bills.aggregate(overdue_pipeline).to_list(1)
    overdue_amt = overdue_amount[0]["total"] if overdue_amount else 0

    expense_pipeline = [
        {"$match": {"status": "approved"}},
        {"$group": {"_id": "$category", "total": {"$sum": "$amount"}, "count": {"$sum": 1}}}
    ]
    expense_breakdown = await db.expenses.aggregate(expense_pipeline).to_list(20)

    open_complaints = await db.complaints.count_documents({"status": {"$in": ["created", "assigned", "in_progress"]}})
    complaint_categories = await db.complaints.aggregate([
        {"$group": {"_id": "$category", "count": {"$sum": 1}}}
    ]).to_list(20)

    total_visitors_month = await db.visitors.count_documents({})
    active_visitors = await db.visitors.count_documents({"status": "checked_in"})

    funds = await db.funds.find().to_list(10)
    fund_summary = {f.get("fund_type", "other"): f.get("balance", 0) for f in funds}

    # Build context for AI
    context = f"""Society Financial Data:
- Total bills: {total_bills}, Paid: {paid_bills}, Pending: {pending_bills}, Overdue: {overdue_bills}
- Total overdue amount: ₹{overdue_amt:,.0f}
- Collection rate: {(paid_bills/total_bills*100) if total_bills > 0 else 0:.0f}%
- Fund balances: {json.dumps(fund_summary)}
- Expense breakdown: {json.dumps([{"category": e["_id"], "total": e["total"], "count": e["count"]} for e in expense_breakdown])}
- Open complaints: {open_complaints}
- Complaint categories: {json.dumps([{"category": c["_id"], "count": c["count"]} for c in complaint_categories])}
- Active visitors: {active_visitors}, Monthly total: {total_visitors_month}"""

    system_prompt = """You are a society management AI analyst. Based on the data provided, generate exactly 3 actionable insights.
Each insight must have:
1. A short title (max 8 words)
2. A brief analysis (1-2 sentences)  
3. A specific action recommendation

Format your response as JSON array:
[{"title": "...", "analysis": "...", "action": "...", "severity": "high|medium|low"}]
Only return the JSON array, nothing else."""

    try:
        ai_response = call_openrouter([
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": context}
        ])

        # Parse the JSON response
        # Try to extract JSON from the response
        json_start = ai_response.find('[')
        json_end = ai_response.rfind(']') + 1
        if json_start >= 0 and json_end > json_start:
            insights = json.loads(ai_response[json_start:json_end])
        else:
            insights = [{"title": "AI Analysis", "analysis": ai_response[:200], "action": "Review dashboard", "severity": "medium"}]

        return {"insights": insights, "data_summary": {"overdue_amount": overdue_amt, "collection_rate": (paid_bills/total_bills*100) if total_bills > 0 else 0, "open_complaints": open_complaints}}

    except json.JSONDecodeError:
        return {"insights": [{"title": "AI Analysis Available", "analysis": "Check your dashboard for detailed stats", "action": "Review all modules", "severity": "low"}], "data_summary": {"overdue_amount": overdue_amt, "collection_rate": (paid_bills/total_bills*100) if total_bills > 0 else 0, "open_complaints": open_complaints}}


# ═══════════════════════════════════════
# AI DATA ANALYSIS
# ═══════════════════════════════════════
@router.post("/analyze")
async def ai_analyze(request: Request, body: AnalyzeRequest):
    from auth_utils import get_current_user, require_role
    db = request.app.state.db
    user = await get_current_user(request, db)
    require_role("admin", "committee")(user)

    context_data = ""

    if body.analysis_type == "finance":
        bills = await db.bills.find().to_list(100)
        payments = await db.payments.find().to_list(100)
        expenses = await db.expenses.find({"status": "approved"}).to_list(100)
        context_data = f"""Financial Analysis Request:
Bills: {len(bills)} total, statuses: {json.dumps({s: len([b for b in bills if b.get('status')==s]) for s in ['pending','paid','overdue','partial']})}
Payments: {len(payments)} received
Expenses: {len(expenses)} approved, total: ₹{sum(e.get('amount',0) for e in expenses):,.0f}
Categories: {json.dumps({e.get('category','unknown'): sum(x.get('amount',0) for x in expenses if x.get('category')==e.get('category')) for e in expenses})}
"""
    elif body.analysis_type == "complaints":
        complaints = await db.complaints.find().to_list(200)
        context_data = f"""Complaint Analysis Request:
Total: {len(complaints)}
By status: {json.dumps({s: len([c for c in complaints if c.get('status')==s]) for s in ['created','assigned','in_progress','resolved','closed']})}
By category: {json.dumps({c.get('category','unknown'): len([x for x in complaints if x.get('category')==c.get('category')]) for c in complaints})}
By priority: {json.dumps({p: len([c for c in complaints if c.get('priority')==p]) for p in ['low','medium','high','urgent']})}
"""
    elif body.analysis_type == "visitors":
        visitors = await db.visitors.find().to_list(200)
        context_data = f"""Visitor Analysis Request:
Total: {len(visitors)}
By type: {json.dumps({t: len([v for v in visitors if v.get('visitor_type')==t]) for t in ['guest','delivery','service','cab']})}
By status: {json.dumps({s: len([v for v in visitors if v.get('status')==s]) for s in ['expected','checked_in','checked_out','rejected']})}
"""
    else:
        context_data = body.context or "General society analysis requested."

    prompt = f"""Analyze this society management data and provide:
1. Key findings (3-5 bullet points)
2. Trends or patterns
3. Actionable recommendations (2-3 specific actions)
4. Risk areas to watch

{context_data}

Be specific with numbers and percentages. Keep it concise."""

    ai_response = call_openrouter([
        {"role": "system", "content": "You are a society management data analyst. Provide clear, actionable analysis."},
        {"role": "user", "content": prompt}
    ])

    # Save analysis to audit
    from auth_utils import log_audit
    await log_audit(db, user["id"], user["email"], "ai_analysis_run", "ai", None, after={"type": body.analysis_type})

    return {"analysis": ai_response, "analysis_type": body.analysis_type}


# ═══════════════════════════════════════
# CONVERSATION HISTORY
# ═══════════════════════════════════════
@router.get("/conversations")
async def get_conversations(request: Request):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    convs = await db.ai_conversations.find(
        {"user_id": user["id"]},
        {"messages": {"$slice": -1}}
    ).sort("updated_at", -1).to_list(20)

    return [serialize_doc(c) for c in convs]


@router.delete("/conversations/{conv_id}")
async def delete_conversation(request: Request, conv_id: str):
    from auth_utils import get_current_user
    db = request.app.state.db
    user = await get_current_user(request, db)

    await db.ai_conversations.delete_one({"_id": ObjectId(conv_id), "user_id": user["id"]})
    return {"message": "Conversation deleted"}
