import {
  AppNotification,
  AuditLog,
  ConsumptionRecord,
  Hospital,
  Medicine,
  MedicineBatch,
  Profile,
  PurchaseOrder,
  StockMovement,
  Supplier,
  SupplierMedicine,
  TransferRequest,
} from '@/types';
import { addDaysIso } from '@/utils/formatters';

const today = new Date();
const isoDaysAgo = (days: number) => addDaysIso(today, -days);
const isoDaysFromNow = (days: number) => addDaysIso(today, days);
const tsDaysAgo = (days: number, hour = 10) => {
  const d = new Date(today);
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
};

export const SEED_PROFILES: Profile[] = [
  {
    id: 'usr-admin-1',
    email: 'admin@medinexus.ai',
    full_name: 'Dr. Arvind Mehta',
    role: 'central_admin',
    hospital_id: null,
    phone: '+91-98200-11001',
    department: 'Central Command & Network Operations',
    is_active: true,
    created_at: tsDaysAgo(180),
  },
  {
    id: 'usr-hosp-a-admin',
    email: 'director@metrocare.org',
    full_name: 'Dr. Kavita Nair',
    role: 'hospital_admin',
    hospital_id: 'hosp-a',
    phone: '+91-98201-22010',
    department: 'Hospital Administration',
    is_active: true,
    created_at: tsDaysAgo(120),
  },
  {
    id: 'usr-hosp-a-pharm',
    email: 'pharmacist@metrocare.org',
    full_name: 'Rohan Deshmukh',
    role: 'pharmacist',
    hospital_id: 'hosp-a',
    phone: '+91-98201-22011',
    department: 'Clinical Pharmacy',
    is_active: true,
    created_at: tsDaysAgo(110),
  },
  {
    id: 'usr-hosp-a-proc',
    email: 'procurement@metrocare.org',
    full_name: 'Sneha Kulkarni',
    role: 'procurement_officer',
    hospital_id: 'hosp-a',
    phone: '+91-98201-22012',
    department: 'Supply & Procurement',
    is_active: true,
    created_at: tsDaysAgo(105),
  },
  {
    id: 'usr-hosp-b-inv',
    email: 'inventory@apexheart.org',
    full_name: 'Vikram Joshi',
    role: 'inventory_manager',
    hospital_id: 'hosp-b',
    phone: '+91-98202-33020',
    department: 'Central Pharmacy Store',
    is_active: true,
    created_at: tsDaysAgo(100),
  },
  {
    id: 'usr-hosp-c-pharm',
    email: 'pharmacy@sunrisemed.org',
    full_name: 'Ananya Rao',
    role: 'pharmacist',
    hospital_id: 'hosp-c',
    phone: '+91-98450-44030',
    department: 'Inpatient Pharmacy',
    is_active: true,
    created_at: tsDaysAgo(95),
  },
];

