import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Loader2, Trash2 } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { SmsSummary } from '../../types';
import { Modal } from '../common/Modal';

interface DeleteSmsHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeleted: (deletedCount: number) => void;
}

function formatLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDays(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalDateInput(d);
}

function toLocalDayIso(dateStr: string, bound: 'start' | 'end'): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt =
    bound === 'start'
      ? new Date(y, m - 1, d, 0, 0, 0, 0)
      : new Date(y, m - 1, d, 23, 59, 59, 999);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

interface DatePreset {
  id: string;
  label: string;
  getRange: () => { start: string; end: string };
}

const DATE_PRESETS: DatePreset[] = [
  {
    id: 'today',
    label: 'Today',
    getRange: () => {
      const today = shiftDays(0);
      return { start: today, end: today };
    },
  },
  {
    id: 'last7',
    label: 'Last 7 days',
    getRange: () => ({ start: shiftDays(-6), end: shiftDays(0) }),
  },
  {
    id: 'last30',
    label: 'Last 30 days',
    getRange: () => ({ start: shiftDays(-29), end: shiftDays(0) }),
  },
  {
    id: 'older30',
    label: 'Older than 30 days',
    getRange: () => ({ start: '2020-01-01', end: shiftDays(-31) }),
  },
  {
    id: 'older90',
    label: 'Older than 90 days',
    getRange: () => ({ start: '2020-01-01', end: shiftDays(-91) }),
  },
];

export const DeleteSmsHistoryModal: React.FC<DeleteSmsHistoryModalProps> = ({
  isOpen,
  onClose,
  onDeleted,
}) => {
  const { showToast } = useToast();

  const [startDate, setStartDate] = useState(() => shiftDays(-29));
  const [endDate, setEndDate] = useState(() => shiftDays(0));
  const [statusFilter, setStatusFilter] = useState<'' | 'sent' | 'simulated' | 'failed'>('');
  const [activePreset, setActivePreset] = useState<string>('last30');
  const [preview, setPreview] = useState<SmsSummary | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStartDate(shiftDays(-29));
    setEndDate(shiftDays(0));
    setStatusFilter('');
    setActivePreset('last30');
    setPreview(null);
  }, [isOpen]);

  const dateRangeError = useMemo(() => {
    if (!startDate || !endDate) return 'Select both a start date and an end date.';
    if (startDate > endDate) return 'End date must be on or after the start date.';
    return null;
  }, [startDate, endDate]);

  useEffect(() => {
    if (!isOpen || dateRangeError) {
      setPreview(null);
      return;
    }

    const startIso = toLocalDayIso(startDate, 'start');
    const endIso = toLocalDayIso(endDate, 'end');
    if (!startIso || !endIso) return;

    let cancelled = false;
    setLoadingPreview(true);

    const timer = setTimeout(async () => {
      try {
        const params: Record<string, string | number> = {
          startDate: startIso,
          endDate: endIso,
          page: 1,
          limit: 1,
        };
        if (statusFilter) params.status = statusFilter;

        const res = await apiClient.get('/sms/messages', { params });
        if (!cancelled) {
          setPreview(res.data.data?.summary || null);
        }
      } catch {
        if (!cancelled) {
          setPreview(null);
        }
      } finally {
        if (!cancelled) {
          setLoadingPreview(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, startDate, endDate, statusFilter, dateRangeError]);

  const applyPreset = (preset: DatePreset) => {
    const { start, end } = preset.getRange();
    setStartDate(start);
    setEndDate(end);
    setActivePreset(preset.id);
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dateRangeError || !preview || preview.totalMessages === 0) return;

    const startIso = toLocalDayIso(startDate, 'start');
    const endIso = toLocalDayIso(endDate, 'end');
    if (!startIso || !endIso) return;

    setDeleting(true);
    try {
      const payload: { startDate: string; endDate: string; status?: string } = {
        startDate: startIso,
        endDate: endIso,
      };
      if (statusFilter) payload.status = statusFilter;

      const res = await apiClient.delete('/sms/messages', { data: payload });
      const deletedCount: number = res.data.data?.deletedCount ?? 0;

      showToast(
        deletedCount > 0 ? 'SMS history deleted' : 'No messages removed',
        deletedCount > 0 ? 'success' : 'info',
        deletedCount > 0
          ? `Permanently removed ${deletedCount} SMS history record${deletedCount === 1 ? '' : 's'} (${startDate} to ${endDate}).`
          : 'No SMS messages matched the selected date range.'
      );
      onDeleted(deletedCount);
      onClose();
    } catch (err) {
      showToast('Failed to delete SMS history', 'error', getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const matchedCount = preview?.totalMessages ?? 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete SMS history by date range"
      subtitle="Permanently remove SMS delivery logs sent within a chosen period"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleDelete} className="space-y-4">
        {/* Quick Date Presets */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-brand-500" />
            Quick date ranges
          </p>
          <div className="flex flex-wrap gap-1.5">
            {DATE_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    isSelected
                      ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-400 dark:border-brand-600 ring-1 ring-brand-500/30'
                      : 'bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="field-label">From date *</label>
            <input
              type="date"
              required
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => {
                setStartDate(e.target.value);
                setActivePreset('custom');
              }}
              className="input-field tabular-nums"
            />
          </div>

          <div>
            <label className="field-label">To date *</label>
            <input
              type="date"
              required
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                setActivePreset('custom');
              }}
              className="input-field tabular-nums"
            />
          </div>
        </div>

        {/* Optional Status Scope */}
        <div>
          <label className="field-label">Status filter (optional)</label>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as '' | 'sent' | 'simulated' | 'failed')
            }
            className="input-field"
          >
            <option value="">All statuses (Sent, Simulated &amp; Failed)</option>
            <option value="simulated">Simulated (Sandbox) only</option>
            <option value="failed">Failed deliveries only</option>
            <option value="sent">Sent (Live) only</option>
          </select>
        </div>

        {/* Validation / Live Preview Banner */}
        {dateRangeError ? (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300">
            {dateRangeError}
          </div>
        ) : loadingPreview ? (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
            Checking matching SMS records...
          </div>
        ) : matchedCount === 0 ? (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            No SMS history records match <strong className="text-slate-700 dark:text-slate-200">{startDate}</strong> to{' '}
            <strong className="text-slate-700 dark:text-slate-200">{endDate}</strong>
            {statusFilter ? ` with status "${statusFilter}"` : ''}.
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200/90 dark:border-rose-900/70 space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 dark:text-rose-200 space-y-1">
                <p className="font-semibold text-sm tabular-nums">
                  {matchedCount} SMS {matchedCount === 1 ? 'record' : 'records'} will be permanently deleted
                </p>
                <p className="text-rose-700 dark:text-rose-300 tabular-nums">
                  Breakdown: {preview?.sentCount || 0} sent · {preview?.simulatedCount || 0} simulated ·{' '}
                  {preview?.failedCount || 0} failed
                </p>
                <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 leading-relaxed">
                  This action cannot be undone. Matching entries will be removed from SMS History while lead CRM activity timelines remain intact.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={deleting || loadingPreview || Boolean(dateRangeError) || matchedCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {deleting
              ? 'Deleting...'
              : matchedCount > 0
                ? `Delete ${matchedCount} message${matchedCount === 1 ? '' : 's'}`
                : 'Delete history'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
