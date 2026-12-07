import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { DataProvider } from '@/contexts/DataContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ADMIN_LOGIN_SLUG } from '@/integrations/supabase/client';
import { HospitalLayout } from '@/layouts/HospitalLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { LandingPage } from '@/pages/public/LandingPage';
import { HospitalLoginPage } from '@/pages/public/HospitalLoginPage';
import { AdminLoginPage } from '@/pages/public/AdminLoginPage';
import { HospitalOverviewPage } from '@/pages/hospital/HospitalOverviewPage';
import { MedicineInventoryPage } from '@/pages/hospital/MedicineInventoryPage';
import { StockoutIntelligencePage } from '@/pages/hospital/StockoutIntelligencePage';
import { ExpiryManagementPage } from '@/pages/shared/ExpiryManagementPage';
import { DemandForecastingPage } from '@/pages/shared/DemandForecastingPage';
import { ConsumptionAnalyticsPage } from '@/pages/shared/ConsumptionAnalyticsPage';
import { TransfersWorkflowPage } from '@/pages/shared/TransfersWorkflowPage';
import { ProcurementSuppliersPage } from '@/pages/shared/ProcurementSuppliersPage';
import { AiAssistantPage } from '@/pages/shared/AiAssistantPage';
import { AuditDataQualityPage, NotificationsPage } from '@/pages/shared/NotificationsAuditPage';
import { HospitalMedicineCriticalityPage, SettingsCriticalityPage, StaffManagementPage } from '@/pages/shared/StaffSettingsPage';
import { AdminOverviewPage } from '@/pages/admin/AdminOverviewPage';
import { NetworkRescueCentrePage } from '@/pages/admin/NetworkRescueCentrePage';
import { HospitalManagementPage } from '@/pages/admin/HospitalManagementPage';
import { GlobalInventoryPage } from '@/pages/admin/GlobalInventoryPage';
import {
  NetworkPerformancePage,
  ReportsPage,
  SimulationLabPage,
} from '@/pages/admin/SimulationPerformanceReportsPage';
import { UserRole } from '@/types';
import { HOSPITAL_ROUTE_PERMISSIONS } from '@/utils/permissions';

const HOSPITAL_ROLES: UserRole[] = [
  'hospital_admin',
  'pharmacist',
  'inventory_manager',
  'procurement_officer',
];

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <DataProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<HospitalLoginPage />} />
            {/* Private Central Admin Login Route (not linked from public landing page) */}
            <Route path={ADMIN_LOGIN_SLUG} element={<AdminLoginPage />} />

            {/* Hospital Workspace (16 Sidebar Routes) */}
            <Route
              path="/hospital"
              element={
                <ProtectedRoute allowedRoles={HOSPITAL_ROLES}>
                  <HospitalLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="overview" replace />} />
              <Route path="overview" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/overview']}><HospitalOverviewPage /></ProtectedRoute>} />
              <Route path="inventory" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/inventory']}><MedicineInventoryPage /></ProtectedRoute>} />
              <Route path="stockout" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/stockout']}><StockoutIntelligencePage /></ProtectedRoute>} />
              <Route path="expiry" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/expiry']}><ExpiryManagementPage /></ProtectedRoute>} />
              <Route path="forecasting" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/forecasting']}><DemandForecastingPage /></ProtectedRoute>} />
              <Route path="consumption" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/consumption']}><ConsumptionAnalyticsPage /></ProtectedRoute>} />
              <Route path="requests" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/requests']}><TransfersWorkflowPage mode="requests" /></ProtectedRoute>} />
              <Route path="transfers-in" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/transfers-in']}><TransfersWorkflowPage mode="incoming" /></ProtectedRoute>} />
              <Route path="transfers-out" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/transfers-out']}><TransfersWorkflowPage mode="outgoing" /></ProtectedRoute>} />
              <Route path="procurement" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/procurement']}><ProcurementSuppliersPage tab="procurement" /></ProtectedRoute>} />
              <Route path="suppliers" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/suppliers']}><ProcurementSuppliersPage tab="suppliers" /></ProtectedRoute>} />
              <Route path="ai-assistant" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/ai-assistant']}><AiAssistantPage mode="hospital" /></ProtectedRoute>} />
              <Route path="notifications" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/notifications']}><NotificationsPage /></ProtectedRoute>} />
              <Route path="activity" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/activity']}><AuditDataQualityPage /></ProtectedRoute>} />
              <Route path="staff" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/staff']}><StaffManagementPage /></ProtectedRoute>} />
              <Route path="medicine-criticality" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/medicine-criticality']}><HospitalMedicineCriticalityPage /></ProtectedRoute>} />
              <Route path="settings" element={<ProtectedRoute allowedRoles={HOSPITAL_ROUTE_PERMISSIONS['/hospital/settings']}><SettingsCriticalityPage /></ProtectedRoute>} />
            </Route>

            {/* Central Network Administrator Workspace (18 Sidebar Routes) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['central_admin']}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="overview" replace />} />
              <Route path="overview" element={<AdminOverviewPage />} />
              <Route path="network-rescue" element={<NetworkRescueCentrePage />} />
              <Route path="hospitals" element={<HospitalManagementPage />} />
              <Route path="inventory" element={<GlobalInventoryPage />} />
              <Route path="stockout" element={<StockoutIntelligencePage isAdminScope />} />
              <Route path="expiry" element={<ExpiryManagementPage isAdminScope />} />
              <Route path="forecasting" element={<DemandForecastingPage isAdminScope />} />
              <Route path="redistribution" element={<TransfersWorkflowPage mode="admin_redistribution" />} />
              <Route path="approvals" element={<TransfersWorkflowPage mode="admin_approvals" />} />
              <Route path="procurement" element={<ProcurementSuppliersPage isAdminScope tab="procurement" />} />
              <Route path="suppliers" element={<ProcurementSuppliersPage isAdminScope tab="suppliers" />} />
              <Route path="communication" element={<NotificationsPage isAdminScope showBroadcastComposer />} />
              <Route path="notifications" element={<NotificationsPage isAdminScope />} />
              <Route path="simulation" element={<SimulationLabPage />} />
              <Route path="ai-assistant" element={<AiAssistantPage mode="admin" />} />
              <Route path="performance" element={<NetworkPerformancePage />} />
              <Route path="audit" element={<AuditDataQualityPage isAdminScope />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="settings" element={<SettingsCriticalityPage isAdminScope />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </DataProvider>
    </AuthProvider>
  );
};

export default App;