export const SEED_HOSPITALS: Hospital[] = [
  {
    id: 'hosp-a',
    code: 'MUM-MCG-01',
    name: 'Metro Care General Hospital',
    city: 'Mumbai',
    state: 'Maharashtra',
    region: 'West',
    bed_capacity: 620,
    icu_beds: 95,
    contact_email: 'pharmacy@metrocare.org',
    contact_phone: '+91-22-4012-8800',
    license_number: 'MH-HOSP-2021-8841',
    status: 'active',
    participating_since: '2025-01-15',
    last_sync_at: tsDaysAgo(0, 9),
  },
  {
    id: 'hosp-b',
    code: 'PUN-AHT-02',
    name: 'Apex Heart & Trauma Institute',
    city: 'Pune',
    state: 'Maharashtra',
    region: 'West',
    bed_capacity: 480,
    icu_beds: 110,
    contact_email: 'supply@apexheart.org',
    contact_phone: '+91-20-6612-7700',
    license_number: 'MH-HOSP-2020-4412',
    status: 'active',
    participating_since: '2025-02-01',
    last_sync_at: tsDaysAgo(0, 9),
  },
  {
    id: 'hosp-c',
    code: 'BLR-SMC-03',
    name: 'Sunrise Multispecialty Medical Centre',
    city: 'Bengaluru',
    state: 'Karnataka',
    region: 'South',
    bed_capacity: 540,
    icu_beds: 80,
    contact_email: 'store@sunrisemed.org',
    contact_phone: '+91-80-4119-5500',
    license_number: 'KA-HOSP-2022-1904',
    status: 'active',
    participating_since: '2025-02-18',
    last_sync_at: tsDaysAgo(0, 8),
  },
  {
    id: 'hosp-d',
    code: 'HYD-LRH-04',
    name: 'Lifeline Regional Medical Hub',
    city: 'Hyderabad',
    state: 'Telangana',
    region: 'South',
    bed_capacity: 700,
    icu_beds: 120,
    contact_email: 'ops@lifelinehub.org',
    contact_phone: '+91-40-2344-9900',
    license_number: 'TG-HOSP-2021-3310',
    status: 'active',
    participating_since: '2025-03-04',
    last_sync_at: tsDaysAgo(0, 7),
  },
  {
    id: 'hosp-e',
    code: 'DEL-CTH-05',
    name: 'City Trust Teaching Hospital',
    city: 'New Delhi',
    state: 'Delhi',
    region: 'North',
    bed_capacity: 850,
    icu_beds: 140,
    contact_email: 'pharmacy@citytrust.org',
    contact_phone: '+91-11-2658-3300',
    license_number: 'DL-HOSP-2019-7721',
    status: 'active',
    participating_since: '2025-01-22',
    last_sync_at: tsDaysAgo(0, 8),
  },
  {
    id: 'hosp-f',
    code: 'NAG-DVH-06',
    name: 'Deccan Valley Specialty Hospital',
    facility_type: 'hospital',
    application_id: 'APP-2025-106',
    city: 'Nagpur',
    state: 'Maharashtra',
    country: 'India',
    region: 'West',
    bed_capacity: 310,
    icu_beds: 45,
    hospital_type: 'Specialty Hospital',
    has_pharmacy: true,
    shared_inventory_enabled: true,
    transfer_participation_enabled: true,
    is_demo_record: true,
    contact_email: 'admin@deccanvalley.org',
    contact_phone: '+91-712-244-1122',
    license_number: 'MH-HOSP-2024-9103',
    status: 'pending',
    participating_since: isoDaysAgo(2),
    last_sync_at: tsDaysAgo(1, 14),
    notes: 'DEMO: Awaiting Central Network Administrator verification of cold-chain & pharmacy license.',
  },
  {
    id: 'clinic-1',
    code: 'MUM-CCC-01',
    name: 'Metro Care Community Outpatient Clinic (DEMO)',
    facility_type: 'clinic',
    application_id: 'APP-2025-201',
    address: 'Plot 14, Bandra West Link Road',
    city: 'Mumbai',
    state: 'Maharashtra',
    country: 'India',
    region: 'West',
    bed_capacity: 0,
    icu_beds: 0,
    clinic_category: 'Primary & Urgent Care Clinic',
    consultation_facilities: '6 Outpatient Consultation Suites, Day-Care Observation',
    has_pharmacy: true,
    available_services: ['General Consultation', 'Immunization', 'Dispensary Pharmacy'],
    shared_inventory_enabled: true,
    transfer_participation_enabled: true,
    admin_name: 'Dr. Meera Deshpande (DEMO)',
    admin_email: 'clinic.admin@metrocare.org',
    admin_phone: '+91-22-4012-8890',
    is_demo_record: true,
    contact_email: 'clinic@metrocare.org',
    contact_phone: '+91-22-4012-8891',
    license_number: 'DEMO-MH-CLINIC-001',
    status: 'active',
    participating_since: isoDaysAgo(40),
    last_sync_at: tsDaysAgo(0, 7),
    notes: 'DEMO / SIMULATED clinic with authorized dispensary pharmacy.',
  },
  {
    id: 'clinic-2',
    code: 'PUN-NDC-02',
    name: 'Narmada Diagnostics & Consultation Clinic (DEMO)',
    facility_type: 'clinic',
    application_id: 'APP-2025-202',
    address: '82, Shivaji Nagar Commercial Wing',
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    region: 'West',
    bed_capacity: 0,
    icu_beds: 0,
    clinic_category: 'Diagnostic & Specialty Clinic',
    consultation_facilities: '4 Specialist Consultation Rooms',
    has_pharmacy: false,
    available_services: ['Outpatient Consultation', 'Pathology Collection'],
    shared_inventory_enabled: false,
    transfer_participation_enabled: false,
    admin_name: 'Dr. Suresh Kulkarni (DEMO)',
    admin_email: 'admin@narmadaclinic.org',
    admin_phone: '+91-20-6612-9910',
    is_demo_record: true,
    contact_email: 'desk@narmadaclinic.org',
    contact_phone: '+91-20-6612-9911',
    license_number: 'DEMO-MH-CLINIC-002',
    status: 'pending',
    participating_since: isoDaysAgo(1),
    last_sync_at: tsDaysAgo(1, 10),
    notes: 'DEMO / SIMULATED clinic without on-site pharmacy (profile-only participation).',
  },
];

