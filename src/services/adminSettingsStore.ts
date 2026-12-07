export interface AdminSettingsState {
  // A. Administrator Profile
  adminProfile: {
    fullName: string;
    avatarUrl: string;
    designation: string;
    email: string;
    phone: string;
    department: string;
    accountStatus: 'Active' | 'Locked';
    requireMfa: boolean;
    sessionTimeoutMinutes: number;
  };
  // B. Network Information
  networkInfo: {
    networkName: string;
    networkCode: string;
    officeAddress: string;
    city: string;
    state: string;
    contactNumber: string;
    supportEmail: string;
    description: string;
  };
  // C. Hospital Onboarding Preferences (hospital records themselves come from DataContext)
  hospitalConfig: {
    defaultHospitalType: string;
    requireLicenseVerification: boolean;
    autoNotifyOnRegistration: boolean;
    requireColdChainAttestation: boolean;
  };
  // D. User & Role Overrides (preserves SEED_PROFILES / AuthContext)
  userOverrides: Record<string, { isActive: boolean; designation: string; canApproveTransfers: boolean; canApprovePO: boolean }>;
  // E. Inventory Configuration
  inventoryConfig: {
    defaultMinStock: number;
    defaultSafetyStock: number;
    defaultReorderPoint: number;
    categories: string[];
    autoReserveOnApproval: boolean;
    quarantineExpiredAutomatically: boolean;
    requireReasonForAdjustment: boolean;
  };
  // F. Stockout & Expiry Configuration
  stockoutExpiryConfig: {
    stockoutWarningDays: number[]; // [3, 7, 15, 30]
    lowStockThresholdPct: number;
    criticalAlertDays: number;
    expiryWarningDays: number[]; // [7, 30, 60, 90]
    minConsumptionDaysForPrediction: number;
    defaultCriticality: 'life_saving' | 'essential' | 'high_priority' | 'standard';
  };
  // G. Redistribution Configuration
  redistributionConfig: {
    requireCentralAdminForEmergency: boolean;
    centralAdminThresholdQty: number;
    maxTransferQtyPerRequest: number;
    protectSafetyStock: boolean;
    sourceDemandBufferDays: number;
    minRemainingShelfLifeDays: number;
    notifyBothHospitalsOnTransfer: boolean;
  };
  // H. Notification Settings
  notificationConfig: {
    stockoutAlerts: boolean;
    expiryAlerts: boolean;
    unusualConsumptionAlerts: boolean;
    transferNotifications: boolean;
    procurementNotifications: boolean;
    networkAnnouncements: boolean;
    defaultPriority: 'critical' | 'high' | 'medium' | 'low';
    inAppSoundEnabled: boolean;
    digestEmailEnabled: boolean;
  };
  // I. AI Assistant Preferences
  aiConfig: {
    hospitalAiEnabled: boolean;
    networkAiEnabled: boolean;
    requireHumanConfirmationForTransfers: boolean;
    includeCalculationBreakdown: boolean;
    maxContextRows: number;
  };
  // J. System Settings
  systemConfig: {
    appVersion: string;
    timezone: string;
    dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
    timeFormat: '24h' | '12h';
    language: 'en-IN' | 'en-US' | 'en-GB';
  };
  // K. Security & Audit
  securityConfig: {
    idleLockMinutes: number;
    enforceStrongPassphrase: boolean;
    logAllConfigChanges: boolean;
  };
  // L. Data Management
  dataConfig: {
    retentionDays: number;
    autoBackupFrequency: 'Daily' | 'Weekly' | 'Manual';
    lastBackupAt: string;
  };
}

export const ADMIN_SETTINGS_STORAGE_KEY = 'medinexus_admin_settings_v1';

