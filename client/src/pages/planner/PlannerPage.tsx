import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  List,
  Plus,
  Video,
  FileText,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  Clock,
  MapPin,
  ExternalLink,
  Users,
  Edit3,
  Trash2,
  Link2,
  Megaphone,
  User as UserIcon,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import {
  Campaign,
  Channel,
  ContentFormat,
  Lead,
  MeetingType,
  PlannerItem,
  PlannerItemType,
  PlannerStatus,
  User,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';

const CONTENT_FORMAT_LABELS: Record<ContentFormat, string> = {
  post: 'Social post',
  reel_video: 'Reel / Video',
  story: 'Story',
  carousel: 'Carousel',
  blog_article: 'Blog / Article',
  newsletter: 'Newsletter',
  ad_creative: 'Ad creative',
  broadcast: 'WhatsApp broadcast',
};

const MEETING_TYPE_LABELS: Record<MeetingType, string> = {
  client_demo: 'Client demo',
  sales_pitch: 'Sales pitch',
  team_sync: 'Team sync',
  onboarding: 'Onboarding',
  partner: 'Partner call',
  other: 'Meeting',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toLocalDateInput(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function toLocalTimeInput(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function toDayKey(dateLike: string | Date): string {
  const d = new Date(dateLike);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatTimeShort(dateLike: string): string {
  const d = new Date(dateLike);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatDayHeading(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const todayKey = toDayKey(new Date());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = toDayKey(tomorrow);

  const formatted = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (dayKey === todayKey) return `Today · ${formatted}`;
  if (dayKey === tomorrowKey) return `Tomorrow · ${formatted}`;
  return formatted;
}

function safeHref(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

function getStatusMeta(status: PlannerStatus, itemType: PlannerItemType) {
  switch (status) {
    case 'completed':
      return {
        label: itemType === 'content' ? 'Published' : 'Completed',
        badge:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800',
      };
    case 'in_progress':
      return {
        label: itemType === 'content' ? 'Drafting' : 'In progress',
        badge:
          'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/80 dark:border-amber-800',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        badge:
          'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200/80 dark:border-slate-700',
      };
    default:
      return {
        label: 'Scheduled',
        badge:
          itemType === 'content'
            ? 'bg-brand-50 text-brand-800 dark:bg-brand-950/70 dark:text-brand-300 border-brand-200/80 dark:border-brand-800'
            : 'bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200/80 dark:border-sky-800',
      };
  }
}

export const PlannerPage: React.FC = () => {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const canCreate = hasRole('admin', 'manager', 'officer');

  const canModifyItem = (item: PlannerItem) =>
    hasRole('admin', 'manager') ||
    (hasRole('officer') &&
      (item.createdBy?._id === user?._id || item.assignedTo?._id === user?._id));

  const [viewMode, setViewMode] = useState<'calendar' | 'agenda'>('calendar');
  const [typeFilter, setTypeFilter] = useState<'all' | PlannerItemType>('all');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [items, setItems] = useState<PlannerItem[]>([]);
  const [counts, setCounts] = useState({
    scheduledPosts: 0,
    upcomingMeetings: 0,
    today: 0,
    completed: 0,
  });
  const [loading, setLoading] = useState(true);

  // Reference options
  const [channels, setChannels] = useState<Channel[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);

  // Detail modal (from clicking a calendar pill)
  const [viewingItem, setViewingItem] = useState<PlannerItem | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PlannerItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [itemType, setItemType] = useState<PlannerItemType>('content');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dateVal, setDateVal] = useState(toLocalDateInput(new Date()));
  const [startTimeVal, setStartTimeVal] = useState('10:00');
  const [endTimeVal, setEndTimeVal] = useState('11:00');
  const [status, setStatus] = useState<PlannerStatus>('planned');
  const [assignedTo, setAssignedTo] = useState('');

  // Content fields
  const [channelId, setChannelId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [contentFormat, setContentFormat] = useState<ContentFormat>('post');
  const [assetLink, setAssetLink] = useState('');

  // Meeting fields
  const [meetingType, setMeetingType] = useState<MeetingType>('client_demo');
  const [location, setLocation] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [attendeesInput, setAttendeesInput] = useState('');
  const [leadId, setLeadId] = useState('');

  useEffect(() => {
    Promise.all([
      apiClient.get('/channels'),
      apiClient.get('/campaigns'),
      apiClient.get('/users', { params: { limit: 100 } }),
      apiClient.get('/leads', { params: { limit: 100 } }),
    ])
      .then(([chRes, campRes, usrRes, leadRes]) => {
        setChannels(chRes.data.data || []);
        setCampaigns(campRes.data.data || []);
        setOfficers(
          (usrRes.data.data || []).filter((u: User) =>
            ['admin', 'manager', 'officer'].includes(u.role)
          )
        );
        setLeads(leadRes.data.data || []);
      })
      .catch(() => {});
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/planner', {
        params: {
          itemType: typeFilter === 'all' ? undefined : typeFilter,
          status: statusFilter || undefined,
          search: search || undefined,
        },
      });
      setItems(res.data.data.items || []);
      setCounts(
        res.data.data.counts || {
          scheduledPosts: 0,
          upcomingMeetings: 0,
          today: 0,
          completed: 0,
        }
      );
    } catch (err) {
      showToast('Failed to load planner', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, search, showToast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const openCreateModal = (presetType: PlannerItemType, presetDate?: Date) => {
    const activeChannels = channels.filter((c) => c.status === 'active');
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDate = presetDate && presetDate >= todayStart ? presetDate : now;
    setEditingItem(null);
    setItemType(presetType);
    setTitle('');
    setDescription('');
    setDateVal(toLocalDateInput(targetDate));
    setStartTimeVal(presetType === 'content' ? '09:00' : '10:00');
    setEndTimeVal('11:00');
    setStatus('planned');
    setAssignedTo(user?._id || '');
    setChannelId(activeChannels[0]?._id || channels[0]?._id || '');
    setCampaignId('');
    setContentFormat('post');
    setAssetLink('');
    setMeetingType('client_demo');
    setLocation('');
    setMeetingLink('');
    setAttendeesInput('');
    setLeadId('');
    setModalOpen(true);
  };

  const openEditModal = (item: PlannerItem) => {
    const start = new Date(item.scheduledAt);
    const end = item.endAt ? new Date(item.endAt) : null;
    setViewingItem(null);
    setEditingItem(item);
    setItemType(item.itemType);
    setTitle(item.title);
    setDescription(item.description || '');
    setDateVal(toLocalDateInput(start));
    setStartTimeVal(toLocalTimeInput(start));
    setEndTimeVal(end ? toLocalTimeInput(end) : '');
    setStatus(item.status);
    setAssignedTo(item.assignedTo?._id || '');
    setChannelId(item.channel?._id || '');
    setCampaignId(item.campaign?._id || '');
    setContentFormat(item.contentFormat || 'post');
    setAssetLink(item.assetLink || '');
    setMeetingType(item.meetingType || 'client_demo');
    setLocation(item.location || '');
    setMeetingLink(item.meetingLink || '');
    setAttendeesInput((item.attendees || []).join(', '));
    setLeadId(item.lead?._id || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const todayStr = toLocalDateInput(new Date());
    const originalDayStr = editingItem
      ? toLocalDateInput(new Date(editingItem.scheduledAt))
      : null;

    if (dateVal < todayStr && (!editingItem || dateVal !== originalDayStr)) {
      showToast(
        'Past date not allowed',
        'error',
        'Please pick today or a future date to schedule this item.'
      );
      return;
    }

    setSaving(true);
    try {
      const startIso = new Date(`${dateVal}T${startTimeVal || '09:00'}:00`).toISOString();
      const endIso =
        itemType === 'meeting' && endTimeVal
          ? new Date(`${dateVal}T${endTimeVal}:00`).toISOString()
          : null;

      if (endIso && new Date(endIso) < new Date(startIso)) {
        showToast('Invalid meeting time', 'error', 'End time must be after start time.');
        setSaving(false);
        return;
      }

      const payload: Record<string, unknown> = {
        itemType,
        title,
        description,
        scheduledAt: startIso,
        endAt: endIso,
        status,
        assignedTo: assignedTo || null,
      };

      if (itemType === 'content') {
        payload.channel = channelId || null;
        payload.campaign = campaignId || null;
        payload.contentFormat = contentFormat;
        payload.assetLink = assetLink;
      } else {
        payload.meetingType = meetingType;
        payload.location = location;
        payload.meetingLink = meetingLink;
        payload.attendees = attendeesInput
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean);
        payload.lead = leadId || null;
      }

      if (editingItem) {
        await apiClient.patch(`/planner/${editingItem._id}`, payload);
        showToast('Updated', 'success', `${title} saved.`);
      } else {
        await apiClient.post('/planner', payload);
        showToast(
          itemType === 'meeting' ? 'Meeting scheduled' : 'Content planned',
          'success',
          `${title} added to your planner.`
        );
      }

      setModalOpen(false);
      fetchItems();
    } catch (err) {
      showToast('Failed to save item', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (item: PlannerItem, nextStatus: PlannerStatus) => {
    try {
      await apiClient.patch(`/planner/${item._id}/status`, { status: nextStatus });
      showToast(
        nextStatus === 'completed'
          ? item.itemType === 'content'
            ? 'Marked as published'
            : 'Meeting completed'
          : 'Status updated',
        'success'
      );
      setViewingItem(null);
      fetchItems();
    } catch (err) {
      showToast('Failed to update status', 'error', getErrorMessage(err));
    }
  };

  const handleDelete = async (item: PlannerItem) => {
    if (!window.confirm(`Delete "${item.title}" from Planner?`)) return;
    try {
      await apiClient.delete(`/planner/${item._id}`);
      showToast('Removed from planner', 'info', `${item.title} deleted.`);
      setViewingItem(null);
      fetchItems();
    } catch (err) {
      showToast('Delete failed', 'error', getErrorMessage(err));
    }
  };

  // Group items by YYYY-MM-DD key
  const itemsByDay = useMemo(() => {
    const map = new Map<string, PlannerItem[]>();
    for (const item of items) {
      const key = toDayKey(item.scheduledAt);
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [items]);

  // Build 42-day (6 week) calendar grid for currentMonth
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ date: Date; inCurrentMonth: boolean; key: string }> = [];

    // Leading days from previous month
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({ date: d, inCurrentMonth: false, key: toDayKey(d) });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({ date: d, inCurrentMonth: true, key: toDayKey(d) });
    }

    // Trailing days to complete 35 or 42 cells
    const targetCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < targetCells) {
      const d = new Date(year, month + 1, nextDay++);
      cells.push({ date: d, inCurrentMonth: false, key: toDayKey(d) });
    }

    return cells;
  }, [currentMonth]);

  const sortedDayKeys = useMemo(() => Array.from(itemsByDay.keys()).sort(), [itemsByDay]);
  const todayKey = toDayKey(new Date());

  const shiftMonth = (delta: number) => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const jumpToToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Planner
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Schedule social content posts and plan team or client meetings in one calendar.
          </p>
        </div>

        {canCreate && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => openCreateModal('meeting')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold btn-secondary"
            >
              <Video className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Schedule meeting
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('content')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand"
            >
              <Plus className="w-4 h-4" />
              Plan content
            </button>
          </div>
        )}
      </div>

      {/* 4 Tinted Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-tint-brand p-5">
          <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">
            Scheduled posts
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {counts.scheduledPosts}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Content queued to go live</p>
        </div>

        <div className="card-tint-sky p-5">
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
            Upcoming meetings
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {counts.upcomingMeetings}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Client demos & team syncs</p>
        </div>

        <div className="card-tint-amber p-5">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            Happening today
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {counts.today}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Posts & meetings due today</p>
        </div>

        <div className="card-tint-emerald p-5">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            Published & done
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {counts.completed}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Completed items</p>
        </div>
      </div>

      {/* Filter & View Switcher Toolbar */}
      <div className="surface-card p-3.5 flex flex-wrap items-center gap-3">
        {/* Calendar / Agenda Toggle */}
        <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === 'calendar'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Calendar
          </button>
          <button
            type="button"
            onClick={() => setViewMode('agenda')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === 'agenda'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Agenda
          </button>
        </div>

        {/* Type Filter Pills */}
        <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'content', label: 'Content' },
              { key: 'meeting', label: 'Meetings' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                typeFilter === t.key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts, meetings, attendees..."
            aria-label="Search planner"
            className="input-field pl-9 py-2 text-xs"
          />
        </div>

        {/* Status Dropdown */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="input-field w-auto py-2 text-xs min-w-[140px]"
        >
          <option value="">All statuses</option>
          <option value="planned">Scheduled</option>
          <option value="in_progress">Drafting / In progress</option>
          <option value="completed">Published / Done</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Main Content: Calendar or Agenda */}
      {loading ? (
        <div className="h-[460px] surface-card animate-pulse" />
      ) : viewMode === 'calendar' ? (
        <div className="surface-card overflow-hidden">
          {/* Calendar Header */}
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {currentMonth.toLocaleDateString(undefined, {
                  month: 'long',
                  year: 'numeric',
                })}
              </h2>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="p-1.5 rounded-lg btn-secondary"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold btn-secondary"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="p-1.5 rounded-lg btn-secondary"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-500" />
                Content post
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                Meeting
              </span>
            </div>
          </div>

          {/* Weekday Strip */}
          <div className="overflow-x-auto">
            <div className="min-w-[720px]">
              <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="py-2.5 px-3 text-xs font-semibold text-slate-500 text-center"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/70">
                {calendarDays.map((cell) => {
                  const dayItems = itemsByDay.get(cell.key) || [];
                  const isToday = cell.key === todayKey;
                  const isPastDay = cell.key < todayKey;

                  return (
                    <div
                      key={cell.key}
                      className={`min-h-[116px] p-2 flex flex-col gap-1.5 group transition-colors ${
                        cell.inCurrentMonth
                          ? isPastDay
                            ? 'bg-slate-50/50 dark:bg-slate-900/60'
                            : 'bg-white dark:bg-slate-900'
                          : 'bg-slate-50/60 dark:bg-slate-950/50 opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold tabular-nums ${
                            isToday
                              ? 'bg-brand-500 text-slate-950 font-bold'
                              : isPastDay
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>

                        {canCreate && !isPastDay && (
                          <button
                            type="button"
                            onClick={() => openCreateModal('content', cell.date)}
                            aria-label={`Add item on ${cell.key}`}
                            title="Schedule on this day"
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/50 transition-opacity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-1 flex-1">
                        {dayItems.map((item) => {
                          const isMeeting = item.itemType === 'meeting';
                          const isDone = item.status === 'completed';
                          const isCancelled = item.status === 'cancelled';

                          return (
                            <button
                              key={item._id}
                              type="button"
                              onClick={() => setViewingItem(item)}
                              className={`w-full text-left px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors border ${
                                isCancelled
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 line-through'
                                  : isMeeting
                                  ? 'bg-sky-50/90 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200 border-sky-200/80 dark:border-sky-800/70 hover:border-sky-400'
                                  : 'bg-brand-50/90 dark:bg-brand-950/45 text-slate-900 dark:text-brand-200 border-brand-200/80 dark:border-brand-800/70 hover:border-brand-500'
                              }`}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: isMeeting
                                    ? '#0284c7'
                                    : item.channel?.color || '#FF7518',
                                }}
                              />
                              <span className="text-[10px] opacity-75 shrink-0 tabular-nums">
                                {formatTimeShort(item.scheduledAt)}
                              </span>
                              <span className="truncate flex-1">{item.title}</span>
                              {isDone && (
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ================= AGENDA LIST VIEW ================= */
        <div className="space-y-5">
          {sortedDayKeys.length === 0 ? (
            <div className="surface-card p-12 text-center space-y-2">
              <CalendarDays className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Nothing scheduled for this filter yet
              </p>
              <p className="text-xs text-slate-400">
                Plan a content post or schedule a meeting to fill your calendar.
              </p>
            </div>
          ) : (
            sortedDayKeys.map((dayKey) => {
              const dayItems = itemsByDay.get(dayKey) || [];
              return (
                <div key={dayKey} className="surface-card overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {formatDayHeading(dayKey)}
                    </h3>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {dayItems.length} {dayItems.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {dayItems.map((item) => {
                      const isMeeting = item.itemType === 'meeting';
                      const statusMeta = getStatusMeta(item.status, item.itemType);
                      const accentColor = isMeeting
                        ? '#0284c7'
                        : item.channel?.color || '#FF7518';
                      const actionUrl = isMeeting
                        ? safeHref(item.meetingLink)
                        : safeHref(item.assetLink);

                      return (
                        <div
                          key={item._id}
                          className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/35 transition-colors"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div
                              className="w-1 self-stretch rounded-full shrink-0 mt-0.5"
                              style={{ backgroundColor: accentColor }}
                            />
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                                    isMeeting
                                      ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                      : 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                                  }`}
                                >
                                  {isMeeting ? (
                                    <Video className="w-3 h-3" />
                                  ) : (
                                    <FileText className="w-3 h-3" />
                                  )}
                                  {isMeeting
                                    ? MEETING_TYPE_LABELS[item.meetingType || 'other']
                                    : CONTENT_FORMAT_LABELS[item.contentFormat || 'post']}
                                </span>

                                {!isMeeting && item.channel && (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: item.channel.color || '#FF7518' }}
                                    />
                                    {item.channel.name}
                                  </span>
                                )}

                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-medium border ${statusMeta.badge}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>

                              <h4
                                className={`text-sm font-semibold text-slate-900 dark:text-white ${
                                  item.status === 'cancelled' ? 'line-through opacity-60' : ''
                                }`}
                              >
                                {item.title}
                              </h4>

                              {item.description && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                                  {item.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums pt-0.5">
                                <span className="inline-flex items-center gap-1 font-medium">
                                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                                  {formatTimeShort(item.scheduledAt)}
                                  {item.endAt ? ` – ${formatTimeShort(item.endAt)}` : ''}
                                </span>

                                {item.assignedTo && (
                                  <span className="inline-flex items-center gap-1">
                                    <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                                    {item.assignedTo.name}
                                  </span>
                                )}

                                {!isMeeting && item.campaign && (
                                  <span className="inline-flex items-center gap-1">
                                    <Megaphone className="w-3.5 h-3.5 text-slate-400" />
                                    {item.campaign.name}
                                  </span>
                                )}

                                {isMeeting && item.location && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                    {item.location}
                                  </span>
                                )}

                                {isMeeting && item.lead && (
                                  <Link
                                    to={`/leads/${item.lead._id}`}
                                    className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                                  >
                                    Lead: {item.lead.contactName}
                                  </Link>
                                )}

                                {isMeeting && item.attendees && item.attendees.length > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    <Users className="w-3.5 h-3.5 text-slate-400" />
                                    {item.attendees.join(', ')}
                                  </span>
                                )}

                                {actionUrl && (
                                  <a
                                    href={actionUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                                  >
                                    {isMeeting ? 'Join meeting' : 'Open asset'}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {canModifyItem(item) && item.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(item, 'completed')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isMeeting ? 'Mark done' : 'Mark published'}
                              </button>
                            )}
                            {canModifyItem(item) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  aria-label={`Edit ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item)}
                                  aria-label={`Delete ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Calendar Item Detail Modal */}
      <Modal
        isOpen={!!viewingItem}
        onClose={() => setViewingItem(null)}
        title={viewingItem?.title || ''}
        subtitle={
          viewingItem
            ? `${
                viewingItem.itemType === 'meeting'
                  ? MEETING_TYPE_LABELS[viewingItem.meetingType || 'other']
                  : CONTENT_FORMAT_LABELS[viewingItem.contentFormat || 'post']
              } · ${new Date(viewingItem.scheduledAt).toLocaleString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}${viewingItem.endAt ? ` – ${formatTimeShort(viewingItem.endAt)}` : ''}`
            : ''
        }
      >
        {viewingItem && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  getStatusMeta(viewingItem.status, viewingItem.itemType).badge
                }`}
              >
                {getStatusMeta(viewingItem.status, viewingItem.itemType).label}
              </span>
              {viewingItem.itemType === 'content' && viewingItem.channel && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: viewingItem.channel.color || '#FF7518' }}
                  />
                  {viewingItem.channel.name}
                </span>
              )}
              {viewingItem.assignedTo && (
                <span className="text-xs text-slate-500">
                  Owner: <strong className="text-slate-900 dark:text-white">{viewingItem.assignedTo.name}</strong>
                </span>
              )}
            </div>

            {viewingItem.description && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">
                {viewingItem.description}
              </div>
            )}

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {viewingItem.itemType === 'content' && viewingItem.campaign && (
                <p className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-slate-400" />
                  Campaign: <strong>{viewingItem.campaign.name}</strong>
                </p>
              )}

              {viewingItem.itemType === 'meeting' && viewingItem.location && (
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  Location: <strong>{viewingItem.location}</strong>
                </p>
              )}

              {viewingItem.itemType === 'meeting' && viewingItem.attendees?.length > 0 && (
                <p className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400" />
                  Attendees: <strong>{viewingItem.attendees.join(', ')}</strong>
                </p>
              )}

              {viewingItem.itemType === 'meeting' && viewingItem.lead && (
                <p className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-slate-400" />
                  Lead:{' '}
                  <Link
                    to={`/leads/${viewingItem.lead._id}`}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    {viewingItem.lead.contactName} ({viewingItem.lead.leadNumber})
                  </Link>
                </p>
              )}

              {safeHref(
                viewingItem.itemType === 'meeting'
                  ? viewingItem.meetingLink
                  : viewingItem.assetLink
              ) && (
                <a
                  href={
                    safeHref(
                      viewingItem.itemType === 'meeting'
                        ? viewingItem.meetingLink
                        : viewingItem.assetLink
                    )!
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-secondary text-xs font-semibold mt-1"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-brand-500" />
                  {viewingItem.itemType === 'meeting' ? 'Open meeting link' : 'Open content asset'}
                </a>
              )}
            </div>

            {canModifyItem(viewingItem) && (
              <div className="flex items-center justify-between gap-2 pt-4 border-t border-slate-100 dark:border-slate-800 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleDelete(viewingItem)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(viewingItem)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary"
                  >
                    Edit
                  </button>
                  {viewingItem.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(viewingItem, 'completed')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {viewingItem.itemType === 'meeting' ? 'Mark completed' : 'Mark published'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Content or Meeting Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `Edit ${itemType === 'meeting' ? 'meeting' : 'content post'}`
            : itemType === 'meeting'
            ? 'Schedule a meeting'
            : 'Plan a content post'
        }
        subtitle={
          itemType === 'meeting'
            ? 'Book a client demo, sales call, or internal team sync.'
            : 'Choose a channel, format, caption, and go-live time.'
        }
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {/* Switch between Content Post & Meeting */}
          {!editingItem && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setItemType('content')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  itemType === 'content'
                    ? 'bg-brand-500 text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Content post
              </button>
              <button
                type="button"
                onClick={() => setItemType('meeting')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  itemType === 'meeting'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                Meeting
              </button>
            </div>
          )}

          <div>
            <label className="field-label">
              {itemType === 'meeting' ? 'Meeting title *' : 'Content title *'}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-field"
              placeholder={
                itemType === 'meeting'
                  ? 'e.g. Fleet GPS Live Demo with TransGhana Logistics'
                  : 'e.g. Instagram Reel: Instant Smartphone Engine Cut-Off'
              }
            />
          </div>

          <div className={`grid grid-cols-1 ${itemType === 'meeting' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3.5`}>
            <div>
              <label className="field-label">Date *</label>
              <input
                type="date"
                required
                min={
                  !editingItem ||
                  toLocalDateInput(new Date(editingItem.scheduledAt)) >= todayKey
                    ? todayKey
                    : undefined
                }
                value={dateVal}
                onChange={(e) => setDateVal(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">
                {itemType === 'meeting' ? 'Start time *' : 'Publish time *'}
              </label>
              <input
                type="time"
                required
                value={startTimeVal}
                onChange={(e) => setStartTimeVal(e.target.value)}
                className="input-field"
              />
            </div>

            {itemType === 'meeting' && (
              <div>
                <label className="field-label">End time</label>
                <input
                  type="time"
                  value={endTimeVal}
                  onChange={(e) => setEndTimeVal(e.target.value)}
                  className="input-field"
                />
              </div>
            )}
          </div>

          {itemType === 'content' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="field-label">Channel</label>
                  <select
                    value={channelId}
                    onChange={(e) => {
                      const nextChannel = e.target.value;
                      setChannelId(nextChannel);
                      if (campaignId) {
                        const matched = campaigns.find((c) => c._id === campaignId);
                        if (matched && matched.channel?._id !== nextChannel) {
                          setCampaignId('');
                        }
                      }
                    }}
                    className="input-field"
                  >
                    <option value="">Select channel...</option>
                    {channels
                      .filter((ch) => ch.status === 'active' || ch._id === channelId)
                      .map((ch) => (
                        <option key={ch._id} value={ch._id}>
                          {ch.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Content format</label>
                  <select
                    value={contentFormat}
                    onChange={(e) => setContentFormat(e.target.value as ContentFormat)}
                    className="input-field"
                  >
                    {Object.entries(CONTENT_FORMAT_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="field-label">Campaign (optional)</label>
                  <select
                    value={campaignId}
                    onChange={(e) => setCampaignId(e.target.value)}
                    className="input-field"
                  >
                    <option value="">None / Organic</option>
                    {campaigns
                      .filter((c) => !channelId || c.channel?._id === channelId || c._id === campaignId)
                      .map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Design / asset link</label>
                  <input
                    type="text"
                    value={assetLink}
                    onChange={(e) => setAssetLink(e.target.value)}
                    className="input-field"
                    placeholder="Canva, Drive, or post URL"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="field-label">Meeting type</label>
                  <select
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                    className="input-field"
                  >
                    {Object.entries(MEETING_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Related lead (optional)</label>
                  <select
                    value={leadId}
                    onChange={(e) => setLeadId(e.target.value)}
                    className="input-field"
                  >
                    <option value="">None / Internal meeting</option>
                    {leads.map((l) => (
                      <option key={l._id} value={l._id}>
                        {l.leadNumber} — {l.contactName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="field-label">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="input-field"
                    placeholder="e.g. Accra Office or Online"
                  />
                </div>

                <div>
                  <label className="field-label">Meeting link</label>
                  <input
                    type="text"
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                    className="input-field"
                    placeholder="Google Meet, Zoom, or Teams URL"
                  />
                </div>
              </div>

              <div>
                <label className="field-label">Attendees (comma-separated)</label>
                <input
                  type="text"
                  value={attendeesInput}
                  onChange={(e) => setAttendeesInput(e.target.value)}
                  className="input-field"
                  placeholder="e.g. Kwame Mensah, Ama Osei, Fleet Manager"
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Owner / host</label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="input-field"
              >
                <option value="">Unassigned</option>
                {officers.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PlannerStatus)}
                className="input-field"
              >
                <option value="planned">Scheduled</option>
                <option value="in_progress">
                  {itemType === 'content' ? 'Drafting' : 'In progress'}
                </option>
                <option value="completed">
                  {itemType === 'content' ? 'Published' : 'Completed'}
                </option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">
              {itemType === 'meeting' ? 'Agenda / notes' : 'Caption / content brief'}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field"
              placeholder={
                itemType === 'meeting'
                  ? 'Key talking points, pricing options, or demo checklist...'
                  : 'Draft caption, hashtags, call-to-action, or shoot notes...'
              }
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {saving
                ? 'Saving...'
                : editingItem
                ? 'Save changes'
                : itemType === 'meeting'
                ? 'Schedule meeting'
                : 'Save content plan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