export const SEED_MEDICINES: Medicine[] = [
  { id: 'med-1', sku: 'MNX-AB-001', generic_name: 'Meropenem', brand_name: 'Meronem', strength: '1 g', dosage_form: 'IV Injection', category: 'Antibiotics', unit: 'vials', storage_condition: 'Below 25°C', is_essential_who: true, clinical_criticality: 'life_saving', clinical_notes: 'Carbapenem reserve antibiotic for ICU sepsis.' },
  { id: 'med-2', sku: 'MNX-CC-002', generic_name: 'Norepinephrine Bitartrate', brand_name: 'Adrenor', strength: '4 mg/2 mL', dosage_form: 'IV Ampoule', category: 'Critical Care', unit: 'ampoules', storage_condition: 'Light-protected <25°C', is_essential_who: true, clinical_criticality: 'life_saving' },
  { id: 'med-3', sku: 'MNX-EN-003', generic_name: 'Human Insulin Regular', brand_name: 'Actrapid', strength: '100 IU/mL', dosage_form: 'Vial (10 mL)', category: 'Endocrinology', unit: 'vials', storage_condition: '2°C–8°C Cold Chain', is_essential_who: true, clinical_criticality: 'essential' },
  { id: 'med-4', sku: 'MNX-CV-004', generic_name: 'Enoxaparin Sodium', brand_name: 'Clexane', strength: '40 mg/0.4 mL', dosage_form: 'Pre-filled Syringe', category: 'Cardiovascular', unit: 'syringes', storage_condition: 'Below 25°C', is_essential_who: true, clinical_criticality: 'high_priority' },
  { id: 'med-5', sku: 'MNX-AB-005', generic_name: 'Piperacillin + Tazobactam', brand_name: 'Tazact', strength: '4.5 g', dosage_form: 'IV Vial', category: 'Antibiotics', unit: 'vials', storage_condition: 'Below 25°C', is_essential_who: true, clinical_criticality: 'essential' },
  { id: 'med-6', sku: 'MNX-EM-006', generic_name: 'Epinephrine (Adrenaline)', brand_name: 'Vasocon', strength: '1 mg/mL', dosage_form: 'Ampoule', category: 'Emergency', unit: 'ampoules', storage_condition: 'Light-protected', is_essential_who: true, clinical_criticality: 'life_saving' },
  { id: 'med-7', sku: 'MNX-IV-007', generic_name: 'Sodium Chloride 0.9% (NS)', brand_name: 'Normal Saline', strength: '500 mL', dosage_form: 'IV Infusion Bag', category: 'IV Fluids', unit: 'bags', storage_condition: 'Ambient <30°C', is_essential_who: true, clinical_criticality: 'essential' },
  { id: 'med-8', sku: 'MNX-RS-008', generic_name: 'Budesonide + Formoterol', brand_name: 'Foracort', strength: '200 mcg', dosage_form: 'Respules / Inhaler', category: 'Respiratory', unit: 'packs', storage_condition: 'Ambient', is_essential_who: true, clinical_criticality: 'high_priority' },
  { id: 'med-9', sku: 'MNX-AB-009', generic_name: 'Vancomycin Hydrochloride', brand_name: 'Vancocin', strength: '500 mg', dosage_form: 'IV Vial', category: 'Antibiotics', unit: 'vials', storage_condition: 'Below 25°C', is_essential_who: true, clinical_criticality: 'life_saving' },
  { id: 'med-10', sku: 'MNX-CV-010', generic_name: 'Alteplase (rt-PA)', brand_name: 'Actilyse', strength: '50 mg', dosage_form: 'Lyophilized Vial', category: 'Cardiovascular', unit: 'vials', storage_condition: '2°C–25°C', is_essential_who: true, clinical_criticality: 'life_saving' },
  { id: 'med-11', sku: 'MNX-AN-011', generic_name: 'Paracetamol IV', brand_name: 'Kabimol', strength: '1000 mg/100 mL', dosage_form: 'IV Bottle', category: 'Analgesics', unit: 'bottles', storage_condition: 'Ambient', is_essential_who: true, clinical_criticality: 'standard' },
  { id: 'med-12', sku: 'MNX-CC-012', generic_name: 'Propofol 1%', brand_name: 'Diprivan', strength: '200 mg/20 mL', dosage_form: 'IV Emulsion', category: 'Critical Care', unit: 'vials', storage_condition: 'Below 25°C (Do not freeze)', is_essential_who: true, clinical_criticality: 'life_saving' },
  { id: 'med-13', sku: 'MNX-AB-013', generic_name: 'Ceftriaxone Sodium', brand_name: 'Monocef', strength: '1 g', dosage_form: 'IV/IM Vial', category: 'Antibiotics', unit: 'vials', storage_condition: 'Below 25°C', is_essential_who: true, clinical_criticality: 'essential' },
  { id: 'med-14', sku: 'MNX-CV-014', generic_name: 'Atorvastatin', brand_name: 'Atorva', strength: '40 mg', dosage_form: 'Tablet', category: 'Cardiovascular', unit: 'tablets', storage_condition: 'Ambient', is_essential_who: true, clinical_criticality: 'standard' },
  { id: 'med-15', sku: 'MNX-EN-015', generic_name: 'Hydrocortisone Sodium Succinate', brand_name: 'Primacort', strength: '100 mg', dosage_form: 'IV Vial', category: 'Endocrinology', unit: 'vials', storage_condition: 'Below 25°C', is_essential_who: true, clinical_criticality: 'high_priority' },
  { id: 'med-16', sku: 'MNX-IV-016', generic_name: 'Ringer Lactate (RL)', brand_name: 'RL Solution', strength: '500 mL', dosage_form: 'IV Infusion Bag', category: 'IV Fluids', unit: 'bags', storage_condition: 'Ambient', is_essential_who: true, clinical_criticality: 'essential' },
  { id: 'med-17', sku: 'MNX-EM-017', generic_name: 'Amiodarone Hydrochloride', brand_name: 'Cordarone', strength: '150 mg/3 mL', dosage_form: 'IV Ampoule', category: 'Emergency', unit: 'ampoules', storage_condition: 'Light-protected', is_essential_who: true, clinical_criticality: 'life_saving' },
  { id: 'med-18', sku: 'MNX-RS-018', generic_name: 'Salbutamol Nebuliser Solution', brand_name: 'Asthalin', strength: '2.5 mg/2.5 mL', dosage_form: 'Respules', category: 'Respiratory', unit: 'respules', storage_condition: 'Ambient', is_essential_who: true, clinical_criticality: 'essential' },
  { id: 'med-19', sku: 'MNX-ON-019', generic_name: 'Filgrastim (G-CSF)', brand_name: 'Neupogen', strength: '300 mcg/0.5 mL', dosage_form: 'Pre-filled Syringe', category: 'Oncology', unit: 'syringes', storage_condition: '2°C–8°C Cold Chain', is_essential_who: false, clinical_criticality: 'high_priority' },
  { id: 'med-20', sku: 'MNX-VC-020', generic_name: 'Tetanus Toxoid (TT)', brand_name: 'Tetavax', strength: '0.5 mL', dosage_form: 'IM Ampoule', category: 'Vaccines', unit: 'ampoules', storage_condition: '2°C–8°C Cold Chain', is_essential_who: true, clinical_criticality: 'essential' },
];

