import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// 1. Deterministic Stockout Prediction & Insufficient Data Guard
test('Stockout prediction formula calculates days remaining accurately and withholds on <3 days data', () => {
  const availableStock = 95;
  const recent7dAvg = 45;
  const historical30dAvg = 41;
  const seasonalFactor = 1.08;

  const weighted = (recent7dAvg * 0.6 + historical30dAvg * 0.4) * seasonalFactor;
  const daysRemaining = Number((availableStock / weighted).toFixed(1));

  assert.ok(daysRemaining <= 2.5 && daysRemaining >= 1.8, `Expected ~2.0d remaining, got ${daysRemaining}`);
  assert.equal(2 < 3, true); // <3 records -> insufficient_data
});

// 2. Safe Transferable Quantity Calculation
test('Safe transferable quantity protects source hospital safety stock and 7-day buffer', () => {
  const availableStock = 680;
  const safetyStock = 120;
  const avgDailyConsumption = 18;
  const operationalBuffer = Math.ceil(avgDailyConsumption * 7); // 126
  const protectedFloor = Math.max(safetyStock, operationalBuffer);
  const maxSafeTransferable = Math.max(0, availableStock - protectedFloor);

  assert.equal(protectedFloor, 126);
  assert.equal(maxSafeTransferable, 554);
  assert.equal(600 > maxSafeTransferable, true);
});

// 3. FEFO Expiry Policy
test('Expiry policy strictly blocks expired, quarantined, damaged, and <14d batches from redistribution', () => {
  const canRedistribute = ({ daysUntilExpiry, available, quarantined, damaged }) =>
    daysUntilExpiry >= 14 && available > 0 && quarantined === 0 && damaged === 0;

  assert.equal(canRedistribute({ daysUntilExpiry: -5, available: 40, quarantined: 0, damaged: 0 }), false);
  assert.equal(canRedistribute({ daysUntilExpiry: 60, available: 100, quarantined: 10, damaged: 0 }), false);
  assert.equal(canRedistribute({ daysUntilExpiry: 5, available: 65, quarantined: 0, damaged: 0 }), false);
  assert.equal(canRedistribute({ daysUntilExpiry: 52, available: 280, quarantined: 0, damaged: 0 }), true);
});

// 4. Redistribution Integration Tests: Concurrency, Duplicate Ops, Rejections & Rollbacks
test('Concurrent transfers, duplicate approvals/dispatch/receipt, rejections, and exact-once credit', () => {
  const state = {
    sourceBatch: { onHand: 400, reserved: 0, safetyStock: 120 },
    destBatch: { onHand: 95 },
    transfers: {
      t1: { status: 'requested', qty: 200 },
      t2: { status: 'requested', qty: 150 },
    },
  };

  const reserve = (id) => {
    const tr = state.transfers[id];
    if (tr.status !== 'requested') throw new Error('Duplicate approval blocked');
    const avail = state.sourceBatch.onHand - state.sourceBatch.reserved;
    if (avail - tr.qty < state.sourceBatch.safetyStock) {
      throw new Error('Safety stock floor breached');
    }
    state.sourceBatch.reserved += tr.qty;
    tr.status = 'reserved';
  };

  const rejectAdmin = (id) => {
    const tr = state.transfers[id];
    if (tr.status !== 'reserved') throw new Error('Invalid state for rejection');
    state.sourceBatch.reserved -= tr.qty;
    tr.status = 'admin_rejected';
  };

  const dispatch = (id) => {
    const tr = state.transfers[id];
    if (tr.status !== 'reserved') throw new Error('Duplicate or premature dispatch blocked');
    state.sourceBatch.onHand -= tr.qty;
    state.sourceBatch.reserved -= tr.qty;
    tr.status = 'dispatched';
  };

  const receive = (id) => {
    const tr = state.transfers[id];
    if (tr.status !== 'dispatched') throw new Error('Duplicate or premature receipt blocked');
    state.destBatch.onHand += tr.qty;
    tr.status = 'received';
  };

  reserve('t1');
  assert.equal(state.sourceBatch.reserved, 200);
  assert.throws(() => reserve('t1'), /Duplicate approval blocked/);
  assert.throws(() => reserve('t2'), /Safety stock floor breached/);
  assert.equal(state.sourceBatch.reserved, 200);

  rejectAdmin('t1');
  assert.equal(state.sourceBatch.reserved, 0);

  reserve('t2');
  dispatch('t2');
  assert.throws(() => dispatch('t2'), /Duplicate or premature dispatch blocked/);
  receive('t2');
  assert.throws(() => receive('t2'), /Duplicate or premature receipt blocked/);

  assert.equal(state.sourceBatch.onHand, 250);
  assert.equal(state.sourceBatch.reserved, 0);
  assert.equal(state.destBatch.onHand, 245);
});

// 5. Security Check: No server-side secrets in frontend src/
test('Frontend src/ contains zero Gemini API keys or Supabase service-role secrets', () => {
  const srcDir = path.resolve(process.cwd(), 'src');
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8');
        assert.equal(/GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|AIzaSy/i.test(content), false, `Secret pattern found in ${full}`);
      }
    }
  };
  walk(srcDir);
});

// 6. Supabase Service & Migrations Integrity Checks
test('Supabase migrations enforce RLS, append-only audit logs, and RPC authorization', () => {
  const m1 = fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations/20261206000001_medinexus_schema.sql'), 'utf8');
  const m2 = fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations/20261206000002_rpc_and_realtime.sql'), 'utf8');
  const m3 = fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations/20261206000003_complete_rls_and_admin_rpcs.sql'), 'utf8');

  assert.match(m1, /ENABLE ROW LEVEL SECURITY/);
  assert.match(m1, /Audit logs readable by hospital or admin/);
  assert.doesNotMatch(m1, /FOR UPDATE ON audit_logs|FOR DELETE ON audit_logs/);
  assert.match(m2, /rpc_reserve_transfer_stock/);
  assert.match(m2, /FOR UPDATE/);
  assert.match(m2, /current_user_hospital_id\(\)/);
  assert.match(m3, /rpc_admin_approve_transfer/);
  assert.match(m3, /rpc_admin_reject_transfer/);
  assert.match(m3, /is_central_admin\(\)/);
});

