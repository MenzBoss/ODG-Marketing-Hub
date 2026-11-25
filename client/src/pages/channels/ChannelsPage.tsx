import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Edit3,
  Power,
  Search,
  Compass,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { Channel, ChannelCategory } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { formatCurrency } from '../../utils/formatters';

const CATEGORIES: ChannelCategory[] = [
  'Social Media',
  'Direct/Call',
  'Digital',
  'Offline',
  'Referral',
  'Event',
  'Other',
];

const PRESET_COLORS = [
  '#FF7518',
  '#ef4444',
  '#E4405F',
  '#EC4899',
  '#F59E0B',
  '#EAB308',
  '#84CC16',
  '#25D366',
  '#10B981',
  '#14B8A6',
  '#06B6D4',
  '#0EA5E9',
  '#4285F4',
  '#1877F2',
  '#0A66C2',
  '#6366F1',
  '#8B5CF6',
  '#A855F7',
  '#64748B',
  '#3d3a39',
  '#161514',
];

export const ChannelsPage: React.FC = () => {
  const { settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const canManage = hasRole('admin', 'manager');
  const currencySymbol = settings?.currencySymbol || '₵';

  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Channel | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ChannelCategory>('Social Media');
  const [color, setColor] = useState('#FF7518');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const fetchChannels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/channels');
      setChannels(res.data.data || []);
    } catch (err) {
      showToast('Failed to load channels', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchChannels();
  }, [fetchChannels]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setCategory('Social Media');
    setColor('#FF7518');
    setDescription('');
    setStatus('active');
    setModalOpen(true);
  };

  const openEditModal = (ch: Channel) => {
    setEditing(ch);
    setName(ch.name);
    setCategory(ch.category);
    setColor(ch.color || '#FF7518');
    setDescription(ch.description || '');
    setStatus(ch.status);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiClient.patch(`/channels/${editing._id}`, {
          name,
          category,
          color,
          description,
          status,
        });
        showToast('Channel updated', 'success', `${name} has been updated.`);
      } else {
        await apiClient.post('/channels', {
          name,
          category,
          color,
          description,
          status,
        });
        showToast('Channel added', 'success', `${name} added to your lead sources.`);
      }
      setModalOpen(false);
      fetchChannels();
    } catch (err) {
      showToast('Failed to save channel', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (ch: Channel) => {
    try {
      const nextStatus = ch.status === 'active' ? 'inactive' : 'active';
      await apiClient.patch(`/channels/${ch._id}`, { status: nextStatus });
      showToast(
        nextStatus === 'active' ? 'Channel activated' : 'Channel paused',
        'info',
        `${ch.name} is now ${nextStatus}.`
      );
      fetchChannels();
    } catch (err) {
      showToast('Action failed', 'error', getErrorMessage(err));
    }
  };

  const filtered = channels.filter((c) => {
    const matchesSearch =
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.description || '').toLowerCase().includes(search.toLowerCase());
    const matchesCat = !categoryFilter || c.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const totalLeadsAll = channels.reduce((sum, c) => sum + (c.metrics?.totalLeads || 0), 0);
  const totalWonAll = channels.reduce((sum, c) => sum + (c.metrics?.wonLeads || 0), 0);
  const totalRevenueAll = channels.reduce((sum, c) => sum + (c.metrics?.revenueWon || 0), 0);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Channels
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            See where your enquiries come from and which sources convert best.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add channel
          </button>
        )}
      </div>

      {/* Tinted Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-tint-brand p-5">
          <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">
            Active channels
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {channels.filter((c) => c.status === 'active').length}{' '}
            <span className="text-sm font-normal text-slate-400">/ {channels.length}</span>
          </p>
        </div>
        <div className="card-tint-sky p-5">
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">Total leads</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {totalLeadsAll}
          </p>
        </div>
        <div className="card-tint-emerald p-5">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            Won customers
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {totalWonAll}
          </p>
        </div>
        <div className="card-tint-violet p-5">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
            Attributed revenue
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(totalRevenueAll, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channels by name or description..."
            aria-label="Search marketing channels"
            className="input-field pl-10 py-2 text-xs"
          />
        </div>
        <div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by channel category"
            className="input-field py-2 text-xs"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Channel Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 surface-card animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center surface-card space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No channels match your current filters
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('');
            }}
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ch) => {
            const m = ch.metrics || {
              totalLeads: 0,
              qualifiedLeads: 0,
              wonLeads: 0,
              revenueWon: 0,
              conversionRate: 0,
              totalSpend: 0,
              campaignCount: 0,
              activeCampaigns: 0,
            };

            return (
              <div
                key={ch._id}
                style={{ borderTopColor: ch.color || '#FF7518' }}
                className={`surface-card border-t-[3px] p-5 transition-colors flex flex-col justify-between ${
                  ch.status === 'active'
                    ? 'hover:border-brand-400/70'
                    : 'opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
                        style={{ backgroundColor: ch.color || '#FF7518' }}
                      >
                        <Compass className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {ch.name}
                          </h3>
                          {ch.status === 'active' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                        </div>
                        <span className="inline-block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {ch.category}
                        </span>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(ch)}
                          aria-label={`Edit ${ch.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(ch)}
                          aria-label={
                            ch.status === 'active'
                              ? `Deactivate ${ch.name}`
                              : `Activate ${ch.name}`
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {ch.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 line-clamp-2 leading-relaxed">
                      {ch.description}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/80 text-center tabular-nums">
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
                    <p className="text-xs text-slate-400">Conv.</p>
                    <p className="text-sm font-semibold text-brand-600 dark:text-brand-400 mt-0.5">
                      {m.conversionRate}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Revenue</p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-1">
                      {formatCurrency(m.revenueWon, currencySymbol)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Channel Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add a channel'}
        subtitle="Set the source name, category, and color tag."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="field-label">Channel name *</label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="e.g. YouTube Shorts, Partner Referral"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ChannelCategory)}
                className="input-field"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                className="input-field"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Badge color</label>
            <div className="space-y-3">
              {/* Quick Swatches */}
              <div className="flex flex-wrap items-center gap-2">
                {PRESET_COLORS.map((c) => {
                  const isSelected = color.toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Select color ${c}`}
                      title={c}
                      className={`w-7 h-7 rounded-lg border-2 transition-transform ${
                        isSelected
                          ? 'border-slate-900 dark:border-white scale-110 ring-2 ring-brand-500/40'
                          : 'border-black/10 dark:border-white/10 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  );
                })}
              </div>

              {/* Full-Spectrum Custom Color Picker + Hex Input + Preview */}
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                <label className="inline-flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#FF7518'}
                    onChange={(e) => setColor(e.target.value)}
                    aria-label="Pick any custom color"
                    className="w-8 h-8 rounded-lg cursor-pointer border border-slate-300 dark:border-slate-700 bg-transparent p-0.5"
                  />
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Custom color
                  </span>
                </label>

                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  aria-label="Hex color code"
                  placeholder="#FF7518"
                  className="input-field w-28 py-1.5 px-2.5 text-xs font-mono"
                />

                <div className="ml-auto flex items-center gap-2">
                  <span className="text-xs text-slate-400">Preview</span>
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-sm"
                    style={{ backgroundColor: color || '#FF7518' }}
                  >
                    <Compass className="w-4 h-4" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="field-label">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field"
              placeholder="Optional notes on how leads from this channel are captured..."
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
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add channel'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
