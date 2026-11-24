import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Compass,
  Megaphone,
  Target,
  CalendarClock,
  CalendarDays,
  FileBarChart2,
  Settings,
  ShieldCheck,
  UserCircle,
  LogOut,
  Bell,
  Menu,
  X,
  Sun,
  Moon,
  Kanban,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apiClient } from '../../api/client';
import { NotificationItem, UserRole } from '../../types';
import { BrandLogo } from '../common/BrandLogo';

interface NavItem {
  label: string;
  to: string;
  icon: React.FC<{ className?: string }>;
  roles?: UserRole[];
  section: 'core' | 'analytics' | 'admin';
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, section: 'core' },
  { label: 'Leads', to: '/leads', icon: Kanban, section: 'core' },
  { label: 'Follow-ups', to: '/follow-ups', icon: CalendarClock, section: 'core' },
  { label: 'Planner', to: '/planner', icon: CalendarDays, section: 'core' },
  { label: 'Channels', to: '/channels', icon: Compass, section: 'core' },
  { label: 'Campaigns', to: '/campaigns', icon: Megaphone, section: 'core' },
  {
    label: 'Targets',
    to: '/targets',
    icon: Target,
    roles: ['admin', 'manager', 'officer', 'viewer'],
    section: 'analytics',
  },
  { label: 'Reports', to: '/reports', icon: FileBarChart2, section: 'analytics' },
  {
    label: 'Team',
    to: '/admin/users',
    icon: Users,
    roles: ['admin', 'manager'],
    section: 'admin',
  },
  {
    label: 'Settings',
    to: '/admin/settings',
    icon: Settings,
    roles: ['admin', 'manager'],
    section: 'admin',
  },
  {
    label: 'Audit Log',
    to: '/admin/audit-logs',
    icon: ShieldCheck,
    roles: ['admin'],
    section: 'admin',
  },
  {
    label: 'Deleted Leads',
    to: '/admin/trash',
    icon: Trash2,
    roles: ['admin'],
    section: 'admin',
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
  officer: 'Officer',
  viewer: 'Viewer',
};

const getPageTitle = (pathname: string): string => {
  if (pathname === '/') return 'Dashboard';
  if (pathname.startsWith('/leads/')) return 'Lead Details';
  if (pathname.startsWith('/leads')) return 'Leads';
  if (pathname.startsWith('/follow-ups')) return 'Follow-ups';
  if (pathname.startsWith('/planner')) return 'Planner';
  if (pathname.startsWith('/channels')) return 'Channels';
  if (pathname.startsWith('/campaigns')) return 'Campaigns';
  if (pathname.startsWith('/targets')) return 'Targets';
  if (pathname.startsWith('/reports')) return 'Reports';
  if (pathname.startsWith('/admin/users')) return 'Team';
  if (pathname.startsWith('/admin/settings')) return 'Settings';
  if (pathname.startsWith('/admin/audit-logs')) return 'Audit Log';
  if (pathname.startsWith('/admin/trash')) return 'Deleted Leads';
  if (pathname.startsWith('/profile')) return 'Profile';
  return 'ODG Marketing Hub';
};

export const AppShell: React.FC = () => {
  const { user, settings, logout } = useAuth();
  const { resolvedScheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef<HTMLDivElement>(null);

  const pageTitle = getPageTitle(location.pathname);

  const fetchNotifications = async () => {
    try {
      const res = await apiClient.get('/notifications');
      setNotifications(res.data?.data?.notifications || []);
      setUnreadCount(res.data?.data?.unreadCount || 0);
    } catch {
      // Ignore error
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    fetchNotifications();

    const handlePointerDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  const handleNotificationClick = async (n: NotificationItem) => {
    if (!n.isRead) {
      try {
        await apiClient.patch(`/notifications/${n._id}/read`);
        setNotifications((prev) =>
          prev.map((item) => (item._id === n._id ? { ...item, isRead: true } : item))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Ignore
      }
    }
    setNotifOpen(false);
    if (n.link) {
      navigate(n.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role))
  );

  const renderSection = (sectionKey: NavItem['section'], title: string) => {
    const items = visibleNav.filter((i) => i.section === sectionKey);
    if (items.length === 0) return null;

    return (
      <div className="mb-6 last:mb-0">
        <p className="px-3 mb-2 text-xs font-semibold text-slate-950/65">{title}</p>
        <div className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white font-semibold shadow-sm'
                      : 'text-slate-950/90 font-medium hover:bg-slate-950/10 hover:text-slate-950'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-brand-400' : 'text-slate-950/80'
                      }`}
                    />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* ODG Brand Orange Sidebar — Pinned on Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-brand-500 text-slate-950 border-r border-brand-700/35 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 py-5 border-b border-slate-950/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="md" className="ring-2 ring-white/90 shrink-0" />
            <div className="min-w-0">
              <span className="text-[15px] font-bold tracking-tight text-slate-950 block leading-tight truncate">
                ODG Marketing
              </span>
              <span className="text-xs text-slate-950/75 font-medium block truncate">
                {settings?.companyName ? 'Hub Workspace' : 'Marketing Hub'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-900 hover:bg-slate-950/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 overflow-y-auto">
          {renderSection('core', 'Workspace')}
          {renderSection('analytics', 'Insights')}
          {renderSection('admin', 'Admin')}
        </nav>

        {/* User Footer Card */}
        {user && (
          <div className="p-3.5 border-t border-slate-950/10 bg-brand-500">
            <div className="flex items-center gap-2.5 px-1">
              <div className="w-8 h-8 rounded-full bg-slate-900 text-brand-400 flex items-center justify-center font-semibold text-xs shrink-0">
                {user.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-950 truncate leading-tight">
                  {user.name}
                </p>
                <p className="text-xs text-slate-950/75 font-medium truncate">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 mt-3">
              <NavLink
                to="/profile"
                onClick={() => setMobileSidebarOpen(false)}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors"
              >
                <UserCircle className="w-3.5 h-3.5 text-brand-400" />
                Profile
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-white/95 hover:bg-white text-slate-900 border border-slate-950/10 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600" />
                Sign out
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Context-Aware Top Bar */}
        <header className="sticky top-0 z-30 min-h-14 py-2.5 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-8 lg:px-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {pageTitle}
              </span>
              {settings?.companyName && (
                <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500 truncate">
                  · {settings.companyName}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Subtle Currency Indicator */}
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-100/80 dark:bg-slate-800/70">
              {settings?.currencyCode || 'GHS'} ({settings?.currencySymbol || '₵'})
            </span>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
              }
              title={resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {resolvedScheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Notifications Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="View notifications"
                aria-expanded={notifOpen}
                className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[16px] px-1 rounded-full bg-brand-500 text-slate-950 text-[10px] font-bold flex items-center justify-center leading-4">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="popover-enter absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200/90 dark:border-slate-800 overflow-hidden z-50">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                    {notifications.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        You're all caught up.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                            !n.isRead
                              ? 'bg-brand-50/60 dark:bg-brand-950/25'
                              : 'bg-white dark:bg-slate-900'
                          }`}
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {n.message}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1.5">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Breathable Page Body */}
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-10 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
