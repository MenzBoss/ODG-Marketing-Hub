import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Award, Compass, UserCheck } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { Channel, KpiTargetItem, User } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { formatCurrency } from '../../utils/formatters';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const TargetsPage: React.FC = () => {
  const { settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const canManage = hasRole('admin', 'manager');
  const currencySymbol = settings?.currencySymbol || '₵';

  const now = new Date();
  const [targets, setTargets] = useState<KpiTargetItem[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodTypeFilter, setPeriodTypeFilter] = useState<string>('');
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<number>(now.getFullYear());

  // Upsert Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [periodType, setPeriodType] = useState<'monthly' | 'quarterly'>('monthly');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [editingTarget, setEditingTarget] = useState<KpiTargetItem | null>(null);
  const [quarter, setQuarter] = useState<number>(Math.floor(now.getMonth() / 3) + 1);
  const [scope, setScope] = useState<'overall' | 'channel' | 'officer'>('overall');
  const [channelId, setChannelId] = useState('');
  const [officerId, setOfficerId] = useState('');
  const [totalLeadsTarget, setTotalLeadsTarget] = useState('50');
  const [qualifiedLeadsTarget, setQualifiedLeadsTarget] = useState('30');
  const [wonLeadsTarget, setWonLeadsTarget] = useState('15');
  const [revenueTarget, setRevenueTarget] = useState('25000');
  const [conversionRateTarget, setConversionRateTarget] = useState('25');
  const [cplTarget, setCplTarget] = useState('45');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    Promise.all([
      apiClient.get('/channels', { params: { activeOnly: 'true' } }),
      apiClient.get('/users', { params: { limit: 100 } }),
    ])
      .then(([chRes, usrRes]) => {
        setChannels(chRes.data.data || []);
        setOfficers(
          (usrRes.data.data || []).filter(
            (u: User) => u.isActive && ['admin', 'manager', 'officer'].includes(u.role)
          )
        );
      })
      .catch(() => {});
  }, []);

  const fetchTargets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/targets', {
        params: {
          periodType: periodTypeFilter || undefined,
          scope: scopeFilter || undefined,
          year: yearFilter || undefined,
        },
      });
      setTargets(res.data.data || []);
    } catch (err) {
      showToast('Failed to load targets', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [periodTypeFilter, scopeFilter, yearFilter, showToast]);

  useEffect(() => {
    fetchTargets();
  }, [fetchTargets]);

  const openModal = (existing?: KpiTargetItem) => {
    setEditingTarget(existing || null);
    if (existing) {
      setPeriodType(existing.periodType);
      setYear(existing.year);
      setMonth(existing.month || now.getMonth() + 1);
      setQuarter(existing.quarter || 1);
      setScope(existing.scope);
      setChannelId(existing.channel?._id || channels[0]?._id || '');
      setOfficerId(existing.officer?._id || officers[0]?._id || '');
      setTotalLeadsTarget(String(existing.totalLeadsTarget));
      setQualifiedLeadsTarget(String(existing.qualifiedLeadsTarget));
      setWonLeadsTarget(String(existing.wonLeadsTarget));
      setRevenueTarget(String(existing.revenueTarget));
      setConversionRateTarget(String(existing.conversionRateTarget));
      setCplTarget(String(existing.cplTarget));
      setNotes(existing.notes || '');
    } else {
      setPeriodType('monthly');
      setYear(now.getFullYear());
      setMonth(now.getMonth() + 1);
      setQuarter(Math.floor(now.getMonth() / 3) + 1);
      setScope('overall');
      setChannelId(channels[0]?._id || '');
      setOfficerId(officers[0]?._id || '');
      setTotalLeadsTarget('50');
      setQualifiedLeadsTarget('30');
      setWonLeadsTarget('15');
      setRevenueTarget('25000');
      setConversionRateTarget('25');
      setCplTarget('45');
      setNotes('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/targets', {
        periodType,
        year,
        month: periodType === 'monthly' ? month : null,
        quarter: periodType === 'quarterly' ? quarter : null,
        scope,
        channel: scope === 'channel' ? channelId : null,
        officer: scope === 'officer' ? officerId : null,
        totalLeadsTarget: Number(totalLeadsTarget) || 0,
        qualifiedLeadsTarget: Number(qualifiedLeadsTarget) || 0,
        wonLeadsTarget: Number(wonLeadsTarget) || 0,
        revenueTarget: Number(revenueTarget) || 0,
        conversionRateTarget: Number(conversionRateTarget) || 0,
        cplTarget: Number(cplTarget) || 0,
        notes,
      });
      showToast('Target saved', 'success');
      setModalOpen(false);
      fetchTargets();
    } catch (err) {
      showToast('Failed to save target', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this target permanently?')) return;
    try {
      await apiClient.delete(`/targets/${id}`);
      showToast('Target removed', 'info');
      fetchTargets();
    } catch (err) {
      showToast('Failed to delete target', 'error', getErrorMessage(err));
    }
  };

  const getProgressColor = (pct: number) => {
    if (pct >= 80) return 'bg-emerald-500';
    if (pct >= 50) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Targets
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Set monthly or quarterly goals and track progress in real time.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Set target
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label className="field-label">Scope</label>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="input-field py-2 text-xs"
          >
            <option value="">All scopes</option>
            <option value="overall">Company overall</option>
            <option value="channel">By channel</option>
            <option value="officer">By team member</option>
          </select>
        </div>

        <div>
          <label className="field-label">Period</label>
          <select
            value={periodTypeFilter}
            onChange={(e) => setPeriodTypeFilter(e.target.value)}
            className="input-field py-2 text-xs"
          >
            <option value="">Monthly & quarterly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
          </select>
        </div>

        <div>
          <label className="field-label">Year</label>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(Number(e.target.value))}
            className="input-field py-2 text-xs"
          >
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Targets Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 surface-card animate-pulse" />
          ))}
        </div>
      ) : targets.length === 0 ? (
        <div className="p-12 text-center surface-card text-sm text-slate-500">
          No targets set for this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {targets.map((t) => {
            const periodLabel =
              t.periodType === 'monthly'
                ? `${MONTHS[(t.month || 1) - 1]} ${t.year}`
                : `Q${t.quarter} ${t.year}`;

            const scopeTitle =
              t.scope === 'overall'
                ? 'Company overall'
                : t.scope === 'channel'
                ? t.channel?.name || 'Channel'
                : t.officer?.name || 'Team member';

            const metrics = [
              {
                label: 'Total leads',
                actual: t.actuals.totalLeads,
                target: t.totalLeadsTarget,
                pct: t.attainment.totalLeadsPct,
                format: (v: number) => String(v),
              },
              {
                label: 'Qualified leads',
                actual: t.actuals.qualifiedLeads,
                target: t.qualifiedLeadsTarget,
                pct: t.attainment.qualifiedLeadsPct,
                format: (v: number) => String(v),
              },
              {
                label: 'Won customers',
                actual: t.actuals.wonLeads,
                target: t.wonLeadsTarget,
                pct: t.attainment.wonLeadsPct,
                format: (v: number) => String(v),
              },
              {
                label: 'Revenue won',
                actual: t.actuals.revenue,
                target: t.revenueTarget,
                pct: t.attainment.revenuePct,
                format: (v: number) => formatCurrency(v, currencySymbol),
              },
            ];

            const cardTint =
              t.scope === 'overall'
                ? 'card-tint-brand'
                : t.scope === 'channel'
                ? 'card-tint-sky'
                : 'card-tint-violet';

            return (
              <div key={t._id} className={`${cardTint} p-6 space-y-5`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                      {t.scope === 'overall' ? (
                        <Award className="w-5 h-5" />
                      ) : t.scope === 'channel' ? (
                        <Compass className="w-5 h-5" />
                      ) : (
                        <UserCheck className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300">
                          {periodLabel}
                        </span>
                        <span className="text-xs text-slate-400 capitalize">{t.scope}</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                        {scopeTitle}
                      </h3>
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openModal(t)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold btn-secondary"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t._id)}
                        aria-label="Delete target"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Progress Bars */}
                <div className="space-y-3.5">
                  {metrics.map((m) => (
                    <div key={m.label}>
                      <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {m.label}
                        </span>
                        <span className="text-slate-500">
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            {m.format(m.actual)}
                          </strong>{' '}
                          / {m.format(m.target)} ({m.pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${getProgressColor(
                            m.pct
                          )}`}
                          style={{ width: `${Math.min(100, m.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Secondary Rate & CPL Benchmarks */}
                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between flex-wrap gap-2 text-xs text-slate-500 tabular-nums">
                  <span>
                    Conv. rate:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {t.actuals.conversionRate}%
                    </strong>{' '}
                    (goal {t.conversionRateTarget}%)
                  </span>
                  {t.cplTarget > 0 && (
                    <span>
                      CPL:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatCurrency(t.actuals.cpl, currencySymbol)}
                      </strong>{' '}
                      (max {formatCurrency(t.cplTarget, currencySymbol)})
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upsert Target Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTarget ? 'Edit target' : 'Set a new target'}
        subtitle={
          editingTarget
            ? 'Update goal numbers for this period.'
            : 'Choose a timeframe and set goals for leads, wins, and revenue.'
        }
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="field-label">Period *</label>
              <select
                value={periodType}
                disabled={!!editingTarget}
                onChange={(e) => setPeriodType(e.target.value as 'monthly' | 'quarterly')}
                className="input-field disabled:opacity-60"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </div>

            <div>
              <label className="field-label">Year *</label>
              <input
                type="number"
                required
                min={2020}
                max={2035}
                disabled={!!editingTarget}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="input-field disabled:opacity-60"
              />
            </div>

            {periodType === 'monthly' ? (
              <div>
                <label className="field-label">Month *</label>
                <select
                  value={month}
                  disabled={!!editingTarget}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="input-field disabled:opacity-60"
                >
                  {MONTHS.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="field-label">Quarter *</label>
                <select
                  value={quarter}
                  disabled={!!editingTarget}
                  onChange={(e) => setQuarter(Number(e.target.value))}
                  className="input-field disabled:opacity-60"
                >
                  <option value={1}>Q1 (Jan – Mar)</option>
                  <option value={2}>Q2 (Apr – Jun)</option>
                  <option value={3}>Q3 (Jul – Sep)</option>
                  <option value={4}>Q4 (Oct – Dec)</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Applies to *</label>
              <select
                value={scope}
                disabled={!!editingTarget}
                onChange={(e) =>
                  setScope(e.target.value as 'overall' | 'channel' | 'officer')
                }
                className="input-field disabled:opacity-60"
              >
                <option value="overall">Company overall</option>
                <option value="channel">Specific channel</option>
                <option value="officer">Specific team member</option>
              </select>
            </div>

            {scope === 'channel' && (
              <div>
                <label className="field-label">Channel *</label>
                <select
                  required
                  disabled={!!editingTarget}
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  className="input-field disabled:opacity-60"
                >
                  <option value="">Select channel...</option>
                  {channels.map((ch) => (
                    <option key={ch._id} value={ch._id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scope === 'officer' && (
              <div>
                <label className="field-label">Team member *</label>
                <select
                  required
                  disabled={!!editingTarget}
                  value={officerId}
                  onChange={(e) => setOfficerId(e.target.value)}
                  className="input-field disabled:opacity-60"
                >
                  <option value="">Select team member...</option>
                  {officers.map((off) => (
                    <option key={off._id} value={off._id}>
                      {off.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="field-label">Total leads</label>
              <input
                type="number"
                min="0"
                value={totalLeadsTarget}
                onChange={(e) => setTotalLeadsTarget(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Qualified leads</label>
              <input
                type="number"
                min="0"
                value={qualifiedLeadsTarget}
                onChange={(e) => setQualifiedLeadsTarget(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Won customers</label>
              <input
                type="number"
                min="0"
                value={wonLeadsTarget}
                onChange={(e) => setWonLeadsTarget(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Revenue ({currencySymbol})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={revenueTarget}
                onChange={(e) => setRevenueTarget(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Conv. rate (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={conversionRateTarget}
                onChange={(e) => setConversionRateTarget(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Max CPL ({currencySymbol})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cplTarget}
                onChange={(e) => setCplTarget(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
              placeholder="e.g. Q4 Fleet GPS expansion goal"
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
              {saving ? 'Saving...' : 'Save target'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
