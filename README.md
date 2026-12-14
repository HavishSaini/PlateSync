# 🍽️ PlateSync

> **Smart Hostel Mess Meal Management — Zero Guesswork. Less Waste. Informed Dining.**

PlateSync is a modern cafeteria and hostel mess management web application built for universities. It connects students and mess administrators through **time-gated meal pre-booking**, **real-time dynamic menu updates**, **deep nutritional & allergen transparency**, and **automated waste analytics**.

---

## 🌟 The Problem

Hostel messes cook in bulk based on rough assumptions, producing significant food waste daily (~194 kg across meals) or sudden shortages:

| Meal Period | Serving Time | Estimated Daily Waste |
| :--- | :--- | :--- |
| **Breakfast** | 08:00 AM – 10:00 AM | ~60 kg |
| **Lunch** | 12:30 PM – 02:30 PM | ~60 kg |
| **Snacks** | 05:00 PM – 06:30 PM | ~14 kg |
| **Dinner** | 07:30 PM – 09:30 PM | ~60 kg |

The root cause is a lack of advance headcounts and disconnected communication between students and kitchen operators. PlateSync bridges that gap.

---

## ✨ Features & Modules

### 👨‍🎓 Student Portal
- **45-Minute Pre-Booking Window** — Confirm or cancel upcoming meals within the 45 minutes before serving begins (`07:15` for Breakfast, `11:45` for Lunch, etc.).
- **Live Menu & Countdown** — Real-time indicator for active/upcoming meals, countdown timers, and serving schedules.
- **Nutrition & Allergen Guide** —
  - Detailed macronutrients per dish: Calories, Protein (g), Carbohydrates (g), Fiber (g), and Fat (g).
  - Quick-filter pills: **High Protein**, **High Fiber**, and **Low Fat**.
  - Interactive Allergen Safety Shield: instantly flag dishes containing Dairy, Gluten, Nuts, Soy, etc.
- **My Impact Dashboard** — Track personal attendance, meals saved from waste, and equivalent CO₂ footprint reductions.
- **Issue Reporting Hub** — Submit quality, hygiene, or shortage complaints with photos, priority levels, and track administrative resolution in real-time.
- **Meal Feedback & Ratings** —
  - Attendance-gated 1–5 star ratings across 5 required categories (*Overall Experience*, *Taste*, *Food Quality*, *Hygiene*, *Portion Size*) plus optional written feedback (up to 500 characters).
  - Unlocks only after an attended meal's serving period ends and stays editable within a 24-hour window (`FEEDBACK_WINDOW_HOURS`), storing historical served menu snapshots.
  - Deduplicated **Notification Center** reminders generated when an attended meal ends while the app is active or reopened.

### 🧑‍🍳 Mess Admin Portal
- **Live Demand Forecasting** — Real-time verified confirmed booking counts from centralized `bookingStorage.js` (`plateSyncBookingRecords`) per meal and date, combined with the 91% expected attendance rate and 10% historical actual attendance safety buffer.
- **Centralized Booking & Attendance Architecture** —
  - Per-student, date-isolated booking records (`confirmed` / `cancelled`) with timestamps and preserved cancellation history.
  - Idempotent migration of legacy `plateSyncBookings` meal-ID arrays into `plateSyncLegacyBookings` without fabricating student identities or dates.
  - Roll-number attendance check-ins automatically tagged as `Booked` or `Walk-in`, feeding live session snapshots and same-origin multi-tab sync (`plateSyncBookingUpdate`, `storage` events).
  - *Frontend-only limitation*: All persistence runs locally in the browser (`localStorage`), so cross-device synchronization and server-enforced authorization are not supported.
- **Dynamic Menu Management** —
  - Safely edit upcoming meal menus for the next eligible meal.
  - Automatic time-locking once student pre-booking commences to protect kitchen prep integrity.
  - Date-isolated overrides (`YYYY-MM-DD_mealId`) preventing today's completed meals from bleeding into tomorrow's schedule.