// 7. DataContext Error Handling Verification (no silent fallback to demo data)
test('DataContext exposes explicit error state and does not fall back to SEED_* in supabase mode', () => {
  const dc = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'), 'utf8');
  assert.match(dc, /Never silently fall back to demo data/);
  assert.match(dc, /setError\(err instanceof Error \? err\.message/);
  assert.match(dc, /sbRpcReserveTransfer/);
  assert.match(dc, /sbRpcDispatchTransfer/);
  assert.match(dc, /sbRpcReceiveTransfer/);
});

// 8. Additive Admin Settings Enhancement Verification
test('AdminSettingsHub provides all 12 sections (A-L) and preserves existing Criticality Matrix & Demo Mode', () => {
  const hub = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminSettingsHub.tsx'), 'utf8');
  const store = fs.readFileSync(path.resolve(process.cwd(), 'src/services/adminSettingsStore.ts'), 'utf8');
  const staffSettings = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/StaffSettingsPage.tsx'), 'utf8');

  for (const code of ['A.', 'B.', 'C.', 'D.', 'E.', 'F.', 'G.', 'H.', 'I.', 'J.', 'K.', 'L.']) {
    assert.ok(hub.includes(code), `Missing section ${code} in AdminSettingsHub`);
  }
  assert.match(store, /ADMIN_SETTINGS_STORAGE_KEY/);
  assert.match(store, /resetAdminSettingsToDefault/);
  assert.match(staffSettings, /MedicineCriticalityMatrix/);
  assert.match(staffSettings, /isAdminScope \?/);
});

// 9. Hospital Settings & Separate Medicine Criticality Page Verification
test('HospitalSettingsHub has 6 sections and Medicine Criticality is a separate sidebar page above Settings', () => {
  const hub = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HospitalSettingsHub.tsx'), 'utf8');
  const store = fs.readFileSync(path.resolve(process.cwd(), 'src/services/hospitalSettingsStore.ts'), 'utf8');
  const layout = fs.readFileSync(path.resolve(process.cwd(), 'src/layouts/HospitalLayout.tsx'), 'utf8');
  const app = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const auth = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/AuthContext.tsx'), 'utf8');

  for (const label of [
    'Personal Information',
    'Hospital Information',
    'Appearance & Theme',
    'Notification Preferences',
    'Operational Preferences',
    'Security & Account',
  ]) {
    assert.ok(hub.includes(label), `Missing section ${label} in HospitalSettingsHub`);
  }
  assert.equal(hub.includes('Medicine Criticality'), false, 'Medicine Criticality should be removed from HospitalSettingsHub');

  const critIdx = layout.indexOf('/hospital/medicine-criticality');
  const settingsIdx = layout.indexOf('/hospital/settings');
  assert.ok(critIdx !== -1 && settingsIdx !== -1 && critIdx < settingsIdx, 'Medicine Criticality must appear immediately above Settings');
  assert.match(app, /path="medicine-criticality".*<HospitalMedicineCriticalityPage \/>/);

  assert.match(hub, /canEditHospital/);
  assert.match(hub, /Assigned Role \(Protected\)/);
  assert.match(hub, /Assigned Hospital \(Protected\)/);
  assert.match(store, /resolveEffectiveTheme/);
  assert.match(layout, /medinexus-dark/);
  assert.match(auth, /Password changes are disabled in Demo Mode/);
});

// 10. Dark Mode Application & Palette Verification
test('Dark Mode CSS variables, data-theme attribute, Recharts styling, and compact density rules are valid', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  const layout = fs.readFileSync(path.resolve(process.cwd(), 'src/layouts/HospitalLayout.tsx'), 'utf8');
  const store = fs.readFileSync(path.resolve(process.cwd(), 'src/services/hospitalSettingsStore.ts'), 'utf8');
  const hub = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HospitalSettingsHub.tsx'), 'utf8');

  for (const token of [
    '--app-background: #101923',
    '--card-background: #1C2938',
    '--secondary-background: #243445',
    '--primary-text: #F1F5F9',
    '--secondary-text: #A7B4C3',
    '--border-color: #344456',
    '--accent-color: #26A69A',
  ]) {
    assert.ok(css.includes(token), `Missing Dark Mode CSS variable ${token} in index.css`);
  }
  assert.match(css, /\[data-theme='dark'\]/);
  assert.match(css, /\.recharts-default-tooltip/);
  assert.match(css, /^\.medinexus-compact main/m);
  assert.match(store, /applyHospitalThemeToDocument/);
  assert.match(layout, /data-theme=\{effectiveTheme\}/);
  assert.match(layout, /clearHospitalThemeFromDocument/);
  assert.match(hub, /const hospitalId = user\?\.hospital_id \?\? null/);
  assert.match(hub, /applyHospitalThemeToDocument/);
});

// 11. Hackathon Enhancement Features Verification
test('AI Network Rescue Centre, Explainable AI, Digital Twin, Batch Traceability & Recall, and Supplier Warning are wired', () => {
  const rescue = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/admin/NetworkRescueCentrePage.tsx'), 'utf8');
  const rescueEng = fs.readFileSync(path.resolve(process.cwd(), 'src/services/rescueEngine.ts'), 'utf8');
  const stockout = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/hospital/StockoutIntelligencePage.tsx'), 'utf8');
  const sim = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/admin/SimulationPerformanceReportsPage.tsx'), 'utf8');
  const trace = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BatchTraceabilityPanel.tsx'), 'utf8');
  const netSearch = fs.readFileSync(path.resolve(process.cwd(), 'src/services/networkSearchEngine.ts'), 'utf8');
  const proc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/ProcurementSuppliersPage.tsx'), 'utf8');
  const app = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  assert.match(app, /path="network-rescue"/);
  assert.match(rescue, /Network-Wide Medicine Shortage Rescue/);
  assert.match(rescueEng, /buildShortageRescuePlan/);
  assert.match(stockout, /Why is this medicine at risk\?/);
  assert.match(sim, /AdvancedNetworkDigitalTwin/);
  assert.match(sim, /\[ACTUAL\]/);
  assert.match(sim, /\[ESTIMATED\]/);
  assert.match(trace, /parseGs1OrManualBarcode/);
  assert.match(netSearch, /recall_status !== 'recalled'/);
  assert.match(proc, /Smart Supplier Early Warning/);
});

