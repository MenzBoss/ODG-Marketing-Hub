import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Download,
  BookmarkPlus,
  Bookmark,
  Trash2,
  BarChart3,
  Compass,
  Megaphone,
  Layers,
  Users,
  TrendingUp,
  AlertOctagon,
  CalendarClock,
  Database,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { Channel, User } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { ReportVisualizations } from '../../components/reports/ReportVisualizations';
import { captureReportCharts } from '../../utils/captureReportCharts';

interface ReportDefinition {
  id: string;
  title: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
}

const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    id: 'summary',
    title: 'Performance Summary',
    shortDesc: 'Overall KPIs compared against the previous period',
    icon: BarChart3,
  },
  {
    id: 'channel-performance',
    title: 'Channel Performance',
    shortDesc: 'Leads, conversions, revenue, CPL, CPA, and ROI per channel',
    icon: Compass,
  },
  {
    id: 'campaign-performance',
    title: 'Campaign Results',
    shortDesc: 'Campaign budgets, spend logged, leads, won deals, and ROI',
    icon: Megaphone,
  },
  {
    id: 'pipeline-funnel',
    title: 'Pipeline & Aging',
    shortDesc: 'Leads per stage, deal value, share, and average age in days',
    icon: Layers,
  },
  {
    id: 'officer-performance',
    title: 'Team Performance',
    shortDesc: 'Leads handled, activities, conversions, revenue, and target progress',
    icon: Users,
  },
  {
    id: 'source-trends',
    title: 'Source Trends',
    shortDesc: 'Month-over-month channel growth and conversion trend',
    icon: TrendingUp,
  },
  {
    id: 'lost-leads',
    title: 'Lost Leads',
    shortDesc: 'Lost deals grouped by reason, channel, and officer',
    icon: AlertOctagon,
  },
  {
    id: 'activity-followup',
    title: 'Follow-ups & Activity',
    shortDesc: 'Log of calls, WhatsApp chats, demos, quotes, and reminders',
    icon: CalendarClock,
  },
  {
    id: 'master-leads',
    title: 'Lead Master List',
    shortDesc: 'Complete export of all filtered leads and customers',
    icon: Database,
  },
];

const REPORT_FILTER_SUPPORT: Record<
  string,
  { channel: boolean; stage: boolean; officer: boolean; serviceInterest: boolean }
> = {
  summary: { channel: false, stage: false, officer: false, serviceInterest: false },
  'channel-performance': { channel: false, stage: false, officer: false, serviceInterest: false },
  'campaign-performance': { channel: true, stage: false, officer: false, serviceInterest: false },
  'pipeline-funnel': { channel: false, stage: false, officer: false, serviceInterest: false },
  'officer-performance': { channel: false, stage: false, officer: true, serviceInterest: false },
  'source-trends': { channel: true, stage: false, officer: false, serviceInterest: false },
  'lost-leads': { channel: true, stage: false, officer: true, serviceInterest: true },
  'activity-followup': { channel: false, stage: false, officer: true, serviceInterest: false },
  'master-leads': { channel: true, stage: true, officer: true, serviceInterest: true },
};

