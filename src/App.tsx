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
              <Route path="overview" element={<HospitalOverviewPage />} />
              <Route path="inventory" element={<MedicineInventoryPage />} />
              <Route path="stockout" element={<StockoutIntelligencePage />} />
              <Route path="expiry" element={<ExpiryManagementPage />} />
              <Route path="forecasting" element={<DemandForecastingPage mode="forecast" />} />
              <Route path="consumption" element={<DemandForecastingPage mode="consumption" />} />
              <Route path="requests" element={<TransfersWorkflowPage mode="requests" />} />
              <Route path="transfers-in" element={<TransfersWorkflowPage mode="incoming" />} />
              <Route path="transfers-out" element={<TransfersWorkflowPage mode="outgoing" />} />
              <Route path="procurement" element={<ProcurementSuppliersPage tab="procurement" />} />
              <Route path="suppliers" element={<ProcurementSuppliersPage tab="suppliers" />} />
              <Route path="ai-assistant" element={<AiAssistantPage mode="hospital" />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="activity" element={<AuditDataQualityPage />} />
              <Route path="staff" element={<StaffManagementPage />} />
              <Route path="medicine-criticality" element={<HospitalMedicineCriticalityPage />} />
              <Route path="settings" element={<SettingsCriticalityPage />} />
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
              <Route path="forecasting" element={<DemandForecastingPage isAdminScope mode="forecast" />} />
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