- **Attendance Marker** — Roll-number-based check-in system for cafeteria staff at dining counters with persistent `localStorage` session logs and duplicate check-in prevention.
- **Advanced Analytics** — Interactive Recharts-powered analytics suite featuring:
  - **KPI Overview** (total bookings, actual attendance, attendance %, food cooked, food wasted, and waste %).
  - **Meal Performance** comparisons across Breakfast, Lunch, Snacks, and Dinner with Most/Least Popular Meal highlights.
  - **Food Waste Analytics** with validated waste logging, auto-calculated utilization %, meal-wise/trend charts, and reduction insights.
  - **Historical Trends & Date-Range Filters** (`Today`, `Last 7 days`, `Last 30 days`, `This month`, `Custom`) with Daily/Weekly views.
  - **Sustainability Impact** estimates (food saved, CO₂e avoided, water footprint saved) with transparent methodology disclosures and Demo vs. Admin data separation.
- **Admin Issue Resolution Center** — Review, filter, update statuses (*Open ➔ In Progress ➔ Resolved*), and post official admin remarks on student issue tickets.
- **Admin Meal Feedback Dashboard** — View 7 satisfaction KPIs, 6 Recharts visualizations (trends, meal-wise averages, category averages, 1–5★ distribution, volume, sentiment), filters, and read-only reviews with student identities hidden in the UI and downloadable **Meal Feedback Report** (PDF/CSV). (*Frontend-only privacy limitation*: hiding student PII in the UI/reports does not provide cryptographic anonymity or cross-device sync in browser `localStorage`.)
- **Reports Center (Downloadable PDF & CSV Reports)** —
  - **9 Supported Report Types**: *Meal Booking Report*, *Attendance Report*, *Food Waste Report*, *Inventory Report* (current snapshot), *Stock Transaction Report*, *Meal Consumption Report*, *Sustainability Report*, *Issue Report*, and *Comprehensive Mess Operations Report*.
  - **Export Formats**: Client-side **PDF** generation (`jspdf`, `jspdf-autotable`, `html2canvas`) with A4 auto-orientation, repeated table headers, page numbers, and chart snapshots; native **CSV** generation with UTF-8 BOM and formula-injection protection.
  - **Contextual Filters**: Local calendar date ranges (*Today*, *Yesterday*, *Last 7 days*, *Last 30 days*, *This month*, *Last month*, *Custom*), meal filters, inventory category/stock status, transaction type/source, and issue status/priority.
  - **Demonstration Data Handling**: Disabled by default; when enabled, demo records are explicitly tagged in previews, PDF notices, and CSV `Data Source` columns.
  - **Report History**: Lightweight metadata stored in `localStorage` (`plateSyncReportHistory`) with one-click regeneration against current data and history clearing without touching operational records.
  - **Frontend-Only Limitations**: All reporting runs read-only in the browser against `localStorage`; unavailable historical fields (such as student-level booking/cancellation timestamps or historical inventory snapshots) are surfaced transparently as `N/A`.

### 🔔 System-Wide Real-Time Notifications
- **Broadcast Notification Engine** — When an admin saves a menu change or updates nutrition records, an event broadcast dispatches to all student notification centers and displays toast popups.
- **Bell Notification Center** — Dedicated notification history panel with unread badge counters, time-ago formatting, category tags, and action shortcuts.

### 📖 "How to Use" Interactive Guide
- Accessible directly from the top-right hamburger menu and navigation bar.
- Role-specific step-by-step interactive workflows for both **Students** and **Mess Admins**.
- Reference guide for meal timings and booking windows.
- Collapsible FAQ addressing common booking, menu duration, and allergy questions.

### ✉️ Mess Administration Contact Hub
- Interactive contact form with local message persistence and category triage.
- Campus office location, direct administration support email, and emergency contact details.
- Working dining hall operating hours and support response SLAs.

### 🌓 Premium Dual-Theme System
- Light and dark themes built using bespoke CSS design tokens with instantaneous toggling.
- Dark theme designed with deep charcoal backgrounds (`#101716`, `#151D1B`), elevated cards (`#1B2422`, `#222D29`), emerald accents (`#36B887`), and warm ambient amber highlights (`#D9B879`).

