# BijliSense AI

**Smart Energy Decisions for Every Indian Household.**

BijliSense AI is a full-stack, Gemini-powered household electricity and rooftop solar advisor designed specifically for Indian domestic consumers, DISCOM tariff slabs, and regional languages.

---

## Problem Statement

Most Indian households receive monthly or bi-monthly electricity bills with dense line items (fixed charges, progressive tariff slabs, fuel surcharge) and no clarity on **which appliance caused a bill spike** or **how close they are to crossing subsidized/free-unit slabs** (e.g., 200 units in Delhi/Karnataka or 300 units in Punjab). At the same time, families evaluating rooftop solar struggle to calculate net cost after **PM Surya Ghar Muft Bijli Yojana** subsidies.

---

## 40-Second Demo Story

> **Ramesh's Household (₹2,650 / 340 kWh bill):**
> 1. Ramesh opens **Bill Analyzer**, uploads a photo or PDF of his bill, and **Gemini Vision OCR** auto-fills `340 kWh`, `₹2,650`, `30-day cycle`, due date, and meter number.
> 2. **State Tariff Slab Check** flags that he crossed his 200-unit tier and is paying the top marginal slab rate. Using the **What-If Simulator**, he sees that cutting **45 kWh** (1 hour less AC daily) drops his monthly bill immediately.
> 3. **Deterministic Appliance Breakdown** computes the exact % share from his logged `1.5 Ton Split AC` and `Refrigerator`, while Gemini writes plain-language steps and **Solar Guidance** calculates net rooftop cost after up to `₹78,000` PM Surya Ghar subsidy.

---

## Key Capabilities

- **Bill Photo / PDF Scanner (Gemini Vision OCR)**: Auto-extracts units, bill amount, billing cycle days, fixed charges, due date, meter number, and DISCOM.
- **State Tariff Slab Engine & What-If Simulator**: Progressive slab calculation across 12+ Indian states with free-unit cross alerts and interactive bill-drop simulation.
- **Deterministic Appliance Load Math**: Appliance percentage shares are computed mathematically from wattage, quantity, hours, and actual billing cycle days—AI generates explanations rather than guessing percentages.
- **Multilingual Voice + Search-Grounded AI Assistant**: Supports **English, हिन्दी, मराठी, தமிழ், ಕನ್ನಡ, and বাংলা** with Web Speech voice input/output and Google Search grounding citations for tariff & subsidy queries.
- **PM Surya Ghar Solar Subsidy Estimator**: Uses top-slab net-metering offset math plus central (`₹30,000/kW` up to 2 kW + `₹18,000` for 3rd kW, max `₹78,000`) and optional state subsidies, referencing `pmsuryaghar.gov.in`.
- **Smart Energy Tools**: Mid-Month Meter Reading Tracker & Predictor, 3-Star vs 5-Star Appliance Upgrade ROI, Tenant/Sub-Meter Bill Splitter, EV Home Charging Estimator, Due Date & Over-Usage Alerts, Light/Dark Themes, PDF Reports, Mobile/Email OTP Auth, and Admin Dashboard.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, jsPDF, Lucide Icons
- **Backend**: Node.js 22, Express, `node:sqlite` (WAL mode), `@google/genai`, Zod, Helmet, Rate Limiting

---

## Environment Configuration

Configure runtime secrets in your deployment environment (see `.env.example`):

- `GEMINI_API_KEY`: Server-side Gemini API key
- `GEMINI_MODEL`: Defaults to `gemini-4-hydrogen`
- `JWT_SECRET`: Strong random string (>= 16 chars) for persistent sessions across restarts
- `ADMIN_PASSCODE`: Required secret to lock Admin Dashboard access in production
- `APP_URL` / `FRONTEND_URL`: Exact allowed origin for CORS

---

## Limitations & Transparency

- **Indicative State Slabs**: Domestic tariff schedules vary by urban/rural category, sanctioned load kW, and seasonal fuel adjustments (FPPCA/FAC). Always verify final payable charges against your official DISCOM bill.
- **Indicative Solar Estimates**: Rooftop capacity, generation, and PM Surya Ghar subsidy amounts are planning estimates subject to site shading inspection, DCR panel rules, and DISCOM net-metering approval via `pmsuryaghar.gov.in`.
- **OTP Delivery Preview**: In development/preview without an external SMS/email gateway, OTP codes are returned in preview mode for testing.
# BijliSense-AI