export const SEED_SUPPLIERS: Supplier[] = [
  { id: 'sup-1', name: 'Cipla MedTech Distribution', code: 'SUP-CIPL', contact_person: 'Rajesh Sharma', email: 'orders@ciplamedtech.in', phone: '+91-22-2482-6000', city: 'Mumbai', avg_lead_time_days: 3, on_time_rate_pct: 96, rating: 4.8, is_active: true },
  { id: 'sup-2', name: 'Sun Pharma Institutional', code: 'SUP-SUNP', contact_person: 'Meera Iyer', email: 'institutional@sunpharma.in', phone: '+91-265-233-4000', city: 'Vadodara', avg_lead_time_days: 4, on_time_rate_pct: 92, rating: 4.6, is_active: true },
  { id: 'sup-3', name: 'Dr. Reddy’s Hospital Supply', code: 'SUP-DRRL', contact_person: 'Suresh Babu', email: 'hosp@drreddys.in', phone: '+91-40-4900-2900', city: 'Hyderabad', avg_lead_time_days: 5, on_time_rate_pct: 89, rating: 4.4, is_active: true },
  { id: 'sup-4', name: 'Baxter Critical Care India', code: 'SUP-BAXT', contact_person: 'Nidhi Verma', email: 'supply@baxterindia.in', phone: '+91-124-404-2100', city: 'Gurugram', avg_lead_time_days: 6, on_time_rate_pct: 85, rating: 4.3, is_active: true },
];

export const SEED_SUPPLIER_MEDICINES: SupplierMedicine[] = SEED_MEDICINES.flatMap((m, idx) => [
  {
    id: `sm-${m.id}-1`,
    supplier_id: SEED_SUPPLIERS[idx % SEED_SUPPLIERS.length].id,
    medicine_id: m.id,
    unit_price: 120 + (idx % 7) * 85,
    lead_time_days: SEED_SUPPLIERS[idx % SEED_SUPPLIERS.length].avg_lead_time_days,
    min_order_qty: 50,
  },
  {
    id: `sm-${m.id}-2`,
    supplier_id: SEED_SUPPLIERS[(idx + 1) % SEED_SUPPLIERS.length].id,
    medicine_id: m.id,
    unit_price: 135 + (idx % 7) * 85,
    lead_time_days: SEED_SUPPLIERS[(idx + 1) % SEED_SUPPLIERS.length].avg_lead_time_days,
    min_order_qty: 40,
  },
]);

