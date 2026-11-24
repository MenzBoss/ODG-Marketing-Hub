import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { Lead } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const TrashLeadsPage: React.FC = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const currencySymbol = settings?.currencySymbol || '₵';

  const [trashLeads, setTrashLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTrash = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/leads/trash');
      setTrashLeads(res.data.data || []);
    } catch (err) {
      showToast('Failed to load deleted leads', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchTrash();
  }, [fetchTrash]);

  const handleRestore = async (lead: Lead) => {
    try {
      await apiClient.post(`/leads/${lead._id}/restore`);
      showToast('Lead restored', 'success', `${lead.contactName} is back in the pipeline.`);
      fetchTrash();
    } catch (err) {
      showToast('Failed to restore lead', 'error', getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Deleted leads
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Review removed leads and restore them back to their pipeline stage if needed.
        </p>
      </div>

      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading deleted leads...</div>
        ) : trashLeads.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 space-y-2">
            <Trash2 className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="font-medium text-slate-700 dark:text-slate-300">Trash is empty</p>
            <p className="text-xs text-slate-400">Deleted leads will appear here so you can recover them.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
                  <th className="py-3.5 px-4">Lead</th>
                  <th className="py-3.5 px-4">Phone</th>
                  <th className="py-3.5 px-4">Service</th>
                  <th className="py-3.5 px-4">Previous stage</th>
                  <th className="py-3.5 px-4">Value</th>
                  <th className="py-3.5 px-4">Deleted</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                {trashLeads.map((l) => (
                  <tr
                    key={l._id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {l.contactName}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-400">
                        {l.leadNumber}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{l.phone}</td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {l.serviceInterest}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-200">
                      {l.stage}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-white">
                      {formatCurrency(l.estimatedValue, currencySymbol)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {formatDateTime(l.deletedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleRestore(l)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold btn-brand"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