export const DEFAULT_ADMIN_SETTINGS: AdminSettingsState = {
  adminProfile: {
    fullName: 'Dr. Arvind Mehta',
    avatarUrl: '',
    designation: 'Chief Network Supply Director',
    email: 'admin@medinexus.ai',
    phone: '+91-98200-11001',
    department: 'Central Command & Network Operations',
    accountStatus: 'Active',
    requireMfa: true,
    sessionTimeoutMinutes: 60,
  },
  networkInfo: {
    networkName: 'MediNexus National Clinical Supply Network',
    networkCode: 'MNX-NET-IND-01',
    officeAddress: 'HealthTech Innovation Corridor, Tower B, Floor 4',
    city: 'Mumbai',
    state: 'Maharashtra',
    contactNumber: '+91-22-4890-7100',
    supportEmail: 'support@medinexus.ai',
    description: 'Multi-hospital medicine stockout prediction, FEFO expiry prevention, and atomic inter-hospital redistribution network.',
  },
  hospitalConfig: {
    defaultHospitalType: 'Tertiary & Multispecialty',
    requireLicenseVerification: true,
    autoNotifyOnRegistration: true,
    requireColdChainAttestation: true,
  },
  userOverrides: {},
  inventoryConfig: {
    defaultMinStock: 90,
    defaultSafetyStock: 70,
    defaultReorderPoint: 120,
    categories: ['Antibiotics', 'Critical Care', 'Cardiovascular', 'Endocrinology', 'Emergency', 'IV Fluids', 'Respiratory', 'Analgesics', 'Oncology', 'Vaccines'],
    autoReserveOnApproval: true,
    quarantineExpiredAutomatically: true,
    requireReasonForAdjustment: true,
  },
  stockoutExpiryConfig: {
    stockoutWarningDays: [3, 7, 15, 30],
    lowStockThresholdPct: 25,
    criticalAlertDays: 3,
    expiryWarningDays: [7, 30, 60, 90],
    minConsumptionDaysForPrediction: 3,
    defaultCriticality: 'essential',
  },
  redistributionConfig: {
    requireCentralAdminForEmergency: true,
    centralAdminThresholdQty: 100,
    maxTransferQtyPerRequest: 500,
    protectSafetyStock: true,
    sourceDemandBufferDays: 7,
    minRemainingShelfLifeDays: 14,
    notifyBothHospitalsOnTransfer: true,
  },
  notificationConfig: {
    stockoutAlerts: true,
    expiryAlerts: true,
    unusualConsumptionAlerts: true,
    transferNotifications: true,
    procurementNotifications: true,
    networkAnnouncements: true,
    defaultPriority: 'high',
    inAppSoundEnabled: false,
    digestEmailEnabled: true,
  },
  aiConfig: {
    hospitalAiEnabled: true,
    networkAiEnabled: true,
    requireHumanConfirmationForTransfers: true,
    includeCalculationBreakdown: true,
    maxContextRows: 50,
  },
  systemConfig: {
    appVersion: '1.0.0',
    timezone: 'Asia/Kolkata (IST)',
    dateFormat: 'DD MMM YYYY',
    timeFormat: '24h',
    language: 'en-IN',
  },
  securityConfig: {
    idleLockMinutes: 30,
    enforceStrongPassphrase: true,
    logAllConfigChanges: true,
  },
  dataConfig: {
    retentionDays: 365,
    autoBackupFrequency: 'Daily',
    lastBackupAt: '2026-12-07T06:00:00Z',
  },
};

export function loadAdminSettings(): AdminSettingsState {
  try {
    const raw = localStorage.getItem(ADMIN_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AdminSettingsState>;
    return {
      ...DEFAULT_ADMIN_SETTINGS,
      ...parsed,
      adminProfile: { ...DEFAULT_ADMIN_SETTINGS.adminProfile, ...parsed.adminProfile },
      networkInfo: { ...DEFAULT_ADMIN_SETTINGS.networkInfo, ...parsed.networkInfo },
      hospitalConfig: { ...DEFAULT_ADMIN_SETTINGS.hospitalConfig, ...parsed.hospitalConfig },
      inventoryConfig: { ...DEFAULT_ADMIN_SETTINGS.inventoryConfig, ...parsed.inventoryConfig },
      stockoutExpiryConfig: { ...DEFAULT_ADMIN_SETTINGS.stockoutExpiryConfig, ...parsed.stockoutExpiryConfig },
      redistributionConfig: { ...DEFAULT_ADMIN_SETTINGS.redistributionConfig, ...parsed.redistributionConfig },
      notificationConfig: { ...DEFAULT_ADMIN_SETTINGS.notificationConfig, ...parsed.notificationConfig },
      aiConfig: { ...DEFAULT_ADMIN_SETTINGS.aiConfig, ...parsed.aiConfig },
      systemConfig: { ...DEFAULT_ADMIN_SETTINGS.systemConfig, ...parsed.systemConfig },
      securityConfig: { ...DEFAULT_ADMIN_SETTINGS.securityConfig, ...parsed.securityConfig },
      dataConfig: { ...DEFAULT_ADMIN_SETTINGS.dataConfig, ...parsed.dataConfig },
    };
  } catch {
    return DEFAULT_ADMIN_SETTINGS;
  }
}

export function saveAdminSettings(state: AdminSettingsState): void {
  localStorage.setItem(ADMIN_SETTINGS_STORAGE_KEY, JSON.stringify(state));
}

export function resetAdminSettingsToDefault(): AdminSettingsState {
  localStorage.removeItem(ADMIN_SETTINGS_STORAGE_KEY);
  return DEFAULT_ADMIN_SETTINGS;
}
