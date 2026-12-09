-- MediNexus AI: Idempotent Realistic Test Inventory & Consumption Data
-- Populates medicine_batches and consumption_records across the 3 seeded hospitals
-- (MCGH-MUM, AHTI-PUN, SMMC-BLR) to power Stockout Intelligence, FEFO Expiry,
-- Demand Forecasting, and Hospital-to-Hospital Donor Search in live Supabase mode.

-- 1. Medicine Batches across 3 Hospitals (relative to CURRENT_DATE)
INSERT INTO public.medicine_batches (
  id, hospital_id, medicine_id, batch_number, supplier_id,
  quantity_on_hand, quantity_reserved, quantity_damaged, quantity_quarantined,
  unit_cost, expiry_date, received_date, recall_status,
  reorder_point, safety_stock, min_stock_level, max_stock_level, supplier_lead_time_days
)
VALUES
  -- Metro Care General Hospital (MCGH-MUM): Critical shortage on Meropenem & Insulin; healthy on others
  (
    '50000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'MCG-MER-2601',
    '30000000-0000-4000-8000-000000000001',
    45, 0, 0, 0, 640, CURRENT_DATE + INTERVAL '120 days', CURRENT_DATE - INTERVAL '20 days', 'none',
    120, 60, 80, 600, 3
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    'MCG-INS-2602',
    '30000000-0000-4000-8000-000000000002',
    28, 0, 0, 0, 520, CURRENT_DATE + INTERVAL '22 days', CURRENT_DATE - INTERVAL '40 days', 'none',
    80, 40, 60, 400, 2
  ),
  (
    '50000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000004',
    'MCG-CEF-2603',
    '30000000-0000-4000-8000-000000000001',
    320, 0, 0, 0, 120, CURRENT_DATE + INTERVAL '180 days', CURRENT_DATE - INTERVAL '15 days', 'none',
    150, 80, 100, 800, 2
  ),
  -- Apex Heart & Trauma Institute (AHTI-PUN): Surplus on Meropenem & Epinephrine (donor-ready)
  (
    '50000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'AHT-MER-2604',
    '30000000-0000-4000-8000-000000000001',
    420, 0, 0, 0, 640, CURRENT_DATE + INTERVAL '150 days', CURRENT_DATE - INTERVAL '10 days', 'none',
    110, 60, 80, 600, 3
  ),
  (
    '50000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000005',
    'AHT-EPI-2605',
    '30000000-0000-4000-8000-000000000002',
    260, 0, 0, 0, 45, CURRENT_DATE + INTERVAL '210 days', CURRENT_DATE - INTERVAL '12 days', 'none',
    90, 50, 60, 500, 2
  ),
  (
    '50000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000003',
    'AHT-PIP-2606',
    '30000000-0000-4000-8000-000000000001',
    190, 0, 0, 0, 350, CURRENT_DATE + INTERVAL '95 days', CURRENT_DATE - INTERVAL '18 days', 'none',
    100, 50, 70, 500, 3
  ),
  -- Sunrise Multispeciality Medical Centre (SMMC-BLR): Surplus on Insulin Glargine & Amoxicillin; near-expiry watch
  (
    '50000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000002',
    'SMM-INS-2607',
    '30000000-0000-4000-8000-000000000002',
    310, 0, 0, 0, 520, CURRENT_DATE + INTERVAL '140 days', CURRENT_DATE - INTERVAL '8 days', 'none',
    90, 45, 60, 450, 2
  ),
  (
    '50000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000006',
    'SMM-AMO-2608',
    '30000000-0000-4000-8000-000000000001',
    950, 0, 0, 0, 18, CURRENT_DATE + INTERVAL '25 days', CURRENT_DATE - INTERVAL '35 days', 'none',
    300, 150, 200, 1500, 3
  )
ON CONFLICT (id) DO NOTHING;

-- 2. 7-Day Historical Consumption Records across all 3 Hospitals (idempotent via deterministic UUIDs)
INSERT INTO public.consumption_records (id, hospital_id, medicine_id, recorded_date, quantity_consumed, department, is_unusual_spike)
SELECT
  (substr(md5(h.id::text || m.id::text || d::text), 1, 8) || '-' ||
   substr(md5(h.id::text || m.id::text || d::text), 9, 4) || '-4' ||
   substr(md5(h.id::text || m.id::text || d::text), 14, 3) || '-8' ||
   substr(md5(h.id::text || m.id::text || d::text), 18, 3) || '-' ||
   substr(md5(h.id::text || m.id::text || d::text), 21, 12))::uuid,
  h.id,
  m.id,
  (CURRENT_DATE - d)::date,
  CASE
    WHEN h.code = 'MCGH-MUM' AND m.sku = 'MED-MER-1G' THEN 18 + (d % 4)
    WHEN h.code = 'MCGH-MUM' AND m.sku = 'MED-INS-100' THEN 12 + (d % 3)
    WHEN h.code = 'AHTI-PUN' AND m.sku = 'MED-MER-1G' THEN 14 + (d % 3)
    WHEN h.code = 'SMMC-BLR' AND m.sku = 'MED-INS-100' THEN 10 + (d % 3)
    WHEN m.sku = 'MED-AMO-625' THEN 45 + (d % 10)
    ELSE 10 + (d % 5)
  END,
  CASE WHEN m.sku IN ('MED-MER-1G', 'MED-EPI-1MG') THEN 'ICU' ELSE 'General Ward' END,
  FALSE
FROM public.hospitals h
CROSS JOIN public.medicines m
CROSS JOIN generate_series(1, 7) AS d
WHERE h.code IN ('MCGH-MUM', 'AHTI-PUN', 'SMMC-BLR')
  AND m.sku IN ('MED-MER-1G', 'MED-INS-100', 'MED-PIP-45', 'MED-CEF-1G', 'MED-EPI-1MG', 'MED-AMO-625')
ON CONFLICT (id) DO NOTHING;
