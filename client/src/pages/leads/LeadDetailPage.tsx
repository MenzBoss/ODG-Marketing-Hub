import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  MessageSquare,
  MessageSquareText,
  History,
  Tag,
  Edit3,
  Trash2,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { ActivityItem, ActivityType, FollowUpItem, Lead } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { SendSmsModal } from '../../components/sms/SendSmsModal';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  PRIORITY_BADGES,
  STAGE_COLORS,
} from '../../utils/formatters';

const ACTIVITY_TYPES: Array<{ value: ActivityType; label: string }> = [
  { value: 'call', label: 'Phone call' },
  { value: 'sms', label: 'SMS message' },
  { value: 'whatsapp', label: 'WhatsApp message' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Client meeting' },
  { value: 'demo', label: 'Product / GPS demo' },
  { value: 'site_visit', label: 'Site / fleet visit' },
  { value: 'quotation_sent', label: 'Quotation sent' },
  { value: 'note', label: 'Internal note' },
];

const ACTIVITY_LABELS: Record<string, string> = Object.fromEntries(
  ACTIVITY_TYPES.map((t) => [t.value, t.label])
);

export const LeadDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const currencySymbol = settings?.currencySymbol || '₵';

  const stageConfigs = settings?.pipelineStages || [];
  const stages = stageConfigs.map((s) => s.name);
  const stageColorMap = new Map(stageConfigs.map((s) => [s.name, s.color]));
  const lossReasons = settings?.lossReasons?.length
    ? settings.lossReasons
    : ['Price', 'Competitor', 'No Response', 'Not Ready', 'Other'];

  const [lead, setLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'activities' | 'history' | 'followups'>('activities');

  const canEdit =
    hasRole('admin', 'manager') ||
    (hasRole('officer') && (!lead?.assignedTo || lead.assignedTo._id === user?._id));

  // Log Activity Modal
  const [actModalOpen, setActModalOpen] = useState(false);
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [actType, setActType] = useState<ActivityType>('call');
  const [actSubject, setActSubject] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actOutcome, setActOutcome] = useState('');
  const [scheduleNext, setScheduleNext] = useState(false);
  const [nextDueDate, setNextDueDate] = useState('');
  const [nextTitle, setNextTitle] = useState('');
  const [savingAct, setSavingAct] = useState(false);

  // Stage Transition Modal
  const [stageModalTarget, setStageModalTarget] = useState<string | null>(null);
  const [lossReason, setLossReason] = useState('Price');
  const [stageNote, setStageNote] = useState('');
  const [actualValue, setActualValue] = useState('');
  const [savingStage, setSavingStage] = useState(false);

  const fetchLeadDetails = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    setLead(null);
    try {
      const res = await apiClient.get(`/leads/${id}`);
      setLead(res.data.data.lead);
      setActivities(res.data.data.activities || []);
      setFollowUps(res.data.data.followUps || []);
    } catch (err) {
      const msg = getErrorMessage(err);
      setLoadError(msg);
      showToast('Failed to load lead details', 'error', msg);
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    fetchLeadDetails();
  }, [fetchLeadDetails]);

  const handleStageClick = async (nextStage: string) => {
    if (!lead || !canEdit || lead.stage === nextStage) return;

    if (nextStage === 'Lost' || nextStage === 'Won (Converted)') {
      setStageModalTarget(nextStage);
      setLossReason(lossReasons[0] || 'Price');
      setStageNote('');
      setActualValue(String(lead.actualValue || lead.estimatedValue || 0));
      return;
    }

    try {
      await apiClient.patch(`/leads/${lead._id}/stage`, { toStage: nextStage });
      showToast('Stage updated', 'success', `Moved to ${nextStage}`);
      fetchLeadDetails();
    } catch (err) {
      showToast('Failed to update stage', 'error', getErrorMessage(err));
    }
  };

  const handleConfirmStageModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !stageModalTarget) return;
    setSavingStage(true);
    try {
      await apiClient.patch(`/leads/${lead._id}/stage`, {
        toStage: stageModalTarget,
        lossReason: stageModalTarget === 'Lost' ? lossReason : undefined,
        lossNote: stageModalTarget === 'Lost' ? stageNote : undefined,
        actualValue:
          stageModalTarget === 'Won (Converted)' ? Number(actualValue) || 0 : undefined,
        note: stageNote || undefined,
      });
      showToast('Stage updated', 'success', `Moved to ${stageModalTarget}`);
      setStageModalTarget(null);
      fetchLeadDetails();
    } catch (err) {
      showToast('Stage update failed', 'error', getErrorMessage(err));
    } finally {
      setSavingStage(false);
    }
  };

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setSavingAct(true);
    try {
      await apiClient.post(`/leads/${lead._id}/activities`, {
        type: actType,
        subject: actSubject,
        description: actDesc,
        outcome: actOutcome,
        ...(scheduleNext && nextDueDate && nextTitle
          ? {
              scheduleFollowUp: {
                dueDate: nextDueDate,
                type:
                  actType === 'note' || actType === 'quotation_sent' || actType === 'sms'
                    ? 'call'
                    : actType,
                priority: lead.priority,
                title: nextTitle,
              },
            }
          : {}),
      });
      showToast('Activity logged', 'success');
      setActModalOpen(false);
      setActType('call');
      setActSubject('');
      setActDesc('');
      setActOutcome('');
      setScheduleNext(false);
      setNextDueDate('');
      setNextTitle('');
      fetchLeadDetails();
    } catch (err) {
      showToast('Failed to log activity', 'error', getErrorMessage(err));
    } finally {
      setSavingAct(false);
    }
  };

  const handleCompleteFollowUp = async (followUpId: string) => {
    try {
      await apiClient.patch(`/follow-ups/${followUpId}/status`, {
        status: 'completed',
        outcomeNote: 'Marked completed from lead detail timeline',
      });
      showToast('Reminder completed', 'success');
      fetchLeadDetails();
    } catch (err) {
      showToast('Action failed', 'error', getErrorMessage(err));
    }
  };

  const handleDeleteLead = async () => {
    if (!lead) return;
    if (!window.confirm(`Move "${lead.contactName}" (${lead.leadNumber}) to Trash?`)) return;
    try {
      await apiClient.delete(`/leads/${lead._id}`);
      showToast('Moved to trash', 'info', `${lead.contactName} can be restored by an admin.`);
      navigate('/leads');
    } catch (err) {
      showToast('Delete failed', 'error', getErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 surface-card animate-pulse" />
        <div className="h-80 surface-card animate-pulse" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="p-10 max-w-lg mx-auto my-12 surface-card text-center space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lead not found</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {loadError || 'This lead could not be loaded or may have been moved to Trash.'}
        </p>
        <Link
          to="/leads"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to leads
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link
          to="/leads"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          All leads
        </Link>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          {canEdit && (
            <Link
              to={`/leads?edit=${lead._id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit lead
            </Link>
          )}
          {hasRole('admin', 'manager') && (
            <button
              type="button"
              onClick={handleDeleteLead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary text-rose-600 dark:text-rose-400 hover:border-rose-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Move to trash
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setSmsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition-colors"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Send SMS
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setActModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              <Plus className="w-4 h-4" />
              Log activity
            </button>
          )}
        </div>
      </div>

      {/* Lead Profile Header Card */}
      <div className="surface-card p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {lead.leadNumber}
              </span>
              <span
                className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${
                  PRIORITY_BADGES[lead.priority]
                }`}
              >
                {lead.priority} priority
              </span>
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300">
                {lead.serviceInterest}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {lead.contactName}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600 dark:text-slate-300">
              {lead.company && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400" />
                  {lead.company}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Phone className="w-4 h-4 text-brand-500" />
                {lead.phone}
              </span>
              {lead.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-slate-400" />
                  {lead.email}
                </span>
              )}
              {lead.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  {lead.location}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 shrink-0">
            <div className="px-4 py-3">
              <p className="text-xs text-slate-400">Channel</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {lead.channel?.name || 'Direct'}
              </p>
              {lead.campaign && (
                <p className="text-xs text-brand-600 dark:text-brand-400 truncate max-w-[140px]">
                  {lead.campaign.name}
                </p>
              )}
            </div>

            <div className="px-4 py-3 tabular-nums">
              <p className="text-xs text-slate-400">Deal value</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatCurrency(lead.estimatedValue, currencySymbol)}
              </p>
              {lead.stage === 'Won (Converted)' && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Won {formatCurrency(lead.actualValue, currencySymbol)}
                </p>
              )}
            </div>

            <div className="px-4 py-3">
              <p className="text-xs text-slate-400">Owner</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {lead.assignedTo?.name || 'Unassigned'}
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                Added {formatDate(lead.createdAt)}
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Stage Stepper */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800/80">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
            Stage {canEdit ? '— click any stage to move this lead' : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            {stages.map((st) => {
              const isCurrent = lead.stage === st;
              const style = STAGE_COLORS[st] || STAGE_COLORS['New Enquiry'];
              return (
                <button
                  key={st}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => handleStageClick(st)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-2 ${
                    isCurrent
                      ? `${style.bg} ${style.text} ring-2 ring-brand-500/35 shadow-sm`
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-brand-400'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: stageColorMap.get(st) || style.dot }}
                  />
                  <span>{st}</span>
                </button>
              );
            })}
          </div>

          {lead.stage === 'Lost' && lead.lossReason && (
            <div className="mt-3 p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              <strong>Lost reason:</strong> {lead.lossReason}{' '}
              {lead.lossNote && `— ${lead.lossNote}`}
            </div>
          )}
        </div>

        {/* Notes & Tags */}
        {(lead.notes || (lead.tags && lead.tags.length > 0)) && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            {lead.notes && (
              <p className="text-slate-600 dark:text-slate-300">
                <strong className="font-semibold text-slate-900 dark:text-white">Notes:</strong>{' '}
                {lead.notes}
              </p>
            )}
            {lead.tags && lead.tags.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                {lead.tags.map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Timeline Tabs */}
      <div className="surface-card overflow-hidden">
        <div className="flex border-b border-slate-100 dark:border-slate-800/80 px-6 pt-3 gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('activities')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === 'activities'
                ? 'border-brand-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            Activities ({activities.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === 'history'
                ? 'border-brand-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            Stage history ({lead.stageHistory?.length || 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('followups')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === 'followups'
                ? 'border-brand-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            Reminders ({followUps.length})
          </button>
        </div>

        <div className="p-6">
          {activeTab === 'activities' && (
            <div className="space-y-3">
              {activities.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No activities logged yet. Record your first call, message, or note above.
                </p>
              ) : (
                activities.map((act) => (
                  <div
                    key={act._id}
                    className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            act.type === 'sms'
                              ? 'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/80'
                              : 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                          }`}
                        >
                          {act.type === 'sms' && <MessageSquareText className="w-3 h-3" />}
                          {ACTIVITY_LABELS[act.type] || act.type.replace('_', ' ')}
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {act.subject}
                        </h4>
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {formatDateTime(act.performedAt)}
                      </span>
                    </div>
                    {act.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {act.description}
                      </p>
                    )}
                    {act.outcome && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Outcome: {act.outcome}
                      </p>
                    )}
                    <p className="text-xs text-slate-400">
                      Logged by {act.performedBy?.name || 'Team member'}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              {(lead.stageHistory || [])
                .slice()
                .reverse()
                .map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <span className="text-slate-500">
                          {entry.fromStage || 'Created'}
                        </span>
                        <span className="text-brand-500">→</span>
                        <span className="text-slate-900 dark:text-white">{entry.toStage}</span>
                      </div>
                      {entry.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          {entry.note}
                        </p>
                      )}
                      <p className="text-xs text-slate-400 mt-1 tabular-nums">
                        {entry.changedByName} · {formatDateTime(entry.changedAt)}
                      </p>
                    </div>
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      {entry.durationInPreviousStageDays} days in previous stage
                    </div>
                  </div>
                ))}
            </div>
          )}

          {activeTab === 'followups' && (
            <div className="space-y-3">
              {followUps.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No reminders scheduled for this lead.
                </p>
              ) : (
                followUps.map((f) => (
                  <div
                    key={f._id}
                    className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-medium px-2.5 py-0.5 rounded-full capitalize ${
                            f.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {f.status}
                        </span>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {f.title}
                        </p>
                      </div>
                      {f.notes && <p className="text-xs text-slate-500 mt-1">{f.notes}</p>}
                      <p className="text-xs text-slate-400 mt-1 tabular-nums">
                        Due {formatDate(f.dueDate)} · {f.assignedTo?.name || 'Officer'}
                      </p>
                    </div>

                    {f.status === 'pending' &&
                      (hasRole('admin', 'manager') ||
                        (hasRole('officer') && f.assignedTo?._id === user?._id)) && (
                      <button
                        type="button"
                        onClick={() => handleCompleteFollowUp(f._id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark done
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Log Activity Modal */}
      <Modal
        isOpen={actModalOpen}
        onClose={() => setActModalOpen(false)}
        title={`Log activity for ${lead.contactName}`}
        subtitle="Record a call, WhatsApp chat, demo, quotation, or note."
      >
        <form onSubmit={handleLogActivity} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Activity type *</label>
              <select
                value={actType}
                onChange={(e) => setActType(e.target.value as ActivityType)}
                className="input-field"
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Summary *</label>
              <input
                type="text"
                required
                autoFocus
                value={actSubject}
                onChange={(e) => setActSubject(e.target.value)}
                className="input-field"
                placeholder="e.g. Sent 10-vehicle GPS quote"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Notes</label>
            <textarea
              rows={2}
              value={actDesc}
              onChange={(e) => setActDesc(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="field-label">Outcome / next step</label>
            <input
              type="text"
              value={actOutcome}
              onChange={(e) => setActOutcome(e.target.value)}
              className="input-field"
              placeholder="e.g. Client reviewing quote with finance team"
            />
          </div>

          <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleNext}
                onChange={(e) => setScheduleNext(e.target.checked)}
              />
              <span>Also schedule a follow-up reminder</span>
            </label>

            {scheduleNext && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="field-label">Due date *</label>
                  <input
                    type="date"
                    required={scheduleNext}
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="input-field py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="field-label">Reminder title *</label>
                  <input
                    type="text"
                    required={scheduleNext}
                    value={nextTitle}
                    onChange={(e) => setNextTitle(e.target.value)}
                    className="input-field py-1.5 text-xs"
                    placeholder="e.g. Call to confirm PO approval"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAct}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {savingAct ? 'Saving...' : 'Save activity'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stage Transition Modal */}
      <Modal
        isOpen={!!stageModalTarget}
        onClose={() => setStageModalTarget(null)}
        title={`Move to ${stageModalTarget || ''}`}
      >
        <form onSubmit={handleConfirmStageModal} className="space-y-4">
          {stageModalTarget === 'Lost' && (
            <div>
              <label className="field-label">Loss reason *</label>
              <select
                required
                value={lossReason}
                onChange={(e) => setLossReason(e.target.value)}
                className="input-field"
              >
                {lossReasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}

          {stageModalTarget === 'Won (Converted)' && (
            <div>
              <label className="field-label">Final deal value ({currencySymbol}) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={actualValue}
                onChange={(e) => setActualValue(e.target.value)}
                className="input-field"
              />
            </div>
          )}

          <div>
            <label className="field-label">Note (optional)</label>
            <textarea
              rows={2}
              value={stageNote}
              onChange={(e) => setStageNote(e.target.value)}
              className="input-field"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStageModalTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingStage}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {savingStage ? 'Updating...' : 'Confirm'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Send 1-to-1 SMS Modal (Hubtel) */}
      <SendSmsModal
        isOpen={smsModalOpen}
        onClose={() => setSmsModalOpen(false)}
        lead={lead}
        onSent={fetchLeadDetails}
      />
    </div>
  );
};