// Build deterministic batches across 5 hospitals & 20 medicines
function buildSeedBatches(): MedicineBatch[] {
  const batches: MedicineBatch[] = [];
  const activeHospitals = ['hosp-a', 'hosp-b', 'hosp-c', 'hosp-d', 'hosp-e'];

  // Key Demo Scenario: Hospital A has critical shortage of Meropenem (med-1) ~2 days remaining (95 avail, ~45/day burn)
  batches.push({
    id: 'bat-ha-m1-1',
    hospital_id: 'hosp-a',
    medicine_id: 'med-1',
    batch_number: 'MRN-2604A',
    supplier_id: 'sup-1',
    quantity_on_hand: 110,
    quantity_reserved: 15,
    quantity_damaged: 0,
    quantity_quarantined: 0,
    unit_cost: 640,
    expiry_date: isoDaysFromNow(140),
    received_date: isoDaysAgo(25),
    reorder_point: 220,
    safety_stock: 135,
    min_stock_level: 160,
    max_stock_level: 800,
    supplier_lead_time_days: 5,
    last_updated_at: tsDaysAgo(0, 8),
  });

  // Hospital B has verified surplus of Meropenem (med-1): 700 on hand, 20 reserved -> 680 available!
  batches.push({
    id: 'bat-hb-m1-1',
    hospital_id: 'hosp-b',
    medicine_id: 'med-1',
    batch_number: 'MRN-2609B',
    supplier_id: 'sup-1',
    quantity_on_hand: 420,
    quantity_reserved: 20,
    quantity_damaged: 0,
    quantity_quarantined: 0,
    unit_cost: 640,
    expiry_date: isoDaysFromNow(210),
    received_date: isoDaysAgo(18),
    reorder_point: 180,
    safety_stock: 120,
    min_stock_level: 140,
    max_stock_level: 750,
    supplier_lead_time_days: 3,
    last_updated_at: tsDaysAgo(0, 9),
  });
  batches.push({
    id: 'bat-hb-m1-2',
    hospital_id: 'hosp-b',
    medicine_id: 'med-1',
    batch_number: 'MRN-2611C',
    supplier_id: 'sup-2',
    quantity_on_hand: 280,
    quantity_reserved: 0,
    quantity_damaged: 0,
    quantity_quarantined: 0,
    unit_cost: 655,
    expiry_date: isoDaysFromNow(52), // Near-expiry within 60 days, eligible for FEFO redistribution
    received_date: isoDaysAgo(90),
    reorder_point: 180,
    safety_stock: 120,
    min_stock_level: 140,
    max_stock_level: 750,
    supplier_lead_time_days: 3,
    last_updated_at: tsDaysAgo(0, 9),
  });

  // Hospital A: Out of stock item (med-10 Alteplase)
  batches.push({
    id: 'bat-ha-m10-1',
    hospital_id: 'hosp-a',
    medicine_id: 'med-10',
    batch_number: 'ALT-2512X',
    supplier_id: 'sup-3',
    quantity_on_hand: 0,
    quantity_reserved: 0,
    quantity_damaged: 0,
    quantity_quarantined: 0,
    unit_cost: 18500,
    expiry_date: isoDaysFromNow(95),
    received_date: isoDaysAgo(60),
    reorder_point: 12,
    safety_stock: 8,
    min_stock_level: 10,
    max_stock_level: 40,
    supplier_lead_time_days: 6,
    last_updated_at: tsDaysAgo(0, 7),
  });

  // Hospital A: Near-expiry <7 days (med-8) + already expired quarantined batch (med-13)
  batches.push({
    id: 'bat-ha-m8-exp',
    hospital_id: 'hosp-a',
    medicine_id: 'med-8',
    batch_number: 'FRC-2501E',
    supplier_id: 'sup-2',
    quantity_on_hand: 65,
    quantity_reserved: 0,
    quantity_damaged: 0,
    quantity_quarantined: 0,
    unit_cost: 210,
    expiry_date: isoDaysFromNow(5),
    received_date: isoDaysAgo(180),
    reorder_point: 100,
    safety_stock: 60,
    min_stock_level: 80,
    max_stock_level: 400,
    supplier_lead_time_days: 4,
    last_updated_at: tsDaysAgo(1, 16),
  });

  batches.push({
    id: 'bat-ha-m13-exp',
    hospital_id: 'hosp-a',
    medicine_id: 'med-13',
    batch_number: 'MNC-2408Q',
    supplier_id: 'sup-1',
    quantity_on_hand: 40,
    quantity_reserved: 0,
    quantity_damaged: 0,
    quantity_quarantined: 40,
    unit_cost: 95,
    expiry_date: isoDaysAgo(6),
    received_date: isoDaysAgo(240),
    reorder_point: 150,
    safety_stock: 100,
    min_stock_level: 120,
    max_stock_level: 600,
    supplier_lead_time_days: 3,
    last_updated_at: tsDaysAgo(2, 11),
  });

  // Hospital A: Batch with missing batch number flag for Data Quality detection (med-19)
  batches.push({
    id: 'bat-ha-m19-dq',
    hospital_id: 'hosp-a',
    medicine_id: 'med-19',
    batch_number: '',
    supplier_id: 'sup-4',
    quantity_on_hand: 48,
    quantity_reserved: 4,
    quantity_damaged: 0,
    quantity_quarantined: 0,
    unit_cost: 1450,
    expiry_date: isoDaysFromNow(120),
    received_date: isoDaysAgo(10),
    reorder_point: 35,
    safety_stock: 20,
    min_stock_level: 25,
    max_stock_level: 120,
    supplier_lead_time_days: 5,
    last_updated_at: tsDaysAgo(3, 12),
    data_quality_flags: ['Missing batch number'],
  });

  // Populate remaining hospital-medicine combinations deterministically
  activeHospitals.forEach((hId, hIdx) => {
    SEED_MEDICINES.forEach((med, mIdx) => {
      // Skip ones we already explicitly created
      if (hId === 'hosp-a' && ['med-1', 'med-10', 'med-19'].includes(med.id)) return;
      if (hId === 'hosp-b' && med.id === 'med-1') return;

      const baseQty = 160 + ((hIdx * 73 + mIdx * 47) % 480);
      const isLowForHospA = hId === 'hosp-a' && ['med-2', 'med-6', 'med-9'].includes(med.id);
      const qtyOnHand = isLowForHospA ? 42 + mIdx * 3 : baseQty;
      const expiryDays =
        (hIdx + mIdx) % 9 === 0
          ? 24
          : (hIdx + mIdx) % 7 === 0
          ? 48
          : (hIdx + mIdx) % 11 === 0
          ? 82
          : 150 + ((hIdx * 29 + mIdx * 17) % 240);

      batches.push({
        id: `bat-${hId}-${med.id}-1`,
        hospital_id: hId,
        medicine_id: med.id,
        batch_number: `${med.sku.slice(-3)}-${2601 + hIdx}${String.fromCharCode(65 + (mIdx % 12))}`,
        supplier_id: SEED_SUPPLIERS[(hIdx + mIdx) % SEED_SUPPLIERS.length].id,
        quantity_on_hand: qtyOnHand,
        quantity_reserved: hIdx === 0 && mIdx % 4 === 0 ? 10 : 0,
        quantity_damaged: hIdx === 2 && mIdx === 5 ? 6 : 0,
        quantity_quarantined: hIdx === 3 && mIdx === 4 ? 12 : 0,
        unit_cost: 80 + (mIdx % 8) * 110,
        expiry_date: isoDaysFromNow(expiryDays),
        received_date: isoDaysAgo(15 + (mIdx % 30)),
        reorder_point: 120 + (mIdx % 4) * 30,
        safety_stock: 70 + (mIdx % 4) * 15,
        min_stock_level: 90 + (mIdx % 4) * 20,
        max_stock_level: 700,
        supplier_lead_time_days: 3 + (mIdx % 4),
        last_updated_at: tsDaysAgo(0, 8),
      });
    });
  });

  return batches;
}

