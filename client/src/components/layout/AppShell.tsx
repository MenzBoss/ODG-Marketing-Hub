import React, { useState } from 'react';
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
  Menu,
  X,
  Sun,
  Moon,
  Kanban,
  Trash2,
  MessageSquareText,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { UserRole } from '../../types';
import { BrandLogo } from '../common/BrandLogo';
import { NotificationBell } from './NotificationBell';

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
  { label: 'SMS', to: '/sms', icon: MessageSquareText, section: 'core' },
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
  if (pathname.startsWith('/sms')) return 'Customer SMS';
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

  const pageTitle = getPageTitle(location.pathname);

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
            <NotificationBell />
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