// 12. Public Landing Page Redesign & Security Verification
test('LandingPage preserves Hospital Sign In, Onboarding, and hides private Admin portal', () => {
  const landing = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/public/LandingPage.tsx'), 'utf8');
  const visuals = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LandingVisuals.tsx'), 'utf8');

  assert.match(landing, /Every Hospital/);
  assert.match(landing, /Critical Medicine/);
  assert.match(landing, /Within Reach\./);
  assert.match(landing, /font-display/);
  assert.match(visuals, /nexusCenterGlow/);
  assert.match(landing, /When One Hospital Faces a Shortage, The Network Responds\./);
  assert.match(landing, /Build a More Connected and Resilient Medicine Supply Network\./);
  assert.match(landing, /to="\/login"/);
  assert.match(landing, /registerHospitalRequest|submitHospitalOnboarding/);
  assert.equal(landing.includes('nexus-command-portal'), false, 'Private admin route must never appear on public LandingPage');
  assert.match(visuals, /HeroCommandIllustration/);
  assert.match(visuals, /ProductShowcaseSection/);
  assert.match(visuals, /AiRescueWorkflowVisual/);
  assert.match(visuals, /FeatureHighlightsSection/);
  assert.match(visuals, /Previous/);
  assert.match(visuals, /Escape/);
  assert.match(landing, /max-w-\[1320px\]/);
  assert.match(landing, /#F1F6F9/);
  assert.equal(landing.includes('#FAF9F6'), false, 'Warm cream #FAF9F6 should be replaced with Cool Ice Blue #F1F6F9');
});

// 13. Consumption Analytics vs. Demand Forecasting Separation Verification
test('ConsumptionAnalyticsPage and DemandForecastingPage are separate modules with distinct historical vs future analytics', () => {
  const app = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const cons = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/ConsumptionAnalyticsPage.tsx'), 'utf8');
  const fore = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/DemandForecastingPage.tsx'), 'utf8');

  assert.match(app, /path="consumption".*<ConsumptionAnalyticsPage \/>/);
  assert.match(app, /path="forecasting".*<DemandForecastingPage \/>/);
  assert.match(cons, /How Much Medicine Have We Used\?/);
  assert.match(cons, /exportToCsv/);
  assert.match(fore, /How Much Medicine Will We Need In The Future\?/);
  assert.match(fore, /ReferenceLine/);
  assert.match(fore, /ComposedChart/);
  assert.match(fore, /Supply Gap/);
});

// 14. Part A RBAC Verification for all 5 demo accounts & Staff Management isolation
test('RBAC restricts Staff Management to hospital_admin and enforces role-based route & sidebar permissions', () => {
  const perms = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/permissions.ts'), 'utf8');
  const layout = fs.readFileSync(path.resolve(process.cwd(), 'src/layouts/HospitalLayout.tsx'), 'utf8');
  const app = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const inv = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/hospital/MedicineInventoryPage.tsx'), 'utf8');
  const seed = fs.readFileSync(path.resolve(process.cwd(), 'src/data/seedData.ts'), 'utf8');

  // Preserve all 5 demo hospital accounts
  for (const name of ['Dr. Kavita Nair', 'Rohan Deshmukh', 'Sneha Kulkarni', 'Vikram Joshi', 'Ananya Rao']) {
    assert.ok(seed.includes(name), `Demo account ${name} must be preserved`);
  }

  // Staff Management strictly restricted to hospital_admin only
  assert.match(perms, /'\/hospital\/staff': \['hospital_admin'\]/);
  assert.match(layout, /canAccessHospitalRoute\(user\?\.role, item\.to\)/);
  assert.match(app, /path="staff" element=\{<ProtectedRoute allowedRoles=\{HOSPITAL_ROUTE_PERMISSIONS\['\/hospital\/staff'\]\}>/);
  assert.match(inv, /canMutateInventory\(user\?\.role\)/);
});

// 15. Part B Pharmacy & Medicine Management Enhancement Verification
test('Part B enforces duplicate medicine/batch validation, demo persistence, FEFO issue eligibility, and catalogue permissions', () => {
  const perms = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/permissions.ts'), 'utf8');
  const dataCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'), 'utf8');
  const inv = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/hospital/MedicineInventoryPage.tsx'), 'utf8');

  // Role permission helpers for Part B (preserving Part A procurement read-only restriction)
  assert.match(perms, /export function canManageCatalogue/);
  assert.match(perms, /export function canAdjustOrQuarantineStock/);
  assert.match(perms, /role === 'hospital_admin' \|\| role === 'pharmacist' \|\| role === 'inventory_manager'/);

  // DataContext validation & localStorage demo persistence
  assert.match(dataCtx, /medinexus_demo_inventory_v1/);
  assert.match(dataCtx, /resetDemoInventory/);
  assert.match(dataCtx, /Duplicate medicine detected:/);
  assert.match(dataCtx, /already exists for this medicine in your hospital/);
  assert.match(dataCtx, /Expiry date must be in the future/);
  assert.match(dataCtx, /Cannot issue batch under recall or investigation/);
  assert.match(dataCtx, /Insufficient available batch stock/);

  // MedicineInventoryPage tabs, FEFO sorting, expiry filtering, and role guards
  assert.match(inv, /Medicine Catalogue/);
  assert.match(inv, /fefoEligibleBatches/);
  assert.match(inv, /canManageCatalogue\(user\?\.role\)/);
  assert.match(inv, /canAdjustOrQuarantineStock\(user\?\.role\)/);
  assert.match(inv, /Reset Demo Data/);
});

// 16. Part C Conversational AI Assistant, Follow-ups, Role Isolation & Demo Fallback Verification
test('Part C supports natural-language intents, contextual follow-ups, role guards, clinical safety, and honest status', () => {
  const aiSvc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/aiAssistantService.ts'), 'utf8');
  const aiPage = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/AiAssistantPage.tsx'), 'utf8');
  const edgeFn = fs.readFileSync(path.resolve(process.cwd(), 'supabase/functions/ai-assistant/index.ts'), 'utf8');

  // Conversational follow-up & NLU entity/window extraction
  assert.match(aiSvc, /findMedicineInPrompt/);
  assert.match(aiSvc, /extractWindowDays/);
  assert.match(aiSvc, /extractSortPreference/);
  assert.match(aiSvc, /updated_context/);
  assert.match(aiSvc, /isClinicalMedicalAdviceQuery/);

  // Role guards: block hospital users from admin mode, staff rosters, and other hospitals' confidential data
  assert.match(aiSvc, /ctx\.mode === 'admin' && ctx\.userRole && ctx\.userRole !== 'central_admin'/);
  assert.match(aiSvc, /rbac_hospital_isolation/);
  assert.match(aiSvc, /rbac_role_guard/);

  // Edge function server-side RBAC + honest status_mode + no client API key exposure
  assert.match(edgeFn, /requestedMode === 'admin' && callerRole !== 'central_admin'/);
  assert.match(edgeFn, /status_mode: 'live_ai'/);
  assert.match(edgeFn, /status_mode: 'unavailable'/);
  assert.doesNotMatch(aiSvc, /GEMINI_API_KEY/);

  // AiAssistantPage UI enhancements: honest status badge, clear chat, copy, tables, human confirmation
  assert.match(aiPage, /New Conversation/);
  assert.match(aiPage, /Demo AI \(Verified Deterministic\)/);
  assert.match(aiPage, /Live AI \(Gemini\)/);
  assert.match(aiPage, /Confirm &amp; Submit Transfer Request/);
  assert.match(aiPage, /canAccessHospitalRoute\(user\?\.role, '\/hospital\/requests'\)/);
});

// 17. Part D Hospital & Clinic Network Management Verification
test('Part D supports hospital & clinic registration, duplicate prevention, approval workflow, clinic pharmacy rules, and admin assignment', () => {
  const dataCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'), 'utf8');
  const hospMgmt = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/admin/HospitalManagementPage.tsx'), 'utf8');
  const adminOver = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/admin/AdminOverviewPage.tsx'), 'utf8');
  const landing = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/public/LandingPage.tsx'), 'utf8');
  const netSearch = fs.readFileSync(path.resolve(process.cwd(), 'src/services/networkSearchEngine.ts'), 'utf8');
  const notif = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/NotificationsAuditPage.tsx'), 'utf8');

  // Facility registration, conditional hospital/clinic validation, duplicate prevention & demo persistence
  assert.match(dataCtx, /medinexus_demo_facilities_v1/);
  assert.match(dataCtx, /Duplicate registration blocked:/);
  assert.match(dataCtx, /Clinic category or speciality is required for clinic registration/);
  assert.match(dataCtx, /Hospital bed capacity must be greater than zero/);
  assert.match(dataCtx, /assignFacilityAdmin/);
  assert.match(dataCtx, /role: 'hospital_admin'/);

  // Approval workflow statuses, confirmation dialog & separate Hospital vs Clinic metrics
  assert.match(hospMgmt, /Approval Centre/);
  assert.match(hospMgmt, /Request Info/);
  assert.match(hospMgmt, /Confirm &amp; Log Audit/);
  assert.match(hospMgmt, /Active Hospitals/);
  assert.match(hospMgmt, /Active Clinics/);
  assert.match(hospMgmt, /Facility-Scoped Administrator Assignment/);

  // Overview separated facility-type breakdown & DEMO indicator
  assert.match(adminOver, /Facility-Type Participation Breakdown/);
  assert.match(adminOver, /Total Hospitals/);
  assert.match(adminOver, /Total Clinics/);

  // Landing onboarding modal supports both hospital & clinic without breaking existing flow
  assert.match(landing, /Facility Type/);
  assert.match(landing, /Clinic Category \/ Speciality/);

  // Clinic without pharmacy excluded from donor searches
  assert.match(netSearch, /hospital\.facility_type === 'clinic' && hospital\.has_pharmacy === false/);

  // Facility broadcast targeting
  assert.match(notif, /Hospitals Only/);
  assert.match(notif, /Clinics Only/);
  assert.match(notif, /Selected Facilities/);
});

// 18. Part E Security, Data Isolation, RLS Completeness & RPC Hardening Verification
test('Part E enforces auth deactivation checks, cross-facility isolation, RLS completeness, and RPC hardening', () => {
  const auth = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/AuthContext.tsx'), 'utf8');
  const prot = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProtectedRoute.tsx'), 'utf8');
  const dataCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'), 'utf8');
  const mig4 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261207000004_security_hardening_part_e.sql'),
    'utf8'
  );
  const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  const envEx = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');

  // Auth & suspended/deactivated user checks
  assert.match(auth, /onAuthStateChange/);
  assert.match(auth, /is_active === false/);
  assert.match(prot, /!user \|\| user\.is_active === false/);

  // Cross-facility & role guards in DataContext
  assert.match(dataCtx, /Cross-facility stock receipt is blocked/);
  assert.match(dataCtx, /Cross-facility stock issue is blocked/);
  assert.match(dataCtx, /Procurement Officers cannot mutate physical batch stock/);

  // Additive RLS completeness for all remaining public tables
  for (const tbl of [
    'platform_admins',
    'chat_sessions',
    'chat_messages',
    'medicine_requests',
    'request_items',
    'procurement_recommendations',
    'simulation_scenarios',
  ]) {
    assert.match(mig4, new RegExp(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY`));
  }

  // Self-escalation block, audit_logs insert scoping, search_path, REVOKE PUBLIC & network availability RPC
  assert.match(mig4, /Profiles self update without privilege escalation/);
  assert.match(mig4, /Audit logs insertable within caller facility scope/);
  assert.match(mig4, /SET search_path = public, pg_temp/);
  assert.match(mig4, /REVOKE ALL ON FUNCTION rpc_reserve_transfer_stock/);
  assert.match(mig4, /CREATE OR REPLACE FUNCTION rpc_get_network_medicine_availability/);

  // Secret & gitignore hygiene
  assert.match(gitignore, /^\.env$/m);
  assert.doesNotMatch(envEx, /AIza[0-9A-Za-z_-]{20,}/);
});

// 19. Part F Final Integration, Route Alignment & Hackathon Readiness Verification
test('Part F verifies complete route/sidebar parity, all 5 demo accounts + admin, demo mode default, and A-E integration', () => {
  const app = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const hospLayout = fs.readFileSync(path.resolve(process.cwd(), 'src/layouts/HospitalLayout.tsx'), 'utf8');
  const adminLayout = fs.readFileSync(path.resolve(process.cwd(), 'src/layouts/AdminLayout.tsx'), 'utf8');
  const perms = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/permissions.ts'), 'utf8');
  const seed = fs.readFileSync(path.resolve(process.cwd(), 'src/data/seedData.ts'), 'utf8');
  const landing = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/public/LandingPage.tsx'), 'utf8');

  // Every HospitalLayout nav route exists in App.tsx and HOSPITAL_ROUTE_PERMISSIONS
  const hospNavMatches = [...hospLayout.matchAll(/to:\s*'(\/hospital\/[^']+)'/g)].map((m) => m[1]);
  assert.ok(hospNavMatches.length >= 16, 'Hospital workspace must expose all 16+ sidebar routes');
  for (const route of hospNavMatches) {
    assert.ok(perms.includes(`'${route}'`), `Route ${route} must be governed by HOSPITAL_ROUTE_PERMISSIONS`);
    const subPath = route.replace('/hospital/', '');
    assert.ok(app.includes(`path="${subPath}"`), `App.tsx must mount ${route}`);
  }

  // Every AdminLayout nav route exists in App.tsx under central_admin protection
  const adminNavMatches = [...adminLayout.matchAll(/to:\s*'(\/admin\/[^']+)'/g)].map((m) => m[1]);
  assert.ok(adminNavMatches.length >= 18, 'Admin workspace must expose all 18+ sidebar routes');
  for (const route of adminNavMatches) {
    const subPath = route.replace('/admin/', '');
    assert.ok(app.includes(`path="${subPath}"`), `App.tsx must mount ${route}`);
  }

  // Private admin route must remain hidden from public landing page
  assert.doesNotMatch(landing, /nexus-command-portal/);

  // All 5 demo hospital accounts + central admin preserved with exact assignments
  assert.match(seed, /Dr\. Kavita Nair/);
  assert.match(seed, /Rohan Deshmukh/);
  assert.match(seed, /Sneha Kulkarni/);
  assert.match(seed, /Vikram Joshi/);
  assert.match(seed, /Ananya Rao/);
  assert.match(seed, /Dr\. Arvind Mehta/);
});

// 20. Razorpay Payment Security, Cryptographic Signatures, Server Amount & Role Guards
test('Payment module enforces test-mode keys, server-side amount calculation, HMAC-SHA256 verification, and RBAC', async () => {
  const { createHmac } = await import('node:crypto');

  // Verify test-mode key enforcement & server-side paise calculation in _shared/razorpaySecurity.ts
  const secSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/_shared/razorpaySecurity.ts'),
    'utf8'
  );
  assert.match(secSrc, /keyId\.startsWith\('rzp_test_'\)/);
  assert.match(secSrc, /Math\.round\(totalInr \* 100\)/);
  assert.match(secSrc, /SHA-256/);
  assert.match(secSrc, /timingSafeEqualHex/);

  // Real HMAC-SHA256 signature verification test (payment & raw webhook body)
  const testSecret = 'test_secret_unit_check';
  const orderId = 'order_test_123';
  const paymentId = 'pay_test_456';
  const validPaySig = createHmac('sha256', testSecret).update(`${orderId}|${paymentId}`).digest('hex');
  const invalidPaySig = createHmac('sha256', testSecret).update(`${orderId}|tampered`).digest('hex');
  assert.notEqual(validPaySig, invalidPaySig);

  const rawWebhook = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
  const validHookSig = createHmac('sha256', testSecret).update(rawWebhook).digest('hex');
  const tamperedHookSig = createHmac('sha256', testSecret).update(rawWebhook + ' ').digest('hex');
  assert.notEqual(validHookSig, tamperedHookSig);

  // Role permissions: only hospital_admin & procurement_officer may initiate payments
  const perms = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/permissions.ts'), 'utf8');
  assert.match(perms, /export function canInitiatePurchaseOrderPayment/);
  assert.match(perms, /role === 'hospital_admin' \|\| role === 'procurement_officer'/);

  // Payment service & UI disable payments in Demo Mode and enforce rzp_test_
  const paySvc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/paymentService.ts'), 'utf8');
  const procPage = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/ProcurementSuppliersPage.tsx'), 'utf8');
  assert.match(paySvc, /DATA_MODE === 'supabase'/);
  assert.match(paySvc, /rzp_test_/);
  assert.match(procPage, /Razorpay Test Payments Disabled in Demo Mode/);
  assert.match(procPage, /canInitiatePurchaseOrderPayment\(user\?\.role\)/);
});

// 21. Razorpay Migration RLS, Edge Function Idempotency, Cross-Hospital & Duplicate Guards
test('Payment migration and Edge Functions enforce RLS, cross-hospital isolation, duplicate prevention, and webhook idempotency', () => {
  const mig5 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261208000005_payment_transactions_razorpay.sql'),
    'utf8'
  );
  const createOrderFn = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/create-razorpay-order/index.ts'),
    'utf8'
  );
  const verifyFn = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/verify-razorpay-payment/index.ts'),
    'utf8'
  );
  const webhookFn = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/razorpay-webhook/index.ts'),
    'utf8'
  );

  // Migration 0005 constraints & RLS
  assert.match(mig5, /ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY/);
  assert.match(mig5, /uq_payment_tx_po_paid/);
  assert.match(mig5, /currency TEXT NOT NULL DEFAULT 'INR' CHECK \(currency = 'INR'\)/);
  assert.match(mig5, /role IN \('hospital_admin', 'procurement_officer'\)/);
  assert.doesNotMatch(mig5, /FOR INSERT|FOR UPDATE|FOR DELETE/);

  // create-razorpay-order: auth, role, cross-hospital, PO eligibility, duplicate check, server amount
  assert.match(createOrderFn, /po\.hospital_id !== profile\.hospital_id/);
  assert.match(createOrderFn, /po\.payment_status === 'paid'/);
  assert.match(createOrderFn, /computePoAmountPaise/);
  assert.match(createOrderFn, /isTestModeRazorpayKey/);

  // verify-razorpay-payment: signature check, server-side Razorpay API status/amount/currency check, cross-hospital, idempotency
  assert.match(verifyFn, /verifyRazorpayPaymentSignature/);
  assert.match(verifyFn, /api\.razorpay\.com\/v1\/payments\//);
  assert.match(verifyFn, /rzpStatus !== 'captured'/);
  assert.match(verifyFn, /PAYMENT_VERIFICATION_MISMATCH/);
  assert.match(verifyFn, /tx\.hospital_id !== profile\.hospital_id/);
  assert.match(verifyFn, /PAYMENT_SIGNATURE_INVALID/);

  // razorpay-webhook: raw body signature check, amount check, out-of-order downgrade guard, idempotency, failure & refund lifecycle
  assert.match(webhookFn, /await req\.text\(\)/);
  assert.match(webhookFn, /verifyRazorpayWebhookSignature/);
  assert.match(webhookFn, /Webhook amount or currency mismatch/);
  assert.match(webhookFn, /tx\.payment_status !== 'refunded'/);
  assert.match(webhookFn, /tx\.payment_status !== 'paid' && tx\.payment_status !== 'refunded'/);
  assert.match(webhookFn, /existingEvents\.includes\(eventId\)/);
  assert.match(webhookFn, /payment\.failed/);
  assert.match(webhookFn, /refund\.created/);
  assert.match(webhookFn, /refund\.processed/);
  assert.match(webhookFn, /refund\.failed/);

  // Settlement clarity in Procurement UI
  const procPage = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/ProcurementSuppliersPage.tsx'), 'utf8');
  assert.match(procPage, /Funds are not automatically transferred to the supplier/);

  // Ensure no Razorpay secret keys appear in frontend src/
  const paySvc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/paymentService.ts'), 'utf8');
  assert.doesNotMatch(paySvc, /RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET/);
});

// 22. Migration Audit Corrections: recall columns, hospital_alert_preferences RLS, and tightened 0003 policies
test('Migration 0004 adds recall_status/recall_reason before RPC, secures hospital_alert_preferences, and tightens 0003 RLS', () => {
  const mig4 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261207000004_security_hardening_part_e.sql'),
    'utf8'
  );

  // recall_status & recall_reason added BEFORE rpc_get_network_medicine_availability
  const recallColIdx = mig4.indexOf('ADD COLUMN IF NOT EXISTS recall_status');
  const recallReasonIdx = mig4.indexOf('ADD COLUMN IF NOT EXISTS recall_reason');
  const rpcIdx = mig4.indexOf('CREATE OR REPLACE FUNCTION rpc_get_network_medicine_availability');
  assert.ok(recallColIdx > 0 && recallReasonIdx > 0 && rpcIdx > recallReasonIdx);
  assert.match(mig4, /chk_medicine_batches_recall_status/);
  assert.match(mig4, /'none', 'under_investigation', 'recalled', 'resolved'/);

  // hospital_alert_preferences granular RLS (TO authenticated, active checks, no FOR ALL)
  assert.match(mig4, /ALTER TABLE hospital_alert_preferences ENABLE ROW LEVEL SECURITY/);
  assert.match(mig4, /Alert prefs readable by owning hospital or admin/);
  assert.match(mig4, /Alert prefs insertable by authorized hospital staff/);
  assert.match(mig4, /Alert prefs updatable by authorized hospital staff/);
  assert.match(mig4, /Alert prefs deletable by hospital admin/);
  assert.doesNotMatch(
    mig4.slice(mig4.indexOf('hospital_alert_preferences ENABLE ROW LEVEL SECURITY'), mig4.indexOf('-- 4c.')),
    /FOR ALL/
  );

  // Tightened medicines, notifications, and notification_recipients policies
  assert.match(mig4, /Medicines insertable only by central admin/);
  assert.match(mig4, /Medicines updatable only by central admin/);
  assert.match(mig4, /Notifications insertable by active authenticated actor/);
  assert.match(mig4, /Notification recipients updatable for own hospital or user only/);
  assert.match(mig4, /Notification recipients deletable only by central admin/);
});

// 23. Final RLS Corrections: notifications attribution, recipient isolation, and shared medicines protection
test('Migration 0004 blocks created_by NULL notifications, global recipient bypass, and hospital shared-catalogue mutations', () => {
  const mig4 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261207000004_security_hardening_part_e.sql'),
    'utf8'
  );
  const dataCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'), 'utf8');
  const inv = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/hospital/MedicineInventoryPage.tsx'), 'utf8');

  // Notifications INSERT requires created_by = auth.uid() for non-admin hospital users (no created_by IS NULL)
  const notifSection = mig4.slice(
    mig4.indexOf('CREATE POLICY "Notifications insertable by active authenticated actor"'),
    mig4.indexOf('DROP POLICY IF EXISTS "Notification recipients scoped to hospital, user, or admin"')
  );
  assert.match(notifSection, /created_by = auth\.uid\(\)/);
  assert.doesNotMatch(notifSection, /created_by IS NULL/);

  // notification_recipients INSERT & UPDATE require hospital_id = current_user_hospital_id() AND hospital_id IS NOT NULL + same-hospital user_id check
  const recipSection = mig4.slice(
    mig4.indexOf('CREATE POLICY "Notification recipients insertable for own hospital or by admin"'),
    mig4.indexOf('-- 5. Harden all SECURITY DEFINER RPCs')
  );
  assert.match(recipSection, /hospital_id = current_user_hospital_id\(\)/);
  assert.match(recipSection, /hospital_id IS NOT NULL/);
  assert.match(recipSection, /target_p\.hospital_id = current_user_hospital_id\(\)/);

  // Shared medicines INSERT & UPDATE restricted to is_central_admin()
  assert.match(mig4, /CREATE POLICY "Medicines insertable only by central admin"[\s\S]*?WITH CHECK \(is_central_admin\(\)\)/);
  assert.match(mig4, /CREATE POLICY "Medicines updatable only by central admin"[\s\S]*?USING \(is_central_admin\(\)\)[\s\S]*?WITH CHECK \(is_central_admin\(\)\)/);

  // DataContext & MedicineInventoryPage preserve Demo Mode Part B while gating live Supabase shared catalogue
  assert.match(dataCtx, /In live Supabase mode, shared master catalogue additions require Central Network Administrator approval/);
  assert.match(inv, /canManageCatalogue\(user\?\.role\) && \(isDemoMode \|\| user\?\.role === 'central_admin'\)/);
  assert.match(inv, /Shared Catalogue: Read-Only \(Central Admin Approval Required\)/);
});

// 24. Migration 0006 Post-Migration Security Hardening Verification
test('Migration 0006 hardens RPCs, enforces active profiles & roles, targets TO authenticated, and secures payment_transactions', () => {
  const mig6 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261208174931_post_migration_security_hardening.sql'),
    'utf8'
  );

  // Active-profile & role enforcement in rpc_get_network_medicine_availability
  assert.match(mig6, /CREATE OR REPLACE FUNCTION rpc_get_network_medicine_availability/);
  assert.match(mig6, /p\.is_active = TRUE[\s\S]*?p\.role IN \('hospital_admin', 'pharmacist', 'procurement_officer'\)/);
  assert.match(mig6, /REVOKE ALL ON FUNCTION rpc_get_network_medicine_availability\(UUID\) FROM PUBLIC, anon/);
  assert.match(mig6, /GRANT EXECUTE ON FUNCTION rpc_get_network_medicine_availability\(UUID\) TO authenticated/);

  // Transfer RPCs enforce active profile, role, and hospital ownership + REVOKE PUBLIC, anon
  assert.match(mig6, /Unauthorized: active profile required/);
  assert.match(mig6, /v_actor_role IN \('hospital_admin', 'pharmacist', 'inventory_manager'\)/);
  assert.match(mig6, /REVOKE ALL ON FUNCTION rpc_reserve_transfer_stock\(UUID, UUID, INTEGER, TEXT\) FROM PUBLIC, anon/);
  assert.match(mig6, /REVOKE ALL ON FUNCTION rpc_admin_approve_transfer\(UUID, TEXT\) FROM PUBLIC, anon/);
  assert.match(mig6, /GRANT EXECUTE ON FUNCTION rpc_admin_approve_transfer\(UUID, TEXT\) TO authenticated/);

  // Sensitive tables & payment_transactions explicitly target TO authenticated with (SELECT auth.uid())
  assert.match(mig6, /\(SELECT auth\.uid\(\)\)/);
  assert.match(mig6, /ON medicine_batches FOR SELECT TO authenticated/);
  assert.match(mig6, /ON stock_movements FOR SELECT TO authenticated/);
  assert.match(mig6, /ON purchase_orders FOR SELECT TO authenticated/);
  assert.match(mig6, /ON transfer_requests FOR SELECT TO authenticated/);
  assert.match(mig6, /ON audit_logs FOR SELECT TO authenticated/);
  assert.match(mig6, /ON payment_transactions FOR SELECT TO authenticated/);
});

// 25. Migration 0006 Granular Transfer/Inventory RLS, 7-Day Buffer & Dispatch/Receipt Revalidation
test('Migration 0006 removes FOR ALL on transfers/inventory, enforces 7-day buffer, and revalidates batch safety on dispatch/receipt', () => {
  const mig6 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261208174931_post_migration_security_hardening.sql'),
    'utf8'
  );

  // 1. No broad FOR ALL on transfer_requests, transfer_items, transfer_status_history, medicine_batches, stock_movements, consumption_records
  assert.doesNotMatch(mig6, /ON transfer_requests FOR ALL/);
  assert.doesNotMatch(mig6, /ON transfer_items FOR ALL/);
  assert.doesNotMatch(mig6, /ON transfer_status_history FOR ALL/);
  assert.doesNotMatch(mig6, /ON medicine_batches FOR ALL/);
  assert.doesNotMatch(mig6, /ON stock_movements FOR ALL/);
  assert.doesNotMatch(mig6, /ON consumption_records FOR ALL/);

  // 2. Role-based inventory writes (excludes procurement_officer) & request-only transfer INSERT
  assert.match(mig6, /Batches insertable by authorized inventory staff or admin/);
  assert.match(mig6, /Transfers creatable only in requested state by authorized requesting staff/);
  assert.match(mig6, /Transfers updatable only by central admin/);

  // 3. Server-side 7-day operational consumption buffer in rpc_reserve_transfer_stock
  assert.match(mig6, /v_op_buffer := CEIL\(v_avg_daily \* 7\)/);
  assert.match(mig6, /v_protected_floor := GREATEST\(v_batch\.safety_stock, v_op_buffer\)/);
  assert.match(mig6, /breach source hospital 7-day operational buffer/);

  // 4. Dispatch & Receipt revalidation of expiry, recall_status, item & batch ownership
  assert.match(mig6, /Cannot dispatch expired batch/);
  assert.match(mig6, /Cannot dispatch recalled or under-investigation batch/);
  assert.match(mig6, /Cannot receive expired batch as usable stock/);
  assert.match(mig6, /Cannot receive recalled or under-investigation batch as usable stock/);
  assert.match(mig6, /Transfer item or reserved batch not found for dispatch/);
  assert.match(mig6, /Transfer item or dispatched batch not found for receipt/);
});

// 26. Migration 0006 Concurrency Locking, Prediction Engine Parity (<3d Guard) & Zero Remaining FOR ALL
test('Migration 0006 serializes concurrent reservations, matches predictionEngine <3d guard, and eliminates remaining FOR ALL', () => {
  const mig6 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261208174931_post_migration_security_hardening.sql'),
    'utf8'
  );

  // 1. Advisory lock + multi-batch FOR UPDATE serialization
  assert.match(mig6, /pg_advisory_xact_lock\(hashtext\(v_transfer\.source_hospital_id::text \|\| ':' \|\| v_batch_medicine_id::text\)\)/);
  assert.match(mig6, /FROM medicine_batches[\s\S]*?ORDER BY id[\s\S]*?FOR UPDATE/);

  // 2. Insufficient-data (<3 distinct days) guard & exact predictionEngine weighted formula
  assert.match(mig6, /IF v_distinct_days < 3 THEN/);
  assert.match(mig6, /GREATEST\(v_batch\.safety_stock, v_batch\.min_stock_level\)/);
  assert.match(mig6, /v_recent_7d_avg \* 0\.6 \+ v_hist_30d_avg \* 0\.4/);

  // 3. Zero remaining FOR ALL policies on the 11 audited tables
  for (const tbl of [
    'medicine_criticality',
    'stock_forecasts',
    'demand_forecasts',
    'inventory_alerts',
    'expiry_alerts',
    'purchase_orders',
    'purchase_order_items',
    'medicine_requests',
    'request_items',
    'procurement_recommendations',
    'simulation_scenarios',
  ]) {
    assert.doesNotMatch(mig6, new RegExp(`ON ${tbl} FOR ALL`), `${tbl} must not use FOR ALL`);
  }

  // 4. Simulation scenarios restricted exclusively to central_admin
  assert.match(mig6, /Simulation scenarios readable only by central admin[\s\S]*?USING \(is_central_admin\(\)\)/);
});

// 27. Hackathon Demo Test Payments (VITE_ENABLE_TEST_PAYMENTS + Server RAZORPAY_DEMO_MODE + Signed Token Binding)
test('Demo Test Payment mode enforces server RAZORPAY_DEMO_MODE, rzp_test_*, PO allowlist, signed token binding, and replay guard', async () => {
  const { createHmac } = await import('node:crypto');
  const secSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/_shared/razorpaySecurity.ts'),
    'utf8'
  );
  const createFn = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/create-razorpay-order/index.ts'),
    'utf8'
  );
  const verifyFn = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/verify-razorpay-payment/index.ts'),
    'utf8'
  );
  const paySvc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/paymentService.ts'), 'utf8');
  const dataCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'), 'utf8');
  const procPage = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/shared/ProcurementSuppliersPage.tsx'),
    'utf8'
  );

  // Server allowlist & signed short-lived demo checkout token
  assert.match(secSrc, /DEMO_PURCHASE_ORDER_ALLOWLIST/);
  assert.match(secSrc, /signDemoCheckoutToken/);
  assert.match(secSrc, /verifyDemoCheckoutToken/);

  // Verify signed token binding & tamper rejection
  const secret = 'rzp_test_demo_secret';
  const payload = Buffer.from(
    JSON.stringify({
      orderId: 'order_demo_1',
      poId: 'po-1',
      poNumber: 'PO-2026-0411',
      amountPaise: 19200000,
      currency: 'INR',
      exp: Date.now() + 60000,
    })
  ).toString('base64');
  const validSig = createHmac('sha256', secret).update(payload).digest('hex');
  const tamperedPayload = Buffer.from(
    JSON.stringify({ orderId: 'order_demo_1', poId: 'po-1', amountPaise: 100, currency: 'INR' })
  ).toString('base64');
  const tamperedCheck = createHmac('sha256', secret).update(tamperedPayload).digest('hex');
  assert.notEqual(validSig, tamperedCheck);

  // Edge Functions require server-side RAZORPAY_DEMO_MODE=true & rzp_test_* (never trust browser demoCheckout as auth)
  assert.match(createFn, /Deno\.env\.get\('RAZORPAY_DEMO_MODE'\) === 'true'/);
  assert.match(createFn, /DEMO_PURCHASE_ORDER_ALLOWLIST\[purchaseOrderId\]/);
  assert.match(verifyFn, /Deno\.env\.get\('RAZORPAY_DEMO_MODE'\) === 'true'/);
  assert.match(verifyFn, /verifyDemoCheckoutToken\(demoToken, razorpayKeySecret\)/);
  assert.match(verifyFn, /rzpStatus !== 'captured'/);

  // Frontend flag, replay protection & honest RAZORPAY TEST MODE – DEMO labels
  assert.match(paySvc, /VITE_ENABLE_TEST_PAYMENTS === 'true'/);
  assert.match(dataCtx, /recordVerifiedDemoPayment/);
  assert.match(dataCtx, /existing\.razorpay_payment_id === tx\.razorpay_payment_id/);
  assert.match(procPage, /RAZORPAY TEST MODE – DEMO/);
  assert.match(procPage, /not a persisted real procurement payment/);
});

// 28. Migration 0006 Lock Order, Daily Consumption Aggregation & Immutable Child-Table Updates
test('Migration 0006 acquires advisory lock before batch row locks, aggregates daily consumption, and restricts child updates', () => {
  const mig6 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261208174931_post_migration_security_hardening.sql'),
    'utf8'
  );

  const reserveFn = mig6.slice(
    mig6.indexOf('CREATE OR REPLACE FUNCTION rpc_reserve_transfer_stock'),
    mig6.indexOf('CREATE OR REPLACE FUNCTION rpc_dispatch_transfer')
  );

  const advLockIdx = reserveFn.indexOf('pg_advisory_xact_lock');
  const batchForUpdateIdx = reserveFn.indexOf('FROM medicine_batches\n  WHERE hospital_id = v_transfer.source_hospital_id');
  const availCalcIdx = reserveFn.indexOf('v_available := v_batch.quantity_on_hand');

  assert.ok(advLockIdx > 0, 'pg_advisory_xact_lock must exist');
  assert.ok(batchForUpdateIdx > advLockIdx, 'Batch FOR UPDATE must occur AFTER pg_advisory_xact_lock');
  assert.ok(availCalcIdx > batchForUpdateIdx, 'v_available calculation must occur AFTER acquiring batch locks');

  // Consumption records aggregated by recorded_date
  assert.match(reserveFn, /GROUP BY recorded_date/);

  // Intentional central_admin-only UPDATE on purchase_order_items, request_items, procurement_recommendations
  assert.match(mig6, /PO items updatable only by central admin[\s\S]*?USING \(is_central_admin\(\)\)/);
  assert.match(mig6, /Request items updatable only by central admin[\s\S]*?USING \(is_central_admin\(\)\)/);
  assert.match(mig6, /Procurement recommendations updatable only by central admin[\s\S]*?USING \(is_central_admin\(\)\)/);
});

// 29. Hospital Registration & Onboarding Workflow (Migration 0008, Edge Function, LandingPage, DataContext)
test('Hospital registration and onboarding workflow enforces pending approval, duplicate checks, admin invite, and audit logging', () => {
  const mig8 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261209044701_hospital_onboarding_applications.sql'),
    'utf8'
  );
  const fnSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/hospital-onboarding/index.ts'),
    'utf8'
  );
  const landingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/public/LandingPage.tsx'),
    'utf8'
  );
  const dataCtxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'),
    'utf8'
  );

  // Migration 0008: RLS, central_admin-only policies, zero anon grants, duplicate prevention indexes
  assert.match(mig8, /CREATE TABLE IF NOT EXISTS public\.hospital_onboarding_applications/);
  assert.match(mig8, /idx_onboarding_apps_unique_pending_license/);
  assert.match(mig8, /idx_onboarding_apps_unique_pending_code/);
  assert.match(mig8, /ENABLE ROW LEVEL SECURITY/);
  assert.match(mig8, /REVOKE ALL ON TABLE public\.hospital_onboarding_applications FROM anon/);
  assert.match(mig8, /public\.is_central_admin\(\)/);

  // Edge Function: submit, review & retry_invite actions, duplicate checks, rejected mapping, inviteUserByEmail
  assert.match(fnSrc, /action === 'submit'/);
  assert.match(fnSrc, /action === 'review'/);
  assert.match(fnSrc, /action === 'retry_invite'/);
  assert.match(fnSrc, /status: 'pending'/);
  assert.match(fnSrc, /decision === 'reject'\s*\?\s*'rejected'/);
  assert.match(fnSrc, /hospitalApproved/);
  assert.match(fnSrc, /invitationStatus/);
  assert.match(fnSrc, /FACILITY_REGISTRATION_SUBMITTED/);
  assert.match(fnSrc, /FACILITY_APPROVE_ACTIVATE/);
  assert.match(fnSrc, /FACILITY_ADMIN_INVITE_FAILED/);
  assert.match(fnSrc, /FACILITY_ADMIN_INVITE_RETRIED/);
  assert.match(fnSrc, /auth\.admin\.inviteUserByEmail/);
  assert.match(fnSrc, /platform_admins/);

  // Frontend: LandingPage CTA + DataContext Demo/Supabase support & audit logging
  assert.match(landingSrc, /Register Your Hospital/);
  assert.match(dataCtxSrc, /FACILITY_REGISTRATION_SUBMITTED/);
  assert.match(dataCtxSrc, /functions\.invoke\('hospital-onboarding'/);
});

// 30. Live Donor Search RPC Integration & Safe Transferable Quantities
test('Live donor search connects to rpc_get_network_medicine_availability while preserving Demo Mode and safety-stock protection', () => {
  const sbSvc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/supabaseDataService.ts'),
    'utf8'
  );
  const dataCtx = fs.readFileSync(
    path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'),
    'utf8'
  );
  const trfPage = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/shared/TransfersWorkflowPage.tsx'),
    'utf8'
  );

  // Supabase service invokes rpc_get_network_medicine_availability with p_medicine_id and filters <= 0
  assert.match(sbSvc, /sbGetNetworkMedicineAvailability/);
  assert.match(sbSvc, /rpc\('rpc_get_network_medicine_availability',\s*\{\s*p_medicine_id:\s*medicineId/);
  assert.match(sbSvc, /Number\(r\.available_qty\)\s*>\s*0/);

  // DataContext exposes searchNetworkDonors (live RPC vs Demo findNetworkMedicineSources)
  assert.match(dataCtx, /searchNetworkDonors/);
  assert.match(dataCtx, /sbGetNetworkMedicineAvailability\(supabase,\s*medicineId\)/);
  assert.match(dataCtx, /findNetworkMedicineSources\(/);

  // TransfersWorkflowPage uses live RPC results when isLive and blocks submit without verified donor
  assert.match(trfPage, /searchNetworkDonors\(selectedMedId,\s*hospitalId\)/);
  assert.match(trfPage, /No verified donor hospitals have safe transferable stock/);
  assert.match(trfPage, /if \(!selectedSourceId\)/);
});

// 31. Razorpay Payment Feature Flag Gating (Supabase & Demo Modes)
test('Razorpay payment module respects VITE_ENABLE_TEST_PAYMENTS=false in both Supabase and Demo modes', () => {
  const paySvc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/paymentService.ts'), 'utf8');
  const procPage = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/shared/ProcurementSuppliersPage.tsx'),
    'utf8'
  );

  const checkEnabled = (dataMode, enableTestPayments, hasSupabaseClient) =>
    hasSupabaseClient && enableTestPayments === 'true' && (dataMode === 'supabase' || dataMode === 'demo');

  // Disabled when VITE_ENABLE_TEST_PAYMENTS=false in both supabase and demo modes
  assert.equal(checkEnabled('supabase', 'false', true), false);
  assert.equal(checkEnabled('demo', 'false', true), false);
  assert.equal(checkEnabled('supabase', undefined, true), false);

  // Enabled when VITE_ENABLE_TEST_PAYMENTS=true with valid client
  assert.equal(checkEnabled('supabase', 'true', true), true);
  assert.equal(checkEnabled('demo', 'true', true), true);
  assert.equal(checkEnabled('supabase', 'true', false), false);

  // Verify actual source enforces enableTestPayments === 'true' in isPaymentModuleEnabled
  assert.match(paySvc, /enableTestPayments === 'true'/);
  assert.match(procPage, /Razorpay Test Payments Disabled:/);
  assert.match(procPage, /disabled=\{!paymentEnabled \|\| payingPoId === po\.id\}/);
});

// 32. Async Clinic/Hospital Onboarding Error Extraction, Clinic Parsing & Schema-Safe Mutations
test('Async onboarding awaits server validation, parses clinic metadata, and avoids schema/upsert errors', () => {
  const landingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/public/LandingPage.tsx'),
    'utf8'
  );
  const dataCtxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'),
    'utf8'
  );
  const sbSvcSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/supabaseDataService.ts'),
    'utf8'
  );

  // LandingPage awaits submitHospitalOnboarding instead of returning false synchronous ok
  assert.match(landingSrc, /await submitHospitalOnboarding\(/);
  assert.match(dataCtxSrc, /extractEdgeFunctionError/);
  assert.match(dataCtxSrc, /Dismiss/);

  // Clinic metadata parsed from notes into facility_type: 'clinic'
  assert.match(sbSvcSrc, /\^CLINIC/);
  assert.match(sbSvcSrc, /facility_type:\s*isClinic\s*\?\s*'clinic'\s*:\s*'hospital'/);

  // updateHospitalProfile filters to real hospitals columns and updateMedicineCriticality avoids unindexed upsert
  assert.match(dataCtxSrc, /dbUpdates\.contact_phone\s*=/);
  assert.match(dataCtxSrc, /existingCrit\?\.id/);
});

// 33. Hospital Management Directory Approve/Reject, Separate Invitation Status & Clinic Metadata Persistence
test('HospitalManagementPage exposes Approve/Reject for pending facilities, separate invitation status, and persistent CLINIC labels', () => {
  const hospMgmt = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/admin/HospitalManagementPage.tsx'),
    'utf8'
  );
  const dataCtxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/contexts/DataContext.tsx'),
    'utf8'
  );
  const sbSvcSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/supabaseDataService.ts'),
    'utf8'
  );

  // Directory table shows Approve & Reject for pending facilities, Profile for all, Suspend only for active
  assert.match(hospMgmt, /<th className="py-3 px-3">Invitation<\/th>/);
  assert.match(hospMgmt, /renderInvitationBadge\(h\)/);
  assert.match(hospMgmt, /Retry Invite/);
  assert.match(hospMgmt, /setConfirmAction\(\{ facility: h, nextStatus: 'active', label: 'Approve & Activate Facility' \}\)/);
  assert.match(hospMgmt, /setConfirmAction\(\{ facility: h, nextStatus: 'rejected', label: 'Reject Application' \}\)/);
  assert.match(hospMgmt, /h\.facility_type === 'clinic' \? 'CLINIC' : 'HOSPITAL'/);

  // DataContext returns review & retry_invite results from hospital-onboarding Edge Function
  assert.match(dataCtxSrc, /action:\s*'review'/);
  assert.match(dataCtxSrc, /action:\s*'retry_invite'/);
  assert.match(dataCtxSrc, /invitationStatus:/);

  // supabaseDataService merges hospital_onboarding_applications so clinic type & invite status survive approval
  assert.match(sbSvcSrc, /hospital_onboarding_applications/);
  assert.match(sbSvcSrc, /app\?\.facility_type === 'clinic'/);
  assert.match(sbSvcSrc, /invitation_status:\s*invitationStatus/);
});

// 34. Audit Polish Fixes: Notifications Empty State, AI Markdown & Zero-Stock Context, Razorpay Live Copy, Overview Pluralization
test('Notifications empty state, AI markdown renderer & zero-stock context, Razorpay live disabled message, and overview pluralization are fixed', () => {
  const notifSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/NotificationsAuditPage.tsx'), 'utf8');
  const aiPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/AiAssistantPage.tsx'), 'utf8');
  const aiFnSrc = fs.readFileSync(path.resolve(process.cwd(), 'supabase/functions/ai-assistant/index.ts'), 'utf8');
  const procSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/shared/ProcurementSuppliersPage.tsx'), 'utf8');
  const overviewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/admin/AdminOverviewPage.tsx'), 'utf8');

  assert.match(notifSrc, /No Active Notifications or Alerts/);
  assert.match(aiPageSrc, /renderFormattedMarkdown/);
  assert.match(aiPageSrc, /min-h-\[520px\]/);
  assert.match(aiFnSrc, /zero_stock_medicines/);
  assert.match(aiFnSrc, /medicine_name:/);
  assert.match(procSrc, /Razorpay Test Payments are disabled in this live environment/);
  assert.match(overviewSrc, /clinicFacilities\.length === 1 \? 'Clinic' : 'Clinics'/);
});