function buildSeedConsumption(): ConsumptionRecord[] {
  const records: ConsumptionRecord[] = [];
  const activeHospitals = ['hosp-a', 'hosp-b', 'hosp-c', 'hosp-d', 'hosp-e'];

  // Hospital A Meropenem (med-1): 14 days of ~42-46 units/day -> 95 avail / ~45 = 2.1 days remaining!
  for (let d = 14; d >= 1; d--) {
    const isSpike = d <= 3;
    records.push({
      id: `cons-ha-m1-${d}`,
      hospital_id: 'hosp-a',
      medicine_id: 'med-1',
      date: isoDaysAgo(d),
      quantity_consumed: isSpike ? 48 : 38 + (d % 5),
      department: 'ICU & Critical Care',
      is_unusual_spike: isSpike,
    });
  }

  // Hospital B Meropenem (med-1): steady ~17 units/day (plenty of surplus!)
  for (let d = 14; d >= 1; d--) {
    records.push({
      id: `cons-hb-m1-${d}`,
      hospital_id: 'hosp-b',
      medicine_id: 'med-1',
      date: isoDaysAgo(d),
      quantity_consumed: 15 + (d % 4),
      department: 'Cardiac ICU',
    });
  }

  // Hospital A med-19 (Filgrastim): only 2 days of records -> triggers Insufficient Data warning!
  for (let d = 2; d >= 1; d--) {
    records.push({
      id: `cons-ha-m19-${d}`,
      hospital_id: 'hosp-a',
      medicine_id: 'med-19',
      date: isoDaysAgo(d),
      quantity_consumed: 3,
      department: 'Oncology Ward',
    });
  }

  // Hospital A med-2 (Norepinephrine): unusual consumption spike in last 7d
  for (let d = 21; d >= 1; d--) {
    const qty = d <= 5 ? 24 : 11 + (d % 3);
    records.push({
      id: `cons-ha-m2-${d}`,
      hospital_id: 'hosp-a',
      medicine_id: 'med-2',
      date: isoDaysAgo(d),
      quantity_consumed: qty,
      department: 'Emergency & ICU',
      is_unusual_spike: d <= 5,
    });
  }

  // General consumption for all other hospital-medicine pairs (14 days)
  activeHospitals.forEach((hId, hIdx) => {
    SEED_MEDICINES.forEach((med, mIdx) => {
      if (hId === 'hosp-a' && ['med-1', 'med-19', 'med-2'].includes(med.id)) return;
      if (hId === 'hosp-b' && med.id === 'med-1') return;

      const baseDaily = med.id === 'med-10' ? 1.5 : 8 + ((hIdx * 3 + mIdx * 5) % 18);
      for (let d = 14; d >= 1; d--) {
        records.push({
          id: `cons-${hId}-${med.id}-${d}`,
          hospital_id: hId,
          medicine_id: med.id,
          date: isoDaysAgo(d),
          quantity_consumed: Math.max(1, Math.round(baseDaily + ((d + mIdx) % 4) - 1)),
          department: med.category === 'Critical Care' ? 'ICU' : 'General Wards',
        });
      }
    });
  });

  return records;
}

