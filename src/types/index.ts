export type UserRole =
  | 'central_admin'
  | 'hospital_admin'
  | 'pharmacist'
  | 'inventory_manager'
  | 'procurement_officer';

export type FacilityType = 'hospital' | 'clinic';

export type HospitalStatus =
  | 'pending'
  | 'under_review'
  | 'info_required'
  | 'approved'
  | 'active'
  | 'rejected'
  | 'suspended';

export type RiskLevel = 'critical' | 'high' | 'moderate' | 'low';

export type ClinicalCriticality = 'life_saving' | 'essential' | 'high_priority' | 'standard';

export type TransferStatus =
  | 'requested'
  | 'source_approved'
  | 'source_rejected'
  | 'admin_approved'
  | 'admin_rejected'
  | 'reserved'
  | 'dispatched'
  | 'received'
  | 'cancelled';

export type PurchaseOrderStatus = 'draft' | 'pending_approval' | 'approved' | 'ordered' | 'delayed' | 'received' | 'cancelled';

export type PaymentStatus = 'unpaid' | 'created' | 'pending' | 'paid' | 'failed' | 'refunded';

export type RefundStatus = 'none' | 'pending' | 'processed' | 'failed';

export interface PaymentTransaction {
  id: string;
  hospital_id: string;
  purchase_order_id: string;
  supplier_id: string;
  amount_paise: number;
  currency: 'INR';
  payment_provider: 'razorpay';
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_status: Exclude<PaymentStatus, 'unpaid'>;
  created_by: string | null;
  failure_reason?: string | null;
  refund_reference?: string | null;
  refund_status?: RefundStatus | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  hospital_id: string | null;
  phone?: string;
  department?: string;
  is_active: boolean;
  created_at: string;
}

export interface Hospital {
  id: string;
  code: string;
  name: string;
  facility_type?: FacilityType;
  application_id?: string;
  address?: string;
  city: string;
  state: string;
  country?: string;
  region: string;
  bed_capacity: number;
  icu_beds: number;
  contact_email: string;
  contact_phone: string;
  license_number: string;
  admin_name?: string;
  admin_email?: string;
  admin_phone?: string;
  hospital_type?: string;
  available_departments?: string[];
  has_pharmacy?: boolean;
  clinic_category?: string;
  consultation_facilities?: string;
  available_services?: string[];
  shared_inventory_enabled?: boolean;
  transfer_participation_enabled?: boolean;
  notification_preferences?: string;
  is_demo_record?: boolean;
  status_remarks?: string;
  status: HospitalStatus;
  application_status?: 'pending' | 'under_review' | 'info_required' | 'approved' | 'rejected';
  invitation_status?: 'not_applicable' | 'sent' | 'already_registered' | 'failed' | 'pending';
  invited_admin_user_id?: string | null;
  invited_at?: string | null;
  participating_since: string;
  last_sync_at: string;
  notes?: string;
}

export interface Medicine {
  id: string;
  sku: string;
  generic_name: string;
  brand_name: string;
  strength: string;
  dosage_form: string;
  category: string;
  unit: string;
  storage_condition: string;
  is_essential_who: boolean;
  clinical_criticality: ClinicalCriticality;
  clinical_notes?: string;
  route_of_administration?: string;
  manufacturer?: string;
  cold_chain_required?: boolean;
  default_min_stock?: number;
  default_safety_stock?: number;
  default_reorder_point?: number;
}

export interface MedicineBatch {
  id: string;
  hospital_id: string;
  medicine_id: string;
  batch_number: string;
  supplier_id: string;
  quantity_on_hand: number;
  quantity_reserved: number;
  quantity_damaged: number;
  quantity_quarantined: number;
  unit_cost: number;
  expiry_date: string; // ISO date YYYY-MM-DD
  received_date: string;
  reorder_point: number;
  safety_stock: number;
  min_stock_level: number;
  max_stock_level: number;
  supplier_lead_time_days: number;
  last_updated_at: string;
  data_quality_flags?: string[];
  gtin?: string;
  serial_number?: string;
  mfg_date?: string;
  manufacturer?: string;
  recall_status?: 'none' | 'under_investigation' | 'recalled' | 'resolved';
  recall_reason?: string;
  po_reference?: string;
  batch_status?: 'active' | 'quarantined' | 'recalled' | 'depleted';
  remarks?: string;
}

export interface StockMovement {
  id: string;
  hospital_id: string;
  medicine_id: string;
  batch_id: string;
  movement_type: 'receipt' | 'issue' | 'consumption' | 'adjustment' | 'transfer_out' | 'transfer_in' | 'quarantine' | 'reserve' | 'release';
  quantity_delta: number;
  previous_qty: number;
  new_qty: number;
  reason: string;
  reference_id?: string;
  performed_by: string;
  performed_by_name: string;
  created_at: string;
}

export interface ConsumptionRecord {
  id: string;
  hospital_id: string;
  medicine_id: string;
  date: string; // YYYY-MM-DD
  quantity_consumed: number;
  department: string;
  is_unusual_spike?: boolean;
}

