import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  MessageSquareText,
  Send,
  Users,
  History,
  ShieldCheck,
  AlertTriangle,
  Search,
  RefreshCw,
  Settings,
  Sparkles,
  CheckCircle2,
  XCircle,
  Clock,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Plus,
  Pencil,
  Trash2,
  BookmarkPlus,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  BulkSmsPreview,
  Lead,
  SmsGatewayStatus,
  SmsMessageItem,
  SmsSummary,
  SmsTemplateItem,
} from '../../types';
import { SmsTemplateModal } from '../../components/sms/SmsTemplateModal';
import { DeleteSmsHistoryModal } from '../../components/sms/DeleteSmsHistoryModal';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import {
  calculateSmsMetrics,
  formatHubtelMsisdn,
  SMS_TEMPLATE_CATEGORIES,
} from '../../utils/sms';

type SmsTab = 'single' | 'bulk' | 'templates' | 'history';

export const SmsPage: React.FC = () => {
  const { user, settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const canSendSingle = hasRole('admin', 'manager', 'officer');
  const canSendBulk = hasRole('admin', 'manager');
  const canDeleteHistory = hasRole('admin', 'manager');
  const canManageTemplates = hasRole('admin', 'manager', 'officer');
  const currencySymbol = settings?.currencySymbol || '₵';

  const initialTabParam = searchParams.get('tab') as SmsTab | null;
  const resolveInitialTab = (): SmsTab => {
    if (initialTabParam === 'templates') return 'templates';
    if (initialTabParam === 'history') return 'history';
    if (initialTabParam === 'bulk' && canSendBulk) return 'bulk';
    if (initialTabParam === 'single' && canSendSingle) return 'single';
    return canSendSingle ? 'single' : 'history';
  };

  const [activeTab, setActiveTabState] = useState<SmsTab>(resolveInitialTab);
  const setActiveTab = useCallback(
    (tab: SmsTab) => {
      setActiveTabState(tab);
      setSearchParams(tab === 'single' ? {} : { tab }, { replace: true });
    },
    [setSearchParams]
  );

  const [gatewayStatus, setGatewayStatus] = useState<SmsGatewayStatus | null>(null);

  // Saved customizable SMS templates
  const [templates, setTemplates] = useState<SmsTemplateItem[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState('');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SmsTemplateItem | null>(null);
  const [templateInitialBody, setTemplateInitialBody] = useState('');
  const [selectedSingleTplId, setSelectedSingleTplId] = useState<string | null>(null);
  const [selectedBulkTplId, setSelectedBulkTplId] = useState<string | null>(null);

  // Shared leads directory
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  // History state
  const [messages, setMessages] = useState<SmsMessageItem[]>([]);
  const [summary, setSummary] = useState<SmsSummary>({
    totalMessages: 0,
    sentCount: 0,
    simulatedCount: 0,
    failedCount: 0,
    totalSegments: 0,
    totalCost: 0,
  });
  const [historyMeta, setHistoryMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [deleteHistoryOpen, setDeleteHistoryOpen] = useState(false);

  // 1-to-1 composer state
  const [singleTargetMode, setSingleTargetMode] = useState<'lead' | 'custom'>('lead');
  const [leadSearch, setLeadSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [customName, setCustomName] = useState('');
  const [singleContent, setSingleContent] = useState('');
  const [sendingSingle, setSendingSingle] = useState(false);

  // Bulk composer state (Managers & Admins only)
  const [bulkMode, setBulkMode] = useState<'filters' | 'manual'>('filters');
  const [bulkStage, setBulkStage] = useState('');
  const [bulkService, setBulkService] = useState('');
  const [bulkLeadSearch, setBulkLeadSearch] = useState('');
  const [selectedBulkLeadIds, setSelectedBulkLeadIds] = useState<string[]>([]);
  const [bulkContent, setBulkContent] = useState('');
  const [bulkPreview, setBulkPreview] = useState<BulkSmsPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [sendingBulk, setSendingBulk] = useState(false);

  const stages = settings?.pipelineStages || [];
  const serviceTypes = settings?.serviceTypes || [];

  const fetchGatewayStatus = useCallback(async () => {
    try {
      const res = await apiClient.get('/sms/status');
      setGatewayStatus(res.data.data);
    } catch {
      // ignore non-blocking status load
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const params: Record<string, string | number> = {
        page: historyPage,
        limit: 20,
      };
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.sendType = typeFilter;

      const res = await apiClient.get('/sms/messages', { params });
      setMessages(res.data.data?.messages || []);
      if (res.data.data?.summary) setSummary(res.data.data.summary);
      if (res.data.meta) setHistoryMeta(res.data.meta);
    } catch (err) {
      showToast('Failed to load SMS history', 'error', getErrorMessage(err));
    } finally {
      setLoadingHistory(false);
    }
  }, [historyPage, searchTerm, statusFilter, typeFilter, showToast]);

  const fetchDirectory = useCallback(async () => {
    if (!canSendSingle) return;
    setLoadingDirectory(true);
    try {
      const leadsRes = await apiClient.get('/leads', { params: { limit: 250 } });
      const allLeads: Lead[] = leadsRes.data.data || [];
      setLeads(allLeads);
    } catch {
      // ignore if user has restricted lead list
    } finally {
      setLoadingDirectory(false);
    }
  }, [canSendSingle]);

  const fetchTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      const res = await apiClient.get('/sms/templates');
      setTemplates(Array.isArray(res.data.data) ? res.data.data : []);
    } catch {
      // non-blocking template load
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  useEffect(() => {
    fetchGatewayStatus();
    fetchDirectory();
    fetchTemplates();
  }, [fetchGatewayStatus, fetchDirectory, fetchTemplates]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const canModifyTemplate = useCallback(
    (tpl: SmsTemplateItem) => {
      if (hasRole('admin', 'manager')) return true;
      if (hasRole('officer') && tpl.createdBy?._id && tpl.createdBy._id === user?._id) {
        return true;
      }
      return false;
    },
    [hasRole, user?._id]
  );

  const openCreateTemplate = (prefillBody = '') => {
    setEditingTemplate(null);
    setTemplateInitialBody(prefillBody);
    setTemplateModalOpen(true);
  };

  const openEditTemplate = (tpl: SmsTemplateItem) => {
    setEditingTemplate(tpl);
    setTemplateInitialBody('');
    setTemplateModalOpen(true);
  };

  const handleDeleteTemplate = async (tpl: SmsTemplateItem) => {
    if (!window.confirm(`Delete SMS template "${tpl.name}"?`)) return;
    try {
      await apiClient.delete(`/sms/templates/${tpl._id}`);
      setTemplates((prev) => prev.filter((item) => item._id !== tpl._id));
      showToast('Template deleted', 'info', `"${tpl.name}" was removed.`);
    } catch (err) {
      showToast('Failed to delete template', 'error', getErrorMessage(err));
    }
  };

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (templateCategoryFilter && tpl.category !== templateCategoryFilter) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.body.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      );
    });
  }, [templates, templateSearch, templateCategoryFilter]);

  // Leads the current user is allowed to message 1-to-1
  const eligibleSingleLeads = useMemo(() => {
    const base = hasRole('officer')
      ? leads.filter((l) => !l.assignedTo || l.assignedTo._id === user?._id)
      : leads;
    const q = leadSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (l) =>
        l.contactName.toLowerCase().includes(q) ||
        l.phone.includes(q) ||
        (l.company || '').toLowerCase().includes(q) ||
        l.leadNumber.toLowerCase().includes(q)
    );
  }, [leads, leadSearch, hasRole, user?._id]);

  const selectedLead = useMemo(
    () => leads.find((l) => l._id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  const singleMetrics = useMemo(() => calculateSmsMetrics(singleContent), [singleContent]);
  const bulkMetrics = useMemo(() => calculateSmsMetrics(bulkContent), [bulkContent]);

  const customMsisdn = useMemo(() => formatHubtelMsisdn(customPhone), [customPhone]);
  const selectedLeadMsisdn = useMemo(
    () => (selectedLead ? formatHubtelMsisdn(selectedLead.phone) : null),
    [selectedLead]
  );

  const filteredManualBulkLeads = useMemo(() => {
    const q = bulkLeadSearch.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        l.contactName.toLowerCase().includes(q) ||
        l.phone.includes(q) ||
        (l.company || '').toLowerCase().includes(q) ||
        l.stage.toLowerCase().includes(q)
    );
  }, [leads, bulkLeadSearch]);

  const buildBulkPayload = useCallback(() => {
    if (bulkMode === 'manual') {
      return {
        leadIds: selectedBulkLeadIds,
        content: bulkContent.trim(),
      };
    }
    const filters: Record<string, string> = {};
    if (bulkStage) filters.stage = bulkStage;
    if (bulkService) filters.serviceInterest = bulkService;
    return {
      filters,
      content: bulkContent.trim(),
    };
  }, [
    bulkMode,
    selectedBulkLeadIds,
    bulkStage,
    bulkService,
    bulkContent,
  ]);

  const handlePreviewBulk = useCallback(async () => {
    if (!canSendBulk) return;
    if (bulkMode === 'manual' && selectedBulkLeadIds.length === 0) {
      setBulkPreview(null);
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await apiClient.post('/sms/bulk/preview', buildBulkPayload());
      setBulkPreview(res.data.data);
    } catch (err) {
      showToast('Preview failed', 'error', getErrorMessage(err));
      setBulkPreview(null);
    } finally {
      setLoadingPreview(false);
    }
  }, [canSendBulk, bulkMode, selectedBulkLeadIds.length, buildBulkPayload, showToast]);

  // Auto-preview audience when bulk tab is open and filters/selection change
  useEffect(() => {
    if (activeTab !== 'bulk' || !canSendBulk) return;
    const timer = setTimeout(() => {
      handlePreviewBulk();
    }, 300);
    return () => clearTimeout(timer);
  }, [activeTab, canSendBulk, handlePreviewBulk]);

  const handleSendSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = singleContent.trim();
    if (!trimmed) return;

    if (singleTargetMode === 'lead' && !selectedLeadId) {
      showToast('Select a lead first', 'error');
      return;
    }
    if (singleTargetMode === 'custom' && !customMsisdn) {
      showToast('Enter a valid 10-digit Ghana phone number', 'error');
      return;
    }

    setSendingSingle(true);
    try {
      const payload =
        singleTargetMode === 'lead'
          ? { leadId: selectedLeadId, content: trimmed }
          : {
              phone: customPhone.trim(),
              recipientName: customName.trim() || undefined,
              content: trimmed,
            };

      const res = await apiClient.post('/sms/send', payload);
      const mode = res.data.data?.mode;
      showToast(
        mode === 'sandbox' ? 'SMS simulated (Sandbox)' : 'SMS sent via Hubtel',
        'success',
        singleTargetMode === 'lead'
          ? 'Message logged in SMS History and the lead activity timeline.'
          : 'Message logged in SMS History.'
      );
      setSingleContent('');
      if (singleTargetMode === 'custom') {
        setCustomPhone('');
        setCustomName('');
      }
      setHistoryPage(1);
      fetchHistory();
    } catch (err) {
      showToast('SMS delivery failed', 'error', getErrorMessage(err));
      fetchHistory();
    } finally {
      setSendingSingle(false);
    }
  };

  const handleSendBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = bulkContent.trim();
    if (!trimmed) return;

    if (!bulkPreview || bulkPreview.recipientCount === 0) {
      showToast('No eligible recipients matched', 'error');
      return;
    }

    const modeLabel =
      gatewayStatus?.mode === 'live' ? 'LIVE via Hubtel (uses SMS credits)' : 'in Hubtel Sandbox mode';
    if (
      !window.confirm(
        `Send this SMS ${modeLabel} to ${bulkPreview.recipientCount} customer(s) (~${bulkPreview.totalSegments} total SMS segments)?`
      )
    ) {
      return;
    }

    setSendingBulk(true);
    try {
      const res = await apiClient.post('/sms/bulk', buildBulkPayload());
      const data = res.data.data;
      showToast(
        data.mode === 'sandbox' ? 'Bulk SMS simulated' : 'Bulk SMS submitted to Hubtel',
        'success',
        `${data.recipientCount} customer(s) processed (${data.totalSegments} total segments). Activities auto-logged on each lead.`
      );
      setBulkContent('');
      setSelectedBulkLeadIds([]);
      setActiveTab('history');
      setHistoryPage(1);
      fetchHistory();
    } catch (err) {
      showToast('Bulk SMS failed', 'error', getErrorMessage(err));
      fetchHistory();
    } finally {
      setSendingBulk(false);
    }
  };

  const toggleManualLead = (id: string) => {
    setSelectedBulkLeadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Gateway Status */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <MessageSquareText className="w-6 h-6 text-brand-500" />
            Customer SMS
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {canSendBulk
              ? 'Send 1-to-1 or bulk customer SMS via Hubtel and track delivery logs across your team.'
              : canSendSingle
                ? 'Send 1-to-1 Hubtel SMS messages to your assigned leads with automatic activity logging.'
                : 'View outbound customer SMS delivery logs and activity summaries.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {gatewayStatus && (
            <>
              <span className="text-xs font-mono px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                Sender ID: {gatewayStatus.senderId}
              </span>
              {gatewayStatus.mode === 'live' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Hubtel Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Hubtel Sandbox Mode
                </span>
              )}
            </>
          )}
          {hasRole('admin', 'manager') && (
            <Link
              to="/admin/settings"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-secondary"
            >
              <Settings className="w-3.5 h-3.5" />
              SMS Settings
            </Link>
          )}
        </div>
      </div>

      {/* Sandbox Banner when credentials are not configured yet */}
      {gatewayStatus && !gatewayStatus.configured && (
        <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
              <p className="font-semibold text-sm">Hubtel Sandbox Simulation is active</p>
              <p className="leading-relaxed">
                Messages are logged and auto-recorded on lead timelines without charging real SMS credits. To deliver real SMS to Ghanaian phones, add{' '}
                <code className="font-mono px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60">
                  HUBTEL_CLIENT_ID
                </code>{' '}
                and{' '}
                <code className="font-mono px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60">
                  HUBTEL_CLIENT_SECRET
                </code>{' '}
                to <code className="font-mono">server/.env</code> and restart the server.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <p className="text-xs font-medium text-slate-500">Total SMS Logged</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {summary.totalMessages}
          </p>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {summary.totalSegments} SMS segment{summary.totalSegments === 1 ? '' : 's'}
          </p>
        </div>

        <div className="surface-card p-4">
          <p className="text-xs font-medium text-slate-500">Sent Live (Hubtel)</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {summary.sentCount}
          </p>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {summary.totalCost > 0
              ? `Est. spend: ${formatCurrency(summary.totalCost, currencySymbol)}`
              : 'Submitted to gateway'}
          </p>
        </div>

        <div className="surface-card p-4">
          <p className="text-xs font-medium text-slate-500">Simulated (Sandbox)</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {summary.simulatedCount}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">No carrier charge</p>
        </div>

        <div className="surface-card p-4">
          <p className="text-xs font-medium text-slate-500">Failed Deliveries</p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {summary.failedCount}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Check error details in log</p>
        </div>
      </div>

      {/* Main Workspace Tabs */}
      <div className="surface-card overflow-hidden">
        <div className="flex border-b border-slate-100 dark:border-slate-800/80 px-6 pt-3 gap-6 overflow-x-auto">
          {canSendSingle && (
            <button
              type="button"
              onClick={() => setActiveTab('single')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
                activeTab === 'single'
                  ? 'border-brand-500 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Send className="w-4 h-4" />
              Send 1-to-1 SMS
            </button>
          )}

          {canSendBulk && (
            <button
              type="button"
              onClick={() => setActiveTab('bulk')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
                activeTab === 'bulk'
                  ? 'border-brand-500 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-4 h-4" />
              Bulk SMS
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === 'templates'
                ? 'border-brand-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            Templates ({templates.length})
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
            SMS History ({summary.totalMessages})
          </button>
        </div>

        {/* TAB 1: 1-to-1 SMS */}
        {activeTab === 'single' && canSendSingle && (
          <form onSubmit={handleSendSingle} className="p-6 space-y-5 max-w-3xl">
            {canSendBulk && (
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
                <button
                  type="button"
                  onClick={() => setSingleTargetMode('lead')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    singleTargetMode === 'lead'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Select a lead
                </button>
                <button
                  type="button"
                  onClick={() => setSingleTargetMode('custom')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    singleTargetMode === 'custom'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Direct phone number
                </button>
              </div>
            )}

            {singleTargetMode === 'lead' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="field-label">Filter leads</label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={leadSearch}
                        onChange={(e) => setLeadSearch(e.target.value)}
                        placeholder="Search by name, phone, company..."
                        className="input-field pl-9"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Recipient lead *</label>
                    <select
                      required
                      value={selectedLeadId}
                      onChange={(e) => setSelectedLeadId(e.target.value)}
                      disabled={loadingDirectory}
                      className="input-field"
                    >
                      <option value="">
                        {loadingDirectory
                          ? 'Loading leads...'
                          : eligibleSingleLeads.length === 0
                            ? 'No eligible leads found'
                            : `Choose from ${eligibleSingleLeads.length} lead(s)...`}
                      </option>
                      {eligibleSingleLeads.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.contactName} ({l.phone}){l.company ? ` — ${l.company}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedLead && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Smartphone className="w-4 h-4 text-sky-500 shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {selectedLead.contactName}
                        </span>{' '}
                        <span className="text-slate-500 tabular-nums">
                          · {selectedLead.phone}{' '}
                          {selectedLeadMsisdn ? `(+${selectedLeadMsisdn})` : '(Invalid format)'}
                        </span>
                      </div>
                    </div>
                    <Link
                      to={`/leads/${selectedLead._id}`}
                      className="text-brand-600 dark:text-brand-400 font-semibold hover:underline shrink-0"
                    >
                      Open lead
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="field-label">Recipient phone (10 digits) *</label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    inputMode="numeric"
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="e.g. 0248112233"
                    className="input-field tabular-nums"
                  />
                  <p className="text-xs text-slate-400 mt-1">
                    {customMsisdn
                      ? `Hubtel MSISDN: +${customMsisdn}`
                      : 'Enter a 10-digit Ghana mobile number starting with 0.'}
                  </p>
                </div>

                <div>
                  <label className="field-label">Customer name (optional)</label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Kwesi Mensah"
                    className="input-field"
                  />
                </div>
              </div>
            )}

            {/* Customizable Quick Starters */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand-500" />
                  Quick message starters
                </p>
                <div className="flex items-center gap-2.5">
                  {canManageTemplates && singleContent.trim() && (
                    <button
                      type="button"
                      onClick={() => openCreateTemplate(singleContent.trim())}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Save as template
                    </button>
                  )}
                  {canManageTemplates && (
                    <button
                      type="button"
                      onClick={() => openCreateTemplate('')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('templates')}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Manage
                  </button>
                </div>
              </div>

              {templates.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No saved templates yet. Click &ldquo;New&rdquo; to create your first reusable SMS starter.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {templates.map((tpl) => {
                    const isActive = selectedSingleTplId === tpl._id;
                    return (
                      <button
                        key={tpl._id}
                        type="button"
                        onClick={() => {
                          setSelectedSingleTplId(tpl._id);
                          setSingleContent(tpl.body);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          isActive
                            ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-400 dark:border-brand-600 ring-1 ring-brand-500/30'
                            : 'bg-slate-100 hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-800/80 dark:hover:bg-brand-950/50 dark:text-slate-300 dark:hover:text-brand-300 border-slate-200/70 dark:border-slate-700'
                        }`}
                      >
                        {tpl.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Composer */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="field-label mb-0">Message *</label>
                <span className="text-xs text-slate-500 tabular-nums">
                  {singleMetrics.characters} chars ·{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {singleMetrics.segments} SMS {singleMetrics.segments === 1 ? 'segment' : 'segments'}
                  </strong>{' '}
                  ({singleMetrics.encoding})
                </span>
              </div>
              <textarea
                rows={4}
                required
                maxLength={918}
                value={singleContent}
                onChange={(e) => setSingleContent(e.target.value)}
                placeholder="Type your customer SMS message..."
                className="input-field"
              />
              {singleMetrics.encoding === 'Unicode' && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5">
                  Unicode characters (like ₵ or emojis) reduce each SMS segment from 160 to 70 characters.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-400">
                {singleTargetMode === 'lead'
                  ? 'Sending automatically logs an SMS activity on the lead profile.'
                  : 'Direct messages are saved in SMS History.'}
              </p>
              <button
                type="submit"
                disabled={
                  sendingSingle ||
                  !singleContent.trim() ||
                  (singleTargetMode === 'lead' ? !selectedLeadMsisdn : !customMsisdn)
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold btn-brand disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sendingSingle
                  ? 'Sending...'
                  : gatewayStatus?.mode === 'sandbox'
                    ? 'Send SMS (Sandbox)'
                    : 'Send SMS'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: BULK SMS (Managers & Admins Only) */}
        {activeTab === 'bulk' && canSendBulk && (
          <form onSubmit={handleSendBulk} className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-5">
              {/* Target Mode */}
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
                <button
                  type="button"
                  onClick={() => setBulkMode('filters')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    bulkMode === 'filters'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Filter audience
                </button>
                <button
                  type="button"
                  onClick={() => setBulkMode('manual')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    bulkMode === 'manual'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Pick specific leads ({selectedBulkLeadIds.length})
                </button>
              </div>

              {bulkMode === 'filters' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="field-label">Pipeline stage</label>
                    <select
                      value={bulkStage}
                      onChange={(e) => setBulkStage(e.target.value)}
                      className="input-field"
                    >
                      <option value="">All stages</option>
                      {stages.map((st) => (
                        <option key={st.name} value={st.name}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="field-label">Service interest</label>
                    <select
                      value={bulkService}
                      onChange={(e) => setBulkService(e.target.value)}
                      className="input-field"
                    >
                      <option value="">All services</option>
                      {serviceTypes.map((srv) => (
                        <option key={srv} value={srv}>
                          {srv}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={bulkLeadSearch}
                        onChange={(e) => setBulkLeadSearch(e.target.value)}
                        placeholder="Search leads to select..."
                        className="input-field pl-9 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBulkLeadIds(filteredManualBulkLeads.map((l) => l._id))
                      }
                      className="px-3 py-2 rounded-xl text-xs font-semibold btn-secondary shrink-0"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBulkLeadIds([])}
                      className="px-3 py-2 rounded-xl text-xs font-semibold btn-secondary shrink-0"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredManualBulkLeads.length === 0 ? (
                      <p className="text-xs text-slate-400 p-4 text-center">No leads found.</p>
                    ) : (
                      filteredManualBulkLeads.map((lead) => {
                        const checked = selectedBulkLeadIds.includes(lead._id);
                        return (
                          <label
                            key={lead._id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-900/60 cursor-pointer text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleManualLead(lead._id)}
                                className="rounded border-slate-300 text-brand-500 focus:ring-brand-500"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                  {lead.contactName}
                                  {lead.company ? (
                                    <span className="font-normal text-slate-500">
                                      {' '}
                                      · {lead.company}
                                    </span>
                                  ) : null}
                                </p>
                                <p className="text-slate-400 tabular-nums">
                                  {lead.phone} · {lead.stage}
                                </p>
                              </div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Saved Quick Starters for Bulk */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-500" />
                    Quick message starters
                  </p>
                  <div className="flex items-center gap-2.5">
                    {bulkContent.trim() && (
                      <button
                        type="button"
                        onClick={() => openCreateTemplate(bulkContent.trim())}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        Save as template
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('templates')}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Manage
                    </button>
                  </div>
                </div>
                {templates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {templates.map((tpl) => {
                      const isActive = selectedBulkTplId === tpl._id;
                      return (
                        <button
                          key={tpl._id}
                          type="button"
                          onClick={() => {
                            setSelectedBulkTplId(tpl._id);
                            setBulkContent(tpl.body);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            isActive
                              ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-400 dark:border-brand-600 ring-1 ring-brand-500/30'
                              : 'bg-slate-100 hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-800/80 dark:hover:bg-brand-950/50 dark:text-slate-300 dark:hover:text-brand-300 border-slate-200/70 dark:border-slate-700'
                          }`}
                        >
                          {tpl.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bulk Composer */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="field-label mb-0">Broadcast message *</label>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {bulkMetrics.characters} chars · {bulkMetrics.segments} seg/recipient ({bulkMetrics.encoding})
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={918}
                  value={bulkContent}
                  onChange={(e) => setBulkContent(e.target.value)}
                  placeholder="Hello, ODG Solutions has a special offer on GPS Vehicle Tracking and IT Support this week..."
                  className="input-field"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handlePreviewBulk}
                  disabled={loadingPreview}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-secondary"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {loadingPreview ? 'Refreshing...' : 'Refresh preview'}
                </button>
                <button
                  type="submit"
                  disabled={
                    sendingBulk ||
                    !bulkContent.trim() ||
                    !bulkPreview ||
                    bulkPreview.recipientCount === 0
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold btn-brand disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {sendingBulk
                    ? 'Dispatching...'
                    : `Send to ${bulkPreview?.recipientCount || 0} customer(s)`}
                </button>
              </div>
            </div>

            {/* Right Column: Live Audience Preview */}
            <div className="lg:col-span-5">
              <div className="p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Audience preview
                  </h3>
                  {loadingPreview && (
                    <span className="text-xs text-slate-400">Calculating...</span>
                  )}
                </div>

                {bulkPreview ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <p className="text-[11px] text-slate-400">Eligible recipients</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                          {bulkPreview.recipientCount}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <p className="text-[11px] text-slate-400">Est. total segments</p>
                        <p className="text-xl font-bold text-brand-600 dark:text-brand-400 tabular-nums mt-0.5">
                          {bulkPreview.totalSegments}
                        </p>
                      </div>
                    </div>

                    {(bulkPreview.skippedDuplicateCount > 0 ||
                      bulkPreview.skippedInvalidCount > 0) && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        Skipped: {bulkPreview.skippedDuplicateCount} duplicate phone(s),{' '}
                        {bulkPreview.skippedInvalidCount} invalid phone number(s).
                      </p>
                    )}

                    {bulkContent.trim() && (
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Message preview
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {bulkContent.trim()}
                        </p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Matched recipients ({bulkPreview.recipientsPreview.length}
                        {bulkPreview.recipientCount > bulkPreview.recipientsPreview.length
                          ? ` of ${bulkPreview.recipientCount}`
                          : ''}
                        )
                      </p>
                      <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                        {bulkPreview.recipientsPreview.length === 0 ? (
                          <p className="text-xs text-slate-400 py-3 text-center">
                            No eligible recipients match the current selection.
                          </p>
                        ) : (
                          bulkPreview.recipientsPreview.map((r) => (
                            <div
                              key={r.leadId}
                              className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {r.contactName}
                              </span>
                              <span className="text-slate-400 tabular-nums shrink-0">
                                {r.phone}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Choose filters or select leads to preview matched recipients before sending.
                  </p>
                )}
              </div>
            </div>
          </form>
        )}

        {/* TAB 3: SAVED SMS TEMPLATES */}
        {activeTab === 'templates' && (
          <div className="p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={templateSearch}
                    onChange={(e) => setTemplateSearch(e.target.value)}
                    placeholder="Search templates by name or wording..."
                    className="input-field pl-9 py-2 text-xs"
                  />
                </div>
                <select
                  value={templateCategoryFilter}
                  onChange={(e) => setTemplateCategoryFilter(e.target.value)}
                  className="input-field py-2 text-xs w-auto"
                >
                  <option value="">All categories</option>
                  {SMS_TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {canManageTemplates && (
                <button
                  type="button"
                  onClick={() => openCreateTemplate('')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-brand self-start md:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  New template
                </button>
              )}
            </div>

            {loadingTemplates ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-36 rounded-2xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <FileText className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {templates.length === 0 ? 'No SMS templates saved yet' : 'No matching templates'}
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Create reusable message starters for faster 1-to-1 and bulk customer SMS.
                </p>
                {canManageTemplates && (
                  <button
                    type="button"
                    onClick={() => openCreateTemplate('')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-brand"
                  >
                    <Plus className="w-4 h-4" />
                    Create your first template
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTemplates.map((tpl) => {
                  const tplMetrics = calculateSmsMetrics(tpl.body);
                  const editable = canModifyTemplate(tpl);
                  return (
                    <div
                      key={tpl._id}
                      className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {tpl.name}
                            </h3>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">
                                {tpl.category}
                              </span>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {tplMetrics.characters} chars · {tplMetrics.segments} seg ({tplMetrics.encoding})
                              </span>
                            </div>
                          </div>

                          {editable && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditTemplate(tpl)}
                                title="Edit template"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTemplate(tpl)}
                                title="Delete template"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-white dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800/80">
                          {tpl.body}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                        <span className="text-[11px] text-slate-400 truncate">
                          {tpl.createdBy?.name ? `By ${tpl.createdBy.name}` : 'Starter template'}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {canSendSingle && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSingleTplId(tpl._id);
                                setSingleContent(tpl.body);
                                setActiveTab('single');
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold btn-secondary"
                            >
                              Use in 1-to-1
                            </button>
                          )}
                          {canSendBulk && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBulkTplId(tpl._id);
                                setBulkContent(tpl.body);
                                setActiveTab('bulk');
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-brand-50 hover:bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:hover:bg-brand-950 dark:text-brand-300 border border-brand-200/70 dark:border-brand-800/70 transition-colors"
                            >
                              Use in Bulk
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SMS HISTORY */}
        {activeTab === 'history' && (
          <div className="p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setHistoryPage(1);
                  }}
                  placeholder="Search recipient, phone, message content, or Hubtel ID..."
                  className="input-field pl-9 py-2 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="input-field py-2 text-xs w-auto"
                >
                  <option value="">All statuses</option>
                  <option value="sent">Sent (Live)</option>
                  <option value="simulated">Simulated</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="input-field py-2 text-xs w-auto"
                >
                  <option value="">All types</option>
                  <option value="single">1-to-1</option>
                  <option value="bulk">Bulk</option>
                </select>

                <button
                  type="button"
                  onClick={fetchHistory}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold btn-secondary"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
                  Refresh
                </button>

                {canDeleteHistory && (
                  <button
                    type="button"
                    onClick={() => setDeleteHistoryOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border border-rose-200/80 dark:border-rose-900/70 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete by date
                  </button>
                )}
              </div>
            </div>

            {loadingHistory ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                ))}
              </div>
            ) : messages.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <MessageSquareText className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  No SMS messages logged yet
                </p>
                <p className="text-xs text-slate-400">
                  Messages sent from Lead profiles or the SMS Center will appear here.
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="py-3 pr-4">Recipient</th>
                        <th className="py-3 pr-4">Message</th>
                        <th className="py-3 pr-4">Type</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Sent by</th>
                        <th className="py-3 text-right">Sent at</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                      {messages.map((msg) => (
                        <tr
                          key={msg._id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                        >
                          <td className="py-3 pr-4 align-top">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {msg.lead ? (
                                <Link
                                  to={`/leads/${msg.lead._id}`}
                                  className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline"
                                >
                                  {msg.recipientName}
                                </Link>
                              ) : (
                                msg.recipientName
                              )}
                            </div>
                            <div className="text-slate-400 tabular-nums mt-0.5">
                              {msg.recipientPhone}
                              {msg.lead?.leadNumber ? ` · ${msg.lead.leadNumber}` : ''}
                            </div>
                          </td>

                          <td className="py-3 pr-4 align-top max-w-sm">
                            <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                              {msg.content}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                              From <span className="font-mono">{msg.senderId}</span> ·{' '}
                              {msg.segments} seg ({msg.encoding})
                              {msg.providerMessageId ? ` · ID: ${msg.providerMessageId.slice(0, 14)}…` : ''}
                            </p>
                          </td>

                          <td className="py-3 pr-4 align-top">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                              {msg.sendType === 'single' ? '1-to-1' : 'Bulk'}
                            </span>
                          </td>

                          <td className="py-3 pr-4 align-top">
                            {msg.status === 'sent' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Sent
                              </span>
                            )}
                            {msg.status === 'simulated' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                                <Clock className="w-3 h-3" />
                                Simulated
                              </span>
                            )}
                            {msg.status === 'failed' && (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                                  <XCircle className="w-3 h-3" />
                                  Failed
                                </span>
                                {msg.providerStatusDescription && (
                                  <p className="text-[11px] text-rose-500 max-w-[200px]">
                                    {msg.providerStatusDescription}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3 pr-4 align-top text-slate-600 dark:text-slate-300">
                            {msg.sentBy?.name || 'System'}
                          </td>

                          <td className="py-3 align-top text-right text-slate-400 tabular-nums whitespace-nowrap">
                            {formatDateTime(msg.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {historyMeta.totalPages > 1 && (
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                    <span className="tabular-nums">
                      Page {historyMeta.page} of {historyMeta.totalPages} ({historyMeta.total} total)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={historyPage <= 1}
                        onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                        className="p-1.5 rounded-lg btn-secondary disabled:opacity-40"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={historyPage >= historyMeta.totalPages}
                        onClick={() =>
                          setHistoryPage((p) => Math.min(historyMeta.totalPages, p + 1))
                        }
                        className="p-1.5 rounded-lg btn-secondary disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit SMS Template Modal */}
      <SmsTemplateModal
        isOpen={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        editingTemplate={editingTemplate}
        initialBody={templateInitialBody}
        onSaved={() => {
          fetchTemplates();
        }}
      />

      {/* Delete SMS History by Date Range Modal */}
      {canDeleteHistory && (
        <DeleteSmsHistoryModal
          isOpen={deleteHistoryOpen}
          onClose={() => setDeleteHistoryOpen(false)}
          onDeleted={() => {
            setHistoryPage(1);
            fetchHistory();
          }}
        />
      )}
    </div>
  );
};