---

## 🧭 App Navigation & Routes (React Router SPA)

| Route Path | Key Purpose | Access / Guard |
| :--- | :--- | :--- |
| `/` | Landing page showcasing sustainability metrics, meal booking blueprint, and live demand preview. | Public |
| `/menu` | Full 7-day weekly schedule with date-specific overrides. | Public |
| `/nutrition` | Dietary breakdown, macro filters (High Protein / High Fiber / Low Fat), and interactive allergen shields. | Public |
| `/how-to-use` | Comprehensive interactive operational guide and FAQs for students and mess managers. | Public |
| `/beyond-the-plate` | **Beyond the Plate**: Surplus food redistribution mission, community impact, partner showcase, and admin surplus/donation management. | Public (role-enhanced for Students & Admins) |
| `/contact` | Mess administration contact form with campus office hours, phone, and inquiry dispatch. | Public |
| `/login` | User authentication via Chitkara university email (`@chitkara.edu.in`). | Guest only (auto-redirects to `/dashboard` if logged in) |
| `/signup` | Multi-role account registration with live password requirement validation. | Guest only (auto-redirects to `/dashboard` if logged in) |
| `/dashboard` | Student meal bookings & sustainability impact or Mess Admin demand forecasting & menu management. | **Protected Route** (redirects guests to `/login`) |
| `/notifications`| Notification center with real-time alerts, unread counts, and category badges. | **Protected Route** (redirects guests to `/login`) |

---

## 🛠️ Tech Stack & Architecture

