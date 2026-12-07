export type WorkspaceTheme = 'light' | 'dark' | 'system';
export type InterfaceDensity = 'comfortable' | 'compact';
export type SidebarPreference = 'expanded' | 'collapsed';

export interface HospitalUserSettings {
  personal: {
    designation: string;
    staffId: string;
    avatarUrl: string;
  };
  appearance: {
    theme: WorkspaceTheme;
    density: InterfaceDensity;
    sidebar: SidebarPreference;
    dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
    timezone: string;
  };
  notifications: {
    lowStockAlerts: boolean;
    predictedStockoutAlerts: boolean;
    criticalShortageAlerts: boolean;
    expiryNotifications: boolean;
    unusualConsumptionAlerts: boolean;
    incomingTransferNotifications: boolean;
    outgoingTransferNotifications: boolean;
    procurementNotifications: boolean;
    supplierDeliveryDelays: boolean;
    generalSystemNotifications: boolean;
    inAppEnabled: boolean;
    emailEnabled: boolean;
  };
  operational: {
    preferredStockoutWarningDays: 3 | 7 | 15 | 30;
    lowStockDisplayThresholdPct: number;
    preferredExpiryWarningDays: 7 | 30 | 60 | 90;
    consumptionReportingPeriod: '7d' | '14d' | '30d' | '90d';
    inventoryReportingFormat: 'Batch-Wise' | 'Medicine-Summary';
    defaultDashboardDateRange: '7d' | '30d' | '90d';
  };
  security: {
    securityAlertsEnabled: boolean;
    lastLoginAt: string;
  };
}

export const HOSPITAL_SETTINGS_EVENT = 'medinexus-hospital-settings-changed';

export function getHospitalSettingsKey(userId: string, hospitalId: string | null): string {
  return `medinexus_hosp_settings_${userId}_${hospitalId ?? 'none'}`;
}

export const DEFAULT_HOSPITAL_USER_SETTINGS: HospitalUserSettings = {
  personal: {
    designation: 'Clinical Pharmacy Specialist',
    staffId: 'STF-MNX-1042',
    avatarUrl: '',
  },
  appearance: {
    theme: 'light',
    density: 'comfortable',
    sidebar: 'expanded',
    dateFormat: 'DD MMM YYYY',
    timezone: 'Asia/Kolkata (IST)',
  },
  notifications: {
    lowStockAlerts: true,
    predictedStockoutAlerts: true,
    criticalShortageAlerts: true,
    expiryNotifications: true,
    unusualConsumptionAlerts: true,
    incomingTransferNotifications: true,
    outgoingTransferNotifications: true,
    procurementNotifications: true,
    supplierDeliveryDelays: true,
    generalSystemNotifications: true,
    inAppEnabled: true,
    emailEnabled: false,
  },
  operational: {
    preferredStockoutWarningDays: 7,
    lowStockDisplayThresholdPct: 25,
    preferredExpiryWarningDays: 30,
    consumptionReportingPeriod: '14d',
    inventoryReportingFormat: 'Batch-Wise',
    defaultDashboardDateRange: '30d',
  },
  security: {
    securityAlertsEnabled: true,
    lastLoginAt: new Date().toISOString(),
  },
};

export function loadHospitalUserSettings(userId: string, hospitalId: string | null): HospitalUserSettings {
  try {
    const raw = localStorage.getItem(getHospitalSettingsKey(userId, hospitalId));
    if (!raw) return DEFAULT_HOSPITAL_USER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<HospitalUserSettings>;
    return {
      personal: { ...DEFAULT_HOSPITAL_USER_SETTINGS.personal, ...parsed.personal },
      appearance: { ...DEFAULT_HOSPITAL_USER_SETTINGS.appearance, ...parsed.appearance },
      notifications: { ...DEFAULT_HOSPITAL_USER_SETTINGS.notifications, ...parsed.notifications },
      operational: { ...DEFAULT_HOSPITAL_USER_SETTINGS.operational, ...parsed.operational },
      security: { ...DEFAULT_HOSPITAL_USER_SETTINGS.security, ...parsed.security },
    };
  } catch {
    return DEFAULT_HOSPITAL_USER_SETTINGS;
  }
}

export function saveHospitalUserSettings(
  userId: string,
  hospitalId: string | null,
  settings: HospitalUserSettings
): void {
  localStorage.setItem(getHospitalSettingsKey(userId, hospitalId), JSON.stringify(settings));
  window.dispatchEvent(new CustomEvent(HOSPITAL_SETTINGS_EVENT));
}

export function resolveEffectiveTheme(theme: WorkspaceTheme): 'light' | 'dark' {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function applyHospitalThemeToDocument(theme: WorkspaceTheme): 'light' | 'dark' {
  const resolved = resolveEffectiveTheme(theme);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.classList.toggle('medinexus-dark', resolved === 'dark');
    document.body?.classList.toggle('medinexus-dark', resolved === 'dark');
  }
  return resolved;
}

export function clearHospitalThemeFromDocument(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('medinexus-dark');
    document.body?.classList.remove('medinexus-dark');
  }
}
