import { UserRole } from '@/types';

export const HOSPITAL_ROUTE_PERMISSIONS: Record<string, UserRole[]> = {
  '/hospital/overview': ['hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer'],
  '/hospital/inventory': ['hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer'],
  '/hospital/stockout': ['hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer'],
  '/hospital/expiry': ['hospital_admin', 'pharmacist', 'inventory_manager'],
  '/hospital/forecasting': ['hospital_admin', 'pharmacist', 'procurement_officer'],
  '/hospital/consumption': ['hospital_admin', 'pharmacist'],
  '/hospital/requests': ['hospital_admin', 'pharmacist', 'procurement_officer'],
  '/hospital/transfers-in': ['hospital_admin', 'pharmacist', 'inventory_manager'],
  '/hospital/transfers-out': ['hospital_admin', 'pharmacist', 'inventory_manager'],
  '/hospital/procurement': ['hospital_admin', 'procurement_officer'],
  '/hospital/suppliers': ['hospital_admin', 'procurement_officer'],
  '/hospital/ai-assistant': ['hospital_admin', 'pharmacist', 'procurement_officer'],
  '/hospital/notifications': ['hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer'],
  '/hospital/activity': ['hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer'],
  '/hospital/staff': ['hospital_admin'],
  '/hospital/medicine-criticality': ['hospital_admin', 'pharmacist', 'inventory_manager'],
  '/hospital/settings': ['hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer'],
};

export function canAccessHospitalRoute(role: UserRole | undefined, path: string): boolean {
  if (!role) return false;
  const allowed = HOSPITAL_ROUTE_PERMISSIONS[path];
  return allowed ? allowed.includes(role) : false;
}

export function canMutateInventory(role: UserRole | undefined): boolean {
  return role === 'hospital_admin' || role === 'pharmacist' || role === 'inventory_manager';
}

export function canManageCatalogue(role: UserRole | undefined): boolean {
  return role === 'hospital_admin' || role === 'pharmacist';
}

export function canAdjustOrQuarantineStock(role: UserRole | undefined): boolean {
  return role === 'hospital_admin' || role === 'inventory_manager' || role === 'pharmacist';
}

export function canInitiatePurchaseOrderPayment(role: UserRole | undefined): boolean {
  return role === 'hospital_admin' || role === 'procurement_officer';
}
