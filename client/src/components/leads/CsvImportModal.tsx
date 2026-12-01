import React, { useState } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileSpreadsheet,
  Sparkles,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../common/Modal';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

const SAMPLE_CSV = `Contact Name,Company,Phone,Email,Location,Service Interest,Channel,Estimated Value,Priority,Stage,Notes
Kwesi Mensah,Mensah Freight Ltd,0248112233,kwesi@mensahfreight.com,Tema,Fleet Management,Google/SEO,4200,High,Proposal / Negotiation,Needs GPS + fuel sensors for 18 trucks
Efua Nyarko,Nyarko Pharmacy,0507123344,efua@nyarkopharm.com,Accra,IT Support,LinkedIn,2800,Medium,New Enquiry,Managed IT support for 4 retail branches
yaw.mensah,Coastal Haulage,0206119988,yaw@coastalhaulage.com,Takoradi,Vehicle Tracking,Facebook,1500,High,Contacted,Interested in 6 van trackers`;

const MAPPABLE_FIELDS = [
  { key: 'contactName', label: 'Contact Name *' },
  { key: 'phone', label: 'Phone Number *' },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'location', label: 'Location' },
  { key: 'serviceInterest', label: 'Service Interest' },
  { key: 'channel', label: 'Source Channel' },
  { key: 'estimatedValue', label: 'Estimated Value' },
  { key: 'priority', label: 'Priority' },
  { key: 'stage', label: 'Pipeline Stage' },
  { key: 'notes', label: 'Notes' },
];

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const { showToast } = useToast();

  const [csvText, setCsvText] = useState('');
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [previewData, setPreviewData] = useState<any>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  const handleClose = () => {
    setCsvText('');
    setColumnMapping({});
    setPreviewData(null);
    setSkipDuplicates(true);
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setCsvText(content);
      runPreview(content, undefined);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const runPreview = async (
    rawText = csvText,
    customMapping?: Record<string, string>
  ) => {
    if (!rawText.trim()) {
      showToast('Please paste CSV content or upload a .csv file', 'error');
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await apiClient.post('/leads/import/preview', {
        csvText: rawText,
        columnMapping: customMapping,
      });
      setPreviewData(res.data.data);
      setColumnMapping(res.data.data.suggestedMapping || {});
    } catch (err) {
      showToast('CSV preview failed', 'error', getErrorMessage(err));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleMappingChange = (fieldKey: string, csvHeader: string) => {
    const next = { ...columnMapping, [fieldKey]: csvHeader };
    setColumnMapping(next);
    runPreview(csvText, next);
  };

  const handleCommit = async () => {
    setCommitting(true);
    try {
      const res = await apiClient.post('/leads/import/commit', {
        csvText,
        columnMapping,
        skipDuplicates,
      });
      const { importedCount, skippedDuplicatesCount } = res.data.data;
      showToast(
        `Imported ${importedCount} leads!`,
        'success',
        skippedDuplicatesCount > 0
          ? `${skippedDuplicatesCount} duplicate rows skipped.`
          : 'All valid rows imported into pipeline.'
      );
      setPreviewData(null);
      setCsvText('');
      onImported();
      handleClose();
    } catch (err) {
      showToast('CSV import failed', 'error', getErrorMessage(err));
    } finally {
      setCommitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Bulk Import Leads from CSV"
      subtitle="Upload a CSV file, map columns to ODG fields, and preview validation & duplicate checks."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-5">
        {/* Step 1: Upload or Paste CSV */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer btn-brand">
              <Upload className="w-4 h-4" />
              <span>Choose .CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_CSV);
                runPreview(SAMPLE_CSV, undefined);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-brand-500/40 bg-brand-500/10 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-500/20"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load Sample CSV Template
            </button>
          </div>

          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Or paste raw CSV rows here (including header row)..."
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={loadingPreview || !csvText.trim()}
              onClick={() => runPreview(csvText, undefined)}
              className="px-4 py-1.5 rounded-xl text-xs font-bold btn-brand"
            >
              {loadingPreview ? 'Validating...' : 'Validate & Preview Columns'}
            </button>
          </div>
        </div>

        {/* Step 2: Column Mapping & Validation Preview */}
        {previewData && (
          <div className="space-y-4">
            {/* Column Mapping Grid */}
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Column Mapping (CSV Header → Lead Field)
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {MAPPABLE_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {field.label}
                    </label>
                    <select
                      value={columnMapping[field.key] || ''}
                      onChange={(e) => handleMappingChange(field.key, e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    >
                      <option value="">-- Unmapped --</option>
                      {(previewData.headers || []).map((h: string) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Validation Counters */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  {previewData.validRowsCount} Valid Rows
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                  {previewData.duplicateRowsCount} Duplicates
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold text-rose-500">
                  <XCircle className="w-4 h-4" />
                  {previewData.invalidRowsCount} Invalid Rows
                </span>
              </div>

              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                <span>Skip duplicate phone/email rows</span>
              </label>
            </div>

            {/* Preview Table */}
            <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-950 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Contact Name</th>
                    <th className="py-2 px-3">Phone</th>
                    <th className="py-2 px-3">Service</th>
                    <th className="py-2 px-3">Channel</th>
                    <th className="py-2 px-3 text-right">Est. Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(previewData.previewRows || []).slice(0, 25).map((r: any) => (
                    <tr key={r.rowNumber}>
                      <td className="py-2 px-3 text-slate-400">{r.rowNumber}</td>
                      <td className="py-2 px-3">
                        {!r.isValid ? (
                          <span className="text-rose-500 font-bold">
                            {r.errors.join(', ')}
                          </span>
                        ) : r.isDuplicate ? (
                          <span className="text-amber-600 font-bold">Duplicate</span>
                        ) : (
                          <span className="text-emerald-600 font-bold">Ready</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-semibold">{r.contactName}</td>
                      <td className="py-2 px-3">{r.phone}</td>
                      <td className="py-2 px-3">{r.serviceInterest}</td>
                      <td className="py-2 px-3">{r.channelName}</td>
                      <td className="py-2 px-3 text-right">{r.estimatedValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(() => {
              const rows: any[] = previewData.previewRows || [];
              const importableCount = skipDuplicates
                ? rows.filter((r) => r.isValid && !r.isDuplicate).length
                : previewData.validRowsCount;
              return (
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={committing || importableCount === 0}
                    onClick={handleCommit}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold btn-brand"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    {committing
                      ? 'Importing Leads...'
                      : `Import ${importableCount} ${importableCount === 1 ? 'Lead' : 'Leads'}`}
                  </button>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </Modal>
  );
};
