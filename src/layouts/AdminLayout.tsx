import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CalendarClock,
  CheckSquare,
  FileBarChart2,
  FlaskConical,
  Globe,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';

const ADMIN_NAV = [
  { to: '/admin/overview', label: 'Network Overview', icon: LayoutDashboard },
  { to: '/admin/network-rescue', label: 'AI Network Rescue Centre', icon: Bot },
  { to: '/admin/hospitals', label: 'Hospital Management', icon: Building2 },
  { to: '/admin/inventory', label: 'Global Medicine Inventory', icon: Globe },
  { to: '/admin/stockout', label: 'Stockout Intelligence', icon: ShieldAlert },
  { to: '/admin/expiry', label: 'Expiry Intelligence', icon: CalendarClock },
  { to: '/admin/forecasting', label: 'Demand Forecasting', icon: TrendingUp },
  { to: '/admin/redistribution', label: 'Redistribution Centre', icon: ArrowLeftRight },
  { to: '/admin/approvals', label: 'Transfer Approvals', icon: CheckSquare },
  { to: '/admin/procurement', label: 'Procurement Intelligence', icon: ShoppingCart },
  { to: '/admin/suppliers', label: 'Supplier Management', icon: Truck },
  { to: '/admin/communication', label: 'Network Communication', icon: Megaphone },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/simulation', label: 'Simulation Lab', icon: FlaskConical },
  { to: '/admin/ai-assistant', label: 'AI Network Assistant', icon: Bot },
  { to: '/admin/performance', label: 'Network Performance', icon: BarChart3 },
  { to: '/admin/audit', label: 'Audit Trail', icon: ShieldCheck },
  { to: '/admin/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export const AdminLayout: React.FC = () => {
  const { user, signOut, isDemoMode } = useAuth();
  const { notifications, transfers } = useData();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pendingApprovals = transfers.filter((t) => t.status === 'source_approved' && t.requires_admin_approval).length;
  const unreadCount = notifications.filter((n) => !n.is_read && (n.target_role === 'central_admin' || n.target_hospital_id === null)).length;

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-[#142C49]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-[#0E1F35] text-white flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-[#087F75] flex items-center justify-center font-bold text-sm">
                M
              </div>
              <span className="font-bold tracking-tight text-base">MediNexus Command</span>
            </div>
            <p className="text-[11px] text-[#EAF4F2]/70 mt-1">Central Network Administrator</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto scrollbar-thin py-3 px-2.5 space-y-0.5">
          {ADMIN_NAV.map((item) => {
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
                  <span className="truncate">{item.label}</span>
                </span>
                {item.to === '/admin/approvals' && pendingApprovals > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#D97736] text-white">
                    {pendingApprovals}
                  </span>
                )}
                {item.to === '/admin/notifications' && unreadCount > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#D84F54] text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 bg-[#091524]">
          <div className="text-xs font-semibold truncate">{user?.full_name}</div>
          <div className="text-[11px] text-slate-400 truncate">Central Command</div>
          <button
            onClick={handleLogout}
            className="mt-2.5 w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 text-[#142C49]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-sm font-semibold text-[#142C49]">
                Central Network Command & Redistribution Control
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                PREDICT → DISCOVER → REDISTRIBUTE → PREVENT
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
              onClick={() => navigate('/admin/ai-assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              AI Network Assistant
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