export const ReportsHubPage: React.FC = () => {
  const { settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const canSavePreset = hasRole('admin', 'manager', 'officer');

  const [selectedReport, setSelectedReport] = useState<string>('summary');
  const [preset, setPreset] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [channelFilter, setChannelFilter] = useState<string>('');
  const [stageFilter, setStageFilter] = useState<string>('');
  const [officerFilter, setOfficerFilter] = useState<string>('');
  const [serviceFilter, setServiceFilter] = useState<string>('');

  const [channels, setChannels] = useState<Channel[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);
  const [savedPresets, setSavedPresets] = useState<any[]>([]);

  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'both' | 'charts' | 'table'>('both');
  const chartsContainerRef = useRef<HTMLDivElement | null>(null);

  // Save Preset Modal
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    Promise.all([
      apiClient.get('/channels'),
      apiClient.get('/users', { params: { limit: 100 } }),
      apiClient.get('/reports/presets'),
    ])
      .then(([chRes, usrRes, preRes]) => {
        setChannels(chRes.data.data || []);
        setOfficers(
          (usrRes.data.data || []).filter((u: User) =>
            ['admin', 'manager', 'officer'].includes(u.role)
          )
        );
        setSavedPresets(preRes.data.data || []);
      })
      .catch(() => {});
  }, []);

  const filterSupport = REPORT_FILTER_SUPPORT[selectedReport] || {
    channel: false,
    stage: false,
    officer: false,
    serviceInterest: false,
  };

  useEffect(() => {
    if (preset === 'custom') {
      if (!startDate || !endDate) return;
      if (startDate > endDate) {
        showToast('Invalid date range', 'error', 'Start date cannot be after end date.');
        return;
      }
    }

    const controller = new AbortController();
    setLoading(true);

    apiClient
      .get(`/reports/${selectedReport}`, {
        signal: controller.signal,
        params: {
          preset,
          startDate: preset === 'custom' ? startDate : undefined,
          endDate: preset === 'custom' ? endDate : undefined,
          channel: filterSupport.channel ? channelFilter || undefined : undefined,
          stage: filterSupport.stage ? stageFilter || undefined : undefined,
          officer: filterSupport.officer ? officerFilter || undefined : undefined,
          serviceInterest: filterSupport.serviceInterest ? serviceFilter || undefined : undefined,
        },
      })
      .then((res) => {
        setReportData(res.data.data);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
        showToast('Failed to generate report', 'error', getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    selectedReport,
    preset,
    startDate,
    endDate,
    channelFilter,
    stageFilter,
    officerFilter,
    serviceFilter,
    filterSupport.channel,
    filterSupport.stage,
    filterSupport.officer,
    filterSupport.serviceInterest,
    showToast,
  ]);

  const handleExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    if (preset === 'custom' && (!startDate || !endDate || startDate > endDate)) {
      showToast(
        'Invalid date range',
        'error',
        'Select a valid start and end date before exporting.'
      );
      return;
    }

    setExportingFormat(format);
    try {
      const commonFilters = {
        format,
        preset,
        startDate: preset === 'custom' ? startDate : undefined,
        endDate: preset === 'custom' ? endDate : undefined,
        channel: filterSupport.channel ? channelFilter || undefined : undefined,
        stage: filterSupport.stage ? stageFilter || undefined : undefined,
        officer: filterSupport.officer ? officerFilter || undefined : undefined,
        serviceInterest: filterSupport.serviceInterest ? serviceFilter || undefined : undefined,
      };

      let res;
      if (format === 'pdf') {
        const chartImages =
          viewMode !== 'table'
            ? await captureReportCharts(chartsContainerRef.current)
            : [];
        res = await apiClient.post(
          `/reports/${selectedReport}/export`,
          {
            ...commonFilters,
            viewMode,
            chartImages,
          },
          { responseType: 'blob' }
        );
      } else {
        res = await apiClient.get(`/reports/${selectedReport}/export`, {
          params: commonFilters,
          responseType: 'blob',
        });
      }

      const ext = format === 'xlsx' ? 'xlsx' : format;
      const modeSuffix = format === 'pdf' && viewMode !== 'both' ? `-${viewMode}` : '';
      const filename = `odg-${selectedReport}${modeSuffix}-${new Date().toISOString().slice(0, 10)}.${ext}`;
      const blob =
        res.data instanceof Blob
          ? res.data
          : new Blob([res.data], {
              type: String(res.headers['content-type'] || 'application/octet-stream'),
            });
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      showToast(`Exported ${format.toUpperCase()}`, 'success', `Downloaded ${filename}`);
    } catch (err: any) {
      let errMsg = getErrorMessage(err);
      if (err?.response?.data instanceof Blob) {
        try {
          const parsed = JSON.parse(await err.response.data.text());
          if (parsed?.message) errMsg = parsed.message;
        } catch {
          // Keep default message
        }
      }
      showToast('Export failed', 'error', errMsg);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/reports/presets', {
        name: presetName,
        reportType: selectedReport,
        filters: {
          preset,
          startDate,
          endDate,
          channelFilter,
          stageFilter,
          officerFilter,
          serviceFilter,
        },
      });
      setSavedPresets(res.data.data || []);
      setPresetModalOpen(false);
      setPresetName('');
      showToast('Filter view saved', 'success');
    } catch (err) {
      showToast('Failed to save preset', 'error', getErrorMessage(err));
    }
  };

  const applySavedPreset = (p: any) => {
    setSelectedReport(p.reportType || 'summary');
    const f = p.filters || {};
    setPreset(f.preset || 'all');
    setStartDate(f.startDate || '');
    setEndDate(f.endDate || '');
    setChannelFilter(f.channelFilter || '');
    setStageFilter(f.stageFilter || '');
    setOfficerFilter(f.officerFilter || '');
    setServiceFilter(f.serviceFilter || '');
    showToast(`Applied saved view: ${p.name}`, 'info');
  };

  const handleDeletePreset = async (id: string) => {
    if (!window.confirm('Delete this saved report view?')) return;
    try {
      const res = await apiClient.delete(`/reports/presets/${id}`);
      setSavedPresets(res.data.data || []);
      showToast('Saved view deleted', 'info');
    } catch (err) {
      showToast('Failed to delete preset', 'error', getErrorMessage(err));
    }
  };

  const stages = (settings?.pipelineStages || []).map((s) => s.name);
  const serviceTypes = settings?.serviceTypes || [];
  const activeDef = REPORT_DEFINITIONS.find((r) => r.id === selectedReport);

  return (
    <div className="space-y-6">
      {/* Open Header & Clean Export Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reports
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Review performance numbers and export them to PDF, Excel, or CSV.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canSavePreset && (
            <button
              type="button"
              onClick={() => setPresetModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary"
            >
              <BookmarkPlus className="w-4 h-4 text-slate-500" />
              Save view
            </button>
          )}

          <button
            type="button"
            disabled={!!exportingFormat}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {exportingFormat === 'xlsx' ? 'Exporting...' : 'Excel'}
          </button>

          <button
            type="button"
            disabled={!!exportingFormat}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary"
          >
            <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            {exportingFormat === 'csv' ? 'Exporting...' : 'CSV'}
          </button>

          <button
            type="button"
            disabled={!!exportingFormat}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-brand"
          >
            <FileText className="w-4 h-4" />
            {exportingFormat === 'pdf'
              ? 'Generating PDF...'
              : viewMode === 'charts'
              ? 'Download Charts PDF'
              : viewMode === 'table'
              ? 'Download Table PDF'
              : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Master-Detail Layout: Left Report Selector + Right Live Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation List */}
        <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-20">
          <div className="surface-card p-2">
            <p className="px-3 py-2 text-xs font-semibold text-slate-400">Available reports</p>
            <nav className="space-y-0.5" aria-label="Report list">
              {REPORT_DEFINITIONS.map((rep) => {
                const Icon = rep.icon;
                const isSelected = selectedReport === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReport(rep.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm transition-colors ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-brand-500 text-white dark:text-slate-950 font-semibold shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected
                          ? 'text-brand-400 dark:text-slate-950'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span className="truncate">{rep.title}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {savedPresets.length > 0 && (
            <div className="surface-card p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5 text-brand-500" />
                Saved views
              </p>
              <div className="space-y-1">
                {savedPresets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => applySavedPreset(p)}
                      className="font-medium text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 truncate text-left"
                    >
                      {p.name}
                    </button>
                    {canSavePreset && (
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(p.id)}
                        aria-label={`Delete preset ${p.name}`}
                        className="text-slate-400 hover:text-rose-500 shrink-0 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Right Detail Workspace */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
          {/* Context-Aware Filter Strip — Only Shows Relevant Controls */}
          <div className="surface-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[165px] flex-1 sm:flex-none">
                <label className="field-label">Date range</label>
                <select
                  value={preset}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPreset(next);
                    if (next === 'custom' && (!startDate || !endDate)) {
                      const end = new Date();
                      const start = new Date();
                      start.setDate(start.getDate() - 29);
                      setStartDate(start.toISOString().slice(0, 10));
                      setEndDate(end.toISOString().slice(0, 10));
                    }
                  }}
                  className="input-field py-2 text-xs"
                >
                  <option value="all">All time</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="this_month">This month</option>
                  <option value="last_month">Last month</option>
                  <option value="this_quarter">This quarter</option>
                  <option value="this_year">This year</option>
                  <option value="custom">Custom range</option>
                </select>
              </div>

              {preset === 'custom' && (
                <div className="flex items-end gap-2">
                  <div>
                    <label className="field-label">From</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="input-field py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="field-label">To</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="input-field py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {filterSupport.channel && (
                <div className="min-w-[155px] flex-1 sm:flex-none">
                  <label className="field-label">Channel</label>
                  <select
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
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
              )}

              {filterSupport.stage && (
                <div className="min-w-[155px] flex-1 sm:flex-none">
                  <label className="field-label">Stage</label>
                  <select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    className="input-field py-2 text-xs"
                  >
                    <option value="">All stages</option>
                    {stages.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {filterSupport.officer && (
                <div className="min-w-[155px] flex-1 sm:flex-none">
                  <label className="field-label">Team member</label>
                  <select
                    value={officerFilter}
                    onChange={(e) => setOfficerFilter(e.target.value)}
                    className="input-field py-2 text-xs"
                  >
                    <option value="">All officers</option>
                    {officers.map((off) => (
                      <option key={off._id} value={off._id}>
                        {off.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {filterSupport.serviceInterest && (
                <div className="min-w-[155px] flex-1 sm:flex-none">
                  <label className="field-label">Service</label>
                  <select
                    value={serviceFilter}
                    onChange={(e) => setServiceFilter(e.target.value)}
                    className="input-field py-2 text-xs"
                  >
                    <option value="">All services</option>
                    {serviceTypes.map((srv) => (
                      <option key={srv} value={srv}>
                        {srv}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Live Report Preview */}
          {loading || !reportData ? (
            <div className="h-80 surface-card animate-pulse" />
          ) : (
            <div className="surface-card overflow-hidden">
              <div className="p-6 border-b border-slate-100 dark:border-slate-800/80 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {reportData.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {reportData.subtitle || activeDef?.shortDesc}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap shrink-0">
                    <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs">
                      {(
                        [
                          { key: 'both', label: 'Charts & Table' },
                          { key: 'charts', label: 'Charts' },
                          { key: 'table', label: 'Table' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setViewMode(opt.key)}
                          className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                            viewMode === opt.key
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {reportData.rows?.length || 0} rows ·{' '}
                      {new Date(reportData.generatedAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                {reportData.highlights && reportData.highlights.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
                    {reportData.highlights.map((h: any, idx: number) => {
                      const tintClasses = [
                        'card-tint-brand',
                        'card-tint-emerald',
                        'card-tint-sky',
                        'card-tint-violet',
                        'card-tint-amber',
                      ];
                      return (
                        <div
                          key={idx}
                          className={`${tintClasses[idx % tintClasses.length]} p-3.5`}
                        >
                          <p className="text-xs text-slate-500 dark:text-slate-400">{h.label}</p>
                          <p className="text-base font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                            {h.value}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {viewMode !== 'table' && (
                  <div ref={chartsContainerRef}>
                    <ReportVisualizations reportType={selectedReport} reportData={reportData} />
                  </div>
                )}
              </div>

              {viewMode !== 'charts' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
                      {(reportData.columns || []).map((col: any) => (
                        <th
                          key={col.key}
                          className={`py-3.5 px-4 ${
                            col.align === 'right'
                              ? 'text-right'
                              : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs tabular-nums">
                    {(reportData.rows || []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={(reportData.columns || []).length}
                          className="p-10 text-center text-sm text-slate-500"
                        >
                          No records match the current report filters.
                        </td>
                      </tr>
                    ) : (
                      (reportData.rows || []).map((row: any, rIdx: number) => (
                        <tr
                          key={rIdx}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          {(reportData.columns || []).map((col: any) => (
                            <td
                              key={col.key}
                              className={`py-3.5 px-4 ${
                                col.align === 'right'
                                  ? 'text-right font-medium text-slate-800 dark:text-slate-200'
                                  : col.align === 'center'
                                  ? 'text-center'
                                  : 'text-left text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {row[col.key] !== undefined && row[col.key] !== null
                                ? String(row[col.key])
                                : '—'}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Save Filter Preset Modal */}
      <Modal
        isOpen={presetModalOpen}
        onClose={() => setPresetModalOpen(false)}
        title="Save report view"
        subtitle="Reuse this report and filter selection later with one click."
      >
        <form onSubmit={handleSavePreset} className="space-y-4">
          <div>
            <label className="field-label">View name *</label>
            <input
              type="text"
              required
              autoFocus
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="input-field"
              placeholder="e.g. Monthly Google & Facebook ROI"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPresetModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              Save view
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
