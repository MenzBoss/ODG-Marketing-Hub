import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, Search, Receipt } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { Campaign, CampaignSpendItem, CampaignStatus, Channel } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { formatCurrency, formatDate } from '../../utils/formatters';

const STATUS_BADGES: Record<CampaignStatus, string> = {
  active:
    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800',
  planned:
    'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200/80 dark:border-sky-800',
  paused:
    'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/80 dark:border-amber-800',
  completed:
    'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200/80 dark:border-slate-700',
};

export const CampaignsPage: React.FC = () => {
  const { settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const canManageCampaigns = hasRole('admin', 'manager');
  const canLogSpend = hasRole('admin', 'manager', 'officer');
  const currencySymbol = settings?.currencySymbol || '₵';

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Campaign Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [channelId, setChannelId] = useState('');
  const [objective, setObjective] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [budget, setBudget] = useState('1000');
  const [status, setStatus] = useState<CampaignStatus>('active');
  const [notes, setNotes] = useState('');

  // Spend Modal
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [spendHistory, setSpendHistory] = useState<CampaignSpendItem[]>([]);
  const [spendLoading, setSpendLoading] = useState(false);
  const [spendAmount, setSpendAmount] = useState('');
  const [spendDate, setSpendDate] = useState(new Date().toISOString().slice(0, 10));
  const [spendNote, setSpendNote] = useState('');
  const [loggingSpend, setLoggingSpend] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [campRes, chRes] = await Promise.all([
        apiClient.get('/campaigns', {
          params: {
            channel: channelFilter || undefined,
            status: statusFilter || undefined,
            search: search || undefined,
          },
        }),
        apiClient.get('/channels'),
      ]);
      setCampaigns(campRes.data.data || []);
      setChannels(chRes.data.data || []);
    } catch (err) {
      showToast('Failed to load campaigns', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [channelFilter, statusFilter, search, showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreateModal = () => {
    const activeChannels = channels.filter((c) => c.status === 'active');
    setEditing(null);
    setName('');
    setChannelId(activeChannels[0]?._id || channels[0]?._id || '');
    setObjective('');
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setBudget('1500');
    setStatus('active');
    setNotes('');
    setFormOpen(true);
  };

  const openEditModal = (camp: Campaign) => {
    setEditing(camp);
    setName(camp.name);
    setChannelId(camp.channel?._id || '');
    setObjective(camp.objective);
    setStartDate(camp.startDate ? camp.startDate.slice(0, 10) : '');
    setEndDate(camp.endDate ? camp.endDate.slice(0, 10) : '');
    setBudget(String(camp.budget || 0));
    setStatus(camp.status);
    setNotes(camp.notes || '');
    setFormOpen(true);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        channel: channelId,
        objective,
        startDate,
        endDate: endDate || (editing ? '' : undefined),
        budget: Number(budget) || 0,
        status,
        notes,
      };
      if (editing) {
        await apiClient.patch(`/campaigns/${editing._id}`, payload);
        showToast('Campaign updated', 'success');
      } else {
        await apiClient.post('/campaigns', payload);
        showToast('Campaign created', 'success');
      }
      setFormOpen(false);
      fetchData();
    } catch (err) {
      showToast('Failed to save campaign', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openSpendModal = async (camp: Campaign) => {
    setSelectedCampaign(camp);
    setSpendAmount('');
    setSpendNote('');
    setSpendDate(new Date().toISOString().slice(0, 10));
    setSpendLoading(true);
    try {
      const res = await apiClient.get(`/campaigns/${camp._id}`);
      setSpendHistory(res.data.data.spendHistory || []);
    } catch (err) {
      showToast('Failed to load spend entries', 'error', getErrorMessage(err));
    } finally {
      setSpendLoading(false);
    }
  };

  const handleLogSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampaign) return;
    setLoggingSpend(true);
    try {
      await apiClient.post(`/campaigns/${selectedCampaign._id}/spend`, {
        amount: Number(spendAmount),
        date: spendDate,
        note: spendNote,
      });
      showToast('Spend logged', 'success');
      setSpendAmount('');
      setSpendNote('');
      const res = await apiClient.get(`/campaigns/${selectedCampaign._id}`);
      setSpendHistory(res.data.data.spendHistory || []);
      fetchData();
    } catch (err) {
      showToast('Failed to log spend', 'error', getErrorMessage(err));
    } finally {
      setLoggingSpend(false);
    }
  };

  const handleDeleteCampaign = async (camp: Campaign) => {
    if (
      !window.confirm(
        `Delete campaign "${camp.name}"? Its spend logs will be removed and linked leads will be unlinked (leads themselves will not be deleted).`
      )
    ) {
      return;
    }
    try {
      await apiClient.delete(`/campaigns/${camp._id}`);
      showToast('Campaign deleted', 'info', `"${camp.name}" was removed.`);
      fetchData();
    } catch (err) {
      showToast('Failed to delete campaign', 'error', getErrorMessage(err));
    }
  };

  const handleDeleteSpend = async (spendId: string) => {
    if (!selectedCampaign) return;
    if (!window.confirm('Delete this spend entry permanently?')) return;
    try {
      await apiClient.delete(`/campaigns/${selectedCampaign._id}/spend/${spendId}`);
      setSpendHistory((prev) => prev.filter((s) => s._id !== spendId));
      showToast('Spend entry deleted', 'info');
      fetchData();
    } catch (err) {
      showToast('Failed to delete spend', 'error', getErrorMessage(err));
    }
  };

  const totalBudget = campaigns.reduce((sum, c) => sum + (c.budget || 0), 0);
  const totalSpend = campaigns.reduce((sum, c) => sum + (c.metrics?.totalSpend || 0), 0);
  const totalRevenue = campaigns.reduce((sum, c) => sum + (c.metrics?.revenueWon || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Campaigns
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track budgets, ad spend, and return on investment across promotions.
          </p>
        </div>

        {canManageCampaigns && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            New campaign
          </button>
        )}
      </div>

      {/* Tinted Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-tint-sky p-5">
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">Total budget</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(totalBudget, currencySymbol)}
          </p>
        </div>
        <div className="card-tint-amber p-5">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Spend logged</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(totalSpend, currencySymbol)}
          </p>
        </div>
        <div className="card-tint-emerald p-5">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            Attributed revenue
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(totalRevenue, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campaigns..."
            aria-label="Search campaigns"
            className="input-field pl-10 py-2 text-xs"
          />
        </div>
        <div>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            aria-label="Filter by channel"
            className="input-field py-2 text-xs"
          >
            <option value="">All channels</option>
            {channels.map((ch) => (
              <option key={ch._id} value={ch._id}>
                {ch.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="input-field py-2 text-xs"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="planned">Planned</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Campaign Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-56 surface-card animate-pulse" />
          ))
        ) : campaigns.length === 0 ? (
          <div className="lg:col-span-2 p-12 text-center surface-card text-sm text-slate-500">
            No campaigns found yet.
          </div>
        ) : (
          campaigns.map((camp) => {
            const m = camp.metrics || {
              totalSpend: 0,
              spendEntries: 0,
              budgetUtilization: 0,
              totalLeads: 0,
              qualifiedLeads: 0,
              wonLeads: 0,
              revenueWon: 0,
              conversionRate: 0,
              cpl: 0,
              cpa: 0,
              roi: 0,
            };

            return (
              <div
                key={camp._id}
                style={{ borderTopColor: camp.channel?.color || '#FF7518' }}
                className="surface-card border-t-[3px] p-6 flex flex-col justify-between space-y-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="inline-block w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: camp.channel?.color || '#FF7518' }}
                        />
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {camp.channel?.name || 'Channel'}
                        </span>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full border capitalize ${
                            STATUS_BADGES[camp.status]
                          }`}
                        >
                          {camp.status}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
                        {camp.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {camp.objective}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canLogSpend && (
                        <button
                          type="button"
                          onClick={() => openSpendModal(camp)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-secondary tabular-nums"
                        >
                          <Receipt className="w-3.5 h-3.5 text-brand-500" />
                          Spend ({m.spendEntries})
                        </button>
                      )}
                      {canManageCampaigns && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(camp)}
                            aria-label={`Edit ${camp.name}`}
                            title="Edit campaign"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCampaign(camp)}
                            aria-label={`Delete ${camp.name}`}
                            title="Delete campaign"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Budget Progress Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                      <span className="text-slate-500">
                        Spent{' '}
                        <strong className="font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(m.totalSpend, currencySymbol)}
                        </strong>{' '}
                        of {formatCurrency(camp.budget, currencySymbol)}
                      </span>
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {m.budgetUtilization}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          m.budgetUtilization > 100 ? 'bg-rose-500' : 'bg-brand-500'
                        }`}
                        style={{ width: `${Math.min(100, m.budgetUtilization)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* KPI Metrics Strip */}
                <div className="grid grid-cols-5 gap-2 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-center tabular-nums">
                  <div>
                    <p className="text-xs text-slate-400">Leads</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {m.totalLeads}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Won</p>
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {m.wonLeads}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">CPL</p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
                      {formatCurrency(m.cpl, currencySymbol)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">CPA</p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
                      {formatCurrency(m.cpa, currencySymbol)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">ROI</p>
                    <p
                      className={`text-xs font-semibold mt-1 ${
                        m.roi > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : m.roi < 0
                          ? 'text-rose-500'
                          : 'text-slate-500'
                      }`}
                    >
                      {m.roi}%
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Campaign Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create a campaign'}
        subtitle="Link the campaign to a channel and set its budget and schedule."
      >
        <form onSubmit={handleSaveCampaign} className="space-y-4">
          <div>
            <label className="field-label">Campaign name *</label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="e.g. Q4 Fleet GPS Promo"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Channel *</label>
              <select
                required
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="input-field"
              >
                <option value="">Select channel...</option>
                {channels
                  .filter((ch) => ch.status === 'active' || ch._id === channelId)
                  .map((ch) => (
                    <option key={ch._id} value={ch._id}>
                      {ch.name} ({ch.category})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="field-label">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CampaignStatus)}
                className="input-field"
              >
                <option value="active">Active</option>
                <option value="planned">Planned</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Goal / objective *</label>
            <input
              type="text"
              required
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="input-field"
              placeholder="e.g. Generate 50 qualified corporate fleet enquiries"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="field-label">Budget ({currencySymbol}) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Start date *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">End date</label>
              <input
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Create campaign'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Campaign Spend Log Modal */}
      <Modal
        isOpen={!!selectedCampaign}
        onClose={() => setSelectedCampaign(null)}
        title={`Spend for ${selectedCampaign?.name || ''}`}
        subtitle={`${selectedCampaign?.channel?.name || ''} · Budget ${formatCurrency(
          selectedCampaign?.budget,
          currencySymbol
        )}`}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-6">
          <form
            onSubmit={handleLogSpend}
            className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-3"
          >
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Add spend entry
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="field-label">Amount ({currencySymbol}) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={spendAmount}
                  onChange={(e) => setSpendAmount(e.target.value)}
                  className="input-field"
                  placeholder="e.g. 250.00"
                />
              </div>
              <div>
                <label className="field-label">Date *</label>
                <input
                  type="date"
                  required
                  value={spendDate}
                  onChange={(e) => setSpendDate(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="field-label">Note / invoice reference</label>
              <input
                type="text"
                value={spendNote}
                onChange={(e) => setSpendNote(e.target.value)}
                className="input-field"
                placeholder="e.g. Weekly ad boost, radio invoice #104"
              />
            </div>
            <button
              type="submit"
              disabled={loggingSpend}
              className="px-4 py-2 rounded-xl text-xs font-semibold btn-brand"
            >
              {loggingSpend ? 'Logging...' : 'Add spend'}
            </button>
          </form>

          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2.5">
              Spend history ({spendHistory.length})
            </h4>
            {spendLoading ? (
              <p className="text-xs text-slate-500">Loading spend logs...</p>
            ) : spendHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No spend entries logged yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {spendHistory.map((item) => (
                  <div
                    key={item._id}
                    className="p-3.5 flex items-center justify-between text-xs bg-white dark:bg-slate-900"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(item.amount, currencySymbol)}
                      </p>
                      <p className="text-slate-500">{item.note || 'Campaign spend'}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {formatDate(item.date)} · {item.loggedBy?.name || 'Team'}
                      </p>
                    </div>
                    {canManageCampaigns && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSpend(item._id)}
                        aria-label="Delete spend entry"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
