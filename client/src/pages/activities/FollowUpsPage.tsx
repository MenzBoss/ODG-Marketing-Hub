import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Plus,
  Phone,
  XCircle,
  Calendar,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { FollowUpItem, FollowUpType, Lead, LeadPriority } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { formatDate, PRIORITY_BADGES } from '../../utils/formatters';

type FollowUpBucket = 'all' | 'overdue' | 'today' | 'upcoming' | 'completed';

const VALID_BUCKETS: FollowUpBucket[] = ['all', 'overdue', 'today', 'upcoming', 'completed'];

const TYPE_LABELS: Record<string, string> = {
  call: 'Phone call',
  whatsapp: 'WhatsApp',
  email: 'Email',
  meeting: 'Meeting',
  demo: 'Demo',
  site_visit: 'Site visit',
  other: 'Other',
};

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const FollowUpsPage: React.FC = () => {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canEdit = hasRole('admin', 'manager', 'officer');

  const initialParam = searchParams.get('bucket') as FollowUpBucket | null;
  const [bucket, setBucket] = useState<FollowUpBucket>(
    initialParam && VALID_BUCKETS.includes(initialParam) ? initialParam : 'all'
  );
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [counts, setCounts] = useState({ overdue: 0, today: 0, upcoming: 0, completed: 0 });
  const [loading, setLoading] = useState(true);

  // Schedule Follow-Up Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadId, setLeadId] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<FollowUpType>('call');
  const [priority, setPriority] = useState<LeadPriority>('High');
  const [dueDate, setDueDate] = useState(getLocalTodayIso);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const param = searchParams.get('bucket') as FollowUpBucket | null;
    const nextBucket: FollowUpBucket =
      param && VALID_BUCKETS.includes(param) ? param : 'all';
    setBucket(nextBucket);
  }, [searchParams]);

  const selectBucket = (next: FollowUpBucket) => {
    setBucket(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'all') {
      nextParams.delete('bucket');
    } else {
      nextParams.set('bucket', next);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const fetchFollowUps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/follow-ups', {
        params: bucket === 'all' ? { status: 'pending' } : { bucket },
      });
      setFollowUps(res.data.data.followUps || []);
      setCounts(res.data.data.counts || { overdue: 0, today: 0, upcoming: 0, completed: 0 });
    } catch (err) {
      showToast('Failed to load follow-ups', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [bucket, showToast]);

  useEffect(() => {
    fetchFollowUps();
  }, [fetchFollowUps]);

  const openScheduleModal = async () => {
    setTitle('');
    setNotes('');
    setType('call');
    setPriority('High');
    setDueDate(getLocalTodayIso());
    setLeadId('');
    setModalOpen(true);
    try {
      const res = await apiClient.get('/leads', {
        params: {
          limit: 100,
          assignedTo: hasRole('officer') && !hasRole('admin', 'manager') ? user?._id : undefined,
        },
      });
      const loadedLeads: Lead[] = res.data.data || [];
      setLeads(loadedLeads);
      if (loadedLeads[0]) setLeadId(loadedLeads[0]._id);
    } catch {}
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/follow-ups', {
        lead: leadId,
        title,
        type,
        priority,
        dueDate,
        notes,
      });
      showToast('Reminder scheduled', 'success');
      setModalOpen(false);
      fetchFollowUps();
    } catch (err) {
      showToast('Failed to schedule follow-up', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (item: FollowUpItem) => {
    try {
      await apiClient.patch(`/follow-ups/${item._id}/status`, {
        status: 'completed',
        outcomeNote: 'Completed from Follow-up Queue',
      });
      showToast('Done', 'success', `${item.title} marked complete.`);
      fetchFollowUps();
    } catch (err) {
      showToast('Failed to update task', 'error', getErrorMessage(err));
    }
  };

  const handleCancel = async (item: FollowUpItem) => {
    if (!window.confirm(`Cancel reminder "${item.title}"?`)) return;
    try {
      await apiClient.patch(`/follow-ups/${item._id}/status`, {
        status: 'cancelled',
        outcomeNote: 'Cancelled from Follow-up Queue',
      });
      showToast('Reminder cancelled', 'info', item.title);
      fetchFollowUps();
    } catch (err) {
      showToast('Failed to cancel task', 'error', getErrorMessage(err));
    }
  };

  const pendingTotal = counts.overdue + counts.today + counts.upcoming;

  const tabs: {
    key: FollowUpBucket;
    label: string;
    count: number;
    badgeTone?: string;
  }[] = [
    { key: 'all', label: 'All pending', count: pendingTotal },
    {
      key: 'overdue',
      label: 'Overdue',
      count: counts.overdue,
      badgeTone:
        counts.overdue > 0
          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
          : undefined,
    },
    {
      key: 'today',
      label: 'Due today',
      count: counts.today,
      badgeTone:
        counts.today > 0
          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
          : undefined,
    },
    { key: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    {
      key: 'completed',
      label: 'Completed',
      count: counts.completed,
      badgeTone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Follow-ups
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Keep track of calls, messages, and reminders across your leads.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openScheduleModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            New reminder
          </button>
        )}
      </div>

      {/* Calm Segmented Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 kanban-scroller">
        {tabs.map((tab) => {
          const active = bucket === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => selectBucket(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium shrink-0 transition-colors border ${
                active
                  ? 'bg-slate-900 dark:bg-brand-500 text-white dark:text-slate-950 border-slate-900 dark:border-brand-600 font-semibold shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                  active
                    ? 'bg-white/20 dark:bg-slate-950/20 text-white dark:text-slate-950'
                    : tab.badgeTone ||
                      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Follow-Ups List */}
      <div className="surface-card divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading reminders...</div>
        ) : followUps.length === 0 ? (
          <div className="p-12 text-center space-y-1">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Nothing in this list right now
            </p>
            <p className="text-xs text-slate-400">
              {bucket === 'overdue'
                ? 'Great work — no overdue follow-ups.'
                : 'Schedule a reminder when a lead needs a call or message.'}
            </p>
          </div>
        ) : (
          followUps.map((item) => {
            const isOverdue =
              item.status === 'pending' &&
              new Date(item.dueDate).getTime() <
                new Date(new Date().setHours(0, 0, 0, 0)).getTime();

            return (
              <div
                key={item._id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {TYPE_LABELS[item.type] || item.type}
                    </span>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                        PRIORITY_BADGES[item.priority]
                      }`}
                    >
                      {item.priority}
                    </span>
                    {isOverdue && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                        Overdue
                      </span>
                    )}
                  </div>

                  {item.lead && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-3 flex-wrap">
                      <Link
                        to={`/leads/${item.lead._id}`}
                        className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        {item.lead.contactName}
                        <span className="text-slate-400 font-normal ml-1">
                          ({item.lead.leadNumber})
                        </span>
                      </Link>
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Phone className="w-3 h-3" />
                        {item.lead.phone}
                      </span>
                      <span className="text-slate-400">· {item.lead.stage}</span>
                    </div>
                  )}

                  {item.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.notes}
                    </p>
                  )}

                  <p className="text-xs text-slate-400 flex items-center gap-2 flex-wrap tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Due {formatDate(item.dueDate)}
                    </span>
                    <span>·</span>
                    <span>Assigned to {item.assignedTo?.name || 'Officer'}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.status === 'pending' &&
                  (hasRole('admin', 'manager') ||
                    (hasRole('officer') && item.assignedTo?._id === user?._id)) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleComplete(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Mark done
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(item)}
                        title="Cancel reminder"
                        aria-label={`Cancel ${item.title}`}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </>
                  ) : item.status === 'pending' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <Clock className="w-4 h-4" />
                      Pending
                    </span>
                  ) : item.status === 'cancelled' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <XCircle className="w-4 h-4" />
                      Cancelled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      Completed
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Schedule Follow-up Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule a reminder"
        subtitle="Set a follow-up task linked to a lead."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="field-label">Lead *</label>
            {leads.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>You need at least one lead before scheduling a follow-up.</span>
                <Link
                  to="/leads"
                  onClick={() => setModalOpen(false)}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline shrink-0"
                >
                  Add a lead →
                </Link>
              </div>
            ) : (
              <select
                required
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="input-field"
              >
                <option value="">Select a lead...</option>
                {leads.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.leadNumber} — {l.contactName} ({l.serviceInterest})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="field-label">What needs to be done? *</label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-field"
              placeholder="e.g. Call client to confirm installation date"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="field-label">Due date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Method</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as FollowUpType)}
                className="input-field"
              >
                <option value="call">Phone call</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="meeting">Meeting</option>
                <option value="demo">Demo</option>
                <option value="site_visit">Site visit</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="field-label">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as LeadPriority)}
                className="input-field"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
              placeholder="Optional context or reminders..."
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
              {saving ? 'Saving...' : 'Save reminder'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
