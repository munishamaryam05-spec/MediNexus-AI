# MediNexus AI

**Intelligent Multi-Hospital Medicine Supply, Stockout Prediction and Redistribution Network**

`PREDICT → DISCOVER → REDISTRIBUTE → PREVENT`

## Overview

MediNexus AI connects participating hospitals and a central network administrator to prevent critical medicine stockouts and reduce pharmaceutical wastage due to expiry.

- **Public Landing Page**: Displays platform capabilities, hospital onboarding request form, and **Hospital Sign In** only.
- **Private Central Admin Portal**: Accessible via `/nexus-command-portal` (or `VITE_ADMIN_LOGIN_SLUG`), intentionally unlinked from the public landing page.
- **Hospital Workspace (16 Modules)**: Hospital Overview (with *Action Required Today*), Medicine Inventory Dashboard, Stockout Intelligence Dashboard, FEFO Expiry Management, Demand Forecasting, Consumption Analytics, Medicine Request Centre, Incoming/Outgoing Transfers, Procurement, Suppliers, AI Medicine Assistant, Notifications, Activity History, Staff Management, and Settings.
- **Central Network Admin Workspace (18 Modules)**: Network Overview, Hospital Management (Approve/Activate/Suspend), Global Inventory, Network Stockout & Expiry Intelligence, Demand Forecasting, Redistribution Centre, Transfer Approvals, Procurement Intelligence, Suppliers, Network Communication, Notifications, Simulation Lab, AI Network Assistant, Network Performance, Audit Trail, Reports, and Settings.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, React Router
- **Backend / Database**: Supabase (PostgreSQL, Auth, Row Level Security, Edge Functions)
- **AI**: Grounded Hospital & Network AI Assistants (via Supabase Edge Function `ai-assistant` + Google Gemini API server-side; deterministic grounded mode when running in `demo` mode)

## Quick Start (Local Development)

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy environment template:
   ```bash
   cp .env.example .env
   ```

3. Run the development server:
   ```bash
   npm run dev
   ```

4. Typecheck & Production Build:
   ```bash
   npm run typecheck
   npm run build
   ```

## Hackathon Demo Walkthrough (Simulated Network Mode)

1. Open `/` and click **Hospital Sign In** (`/login`).
2. Sign in as **Metro Care General Hospital (Hospital A)** (`director@metrocare.org` or `pharmacist@metrocare.org`).
3. On **Hospital Overview**, observe **ACTION REQUIRED TODAY** flagging **Meropenem 1 g** (~2.1 days remaining, delayed PO) and **Alteplase 50 mg** (out of stock).
4. Open **Stockout Intelligence** to inspect the deterministic calculation (`Available Stock / Daily Burn`), 7d/30d averages, seasonal multiplier, and data-quality warnings.
5. Open **AI Medicine Assistant** and ask *"Search network availability for Meropenem 1 g"*. The AI discovers **Apex Heart & Trauma Institute (Hospital B)** with verified surplus and calculates the safe transferable quantity without breaching Hospital B's safety stock.
6. Click **Confirm & Submit Transfer Request** to create the transfer request.
7. Sign out and sign in as **Vikram Joshi (Hospital B)** via `/login` → **Outgoing Transfers** → **Approve & Reserve**.
8. Open the private Central Admin route `/nexus-command-portal` → **Transfer Approvals** → **Central Admin Approve**.
9. Switch back to **Hospital B** → **Outgoing Transfers** → **Confirm Dispatch**, then **Hospital A** → **Incoming Transfers** → **Confirm Receipt**. Inventory, notifications, and the immutable Audit Trail update atomically.

## Connecting to Live Supabase

1. Apply the PostgreSQL migrations in exact order in your Supabase SQL Editor or via Supabase CLI (`supabase db push`):
   1. `supabase/migrations/20261206000001_medinexus_schema.sql` (30 tables, indexes, constraints, and core Row Level Security policies)
   2. `supabase/migrations/20261206000002_rpc_and_realtime.sql` (atomic row-locked transfer RPCs with caller authorization checks + Realtime publication)
   3. `supabase/migrations/20261206000003_complete_rls_and_admin_rpcs.sql` (complete RLS coverage across all catalog, alert, transfer-item, PO-item, and notification tables + admin approval/rejection RPCs)
2. Deploy the Edge Function and configure server-side secrets (never prefix with `VITE_`):
   ```bash
   supabase functions deploy ai-assistant
   supabase secrets set GEMINI_API_KEY=your_gemini_api_key
   ```
3. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_DATA_MODE=supabase` in `.env`.
4. Run `npm run typecheck`, `node --test tests/medinexus.test.mjs`, and `npm run build` in a Linux/WSL/macOS environment (or Windows host permitting Rollup native `.node` addons).

## Testing Instructions

Run typechecking, the full automated test suite, and the production build from the project root:

```bash
npm run typecheck
node --test tests/medinexus.test.mjs
npm run build
```

On Windows PowerShell, use `npm.cmd run typecheck` and `npm.cmd run build`.

## Testing Evidence

### 1. Automated Verification (`34/34` Passing)
- **TypeScript (`npm.cmd run typecheck`)**: **PASS** — `tsc --noEmit` exited with code `0` (`0` errors).
- **Automated Test Suite (`node --test tests/medinexus.test.mjs`)**: **PASS** — `34/34` tests passed (`0` failed, `0` skipped, `duration_ms ~1344ms`), covering stockout prediction (`<3` days safeguard), safe transferable quantity (7-day buffer + safety stock), FEFO/expiry & recall blocking, concurrent transfer reservation/dispatch/receipt, SQL migration & RLS security, RBAC route/sidebar enforcement, hospital & clinic onboarding, Razorpay test-mode flag gating, live donor search RPC integration, Hospital Management Directory Approve/Reject & invitation status, and AI zero-stock context + Markdown rendering.
- **Production Build (`npm.cmd run build`)**: **PASS** — `tsc -b && vite build` succeeded (`2083` modules transformed, `dist/` built cleanly).

### 2. Live Supabase, Browser & Policy Verification (`https://medi-nexus-ai-jet.vercel.app`)

| Role / Workflow | Status | Verification Scope |
| :--- | :--- | :--- |
| **Central Administrator (`central_admin`)** | **PASS** | **Browser + Live Supabase**: Verified `/nexus-command-portal` login, `/admin/overview`, `/admin/hospitals`, `/admin/inventory`, `/admin/stockout`, `/admin/expiry`, `/admin/procurement`, `/admin/suppliers`, `/admin/redistribution`, `/admin/approvals`, `/admin/network-rescue`, `/admin/audit`, `/admin/ai-assistant` (Gemini Live AI), `/admin/settings`, protected-route redirect from `/hospital/overview`, and logout (`0` console errors, `0` failed HTTP requests). |
| **Pharmacist (`pharmacist`)** | **PASS** | **Browser + Live Supabase**: Verified `/login` sign-in (`MCGH-MUM`), hospital-isolated inventory (`3` `MCGH-*` batches / `393` units in FEFO order), stockout/expiry/forecasting/consumption modules, network donor search RPC (`rpc_get_network_medicine_availability`), empty-state notifications, Gemini Live AI (`Live AI (Gemini)` identifying all `3` out-of-stock medicines plus low-stock batches by name), and RBAC redirects blocking `/admin/overview`, `/hospital/staff`, and `/hospital/procurement` (`0` console errors, `0` failed HTTP requests). |
| **Hospital Administrator (`hospital_admin`)** | **PASS** | **Browser + Live Supabase**: Verified `/login` sign-in (`MCGH-MUM`), `/hospital/overview`, hospital-isolated inventory (`MCGH-*`), read-only `/hospital/staff` (`3` active `MCGH-MUM` profiles), `/hospital/settings` facility & admin info, `/hospital/notifications`, `/hospital/activity` (`TRANSFER_REQUEST_CREATE`), `/hospital/procurement`, `/hospital/suppliers`, `/hospital/requests`, `/hospital/medicine-criticality`, and RBAC redirects blocking `/admin/overview` and `/admin/hospitals` (`0` console errors, `0` failed HTTP requests). *(Modifying genuine `MCGH-MUM` facility profile fields was intentionally skipped.)* |
| **Inventory Manager (`inventory_manager`)** | **PARTIAL** | **Database/RLS PASS; Browser Testing BLOCKED**: Verified `auth.users` & `public.profiles` (`AHTI-PUN`, active & confirmed), `3` `AHTI-*` batches (`AHT-PIP-2606`, `AHT-MER-2604`, `AHT-EPI-2605`), `42` consumption rows across `7` dates, active RLS isolation policies (`pg_policies`), and browser sign-in to `/hospital/overview`. Browser workspace page traversal was **BLOCKED** by browser subagent quota exhaustion (`429 RESOURCE_EXHAUSTED`). |
| **Procurement Officer (`procurement_officer`)** | **PARTIAL** | **Auth/Profile/RLS Inspection PASS; Browser Testing BLOCKED**: Verified `auth.users` & `public.profiles` (`MCGH-MUM`, active & confirmed), `MCGH-MUM` procurement state, and active `pg_policies` isolating `medicine_requests`, `request_items`, `purchase_orders`, and `purchase_order_items` to the owning hospital. Authenticated runtime execution and browser UI testing were **BLOCKED** by browser subagent quota exhaustion and unverified credentials. |
| **Public Clinic/Hospital Onboarding** | **PASS** | **Browser + Live Supabase**: Verified synthetic clinic registration, PostgreSQL persistence (`hospitals`, `hospital_onboarding_applications`, `audit_logs`), duplicate `409` inline error handling without false success, and separate activation vs. invitation status logging. |

### 3. Known Limitations
- **Email Invitations (Supabase Built-in SMTP)**: Without a custom SMTP provider, Supabase Auth rejects placeholder domains and rate-limits built-in invite emails; facility approval/activation succeeds independently and logs `FACILITY_ADMIN_INVITE_FAILED` with a **Retry Invite** control.
- **Simulation Lab Persistence**: The Central Admin Simulation Lab runs client-side digital-twin projections (`[ESTIMATED]`) without separate server-side persistence.
- **Razorpay Payments**: Intentionally disabled in Production (`VITE_ENABLE_TEST_PAYMENTS=false`).
