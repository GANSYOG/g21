# Society OS V5 — Product Requirements Document

## Product Vision
Operating System for Residential Societies — not a CRUD app, but a full-featured community management platform with AI intelligence.

## Tech Stack
- **Frontend**: Expo React Native (mobile + web)
- **Backend**: FastAPI (Python) 
- **Database**: MongoDB
- **AI**: OpenRouter API (NVIDIA Nemotron 3 Ultra 550B)
- **Auth**: JWT with bcrypt + role-based access control

## Core Modules (13 Modules)

### 1. Identity & Access
- 4 roles: Admin, Committee, Resident, Guard
- JWT authentication with brute-force protection
- Role-based permissions on all endpoints

### 2. Finance Engine (Double-Entry Ledger)
- Bills generation (single + bulk)
- Payment tracking with ledger entries
- Fund management (maintenance, sinking)
- Expense tracking with approval workflow
- Every financial action creates a ledger entry

### 3. Visitor & Security
- Visitor creation with pre-approval
- Guard check-in/check-out flow
- Visitor type categorization (guest, delivery, service, cab)

### 4. Complaint System
- Full ticket lifecycle: Created → Assigned → In Progress → Resolved → Closed
- Priority-based (low, medium, high, urgent)
- Auto-escalation via automation engine

### 5. Event System
- Flat-level and society events
- Risk scoring based on guest count
- Approval workflow for high-risk events

### 6. Parking Management
- 20 parking spots (car, bike, EV)
- Flat assignment and vehicle tracking
- Occupancy management

### 7. Staff Management
- Society staff tracking (watchman, cleaner, gardener, etc.)
- Shift management, salary tracking

### 8. Vendor Management
- External vendor contracts
- Service type categorization
- Contract period and amount tracking

### 9. Asset Management
- Society asset inventory (generator, pump, CCTV, fire safety, etc.)
- Purchase cost, warranty tracking
- Status lifecycle (active, maintenance, retired)

### 10. Facility Booking
- Community facilities (gym, party hall, court, garden)
- Online booking with conflict detection
- Fee-based and free facilities

### 11. Document Management
- Society documents, notices, minutes, rules
- Category-based organization
- Auto-notification on new documents

### 12. AI Intelligence Layer (OpenRouter + NVIDIA Nemotron)
- **AI Chat Assistant**: Conversational AI with society context and memory
- **AI Insights**: Automated analysis of financial data, complaints, visitors
- **AI Data Analysis**: Deep analysis by module (finance, complaints, visitors)
- Real AI responses powered by NVIDIA Nemotron 3 Ultra 550B via OpenRouter

### 13. Automation Engine
- Rule-based automation (overdue → penalty, complaint delay → escalate)
- Manual trigger for admin
- Event-driven actions

## Supporting Systems
- **Notification System**: In-app notifications with priority types
- **Audit Logging**: Full traceability of all actions
- **Dashboard**: Actionable insights (not just data display)
- **Seed Data**: Pre-populated with realistic demo data

## Credentials
See `/app/memory/test_credentials.md`

## API Endpoints
- Auth: /api/auth/*
- Finance: /api/finance/*
- Visitors: /api/visitors
- Complaints: /api/complaints
- Events: /api/events
- Community: /api/community/* (parking, staff, vendors, assets, facilities, bookings, documents, buildings)
- AI: /api/ai/* (chat, insights, analyze, conversations)
- Dashboard: /api/dashboard/*
- System: /api/notifications, /api/audit-logs, /api/automation/*
