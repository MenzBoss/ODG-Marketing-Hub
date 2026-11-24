import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { AuditLogItem, PaginationMeta } from '../../types';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/formatters';

const ACTION_META: Record<string, { label: string; style: string }> = {
  CREATE: {
    label: 'Created',
    style: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  UPDATE: {
    label: 'Updated',
    style: 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  },
  STAGE_CHANGE: {
    label: 'Stage changed',
    style: 'bg-violet-50 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  },
  IMPORT: {
    label: 'Imported',
    style: 'bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300',
  },
  DELETE: {
    label: 'Deleted',
    style: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  },
  RESTORE: {
    label: 'Restored',
    style: 'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  AUTH: {
    label: 'Sign-in',
    style: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export const AuditLogsPage: React.FC = () => {
  const { showToast } = useToast();

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 30,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  const fetchLogs = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const res = await apiClient.get('/audit-logs', {
          params: {
            page,
            limit: 30,
            search: search || undefined,
            action: actionFilter || undefined,
            entityType: entityFilter || undefined,
          },
        });
        setLogs(res.data.data || []);
        if (res.data.meta) setMeta(res.data.meta);
      } catch (err) {
        showToast('Failed to load audit log', 'error', getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [search, actionFilter, entityFilter, showToast]
  );

  useEffect(() => {
    fetchLogs(1);
  }, [fetchLogs]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Audit log
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          A complete history of sign-ins, stage changes, spend entries, imports, and deletions.
        </p>
      </div>

      {/* Filters */}
      <div className="surface-card p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search descriptions..."
            aria-label="Search audit logs"
            className="input-field pl-10 py-2 text-xs"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          aria-label="Filter by action"
          className="input-field py-2 text-xs"
        >
          <option value="">All actions</option>
          <option value="CREATE">Created</option>
          <option value="UPDATE">Updated</option>
          <option value="STAGE_CHANGE">Stage changed</option>
          <option value="IMPORT">Imported</option>
          <option value="DELETE">Deleted</option>
          <option value="RESTORE">Restored</option>
          <option value="AUTH">Sign-in</option>
        </select>

        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          aria-label="Filter by area"
          className="input-field py-2 text-xs"
        >
          <option value="">All areas</option>
          <option value="Lead">Lead</option>
          <option value="Activity">Activity</option>
          <option value="FollowUp">Follow-up</option>
          <option value="PlannerItem">Planner</option>
          <option value="Campaign">Campaign</option>
          <option value="CampaignSpend">Campaign spend</option>
          <option value="Channel">Channel</option>
          <option value="Target">Target</option>
          <option value="User">User</option>
          <option value="Setting">Settings</option>
        </select>
      </div>

      {/* Audit Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
                <th className="py-3.5 px-4">Time</th>
                <th className="py-3.5 px-4">Person</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Area</th>
                <th className="py-3.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-sm text-slate-500">
                    Loading history...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-sm text-slate-500">
                    No entries match your filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const metaInfo = ACTION_META[log.action] || {
                    label: log.action,
                    style: ACTION_META.AUTH.style,
                  };
                  return (
                    <tr
                      key={log._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {log.actor?.name || log.actorName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {log.actor?.email || log.actorEmail || ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-xs font-medium px-2.5 py-0.5 rounded-full ${metaInfo.style}`}
                        >
                          {metaInfo.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-600 dark:text-slate-300">
                        {log.entityType}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200">
                        {log.description}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>
            Showing {logs.length} of {meta.total} entries · Page {meta.page} of {meta.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={meta.page <= 1}
              onClick={() => fetchLogs(meta.page - 1)}
              className="px-3 py-1.5 rounded-lg btn-secondary text-xs font-medium"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={meta.page >= meta.totalPages}
              onClick={() => fetchLogs(meta.page + 1)}
              className="px-3 py-1.5 rounded-lg btn-secondary text-xs font-medium"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
