import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  AlertCircle,
  CalendarClock,
  Video,
  FileText,
  Trophy,
  UserPlus,
  Sparkles,
  CheckCheck,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { NotificationItem, NotificationType } from '../../types';

function formatRelativeTime(isoDate: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(isoDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const TYPE_STYLE: Record<
  NotificationType,
  { icon: React.FC<{ className?: string }>; badgeClass: string; label: string }
> = {
  followup_overdue: {
    icon: AlertCircle,
    badgeClass: 'bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400',
    label: 'Overdue',
  },
  followup_due: {
    icon: CalendarClock,
    badgeClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400',
    label: 'Follow-up',
  },
  planner_meeting: {
    icon: Video,
    badgeClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-400',
    label: 'Meeting',
  },
  planner_content: {
    icon: FileText,
    badgeClass: 'bg-brand-100 text-brand-700 dark:bg-brand-950/80 dark:text-brand-400',
    label: 'Content',
  },
  deal_won: {
    icon: Trophy,
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400',
    label: 'Deal won',
  },
  lead_assigned: {
    icon: UserPlus,
    badgeClass: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-400',
    label: 'Lead',
  },
  system: {
    icon: Sparkles,
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    label: 'System',
  },
};

export const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async (silent = true) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiClient.get('/notifications');
      setNotifications(res.data?.data?.notifications || []);
      setUnreadCount(res.data?.data?.unreadCount || 0);
    } catch {
      // Ignore transient network errors
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Initial load + 60s background refresh + refresh when browser tab regains focus
  useEffect(() => {
    fetchNotifications(true);
    const interval = window.setInterval(() => fetchNotifications(true), 60_000);
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(true);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [fetchNotifications]);

  // Refresh & attach outside-click / Escape handlers while open
  useEffect(() => {
    if (!open) return;
    fetchNotifications(false);

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, fetchNotifications]);

  const handleOpenItem = async (item: NotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await apiClient.patch(`/notifications/${item._id}/read`);
      } catch {
        // Ignore
      }
    }
    setOpen(false);
    if (item.link) {
      navigate(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await apiClient.patch('/notifications/read-all');
    } catch {
      fetchNotifications(true);
    }
  };

  const handleDismiss = async (e: React.MouseEvent, item: NotificationItem) => {
    e.stopPropagation();
    setNotifications((prev) => prev.filter((n) => n._id !== item._id));
    if (!item.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    try {
      await apiClient.delete(`/notifications/${item._id}`);
    } catch {
      fetchNotifications(true);
    }
  };

  const handleClearRead = async () => {
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    try {
      await apiClient.delete('/notifications/clear-read');
    } catch {
      fetchNotifications(true);
    }
  };

  const visibleList =
    filterTab === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;
  const hasReadItems = notifications.some((n) => n.isRead);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'View notifications'
        }
        aria-expanded={open}
        className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] px-1 rounded-full bg-brand-500 text-slate-950 text-[10px] font-bold flex items-center justify-center leading-[18px] ring-2 ring-white dark:ring-slate-900 tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="popover-enter absolute right-0 mt-2 w-[340px] sm:w-[410px] rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden z-50">
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-700 dark:text-brand-300 text-[11px] font-semibold tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              {hasReadItems && (
                <button
                  type="button"
                  onClick={handleClearRead}
                  title="Clear read notifications"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear read
                </button>
              )}
            </div>
          </div>

          {/* All / Unread Tabs */}
          <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/50 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                filterTab === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('unread')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                filterTab === 'unread'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {loading && notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Checking for updates...
              </div>
            ) : visibleList.length === 0 ? (
              <div className="p-10 text-center space-y-1.5">
                <Bell className="w-7 h-7 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {filterTab === 'unread' ? 'No unread notifications' : "You're all caught up"}
                </p>
                <p className="text-xs text-slate-400">
                  Overdue follow-ups, today&apos;s meetings, scheduled posts, and won deals appear
                  here automatically.
                </p>
              </div>
            ) : (
              visibleList.map((n) => {
                const style = TYPE_STYLE[n.type] || TYPE_STYLE.system;
                const Icon = style.icon;

                return (
                  <div
                    key={n._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenItem(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenItem(n);
                      }
                    }}
                    className={`group w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                      !n.isRead
                        ? 'bg-brand-50/55 dark:bg-brand-950/20'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${style.badgeClass}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {n.title}
                        </p>
                        {!n.isRead && (
                          <span
                            aria-label="Unread"
                            className="w-2 h-2 rounded-full bg-brand-500 shrink-0 mt-1"
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed line-clamp-2">
                        {n.message}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-400">
                        <span className="font-medium">{style.label}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(n.createdAt)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleDismiss(e, n)}
                      aria-label={`Dismiss ${n.title}`}
                      title="Dismiss"
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-opacity shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Quick Shortcuts */}
          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between text-xs">
            <Link
              to="/follow-ups"
              onClick={() => setOpen(false)}
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              View follow-ups →
            </Link>
            <Link
              to="/planner"
              onClick={() => setOpen(false)}
              className="font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 hover:underline"
            >
              Open planner →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