export const SEED_BATCHES: MedicineBatch[] = buildSeedBatches();
export const SEED_CONSUMPTION: ConsumptionRecord[] = buildSeedConsumption();

export const SEED_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: 'po-1',
    po_number: 'PO-2026-0411',
    hospital_id: 'hosp-a',
    supplier_id: 'sup-1',
    medicine_id: 'med-1',
    quantity: 300,
    unit_price: 640,
    total_amount: 192000,
    status: 'delayed',
    expected_delivery_date: isoDaysAgo(1),
    created_by: 'Sneha Kulkarni',
    approved_by: 'Dr. Kavita Nair',
    created_at: tsDaysAgo(6),
    notes: 'Supplier reported customs clearance delay on API batch; expedited network transfer recommended.',
  },
  {
    id: 'po-2',
    po_number: 'PO-2026-0419',
    hospital_id: 'hosp-a',
    supplier_id: 'sup-3',
    medicine_id: 'med-10',
    quantity: 20,
    unit_price: 18500,
    total_amount: 370000,
    status: 'ordered',
    expected_delivery_date: isoDaysFromNow(4),
    created_by: 'Sneha Kulkarni',
    approved_by: 'Dr. Kavita Nair',
    created_at: tsDaysAgo(2),
  },
  {
    id: 'po-3',
    po_number: 'PO-2026-0422',
    hospital_id: 'hosp-c',
    supplier_id: 'sup-2',
    medicine_id: 'med-5',
    quantity: 250,
    unit_price: 310,
    total_amount: 77500,
    status: 'pending_approval',
    expected_delivery_date: isoDaysFromNow(5),
    created_by: 'Ananya Rao',
    created_at: tsDaysAgo(1),
  },
];

export const SEED_TRANSFERS: TransferRequest[] = [
  {
    id: 'tr-101',
    request_code: 'TRF-2026-0101',
    requesting_hospital_id: 'hosp-c',
    source_hospital_id: 'hosp-e',
    medicine_id: 'med-3',
    batch_id: 'bat-hosp-e-med-3-1',
    batch_number: '003-2605C',
    batch_expiry: isoDaysFromNow(160),
    requested_quantity: 80,
    approved_quantity: 80,
    priority: 'high',
    reason: 'Cold-chain insulin replenishment prior to weekend surgical load.',
    status: 'received',
    requires_admin_approval: true,
    requested_by: 'Ananya Rao',
    created_at: tsDaysAgo(5, 10),
    updated_at: tsDaysAgo(3, 16),
    history: [
      { status: 'requested', actor_name: 'Ananya Rao', actor_role: 'pharmacist', timestamp: tsDaysAgo(5, 10), note: 'Transfer request submitted.' },
      { status: 'source_approved', actor_name: 'City Trust Store', actor_role: 'inventory_manager', timestamp: tsDaysAgo(5, 14), note: 'Source hospital approved 80 vials.' },
      { status: 'admin_approved', actor_name: 'Dr. Arvind Mehta', actor_role: 'central_admin', timestamp: tsDaysAgo(4, 9), note: 'Central network cold-chain corridor cleared.' },
      { status: 'dispatched', actor_name: 'City Trust Store', actor_role: 'inventory_manager', timestamp: tsDaysAgo(4, 13), note: 'Dispatched via refrigerated courier.' },
      { status: 'received', actor_name: 'Ananya Rao', actor_role: 'pharmacist', timestamp: tsDaysAgo(3, 16), note: 'Received and reconciled into Sunrise inventory.' },
    ],
  },
  {
    id: 'tr-102',
    request_code: 'TRF-2026-0102',
    requesting_hospital_id: 'hosp-d',
    source_hospital_id: 'hosp-b',
    medicine_id: 'med-4',
    batch_id: 'bat-hosp-b-med-4-1',
    batch_number: '004-2602D',
    batch_expiry: isoDaysFromNow(190),
    requested_quantity: 60,
    approved_quantity: 60,
    priority: 'normal',
    reason: 'Routine buffer balancing for cardiology ward.',
    status: 'dispatched',
    requires_admin_approval: false,
    requested_by: 'Lifeline Ops',
    created_at: tsDaysAgo(2, 11),
    updated_at: tsDaysAgo(1, 15),
    history: [
      { status: 'requested', actor_name: 'Lifeline Ops', actor_role: 'inventory_manager', timestamp: tsDaysAgo(2, 11), note: 'Requested 60 syringes.' },
      { status: 'source_approved', actor_name: 'Vikram Joshi', actor_role: 'inventory_manager', timestamp: tsDaysAgo(2, 14), note: 'Approved and reserved 60 syringes.' },
      { status: 'dispatched', actor_name: 'Vikram Joshi', actor_role: 'inventory_manager', timestamp: tsDaysAgo(1, 15), note: 'Courier manifest #MUM-HYD-882.' },
    ],
  },
];

