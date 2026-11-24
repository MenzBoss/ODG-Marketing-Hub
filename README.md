# ODG Marketing Hub — Marketing KPI & Lead Pipeline Tracking System (MERN + TypeScript)

A production-quality **Marketing Attribution, Sales Pipeline, and KPI Intelligence Platform** built with the **MERN Stack (MongoDB, Express.js, React, Node.js)** in **TypeScript (strict mode)** for **ODG Vehicle Tracking (GPS) Solutions & Enterprise IT Support Services**.

It enables management and marketing teams to answer:
> *"Which marketing avenue is actually bringing in paying customers, and is our marketing getting better month over month?"*

---

## 1. Key Capabilities

- **17+ Seeded Marketing Channels (Lead Sources):** Facebook, Instagram, TikTok, WhatsApp, LinkedIn, X/Twitter, YouTube, Google/SEO, Website Form, Phone Call (Inbound), Cold Call (Outbound), Walk-in, Referral, Flyers/Billboards, Radio/TV, Events/Exhibitions, and Other — with live lead, conversion, revenue, and spend metrics.
- **Campaigns & Spend Logging:** Create channel-linked campaigns, track budget utilization, and log dated spend entries to compute **Cost per Lead (CPL)**, **Cost per Acquisition (CPA)**, and **Marketing ROI (%)**.
- **7-Stage Sales Pipeline (Kanban + Table Views):**
  `New Enquiry → Contacted → Qualified → Demo/Quotation Sent → Negotiation → Won (Converted) → Lost`
  - Drag-and-drop **Kanban board** and accessible, sortable, filterable **Table view** with column toggles.
  - Full **Stage History** tracking (`fromStage → toStage`, who, when, and duration in previous stage in days).
  - Enforces a mandatory **Loss Reason** (`Price`, `Competitor`, `No Response`, `Not Ready`, `Other`) when marking a lead `Lost`.
  - Real-time **Duplicate Detection** on phone number and email address.
- **Activities & Follow-Up Queue:** Log calls, WhatsApp messages, emails, meetings, GPS demos, site visits, quotations, and notes; schedule follow-up reminders categorized into **Overdue**, **Due Today**, **Upcoming**, and **Completed** queues.
- **MongoDB Aggregation KPI Engine & Dashboards:**
  - **Executive Dashboard:** 12 KPI cards with period-over-period change (`▲/▼ %`), Recharts trend charts (`Daily`, `Weekly`, `Monthly`), channel bar/donut charts, pipeline conversion funnel, channel ROI ranking table, top officers/campaigns, and overdue/stale lead alerts.
  - **Marketing Officer Dashboard:** Personal conversion metrics, team average benchmark, personal follow-up queue, and pipeline breakdown.
- **Monthly & Quarterly KPI Targets:** Set and track **Actual vs. Target** attainment overall, per marketing channel, and per marketing officer.
- **9 Exportable Reports (PDF, Excel `.xlsx`, CSV):**
  1. Marketing Performance Summary (Period vs. Previous Period)
  2. Channel Performance & ROI Report
  3. Campaign Spend vs. Results Report
  4. Sales Pipeline & Stage Aging Report
  5. Marketing Officer Performance Report
  6. Lead Source Month-over-Month Trend Report
  7. Lost Leads & Attrition Analysis
  8. Follow-up & Sales Activity Report
  9. Customer / Lead Master List Export
  - Includes **Saved Report Filter Presets**.
- **Admin, Security & Governance:**
  - 4-Tier Role-Based Access Control (**Admin**, **Marketing Manager**, **Marketing Officer**, **Viewer / Executive**) enforced on both backend middleware and frontend route guards.
  - **CSV Bulk Lead Import** with interactive column mapping, validation preview, and duplicate skipping.
  - **Configurable System Settings** (Currency, Timezone, Stale Lead Threshold, Service Types, Loss Reasons, Pipeline Stage Colors).
  - **Immutable Audit Logs** and **Soft-Delete Trash & Restore**.

---

## 2. Project Architecture

```text
ODG Marketing Hub/
├── client/                  # React 18 + Vite + TypeScript + Tailwind CSS + Recharts
│   ├── src/
│   │   ├── api/             # Axios instance with automatic JWT refresh interceptor
│   │   ├── components/      # AppShell, RoleGuard, Modal (<dialog>), CsvImportModal
│   │   ├── context/         # AuthContext, ThemeContext (light/dark/system), ToastContext
│   │   ├── pages/           # Auth, Dashboard, Leads, Channels, Campaigns, FollowUps, Targets, Reports, Admin
│   │   ├── types/           # Strict TypeScript interfaces
│   │   └── utils/           # Currency, date, and badge formatters
│   └── Dockerfile
├── server/                  # Node.js + Express + TypeScript + Mongoose + PDFKit + ExcelJS
│   ├── src/
│   │   ├── config/          # Zod env config, MongoDB connection (+ embedded fallback), Winston, OpenAPI spec
│   │   ├── controllers/     # Thin HTTP handlers
│   │   ├── middlewares/     # JWT auth, RBAC, Zod validation, NoSQL sanitizer, rate limiting
│   │   ├── models/          # 10 Mongoose schemas with compound indexes
│   │   ├── routes/          # /api/v1/* modular endpoints + /api/v1/docs Swagger UI
│   │   ├── services/        # Business logic, MongoDB aggregation KPI engine, PDF/Excel/CSV builders
│   │   ├── seed/            # 6-month ~300-lead realistic demo seed script
│   │   └── utils/           # Pure KPI formulas, JWT helpers, API response envelope
│   ├── tests/               # Jest + Supertest unit and integration test suites
│   └── Dockerfile
├── docker-compose.yml       # Full-stack MongoDB + Server + Nginx Client container orchestration
├── KPI_DEFINITIONS.md       # Exact mathematical formulas & aggregation rules
└── README.md
```

