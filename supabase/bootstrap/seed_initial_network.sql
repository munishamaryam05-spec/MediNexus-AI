-- MediNexus AI: Idempotent Initial Live-Mode Network Seed
-- Populates initial participating hospitals, shared medicine catalogue,
-- medicine criticality classifications, and verified suppliers.
-- Safe to re-run (uses ON CONFLICT DO NOTHING).

-- 1. Participating Hospitals
INSERT INTO public.hospitals (
  id, code, name, city, state, region, bed_capacity, icu_beds,
  contact_email, contact_phone, license_number, status, notes
)
VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'MCGH-MUM',
    'Metro Care General Hospital',
    'Mumbai',
    'Maharashtra',
    'West',
    450,
    60,
    'pharmacy@metrocare-demo.org',
    '+91-22-4001-1000',
    'MH-REG-2026-001',
    'active',
    'Tertiary care hub hospital'
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'AHTI-PUN',
    'Apex Heart & Trauma Institute',
    'Pune',
    'Maharashtra',
    'West',
    320,
    48,
    'inventory@apexheart-demo.org',
    '+91-20-4002-2000',
    'MH-REG-2026-002',
    'active',
    'Cardiac and trauma specialty centre'
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'SMMC-BLR',
    'Sunrise Multispeciality Medical Centre',
    'Bengaluru',
    'Karnataka',
    'South',
    280,
    36,
    'pharmacy@sunrisemed-demo.org',
    '+91-80-4003-3000',
    'KA-REG-2026-003',
    'active',
    'Multispeciality regional hospital'
  )
ON CONFLICT (code) DO NOTHING;

-- 2. Shared Medicine Catalogue
INSERT INTO public.medicines (
  id, sku, generic_name, brand_name, strength, dosage_form,
  category, unit, storage_condition, is_essential_who, clinical_notes
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    'MED-MER-1G',
    'Meropenem',
    'Meronem',
    '1 g',
    'Injection',
    'Antibiotic',
    'vial',
    'Below 25 C',
    TRUE,
    'Reserve broad-spectrum carbapenem for ICU sepsis'
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'MED-INS-100',
    'Insulin Glargine',
    'Lantus',
    '100 IU/ml',
    'Injection',
    'Endocrine',
    'pen',
    '2-8 C Cold Chain',
    TRUE,
    'Cold-chain basal insulin'
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    'MED-PIP-45',
    'Piperacillin-Tazobactam',
    'Tazact',
    '4.5 g',
    'Injection',
    'Antibiotic',
    'vial',
    'Below 25 C',
    TRUE,
    'First-line hospital-acquired pneumonia coverage'
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    'MED-CEF-1G',
    'Ceftriaxone',
    'Monocef',
    '1 g',
    'Injection',
    'Antibiotic',
    'vial',
    'Below 25 C',
    TRUE,
    'Essential third-generation cephalosporin'
  ),
  (
    '20000000-0000-4000-8000-000000000005',
    'MED-EPI-1MG',
    'Epinephrine',
    'Adrenalin',
    '1 mg/ml',
    'Ampoule',
    'Emergency',
    'ampoule',
    'Protected from light',
    TRUE,
    'Crash-cart anaphylaxis & cardiac arrest resuscitation'
  ),
  (
    '20000000-0000-4000-8000-000000000006',
    'MED-AMO-625',
    'Amoxicillin-Clavulanate',
    'Augmentin',
    '625 mg',
    'Tablet',
    'Antibiotic',
    'tablet',
    'Dry cool place',
    TRUE,
    'Oral step-down broad-spectrum antibiotic'
  )
ON CONFLICT (sku) DO NOTHING;

-- 3. Medicine Criticality Classifications
INSERT INTO public.medicine_criticality (id, medicine_id, criticality_level)
VALUES
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'life_saving'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'life_saving'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'essential'),
  ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 'essential'),
  ('40000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000005', 'life_saving'),
  ('40000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000006', 'essential')
ON CONFLICT (id) DO NOTHING;

-- 4. Verified Suppliers
INSERT INTO public.suppliers (
  id, code, name, contact_person, email, phone, city,
  avg_lead_time_days, on_time_rate_pct, rating, is_active
)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    'SUP-MEDV-01',
    'MedVantage Pharma Distributors',
    'Rajesh Sharma',
    'orders@medvantage-demo.org',
    '+91-22-5001-4100',
    'Mumbai',
    3,
    96.4,
    4.8,
    TRUE
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'SUP-LIFE-02',
    'LifeLine ColdChain Logistics',
    'Priya Menon',
    'coldchain@lifeline-demo.org',
    '+91-80-5002-4200',
    'Bengaluru',
    4,
    94.8,
    4.7,
    TRUE
  )
ON CONFLICT (code) DO NOTHING;

-- 5. Supplier-Medicine Catalogue Links
INSERT INTO public.supplier_medicines (
  supplier_id, medicine_id, unit_price, lead_time_days, min_order_qty
)
VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 640, 3, 20),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 520, 2, 15),
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 350, 3, 25),
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 120, 2, 50),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000005', 45, 2, 30),
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', 18, 3, 100)
ON CONFLICT (supplier_id, medicine_id) DO NOTHING;