export interface StockoutPrediction {
  hospital_id: string;
  hospital_name: string;
  medicine_id: string;
  generic_name: string;
  brand_name: string;
  strength: string;
  dosage_form: string;
  category: string;
  clinical_criticality: ClinicalCriticality;
  current_stock: number;
  reserved_stock: number;
  damaged_or_quarantined: number;
  available_stock: number;
  avg_daily_consumption: number;
  recent_7d_avg: number;
  historical_30d_avg: number;
  seasonal_factor: number;
  days_of_stock_remaining: number | null; // null when insufficient data
  predicted_stockout_date: string | null;
  reorder_point: number;
  safety_stock: number;
  min_stock_level: number;
  incoming_supply: number;
  supplier_lead_time_days: number;
  risk_level: RiskLevel;
  recommended_action: string;
  explanation: string;
  calculation_details: string;
  has_unusual_consumption: boolean;
  has_delayed_replenishment: boolean;
  insufficient_data: boolean;
  data_quality_warnings: string[];
  last_updated_at: string;
}

export interface ExpiryRiskItem {
  batch_id: string;
  hospital_id: string;
  hospital_name: string;
  medicine_id: string;
  generic_name: string;
  brand_name: string;
  strength: string;
  batch_number: string;
  quantity_available: number;
  quantity_quarantined: number;
  unit_cost: number;
  value_at_risk: number;
  expiry_date: string;
  days_until_expiry: number;
  bucket: 'expired' | '7_days' | '30_days' | '60_days' | '90_days' | 'safe';
  fefo_priority: number;
  can_redistribute: boolean;
  redistribution_note: string;
}

export interface Supplier {
  id: string;
  name: string;
  code: string;
  contact_person: string;
  email: string;
  phone: string;
  city: string;
  avg_lead_time_days: number;
  on_time_rate_pct: number;
  rating: number;
  is_active: boolean;
}

export interface SupplierMedicine {
  id: string;
  supplier_id: string;
  medicine_id: string;
  unit_price: number;
  lead_time_days: number;
  min_order_qty: number;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  hospital_id: string;
  supplier_id: string;
  medicine_id: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  status: PurchaseOrderStatus;
  payment_status?: PaymentStatus;
  expected_delivery_date: string;
  created_by: string;
  approved_by?: string;
  created_at: string;
  notes?: string;
}

export interface MedicineRequestItem {
  id: string;
  request_id: string;
  medicine_id: string;
  quantity: number;
}

export interface MedicineRequestRecord {
  id: string;
  hospital_id: string;
  requested_by: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'fulfilled' | 'converted_to_po' | 'cancelled';
  items: MedicineRequestItem[];
  created_at: string;
}

export interface TransferStatusHistoryEntry {
  status: TransferStatus;
  actor_name: string;
  actor_role: UserRole;
  timestamp: string;
  note: string;
}

export interface TransferRequest {
  id: string;
  request_code: string;
  requesting_hospital_id: string;
  source_hospital_id: string;
  medicine_id: string;
  batch_id?: string;
  batch_number?: string;
  batch_expiry?: string;
  requested_quantity: number;
  approved_quantity?: number;
  priority: 'emergency' | 'high' | 'normal';
  reason: string;
  status: TransferStatus;
  requires_admin_approval: boolean;
  requested_by: string;
  created_at: string;
  updated_at: string;
  history: TransferStatusHistoryEntry[];
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'stockout' | 'expiry' | 'transfer' | 'procurement' | 'unusual_consumption' | 'broadcast' | 'system';
  priority: 'critical' | 'high' | 'medium' | 'low';
  target_hospital_id: string | null; // null = network-wide or admin
  target_role?: UserRole | 'all';
  is_read: boolean;
  is_acknowledged: boolean;
  acknowledged_by?: string;
  acknowledged_at?: string;
  created_by: string;
  created_at: string;
  related_entity_id?: string;
}

export interface AuditLog {
  id: string;
  hospital_id: string | null;
  user_id: string;
  user_name: string;
  user_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  previous_value: string;
  new_value: string;
  reason: string;
  created_at: string;
}

export interface NetworkMedicineSource {
  hospital_id: string;
  hospital_name: string;
  hospital_city: string;
  medicine_id: string;
  total_on_hand: number;
  reserved_stock: number;
  safety_stock: number;
  available_stock: number;
  avg_daily_consumption: number;
  days_of_stock_remaining: number | null;
  max_safe_transferable_qty: number;
  earliest_valid_expiry: string | null;
  batches: {
    batch_id: string;
    batch_number: string;
    expiry_date: string;
    available_qty: number;
  }[];
}

export type AiServiceStatusMode = 'live_ai' | 'demo_ai' | 'unavailable';

export interface AiConversationContext {
  lastIntent?: string;
  lastMedicineId?: string;
  lastMedicineIds?: string[];
  lastHospitalId?: string;
  lastBatchId?: string;
  lastWindowDays?: number;
  lastSortBy?: 'criticality' | 'expiry' | 'stock' | 'days';
  lastTopic?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  status_mode?: AiServiceStatusMode;
  data_timestamp?: string;
  table?: {
    columns: string[];
    rows: string[][];
  };
  navigation_links?: {
    label: string;
    to: string;
  }[];
  follow_up_prompts?: string[];
  sources?: NetworkMedicineSource[];
  suggested_transfer?: {
    source_hospital_id: string;
    source_hospital_name: string;
    medicine_id: string;
    medicine_name: string;
    recommended_qty: number;
    max_safe_qty: number;
    reason: string;
  };
  suggested_procurement?: {
    medicine_id: string;
    medicine_name: string;
    suggested_qty: number;
    supplier_id?: string;
    supplier_name?: string;
    reason: string;
  };
  verified_data_used?: string[];
  updated_context?: AiConversationContext;
}

export interface SimulationScenario {
  id: string;
  name: string;
  hospital_id: string;
  medicine_id: string;
  demand_multiplier: number;
  supplier_delay_days: number;
  near_expiry_loss_qty: number;
  redistribution_in_qty: number;
  created_at: string;
}