export const SEED_MOVEMENTS: StockMovement[] = [
  {
    id: 'mov-1',
    hospital_id: 'hosp-a',
    medicine_id: 'med-1',
    batch_id: 'bat-ha-m1-1',
    movement_type: 'consumption',
    quantity_delta: -48,
    previous_qty: 158,
    new_qty: 110,
    reason: 'Daily ICU sepsis ward consumption',
    performed_by: 'usr-hosp-a-pharm',
    performed_by_name: 'Rohan Deshmukh',
    created_at: tsDaysAgo(1, 18),
  },
  {
    id: 'mov-2',
    hospital_id: 'hosp-a',
    medicine_id: 'med-13',
    batch_id: 'bat-ha-m13-exp',
    movement_type: 'quarantine',
    quantity_delta: 0,
    previous_qty: 40,
    new_qty: 40,
    reason: 'Batch expired; moved to quarantine pending biomedical disposal',
    performed_by: 'usr-hosp-a-pharm',
    performed_by_name: 'Rohan Deshmukh',
    created_at: tsDaysAgo(2, 11),
  },
];

export const SEED_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    title: 'Critical Stockout Prediction: Meropenem 1 g',
    message: 'Metro Care General Hospital is predicted to run out of Meropenem 1 g in ~2.1 days. Active PO-2026-0411 is delayed.',
    category: 'stockout',
    priority: 'critical',
    target_hospital_id: 'hosp-a',
    target_role: 'all',
    is_read: false,
    is_acknowledged: false,
    created_by: 'Prediction Engine',
    created_at: tsDaysAgo(0, 8),
  },
  {
    id: 'notif-2',
    title: 'Out of Stock Alert: Alteplase (rt-PA) 50 mg',
    message: 'Available stock is 0 vials at Metro Care General Hospital. PO-2026-0419 expected in 4 days.',
    category: 'stockout',
    priority: 'critical',
    target_hospital_id: 'hosp-a',
    target_role: 'all',
    is_read: false,
    is_acknowledged: false,
    created_by: 'Prediction Engine',
    created_at: tsDaysAgo(0, 7),
  },
  {
    id: 'notif-3',
    title: 'Expiry Warning (<7 Days): Budesonide + Formoterol',
    message: 'Batch FRC-2501E (65 packs) at Metro Care General Hospital expires in 5 days. Prioritize immediate local FEFO dispensing.',
    category: 'expiry',
    priority: 'high',
    target_hospital_id: 'hosp-a',
    target_role: 'pharmacist',
    is_read: false,
    is_acknowledged: false,
    created_by: 'Expiry Engine',
    created_at: tsDaysAgo(0, 7),
  },
  {
    id: 'notif-4',
    title: 'New Hospital Registration Request',
    message: 'Deccan Valley Specialty Hospital (Nagpur) has submitted registration credentials for Central Network approval.',
    category: 'system',
    priority: 'medium',
    target_hospital_id: null,
    target_role: 'central_admin',
    is_read: false,
    is_acknowledged: false,
    created_by: 'Onboarding Service',
    created_at: tsDaysAgo(1, 14),
  },
];

export const SEED_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud-1',
    hospital_id: 'hosp-e',
    user_id: 'usr-admin-1',
    user_name: 'Dr. Arvind Mehta',
    user_role: 'central_admin',
    action: 'TRANSFER_ADMIN_APPROVE',
    entity_type: 'transfer_request',
    entity_id: 'TRF-2026-0101',
    previous_value: 'source_approved',
    new_value: 'admin_approved',
    reason: 'Cold-chain corridor verified for Human Insulin Regular transfer.',
    created_at: tsDaysAgo(4, 9),
  },
  {
    id: 'aud-2',
    hospital_id: 'hosp-a',
    user_id: 'usr-hosp-a-pharm',
    user_name: 'Rohan Deshmukh',
    user_role: 'pharmacist',
    action: 'BATCH_QUARANTINE',
    entity_type: 'medicine_batch',
    entity_id: 'MNC-2408Q',
    previous_value: 'available: 40',
    new_value: 'quarantined: 40',
    reason: 'Batch past expiry date; locked from dispensing & redistribution.',
    created_at: tsDaysAgo(2, 11),
  },
];
