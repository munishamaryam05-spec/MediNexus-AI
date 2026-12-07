import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Bot,
  CalendarClock,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import {
  HOSPITAL_SETTINGS_EVENT,
  HospitalUserSettings,
  applyHospitalThemeToDocument,
  clearHospitalThemeFromDocument,
  loadHospitalUserSettings,
  resolveEffectiveTheme,
} from '@/services/hospitalSettingsStore';
import { getRoleLabel } from '@/utils/formatters';
import { canAccessHospitalRoute } from '@/utils/permissions';

const HOSPITAL_NAV = [
  { to: '/hospital/overview', label: 'Hospital Overview', icon: LayoutDashboard },
  { to: '/hospital/inventory', label: 'Medicine Inventory', icon: Package },
  { to: '/hospital/stockout', label: 'Stockout Intelligence', icon: ShieldAlert },
  { to: '/hospital/expiry', label: 'Expiry Management', icon: CalendarClock },
  { to: '/hospital/forecasting', label: 'Demand Forecasting', icon: TrendingUp },
  { to: '/hospital/consumption', label: 'Consumption Analytics', icon: Activity },
  { to: '/hospital/requests', label: 'Medicine Request Centre', icon: ClipboardList },
  { to: '/hospital/transfers-in', label: 'Incoming Transfers', icon: ArrowDownLeft },
  { to: '/hospital/transfers-out', label: 'Outgoing Transfers', icon: ArrowUpRight },
  { to: '/hospital/procurement', label: 'Procurement', icon: ShoppingCart },
  { to: '/hospital/suppliers', label: 'Supplier Management', icon: Truck },
  { to: '/hospital/ai-assistant', label: 'AI Medicine Assistant', icon: Bot },
  { to: '/hospital/notifications', label: 'Notifications', icon: Bell },
  { to: '/hospital/activity', label: 'Activity History', icon: History },
  { to: '/hospital/staff', label: 'Staff Management', icon: Users },
  { to: '/hospital/medicine-criticality', label: 'Medicine Criticality', icon: Shield },
  { to: '/hospital/settings', label: 'Settings', icon: Settings },
];

export const HospitalLayout: React.FC = () => {
  const { user, signOut, isDemoMode } = useAuth();
  const { hospitals, notifications } = useData();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [appearance, setAppearance] = useState<HospitalUserSettings['appearance']>(() =>
    loadHospitalUserSettings(user?.id ?? 'guest', user?.hospital_id ?? null).appearance
  );
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(loadHospitalUserSettings(user?.id ?? 'guest', user?.hospital_id ?? null).appearance.theme)
  );

  useEffect(() => {
    const sync = () => {
      const next = loadHospitalUserSettings(user?.id ?? 'guest', user?.hospital_id ?? null).appearance;
      setAppearance(next);
      const resolved = applyHospitalThemeToDocument(next.theme);
      setEffectiveTheme(resolved);
    };
    sync();
    window.addEventListener(HOSPITAL_SETTINGS_EVENT, sync);
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    mq?.addEventListener?.('change', sync);
    return () => {
      window.removeEventListener(HOSPITAL_SETTINGS_EVENT, sync);
      mq?.removeEventListener?.('change', sync);
      clearHospitalThemeFromDocument();
    };
  }, [user?.id, user?.hospital_id]);

  const isCollapsed = appearance.sidebar === 'collapsed';
  const isDark = effectiveTheme === 'dark';
  const isCompact = appearance.density === 'compact';

  const hospital = hospitals.find((h) => h.id === user?.hospital_id);
  const unreadCount = notifications.filter(
    (n) => !n.is_read && (n.target_hospital_id === user?.hospital_id || n.target_hospital_id === null)
  ).length;

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div
      data-theme={effectiveTheme}
      style={{ backgroundColor: 'var(--app-background)', color: 'var(--primary-text)' }}
      className={`min-h-screen flex ${
        isDark ? 'bg-[#101923] text-[#F1F5F9] medinexus-dark' : 'bg-[#F4F6F9] text-[#142C49]'
      } ${isCompact ? 'medinexus-compact' : ''}`}
    >
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 ${
          isCollapsed ? 'w-64 lg:w-[72px]' : 'w-64'
        } bg-[#142C49] text-white flex flex-col transition-all duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-[#087F75] flex items-center justify-center font-bold text-sm">
                M
              </div>
              <span className="font-bold tracking-tight text-base">MediNexus AI</span>
            </div>
            <p className="text-[11px] text-slate-300 mt-1 truncate max-w-[190px]">
              {hospital?.name ?? 'Hospital Workspace'}
            </p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto scrollbar-thin py-3 px-2.5 space-y-0.5">
          {HOSPITAL_NAV.filter((item) => canAccessHospitalRoute(user?.role, item.to)).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2 rounded text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#087F75] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                </span>
                {item.to === '/hospital/notifications' && unreadCount > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#D84F54] text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 bg-[#0E1F35]">
          <div className="text-xs font-semibold truncate">{user?.full_name}</div>
          <div className="text-[11px] text-slate-400 truncate">
            {user ? getRoleLabel(user.role) : ''}
          </div>
          <button
            onClick={handleLogout}
            className="mt-2.5 w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 text-[#142C49]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#142C49] truncate">
                  {hospital?.name ?? 'Hospital Workspace'}
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-mono bg-[#EAF4F2] text-[#087F75] rounded border border-[#087F75]/20">
                  {hospital?.code}
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                {hospital?.city}, {hospital?.state} • {hospital?.bed_capacity} Beds ({hospital?.icu_beds} ICU)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isDemoMode && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#FEF3EB] text-[#D97736] border border-[#D97736]/30">
                <AlertTriangle className="w-3.5 h-3.5" />
                Simulated Network Data
              </span>
            )}
            <button
              onClick={() => navigate('/hospital/ai-assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              AI Assistant
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
