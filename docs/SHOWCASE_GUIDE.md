# PlateSync — Viva & Project Showcase Guide

> **Plan Better. Waste Less. Share More.**  
> Technical demonstration script, architectural rationale, and viva Q&A for **PlateSync**.

---

## 1. Recommended Live Demonstration Sequence

### A. Public & Student Workflow (Waste Prevention)
1. **Landing Page (`/`)**: Highlight PlateSync's two pillars — *Waste Less* (45-minute pre-booking & demand forecasting) and *Share More* (*Beyond the Plate*).
2. **Public Menu & Nutrition (`/menu`, `/nutrition`)**: Show 7-day schedules, macro filters (*High Protein*, *High Fiber*, *Low Fat*), and allergen badges.
3. **Student Login (`/login`) & Dashboard (`/dashboard`)**:
   - Book/cancel a meal inside the 45-minute pre-booking window (`bookingStorage.js`).
   - Show **My Attendance**, **Meal Feedback** (attendance-gated 1–5 star ratings within 24h), **My Impact** (with link to `/beyond-the-plate`), and **Report Issue**.
   - Verify the floating **PlateSync AI** launcher is **hidden** for students.

### B. Admin Operational Workflow
4. **Live Demand (`Dashboard` -> `Live demand`)**:
   - Toggle **Demo Mode** on/off to show simulated baseline (`185/320/145/280`) + real confirmed bookings.
   - Show the deterministic formula: `CEIL(Bookings × 91%) + CEIL(Avg Past Actual × 10%)`.
   - Click **Analyze Demand** in **AI Preparation Recommendations**.
5. **Advanced Analytics (`Analytics` tab)**:
   - Filter by date range and toggle seeded demo history.
   - Show **PlateSync Intelligence** (Generate, Refresh, Close `X`, Reopen cached insights, and `Outdated` badge when filters change).
6. **Inventory Management (`Inventory Management` tab)**:
   - Demonstrate manual stock addition/consumption and atomic meal-wise ingredient deduction.
   - Show **AI Inventory Assistant** deterministic forecasts (7/14/30d period, 3/7/14/30d target coverage, Demo Consumption toggle, sortable restocking list, missing-cost `N/A` handling) + Gemini interpretation.
7. **Meal Feedback (`Meal Feedback` tab)**:
   - Show 7 KPIs, 6 Recharts visualizations, anonymized reviews, and **AI Feedback Summary**.
8. **Beyond the Plate (`/beyond-the-plate`)**:
   - Switch between Guest/Student/Admin views.
   - Register a surplus batch with mandatory safety assessment (unserved food only), discover nearby organizations via OpenStreetMap Overpass + Leaflet, run rule-based partner recommendations (30% distance, 25% capacity, 20% pickup, 15% history, 10% availability), allocate across multiple partners, walk through lifecycle transitions (`Awaiting Acceptance` -> `Delivered`), and run **AI Community Impact Insights**.
9. **Conversational PlateSync AI & Reports Center**:
   - Open the floating **PlateSync AI** drawer, ask a cross-module question (*"What should I prioritize today?"*), ask a follow-up (*"How much will restocking cost?"*), and test **New Chat** / **Clear**.
   - In **Reports**, generate **AI Executive Summary**, enable **Include AI Summary in PDF**, and download both PDF and CSV reports.

---

## 2. Key Architectural Decisions (Viva Talking Points)

- **Why React 19 + Vite 8?** Fast HMR, clean component modularity, Redux Toolkit for auth state, Context API for notifications/toasts, and zero-backend academic portability.
- **Why Vercel Serverless Functions (`/api/ai/analyze`)?** Keeps `GEMINI_API_KEY` strictly server-side so credentials are never bundled into frontend JavaScript.
- **Why Deterministic Calculations + AI Interpretation?** JavaScript computes all authoritative numbers (attendance conversion, 10% safety buffer, inventory coverage, purchase costs, waste %, rescue rate). Gemini explains patterns and suggests actions without inventing operational records or overriding math.
- **Why 30-Minute AI Caching (`aiCache.js`)?** Fingerprints `{ analysisType, context, filters, model, includeDemoData, promptVersion }` in `localStorage` so repeated views or reopened `X`-dismissed panels reuse results without redundant Gemini API calls.
- **How Demo Data Differs from Actual Data:** Demo records are tagged (`source: 'demo'`), kept logically separated from operational counts/inventory deductions, and clearly labelled in UI badges, AI contexts, and PDF exports.

---

## 3. Likely Viva Questions & Concise Answers

1. **Q: Why not call Gemini directly from React?**  
   *A:* Any API key in frontend code (`VITE_*`) is visible in the browser bundle. Routing through `/api/ai/analyze` keeps `GEMINI_API_KEY` on the server and enforces payload limits, prompt templates, and rate limiting.
2. **Q: Can AI accidentally deduct stock or approve food safety?**  
   *A:* No. All 7 AI features are strictly read-only and advisory. Inventory mutations, safety assessments, partner verifications, and delivery confirmations require explicit admin actions.
3. **Q: What happens if `GEMINI_API_KEY` is missing or Gemini returns HTTP 429/503?**  
   *A:* Every core PlateSync module (booking, attendance, demand forecasting, waste analytics, inventory, reports, Beyond the Plate) continues working normally; only the optional AI panel displays a sanitized error state.
4. **Q: What are the main limitations of the current prototype?**  
   *A:* Operational data is stored in browser `localStorage` (device/browser-local, no cross-device sync), frontend login roles are UI-level rather than database-backed RBAC, and in-memory serverless rate limiting is per-instance unless paired with Vercel Firewall/Redis.
