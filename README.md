# Canopy — Tree Plantation Tracker (GLA University, Mathura)

A campus sustainability, tree inventory, and field-care tracker built for **GLA University Eco-Club (Prakriti Club)** volunteers, **Campus Horticulture** gardeners, and **NAAC / ESG** auditors.

---

## Key Features

- **GLA University Interactive Campus Map:** Built with Leaflet (`leaflet`) showing campus zones (Central Library Courtyard, Academic Blocks AB-I–AB-VII, GD Cafeteria & Student Plaza, Botanical Garden & Herbarium, Hostel Green Belt, NH-19 Main Gate Boulevard, Sports Complex), GPS coordinates, status markers, and an interactive campus block overview.
- **Tree Registry & Physical QR Tags:** Register new saplings with unique physical tags (e.g., `GLA-NEEM-001`), species & botanical names, exact campus block coordinates, initial measurements, and printable QR tag cards (`qrcode`).
- **Care Visits & Batch Field Rounds:** Log individual or zone-wide watering, weeding, fertilizing, mulching, pruning, pest treatment, and inspection visits with compressed field photo capture.
- **Growth Tracking & Ecological Impact:** Track height, trunk diameter, and canopy spread over time with interactive charts and estimated annual CO2 sequestration and stormwater retention metrics.
- **Scheduled Care Lifecycle:** Assign upcoming care tasks to team members, track overdue work, cancel with reasons, or atomically convert completed tasks into verified `CareVisit` records.
- **Canopy AI (English & Hindi):**
  - **Bilingual Voice & Chat Report Assistant:** Ask questions about survival rates, care bottlenecks, or specific tree tags in **English** or **Hindi (Devanagari)** using the built-in microphone (browser speech-to-text with Gemini audio transcription fallback) and click AI-suggested action buttons to filter the registry or open specific tree dossiers.
  - **AI Plant Health Triage:** Analyze observed symptoms, soil moisture, and optional leaf photos to receive structured health guidance, care notes, and follow-up suggestions.
- **NAAC Criterion 7.1 & ESG Audit Reports:** View survival rates, native species ratios, cohort breakdowns, 14-day care compliance, and export CSV registers, NAAC/ESG JSON payloads, print-ready PDF audit dossiers, and run backend record integrity verification (**Verify Audit Records**).
- **Cloud Sync & Role-Based Access:** Supports Google Sign-In via Firebase Authentication and real-time Cloud Firestore synchronization with hardened `firestore.rules` (Eco-Club Volunteers vs. Campus Gardeners/Admin), alongside a local browser storage mode when signed out.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Leaflet, QRCode
- **Backend:** Node.js, Express (`server.ts`), TSX
- **AI Integration:** `@google/genai` (server-side proxy routes for report Q&A, health triage, and audio transcription)
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore

---

## Project Structure

```text
├── server.ts                    # Express server, Vite middleware, validation & Gemini API routes
├── firestore.rules              # Role-based Firestore security rules & bounded list constraints
├── firebase-blueprint.json      # Firestore schema blueprint
├── .env.example                 # Environment variable template
├── src/
│   ├── App.tsx                  # Top-level routing and Canopy AI floating assistant
│   ├── firebase.ts              # Firebase SDK initialization and Google Auth helpers
│   ├── components/              # Map, AI drawers, modals, QR tags, photo capture, charts
│   ├── context/
│   │   └── TrackerContext.tsx   # State management, Firestore listeners, and backend validation hooks
│   ├── data/
│   │   └── seedData.ts          # Grounded GLA University zones, Mathura species, and realistic seed records
│   ├── pages/                   # TreesPage, AddTreePage, TreeDetailsPage, SchedulePage, ReportsPage
│   ├── types/
│   │   └── tracker.ts           # Shared TypeScript interfaces and enums
│   ├── utils/
│   │   ├── trackerEngine.ts     # Core business validation, mutations, and snapshot verification
│   │   ├── naacAudit.ts         # NAAC Criterion 7.1 & ESG audit calculations
│   │   ├── ecoBenefits.ts       # CO2 & stormwater ecological impact estimators
│   │   ├── aiAssessment.ts      # Deterministic fallback assessment helpers
│   │   └── dateUtils.ts         # Local calendar date utilities
│   └── tests/
│       └── tracker.test.ts      # Automated unit test suite
```

---

## Environment Variables

Copy `.env.example` or configure the following variables in your runtime environment:

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For live AI routes | Server-side Gemini API key (never exposed to the client) |
| `PORT` | Optional (default `3000`) | HTTP port for the Express + Vite server |
| `APP_URL` | Optional | Public URL of the deployed application |

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the development server (runs on port `3000`):**
   ```bash
   npm run dev
   ```

3. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

4. **Run automated tests:**
   ```bash
   npx tsx --test src/tests/tracker.test.ts
   ```

5. **Lint Firestore security rules:**
   ```bash
   npx eslint firestore.rules
   ```

---

## Backend API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health status, validation engine check, and AI configuration state |
| `POST` | `/api/records/validate` | Server-side pre-flight validation for tree, care visit, growth, and task mutations |
| `POST` | `/api/records/verify` | Full saved-records integrity audit (duplicate tags, orphan references, photo bounds, task links) |
| `POST` | `/api/ai/transcribe` | Server-side Gemini audio transcription (English & Hindi) |
| `POST` | `/api/ai/report-assistant` | Grounded Canopy AI Q&A with bilingual responses and sanitized app filter actions |
| `POST` | `/api/ai/health-triage` | Plant health triage from volunteer notes, symptoms, soil moisture, and optional photos |

---

## Security & Data Integrity

- **Server-Side Secrets:** `GEMINI_API_KEY` is read exclusively in `server.ts` and never sent to the browser.
- **Role-Based Rules:** Eco-Club Volunteers can register trees, log care visits, record growth measurements, and complete assigned tasks; Campus Gardeners/Admins have elevated permissions for tree decommissioning (`Deceased / Removed`) and task scheduling.
- **Input & Payload Bounds:** All mutations enforce valid calendar dates, numeric measurement ranges, photo size limits (`<= 95,000` chars compressed JPEG/WebP/PNG or valid local/HTTPS paths), and strict enum validation in both `server.ts` and `firestore.rules`.