---

## 3. Quick Start (Local Development)

### Prerequisites
- **Node.js** `v18+` (tested on `v22` / `v24`) and **npm**
- **MongoDB**: Local `mongod` (`mongodb://127.0.0.1:27017/odg_marketing_hub`), MongoDB Atlas URI, **or zero-config embedded MongoDB** (when `USE_IN_MEMORY_DB_FALLBACK=true` in `server/.env`, the server automatically starts an **in-memory** MongoDB instance if local port `27017` is not reachable, and auto-seeds the demo data). ⚠️ In-memory data is **reset every time the server restarts** — install MongoDB locally or set `MONGODB_URI` to a MongoDB Atlas connection string to keep your data.

### Step 1: Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### Step 2: Configure Environment Variables
Both `.env` files are pre-configured out of the box from `.env.example`:

- **`server/.env`** (see `server/.env.example`):
  ```env
  NODE_ENV=development
  PORT=5050
  MONGODB_URI=mongodb://127.0.0.1:27017/odg_marketing_hub
  USE_IN_MEMORY_DB_FALLBACK=true
  CLIENT_URL=http://localhost:5173
  JWT_ACCESS_SECRET=odg_super_secret_access_key_change_in_production_2026
  JWT_REFRESH_SECRET=odg_super_secret_refresh_key_change_in_production_2026
  JWT_ACCESS_EXPIRES_IN=15m
  JWT_REFRESH_EXPIRES_IN=7d
  DEFAULT_CURRENCY_CODE=USD
  DEFAULT_CURRENCY_SYMBOL=$
  DEFAULT_TIMEZONE=UTC
  ```
- **`client/.env`** (see `client/.env.example`):
  ```env
  VITE_API_BASE_URL=/api/v1
  ```

### Step 3: Seed the 6-Month ~300-Lead Demo Dataset (Optional — Auto-Seeds on First Boot)
```bash
npm run seed
```
*(Note: Starting the server in development mode also automatically seeds the 300-lead 6-month dataset if the database has fewer than 50 leads.)*

### Step 4: Start Backend & Frontend
Open two terminals at the project root:

**Terminal 1 — Backend API (`http://localhost:5050/api/v1`):**
```bash
npm run dev:server
```

**Terminal 2 — React Frontend (`http://localhost:5173`):**
```bash
npm run dev:client
```

---

## 4. Demo Credentials (RBAC Roles)

All demo accounts use password: **`Password123!`** (also clickable as one-click autofill buttons on the `/login` page):

| Role | Email | Password | Permissions |
|---|---|---|---|
| **Admin** | `admin@odgmarketing.com` | `Password123!` | Full access: users, channels, campaigns, targets, settings, all reports, audit logs, trash restore |
| **Marketing Manager** | `manager@odgmarketing.com` | `Password123!` | View/manage all leads & KPIs, set targets, manage campaigns/channels, assign leads, run all reports |
| **Marketing Officer 1** | `kofi@odgmarketing.com` | `Password123!` | Create & manage own leads, log activities/follow-ups, log campaign spend, view personal & team KPIs |
| **Marketing Officer 2** | `abena@odgmarketing.com` | `Password123!` | Create & manage own leads, log activities/follow-ups, log campaign spend, view personal & team KPIs |

---

## 5. API Documentation (Swagger / OpenAPI 3.0)

When the backend server is running locally:
- **Interactive Swagger UI:** `http://localhost:5050/api/v1/docs`
- **Raw OpenAPI 3.0 JSON Spec:** `http://localhost:5050/api/v1/docs.json`
- **Healthcheck Endpoint:** `http://localhost:5050/api/v1/health`

---

## 6. Running Automated Tests & Production Builds

```bash
# Run full Jest + Supertest unit & integration test suite (5 suites, 36 tests)
npm test

# Build TypeScript backend + Vite production frontend
npm run build
```

---

## 7. Docker & Production Deployment

To run the entire stack (`MongoDB 7.0` + `Express API Server` + `Nginx React Client`) in Docker containers:

```bash
docker compose up --build -d
```

- **Frontend Web App:** `http://localhost:8080`
- **Backend API & Swagger Docs:** `http://localhost:5000/api/v1/docs`
- To seed the container database with the 300-lead dataset:
  ```bash
  docker exec -it odg-server npx tsx src/seed/seed.ts
  ```