- **Frontend Core:** [React 19](https://react.dev/) (Functional components, custom hooks, and modern hooks discipline)
- **Routing & Navigation:** [React Router 7](https://reactrouter.com/) (`BrowserRouter`, declarative `<Routes>`, `<Route>`, `<NavLink>`, `<Link>`, and state-aware `<ProtectedRoute>` route guards)
- **Global State Management:** [Redux Toolkit (RTK)](https://redux-toolkit.js.org/) + `react-redux`
  - Centralized store configuration (`configureStore`)
  - Authentication & session slice (`authSlice`) with Immer immutability and `localStorage` synchronization
  - Redux DevTools enabled for time-travel debugging
- **Context API & Events:** React Context (`NotificationContext`, `ToastContext`) + Custom Event-driven bus (`plateSyncMenuUpdate`, `plateSyncNotificationAdded`)
- **Tooling & Bundler:** [Vite 8](https://vite.dev/) (Instant HMR and production bundle optimization)
- **Typography & Icons:** [Inter Variable Font](https://fontsource.org/fonts/inter) + [Font Awesome](https://fontawesome.com/) icons
- **Data Visualization & Export:** [Recharts](https://recharts.org/) (Responsive bar, line, and donut charts) + [jsPDF](https://github.com/parallax/jsPDF) / `jspdf-autotable` / `html2canvas` (Client-side PDF & CSV report exports)
- **Styling:** Premium Vanilla CSS with tailored design tokens, modern charcoal & emerald dark mode palette, glassmorphism, and responsive clamp typography
- **Linter & Static Analysis:** [Oxlint](https://oxc.rs/) (High-performance Rust-based linter)

---

## 📁 Project Directory Structure

```
PlateSync/
├── public/                       # Favicon and static assets
├── src/
│   ├── App.jsx                   # Central declarative router (<Routes>, <Route>) & theme coordinator
│   ├── App.css                   # Global shell styles
│   ├── index.css                 # CSS variables, color tokens, and base typography resets
│   ├── main.jsx                  # React DOM entry point (<Provider>, <BrowserRouter>)
│   ├── store/                    # Redux Toolkit store architecture
│   │   ├── index.js              # Central Redux store configuration
│   │   └── slices/
│   │       └── authSlice.js      # User authentication slice (login, logout, updateUser)
│   ├── components/
│   │   ├── common/
│   │   │   ├── Navbar.jsx        # Navigation bar with NavLinks, active indicator & theme switch
│   │   │   ├── Navbar.css
│   │   │   ├── Footer.jsx        # Application footer with React Router Links
│   │   │   ├── Footer.css
│   │   │   ├── ProtectedRoute.jsx# State-aware route guard with redirect memory
│   │   │   ├── HowToUse.jsx      # Interactive guide page (Students & Admins)
│   │   │   ├── HowToUse.css
│   │   │   ├── ContactUs.jsx     # Contact administration inquiry view
│   │   │   └── ContactUs.css
│   │   ├── home/                 # Landing page
│   │   ├── dashboard/            # Student & Admin operational dashboard
│   │   ├── beyondThePlate/       # Beyond the Plate surplus redistribution, discovery, lifecycle & impact
│   │   ├── analytics/            # Advanced AnalyticsView & charts (Recharts)
│   │   ├── inventory/            # Hybrid Inventory Management module
│   │   ├── feedback/             # Student & Admin Meal Feedback & Ratings module
│   │   ├── reports/              # Admin Reports Center (PDF & CSV exports, preview, history)
│   │   ├── menu/                 # Weekly mess menu view
│   │   ├── nutrition/            # Nutrition & allergen filtering view
│   │   ├── notifications/        # NotificationCenter & ToastContainer
│   │   ├── issues/               # IssueReportView & AdminIssueView
│   │   ├── login/                # Authentication views with Redux dispatch & redirect memory
│   │   ├── signup/
│   │   └── shared/               # Reusable components (MealCard, etc.)
│   ├── context/
│   │   ├── NotificationContext.jsx # Notification persistence & unread state
│   │   └── ToastContext.jsx        # Dynamic toast dispatch system
│   └── utils/
│       ├── menuStorage.js        # Menu data, date-bound overrides & broadcast queue
│       ├── bookingStorage.js     # Centralized student/date booking records & legacy migration
│       ├── attendanceStorage.js  # Demand forecasting & attendance records
│       ├── analyticsStorage.js   # Analytics persistence, waste logs & sustainability calculations
│       ├── inventoryStorage.js   # Inventory, stock transactions & meal consumption storage
│       ├── feedbackStorage.js    # Attendance-gated meal feedback, 24h window & satisfaction metrics
│       ├── donationStorage.js    # Surplus batches, safety assessments, multi-partner allocations & lifecycle
│       ├── donationPartnerStorage.js # Donation partner directory, verification workflow & archiving
│       ├── partnerDiscoveryService.js # OpenStreetMap Overpass discovery adapter, caching & Haversine distance
│       ├── donationRecommendation.js # Rule-based eligibility filtering & weighted partner matching
│       ├── reportData.js         # Read-only report aggregation, filtering & limitations
│       ├── pdfExport.js          # Client-side A4 PDF generation (jsPDF + autoTable)
│       ├── csvExport.js          # Native UTF-8 CSV export with formula-injection protection
│       ├── reportHistoryStorage.js # Lightweight report history metadata persistence
│       └── reportsStorage.js     # Issue reporting & resolution tracking
├── package.json
└── vite.config.js
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** (v18.0.0 or later)
- **npm** (v9.0.0 or later)

### Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/HavishSaini/PlateSync.git
   cd PlateSync
   ```

2. **Install project dependencies:**
   ```bash
   npm install
   ```

3. **Start local development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

4. **Lint and production build checks:**
   ```bash
   npm run lint     # Check code formatting & React rules with Oxlint
   npm run build    # Compile production bundle to /dist
   npm run preview  # Preview production build locally
   ```

---

## ⏱️ Meal Timings & Booking Windows

| Meal | Serving Hours | 45-Min Booking Window |
| :--- | :--- | :--- |
| **🥐 Breakfast** | 08:00 AM – 10:00 AM | **07:15 AM – 08:00 AM** |
| **🍛 Lunch** | 12:30 PM – 02:30 PM | **11:45 AM – 12:30 PM** |
| **☕ Snacks** | 05:00 PM – 06:30 PM | **04:15 PM – 05:00 PM** |
| **🍲 Dinner** | 07:30 PM – 09:30 PM | **06:45 PM – 07:30 PM** |

---

## 🤝 Beyond the Plate (*Plan Better. Waste Less. Share More.*)

> **"Good food deserves a second chance."**

**Beyond the Plate** is PlateSync's second core pillar. While smart pre-booking and demand forecasting reduce unnecessary cooking, **Beyond the Plate** provides a structured, safety-first workflow to redistribute safe, unserved surplus food to eligible community partners (NGOs, food banks, orphanages, old age homes, community kitchens, and homeless shelters).

### Route & Role-Based Experiences (`/beyond-the-plate`)
- **Public / Guest View**: Mission overview, 7-step workflow, measured Community Impact KPIs, public partner showcase (without private contact details), and recent confirmed contributions.
- **Student View**: All public content plus weekly/monthly Community Impact trends, meal-wise contribution summaries, detailed public-safe completed donation history, and responsible booking awareness (linked from *My Impact* without adding a Student Dashboard tab).
- **Admin View**: Embedded **Donation Management** workspace inside `/beyond-the-plate` with 6 sub-sections (*Overview*, *Register Surplus*, *Active Donations*, *Donation Partners*, *Discover Nearby*, *Donation History*) — kept outside the main Admin Dashboard tabs.

### Core Workflow & Architecture
1. **Surplus Registration & Mandatory Food Safety Assessment** (`donationStorage.js`):
   - Staff record measured surplus items (kg), preparation/assessment times, storage conditions, packaging, dietary classification, allergens, and a staff-determined `safeUseDeadline`.
   - Enforces confirmation that food was **never served to consumers** (plate waste is never eligible). Records staff assessments without claiming independent regulatory certification.
2. **Donation Partner Management & Verification** (`donationPartnerStorage.js`):
   - Tracks organization categories, capacity (kg), pickup/delivery support, dietary/allergen constraints, and explicit verification states (`Potential Partner`, `Verification Pending`, `Verified`, `Temporarily Unavailable`, `Archived`) requiring contact, cooked-food acceptance, and handling confirmations.
3. **Hybrid Partner Discovery** (`partnerDiscoveryService.js` + Leaflet):
   - Combines the registered partner directory with an OpenStreetMap Overpass API discovery adapter (`Discover Nearby`) around a configurable campus location and radius (2 / 5 / 10 / 20 km), using Haversine straight-line distance (labelled approximate) and duplicate-import prevention. Discovered organizations always enter as unverified `Potential Partner` records.
4. **Rule-Based Partner Recommendation & Multi-Partner Allocation** (`donationRecommendation.js`):
   - Applies mandatory safety/eligibility exclusions first (verified status, availability, food category, dietary restrictions, safe-use window, capacity, pickup/delivery feasibility), then ranks eligible partners using configurable weights (**Distance 30%**, **Capacity 25%**, **Pickup/Delivery 20%**, **Past Donations 15%**, **Availability 10%**) and suggests multi-partner splits.
5. **Validated Donation Lifecycle & Quantity Reconciliation**:
   - Enforces `VALID_DONATION_TRANSITIONS` across `Awaiting Acceptance`, `Accepted`, `Partially Accepted`, `Ready for Pickup`, `In Transit`, `Delivered`, `Rejected`, `Cancelled`, and `Expired`.
   - Supports partial acceptance and partial delivery with item-level reconciliation; expired or unsuitable quantities move to `discardedKg` and are never returned to available stock.
6. **Community Impact & Demo Mode**:
   - Estimates meal equivalents at **`0.4 kg` per meal equivalent** (explicitly labelled as an estimate, never "verified people fed").
   - Includes a persistent, toggleable **Demo Mode** (enabled by default on first use) with clearly labelled `source: 'demo'` records logically separated from operational records.
7. **Analytics, Reports & Notifications Integration**:
   - **Advanced Analytics & Sustainability** (`analyticsStorage.js`, `AnalyticsView.jsx`): Reconciles prepared, mess-consumed, registered surplus, confirmed donated, pending, and discarded food without double-counting legacy `cooked - wasted` consumption logs.
   - **Reports Center** (`reportData.js`): Adds the **Beyond the Plate Report** (PDF/CSV with partner, category, status, meal, date, and demo filters) and a summarized Beyond the Plate section in the **Comprehensive Mess Operations Report**.
   - **Notification Center** (`NotificationContext.jsx`): Evaluates deduplicated alerts while the app is active or reopened (awaiting allocation, pending acceptance, near-deadline, expired, delivery confirmed, and student community milestones).

### Storage Keys, Dependencies & Limitations
- **Dependencies**: `leaflet` (interactive discovery map), `recharts`, `jspdf`, `jspdf-autotable`, `html2canvas`.
- **Storage Keys**: `plateSyncSurplusBatches`, `plateSyncSafetyAssessments`, `plateSyncDonationPartners`, `plateSyncDonationAllocations`, `plateSyncDonationRecords`, `plateSyncDonationDemoPrefs`, `plateSyncCampusLocation`.
- **Current Limitations & Future Backend Requirements**: Because PlateSync runs entirely in browser `localStorage`, role checks are UI-level only (not secure server authorization), records are not synchronized across devices, deliveries are admin-recorded rather than independently verified by recipients, and background push notifications are not supported. Production deployment requires a backend API, database-backed transactions, server-enforced RBAC, independent partner acknowledgement tokens, and regulatory food-safety compliance review.

---

## 🤖 AI Architecture & Deployment (Phase 1)

PlateSync integrates **Google Gemini** (`@google/genai`) through a shared, privacy-conscious architecture designed for **Vercel** deployment while keeping all deterministic JavaScript calculations as the single source of truth.

### Architecture Overview
- **Serverless Endpoint (`api/ai/analyze.js`)**: Vercel Serverless Function (`POST /api/ai/analyze`) that holds `GEMINI_API_KEY` exclusively on the server, selects server-controlled prompt templates per `analysisType` (`analytics`, `inventory`, `demand`, `feedback`, `donations`, `assistant`, `report-summary`), enforces structured JSON output (`responseMimeType: 'application/json'`), validates payloads (`<= 64 KB`, question `<= 500` chars, `maxOutputTokens: 1200`, `25s` timeout), and wraps untrusted user text in delimiters.
- **Data Minimization (`src/utils/aiDataPreparation.js`)**: Aggregates compact operational summaries from existing storage modules (`analyticsStorage.js`, `inventoryStorage.js`, `attendanceStorage.js`, `bookingStorage.js`, `feedbackStorage.js`, `donationStorage.js`) while excluding passwords, student emails/names/roll numbers, private donation partner contacts, beneficiary details, and verification documents.
- **Shared Frontend Client (`src/utils/aiService.js`)**: Handles `fetch('/api/ai/analyze')`, `AbortController` timeouts/cancellation, in-flight request deduplication, schema validation, and explicit admin-triggered requests (never auto-calling Gemini on render).
- **30-Minute Caching (`src/utils/aiCache.js`)**: Caches sanitized AI responses in `localStorage` (`plateSyncAiCache`) keyed by analysis type, data fingerprint, filters, model, demo preference, and prompt version.
- **Connection Test (`AIConnectionTestPanel.jsx`)**: Embedded in Admin Analytics to verify live `/api/ai/analyze` connectivity with a minimal fixed test payload.

### Phase 2 AI Modules (Advisory Intelligence)
- **PlateSync Intelligence (`AIAnalyticsInsights.jsx` in `AnalyticsView.jsx`)**: Generates executive summaries, key findings, priority-tagged recommendations, warnings, and data limitations from the active date-range and demo-mode filters, including a compact **Test Connection** button.
- **AI Preparation Recommendations (`AIDemandInsights.jsx` in Live Demand)**: Interprets confirmed vs. simulated bookings, the 91% historical attendance rate, and the 10% safety buffer without overriding deterministic serving formulas.
- **AI Feedback Summary (`AIFeedbackInsights.jsx` in Admin Meal Feedback)**: Summarizes overall sentiment, recurring positive/negative themes, and category/meal observations from anonymized, PII-scrubbed feedback.
- **AI Community Impact Insights (`AIDonationInsights.jsx` in Beyond the Plate Admin Overview)**: Analyzes surplus rescue trends and coordination opportunities without approving safety assessments, verifying partners, or confirming deliveries.
- **UI Components (`src/components/ai/`)**: Shared `AIInsightsPanel.jsx`, `AIInsightCard.jsx`, and `AI.css` supporting loading/cancel, retry, 30-minute cached badges, insufficient-data warnings, safe plain-text rendering, and light/dark themes.

### Phase 3 AI Modules (AI Inventory Assistant & Dismissible Panels)
- **AI Inventory Assistant (`AIInventoryInsights.jsx` in `InventoryDashboard.jsx`)**: Combines deterministic forecasting (`src/utils/inventoryForecasting.js`) with advisory Gemini analysis (`POST /api/ai/analyze` with `analysisType: 'inventory'`).
  - **Deterministic Forecasting Formulas**: Computes `averageDailyConsumption` strictly from `Stock Consumed` transactions (never double-counting meal-wise deductions), `estimatedCoverageDays`, `targetStockQty` (`3 / 7 / 14 / 30` days), `suggestedPurchaseQty`, `estimatedPurchaseCost` (`N/A` when cost missing), expiry vs. spoilage risks, overstock estimates (`> 1.5×` target), and unusual consumption review flags (`>= 1.75×` recent 3-day average).
  - **Smart Restocking & Visualizations**: Sortable purchase recommendation table (urgency, coverage, cost, category) plus Recharts stock-coverage and historical consumption trend charts.
  - **Optional Demo Consumption History**: Non-mutating in-memory demonstration consumption toggle (`plateSyncInventoryDemoPrefs`) for academic showcasing without modifying real inventory or transactions.
- **Dismissible AI Panels (`AIInsightsPanel.jsx`)**: All 5 AI panels (*PlateSync Intelligence*, *AI Preparation Recommendations*, *AI Feedback Summary*, *AI Community Impact Insights*, and *AI Inventory Assistant*) include a top-right **Close (`X`)** button that collapses insights without deleting cached/state results, altering filters, or triggering new Gemini calls, plus stale-data detection when underlying data or filters change.

### Phase 4 AI Modules (Conversational Assistant & Report Executive Summaries)
- **PlateSync AI Assistant (`src/components/ai/assistant/`)**:
  - **Admin-Only Floating Launcher (`AIAssistantLauncher.jsx`)**: Mounted in `App.jsx` for authenticated administrators across Dashboard tabs and Beyond the Plate (hidden for students, guests, `/login`, `/signup`).
  - **Context-Aware Data Selection (`src/utils/aiAssistantContext.js`)**: Deterministically classifies questions, follow-up turns, and the active route to pull only compact, PII-free summaries from Analytics, Live Demand, Inventory (`inventoryForecasting.js`), Meal Feedback, and Beyond the Plate within the `64 KB` payload limit.
  - **Multi-Turn Memory & Local Chat History (`src/utils/aiAssistantStorage.js`)**: Sends bounded recent turns (`<= 8` messages) framed as untrusted data and persists up to `10` conversations (`30` messages each) per admin in `plateSyncAiAssistantHistory` (browser-local only; reset on logout/admin switch).
  - **Read-Only Advisory Operation**: Never modifies bookings, inventory, menus, safety assessments, partner verifications, or deliveries.
- **AI Executive Summary for Reports (`AIReportSummary.jsx`, `pdfExport.js`)**:
  - Optional **AI Executive Summary** in Reports Center (`analysisType: 'report-summary'`) with 30-minute caching, stale-data detection when filters/records change, and dismissible (`X`) header.
  - Optional **Include AI Summary in PDF** toggle inserts a wrapped, multi-page-aware **AI Executive Summary (Advisory Analysis)** block near the top of generated PDFs while keeping CSV exports purely tabular.

### System & AI Request Architecture
```mermaid
flowchart LR
  UI["React 19 + Vite SPA (7 AI Modules)"] -->|1. Build PII-free context| Prep["aiDataPreparation / inventoryForecasting"]
  Prep -->|2. Check 30m TTL cache| Cache["aiCache (localStorage)"]
  Cache -->|Miss / Refresh| Svc["aiService (POST /api/ai/analyze)"]
  Svc -->|Validate Payload & Rate Limit| Fn["Vercel Serverless /api/ai/analyze"]
  Fn -->|Server-only GEMINI_API_KEY| Gemini["Google Gemini 3.5 Flash-Lite"]
```

### Environment Variables (`.env.example` / `.env.local` / Vercel)
| Variable | Purpose | Dev (`.env.local`) | Preview | Production |
| :--- | :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Google Gemini API key (server-side only; never `VITE_*`) | Required for AI | Required | Required |
| `GEMINI_MODEL` | Model ID (`gemini-3.5-flash-lite`) | Optional (defaulted) | Optional | Optional |
| `AI_ENABLED` | Emergency kill switch (`true` / `false`) | `true` | `true` | `true` |

> **Emergency AI Disable**: Set `AI_ENABLED=false` in Vercel Project Settings -> Environment Variables and redeploy. All 7 AI endpoints fail closed (`503`) while core PlateSync booking, attendance, analytics, inventory, reports, and Beyond the Plate continue working normally.

### Local Development & Manual Vercel Deployment
- **Frontend only (no Gemini key required)**:
  ```bash
  npm run dev
  ```
- **Full stack locally (Vite + `/api/ai/analyze` serverless function)**:
  Copy `.env.example` to `.env.local`, add your `GEMINI_API_KEY`, then run:
  ```bash
  npx vercel dev
  ```
- **Quality & Build Verification**:
  ```bash
  npm run lint
  npm run build
  ```
- **Manual Vercel Deployment** (Preview first, then Production):
  - **Preview Deployment** (`npx vercel`): Creates an isolated preview URL to verify routing, assets, auth, and Gemini before public release.
  - **Production Deployment** (`npx vercel --prod`): Promotes to the live production domain.
- **Vercel Routing (`vercel.json`)**: Uses **narrowly scoped rewrites** exclusively for PlateSync's 10 React Router paths (`/login`, `/signup`, `/signup-page`, `/dashboard`, `/menu`, `/nutrition`, `/how-to-use`, `/beyond-the-plate`, `/contact`, `/notifications`) -> `/index.html`. Unlike a broad catch-all rewrite, this never intercepts `/api/*` endpoints, Vite dev modules (`/@vite/*`, `/src/*`), HMR WebSockets, or static assets.
- **Viva Showcase Guide**: See [`docs/SHOWCASE_GUIDE.md`](docs/SHOWCASE_GUIDE.md) for the live demonstration script and technical viva Q&A.

### Security, Demo Data & Known Limitations
- **Academic Prototype Scope**: PlateSync is an AI-powered academic project and functional prototype — not a production-hardened institutional ERP.
- **Browser-Local Data & Frontend Auth**: Operational records and assistant chat history live in browser `localStorage` (device- and browser-specific, no cross-device sync, user-clearable), and Student/Admin authentication is frontend-based.
- **API Endpoint Protection & Limitations**: `GEMINI_API_KEY` remains strictly server-side (`api/ai/analyze.js`). Requests are protected by payload size limits (`64 KB`), strict `analysisType` allowlisting, server-controlled prompts/models, output token caps, and supplementary per-instance rate limiting (`5` requests/min per warm instance). Because `/api/ai/analyze` does not enforce server-side user authentication and in-memory rate limiting is not globally distributed across serverless instances, public API abuse remains a known architectural limitation; configure conservative quotas/spending caps in Google AI Studio and use `AI_ENABLED=false` if needed. Future production iterations would add server-backed RBAC and distributed rate limiting (e.g., Redis/Upstash).

---

## 📄 License & Attribution

This project is developed as a campus sustainability and mess optimization platform.  
Built with ❤️ to eliminate food waste, one plate at a time.
