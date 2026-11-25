import React, { useCallback, useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Kanban,
  Table as TableIcon,
  AlertTriangle,
  ArrowUpDown,
  Phone,
  Building2,
  Eye,
  Edit3,
  Trash2,
  SlidersHorizontal,
  Upload,
  Filter,
  X,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import {
  Campaign,
  Channel,
  Lead,
  LeadPriority,
  PaginationMeta,
  User,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { CsvImportModal } from '../../components/leads/CsvImportModal';
import {
  formatCurrency,
  formatDate,
  PRIORITY_BADGES,
  STAGE_COLORS,
} from '../../utils/formatters';

export const LeadsPage: React.FC = () => {
  const { user, settings, hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canEdit = hasRole('admin', 'manager', 'officer');
  const canDelete = hasRole('admin', 'manager');
  const canReassign = hasRole('admin', 'manager');
  const canEditLead = (lead: Lead) =>
    hasRole('admin', 'manager') ||
    (hasRole('officer') && (!lead.assignedTo || lead.assignedTo._id === user?._id));
  const currencySymbol = settings?.currencySymbol || '₵';
  const captionId = useId();

  const stageConfigs = settings?.pipelineStages || [];
  const stages = stageConfigs.map((s) => s.name);
  const stageColorMap = new Map(stageConfigs.map((s) => [s.name, s.color]));
  const serviceTypes = settings?.serviceTypes?.length
    ? settings.serviceTypes
    : [
        'Vehicle Tracking',
        'Fleet Management',
        'IT Support',
        'Networking',
        'Software/Other',
      ];
  const lossReasons = settings?.lossReasons?.length
    ? settings.lossReasons
    : ['Price', 'Competitor', 'No Response', 'Not Ready', 'Other'];

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [officerFilter, setOfficerFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [staleOnly, setStaleOnly] = useState(searchParams.get('staleOnly') === 'true');
  const [showMoreFilters, setShowMoreFilters] = useState(
    searchParams.get('staleOnly') === 'true'
  );

  useEffect(() => {
    const isStale = searchParams.get('staleOnly') === 'true';
    setStaleOnly(isStale);
    if (isStale) {
      setShowMoreFilters(true);
    }
  }, [searchParams]);

  const activeExtraFilterCount = [
    channelFilter,
    officerFilter,
    serviceFilter,
    priorityFilter,
    staleOnly ? '1' : '',
  ].filter(Boolean).length;

  const hasAnyFilters = Boolean(search || stageFilter || activeExtraFilterCount > 0);

  const toggleStaleOnly = (checked: boolean) => {
    setStaleOnly(checked);
    const nextParams = new URLSearchParams(searchParams);
    if (checked) {
      nextParams.set('staleOnly', 'true');
    } else {
      nextParams.delete('staleOnly');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const clearAllFilters = () => {
    setSearch('');
    setChannelFilter('');
    setStageFilter('');
    setOfficerFilter('');
    setServiceFilter('');
    setPriorityFilter('');
    toggleStaleOnly(false);
  };

  // Sorting & Column visibility
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({
    service: true,
    channel: true,
    stage: true,
    value: true,
    priority: true,
    officer: true,
    created: true,
  });

  // Create / Edit Lead Modal
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [savingLead, setSavingLead] = useState(false);
  const [duplicates, setDuplicates] = useState<any[]>([]);

  const [contactName, setContactName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [serviceInterest, setServiceInterest] = useState('Vehicle Tracking');
  const [channelId, setChannelId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('0');
  const [actualValue, setActualValue] = useState('');
  const [priority, setPriority] = useState<LeadPriority>('Medium');
  const [stage, setStage] = useState('New Enquiry');
  const [modalLossReason, setModalLossReason] = useState('Price');
  const [modalLossNote, setModalLossNote] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [notes, setNotes] = useState('');
  const [nextFollowUpAt, setNextFollowUpAt] = useState('');

  // Stage Transition Modal (required when moving to Lost or Won)
  const [stageTransitionLead, setStageTransitionLead] = useState<Lead | null>(null);
  const [targetStage, setTargetStage] = useState('');
  const [transitionLossReason, setTransitionLossReason] = useState('Price');
  const [transitionNote, setTransitionNote] = useState('');
  const [transitionActualValue, setTransitionActualValue] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);

  // Drag state
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      apiClient.get('/channels'),
      apiClient.get('/campaigns'),
      apiClient.get('/users', { params: { limit: 100 } }),
    ])
      .then(([chRes, campRes, usrRes]) => {
        setChannels(chRes.data.data || []);
        setCampaigns(campRes.data.data || []);
        setOfficers(
          (usrRes.data.data || []).filter((u: User) =>
            ['admin', 'manager', 'officer'].includes(u.role)
          )
        );
      })
      .catch(() => {});
  }, []);

  const fetchLeads = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const res = await apiClient.get('/leads', {
          params: {
            page,
            limit: viewMode === 'kanban' ? 500 : 25,
            search: search || undefined,
            channel: channelFilter || undefined,
            stage: stageFilter || undefined,
            assignedTo: officerFilter || undefined,
            serviceInterest: serviceFilter || undefined,
            priority: priorityFilter || undefined,
            staleOnly: staleOnly ? 'true' : undefined,
            sortBy,
            sortOrder,
          },
        });
        setLeads(res.data.data || []);
        if (res.data.meta) setMeta(res.data.meta);
      } catch (err) {
        showToast('Failed to load leads', 'error', getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [
      viewMode,
      search,
      channelFilter,
      stageFilter,
      officerFilter,
      serviceFilter,
      priorityFilter,
      staleOnly,
      sortBy,
      sortOrder,
      showToast,
    ]
  );

  useEffect(() => {
    fetchLeads(1);
  }, [fetchLeads]);

  // Real-time duplicate check when phone or email changes inside modal
  useEffect(() => {
    if (!leadModalOpen) return;
    if (phone.trim().length < 6 && email.trim().length < 5) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      apiClient
        .get('/leads/check-duplicate', {
          params: {
            phone: phone.trim() || undefined,
            email: email.trim() || undefined,
            excludeId: editingLead?._id,
          },
        })
        .then((res) => setDuplicates(res.data.data || []))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [phone, email, leadModalOpen, editingLead]);

  const openCreateModal = () => {
    const activeChannels = channels.filter((c) => c.status === 'active');
    setEditingLead(null);
    setDuplicates([]);
    setContactName('');
    setCompany('');
    setPhone('');
    setEmail('');
    setLocation('');
    setServiceInterest(serviceTypes[0] || 'Vehicle Tracking');
    setChannelId(activeChannels[0]?._id || channels[0]?._id || '');
    setCampaignId('');
    setAssignedTo(user?._id || '');
    setEstimatedValue('1200');
    setActualValue('');
    setPriority('Medium');
    setStage('New Enquiry');
    setModalLossReason(lossReasons[0] || 'Price');
    setModalLossNote('');
    setTagsInput('');
    setNotes('');
    setNextFollowUpAt('');
    setLeadModalOpen(true);
  };

  const openEditModal = (lead: Lead) => {
    setEditingLead(lead);
    setDuplicates([]);
    setContactName(lead.contactName);
    setCompany(lead.company || '');
    setPhone(lead.phone);
    setEmail(lead.email || '');
    setLocation(lead.location || '');
    setServiceInterest(lead.serviceInterest);
    setChannelId(lead.channel?._id || '');
    setCampaignId(lead.campaign?._id || '');
    setAssignedTo(lead.assignedTo?._id || '');
    setEstimatedValue(String(lead.estimatedValue || 0));
    setActualValue(lead.actualValue ? String(lead.actualValue) : '');
    setPriority(lead.priority);
    setStage(lead.stage);
    setModalLossReason(lead.lossReason || lossReasons[0] || 'Price');
    setModalLossNote(lead.lossNote || '');
    setTagsInput((lead.tags || []).join(', '));
    setNotes(lead.notes || '');
    setNextFollowUpAt(lead.nextFollowUpAt ? lead.nextFollowUpAt.slice(0, 10) : '');
    setLeadModalOpen(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = phone.trim();
    if (!/^\d{10}$/.test(cleanedPhone)) {
      showToast('Invalid phone number', 'error', 'Phone number must be exactly 10 digits.');
      return;
    }
    setSavingLead(true);
    try {
      const payload: Record<string, unknown> = {
        contactName,
        company,
        phone: cleanedPhone,
        email,
        location,
        serviceInterest,
        channel: channelId,
        campaign: campaignId || null,
        assignedTo: canReassign ? assignedTo || null : editingLead ? assignedTo || null : user?._id || null,
        estimatedValue: Number(estimatedValue) || 0,
        priority,
        stage,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        notes,
        nextFollowUpAt: nextFollowUpAt || null,
      };
      if (stage === 'Lost') {
        payload.lossReason = modalLossReason || lossReasons[0] || 'Other';
        payload.lossNote = modalLossNote || undefined;
      }
      if (stage === 'Won (Converted)') {
        payload.actualValue =
          actualValue !== '' ? Number(actualValue) || 0 : Number(estimatedValue) || 0;
      }

      if (editingLead) {
        await apiClient.patch(`/leads/${editingLead._id}`, payload);
        showToast('Lead updated', 'success', `${contactName} updated.`);
      } else {
        await apiClient.post('/leads', payload);
        showToast('Lead added', 'success', `${contactName} added to pipeline.`);
      }
      setLeadModalOpen(false);
      fetchLeads(meta.page);
    } catch (err) {
      showToast('Failed to save lead', 'error', getErrorMessage(err));
    } finally {
      setSavingLead(false);
    }
  };

  const initiateStageChange = (lead: Lead, nextStage: string) => {
    if (lead.stage === nextStage) return;

    if (nextStage === 'Lost' || nextStage === 'Won (Converted)') {
      setStageTransitionLead(lead);
      setTargetStage(nextStage);
      setTransitionLossReason(lossReasons[0] || 'Price');
      setTransitionNote('');
      setTransitionActualValue(String(lead.actualValue || lead.estimatedValue || 0));
      return;
    }

    apiClient
      .patch(`/leads/${lead._id}/stage`, { toStage: nextStage })
      .then(() => {
        showToast('Stage updated', 'success', `${lead.contactName} → ${nextStage}`);
        fetchLeads(meta.page);
      })
      .catch((err) => {
        showToast('Stage update failed', 'error', getErrorMessage(err));
      });
  };

  const handleConfirmStageModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageTransitionLead) return;
    setUpdatingStage(true);
    try {
      await apiClient.patch(`/leads/${stageTransitionLead._id}/stage`, {
        toStage: targetStage,
        lossReason: targetStage === 'Lost' ? transitionLossReason : undefined,
        lossNote: targetStage === 'Lost' ? transitionNote : undefined,
        actualValue:
          targetStage === 'Won (Converted)' ? Number(transitionActualValue) || 0 : undefined,
        note: transitionNote || undefined,
      });
      showToast('Stage updated', 'success', `${stageTransitionLead.contactName} → ${targetStage}`);
      setStageTransitionLead(null);
      fetchLeads(meta.page);
    } catch (err) {
      showToast('Stage update failed', 'error', getErrorMessage(err));
    } finally {
      setUpdatingStage(false);
    }
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (!window.confirm(`Move "${lead.contactName}" (${lead.leadNumber}) to Trash?`)) return;
    try {
      await apiClient.delete(`/leads/${lead._id}`);
      showToast('Moved to trash', 'info', `${lead.contactName} can be restored by an admin.`);
      const nextPage = leads.length === 1 && meta.page > 1 ? meta.page - 1 : meta.page;
      fetchLeads(nextPage);
    } catch (err) {
      showToast('Delete failed', 'error', getErrorMessage(err));
    }
  };

  // Support deep-link editing from LeadDetailPage via /leads?edit=<leadId>
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (!editId) return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('edit');
    setSearchParams(nextParams, { replace: true });

    const existing = leads.find((l) => l._id === editId);
    if (existing) {
      openEditModal(existing);
    } else {
      apiClient
        .get(`/leads/${editId}`)
        .then((res) => {
          if (res.data?.data?.lead) {
            openEditModal(res.data.data.lead);
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSort = (column: string, label: string) => {
    const nextDir: 'asc' | 'desc' = sortBy === column && sortOrder === 'asc' ? 'desc' : 'asc';
    setSortBy(column);
    setSortOrder(nextDir);
    const dirWord = nextDir === 'asc' ? 'ascending' : 'descending';
    setSortAnnouncement(`Sorted by ${label}, ${dirWord}, ${leads.length} rows`);
  };

  return (
    <div className="space-y-6">
      {/* Open Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Leads
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Follow every enquiry from first message to closed sale.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Calm Board / Table Toggle */}
          <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              Table
            </button>
          </div>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setCsvImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold btn-secondary"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                Import CSV
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
              >
                <Plus className="w-4 h-4" />
                New lead
              </button>
            </>
          )}
        </div>
      </div>

      {/* Calm Single-Row Filter Bar with Collapsible Extras */}
      <div className="surface-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, company, phone, or lead ID..."
              aria-label="Search leads"
              className="input-field pl-10 py-2 text-xs"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filter by pipeline stage"
            className="input-field w-auto py-2 text-xs min-w-[150px]"
          >
            <option value="">All stages</option>
            {stages.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowMoreFilters((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              showMoreFilters || activeExtraFilterCount > 0
                ? 'bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800'
                : 'btn-secondary'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeExtraFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-brand-500 text-slate-950 text-[11px] font-bold tabular-nums">
                {activeExtraFilterCount}
              </span>
            )}
          </button>

          {hasAnyFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          )}

          {viewMode === 'table' && (
            <div className="relative ml-auto">
              <button
                type="button"
                onClick={() => setShowColumnMenu((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium btn-secondary"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Columns
              </button>
              {showColumnMenu && (
                <div className="popover-enter absolute right-0 mt-1.5 w-44 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-30 space-y-2 text-xs">
                  {Object.entries(visibleColumns).map(([key, val]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer capitalize">
                      <input
                        type="checkbox"
                        checked={val}
                        onChange={() =>
                          setVisibleColumns((prev) => ({
                            ...prev,
                            [key]: !prev[key as keyof typeof prev],
                          }))
                        }
                      />
                      <span>{key}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Extra Filters */}
        {showMoreFilters && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2.5">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter by source channel"
              className="input-field w-auto py-1.5 text-xs min-w-[145px]"
            >
              <option value="">All channels</option>
              {channels.map((ch) => (
                <option key={ch._id} value={ch._id}>
                  {ch.name}
                </option>
              ))}
            </select>

            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              aria-label="Filter by service interest"
              className="input-field w-auto py-1.5 text-xs min-w-[145px]"
            >
              <option value="">All services</option>
              {serviceTypes.map((srv) => (
                <option key={srv} value={srv}>
                  {srv}
                </option>
              ))}
            </select>

            <select
              value={officerFilter}
              onChange={(e) => setOfficerFilter(e.target.value)}
              aria-label="Filter by assigned officer"
              className="input-field w-auto py-1.5 text-xs min-w-[145px]"
            >
              <option value="">All team members</option>
              {officers.map((off) => (
                <option key={off._id} value={off._id}>
                  {off.name}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter by priority"
              className="input-field w-auto py-1.5 text-xs min-w-[130px]"
            >
              <option value="">All priorities</option>
              <option value="High">High priority</option>
              <option value="Medium">Medium priority</option>
              <option value="Low">Low priority</option>
            </select>

            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={staleOnly}
                onChange={(e) => toggleStaleOnly(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Quiet leads ({settings?.staleLeadDays || 7}+ days)</span>
            </label>
          </div>
        )}
      </div>

      {/* KANBAN BOARD VIEW */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4 kanban-scroller">
          {stages.map((stName) => {
            const stageLeads = leads.filter((l) => l.stage === stName);
            const stageTotalValue = stageLeads.reduce(
              (sum, l) =>
                sum + (l.stage === 'Won (Converted)' ? l.actualValue : l.estimatedValue),
              0
            );
            const stStyle = STAGE_COLORS[stName] || STAGE_COLORS['New Enquiry'];

            return (
              <div
                key={stName}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const leadId = draggedLeadId || e.dataTransfer.getData('text/plain');
                  setDraggedLeadId(null);
                  if (!leadId) return;
                  const found = leads.find((l) => l._id === leadId);
                  if (found && canEditLead(found)) {
                    initiateStageChange(found, stName);
                  }
                }}
                style={{ borderTopColor: stageColorMap.get(stName) || stStyle.dot }}
                className="w-72 sm:w-[292px] shrink-0 rounded-2xl bg-slate-100/75 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80 border-t-[3px] flex flex-col max-h-[72vh]"
              >
                {/* Stage Column Header */}
                <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: stageColorMap.get(stName) || stStyle.dot }}
                    />
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {stName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 tabular-nums">
                      {stageLeads.length}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
                    {formatCurrency(stageTotalValue, currencySymbol)}
                  </span>
                </div>

                {/* Cards Container */}
                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {stageLeads.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-300/80 dark:border-slate-800 rounded-xl">
                      Drop lead here
                    </div>
                  ) : (
                    stageLeads.map((lead) => {
                      const editable = canEditLead(lead);
                      return (
                        <div
                          key={lead._id}
                          draggable={editable}
                          onDragStart={(e) => {
                            if (!editable) return;
                            e.dataTransfer.setData('text/plain', lead._id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggedLeadId(lead._id);
                          }}
                          onDragEnd={() => setDraggedLeadId(null)}
                          className={`p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 shadow-[0_1px_2px_rgba(22,21,20,0.03)] hover:border-brand-400/80 transition-colors space-y-2.5 ${
                            editable ? 'cursor-grab active:cursor-grabbing' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/leads/${lead._id}`}
                                className="block text-sm font-semibold text-slate-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400 truncate"
                              >
                                {lead.contactName}
                              </Link>
                              {lead.company && (
                                <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                  <Building2 className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{lead.company}</span>
                                </p>
                              )}
                            </div>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${
                                PRIORITY_BADGES[lead.priority]
                              }`}
                            >
                              {lead.priority}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px] truncate">
                              {lead.serviceInterest}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                              {formatCurrency(
                                lead.stage === 'Won (Converted)'
                                  ? lead.actualValue
                                  : lead.estimatedValue,
                                currencySymbol
                              )}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1.5 font-medium truncate">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: lead.channel?.color || '#FF7518' }}
                              />
                              <span className="truncate">{lead.channel?.name || 'Direct'}</span>
                            </span>
                            <span className="truncate max-w-[95px] text-slate-400">
                              {lead.assignedTo?.name?.split(' ')[0] || 'Unassigned'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* RESPONSIVE & SORTABLE TABLE VIEW */
        <div className="surface-card overflow-hidden">
          <div role="status" className="sr-only">
            {sortAnnouncement}
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
            className="table-wrapper"
          >
            <table className="w-full text-left">
              <caption id={captionId} className="sr-only">
                Leads and sales pipeline directory
              </caption>
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
                  <th
                    scope="col"
                    aria-sort={
                      sortBy === 'contactName'
                        ? sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleSort('contactName', 'Lead')}
                      className="w-full py-3.5 px-4 flex items-center gap-1.5 text-left hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Lead</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>

                  {visibleColumns.service && (
                    <th scope="col" className="py-3.5 px-4">
                      Service
                    </th>
                  )}

                  {visibleColumns.channel && (
                    <th scope="col" className="py-3.5 px-4">
                      Channel
                    </th>
                  )}

                  {visibleColumns.stage && (
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'stage'
                          ? sortOrder === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSort('stage', 'Stage')}
                        className="w-full py-3.5 px-4 flex items-center gap-1.5 text-left hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>Stage</span>
                        <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </th>
                  )}

                  {visibleColumns.value && (
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'estimatedValue'
                          ? sortOrder === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSort('estimatedValue', 'Deal Value')}
                        className="w-full py-3.5 px-4 flex items-center gap-1.5 text-left hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>Value</span>
                        <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </th>
                  )}

                  {visibleColumns.priority && (
                    <th scope="col" className="py-3.5 px-4">
                      Priority
                    </th>
                  )}

                  {visibleColumns.officer && (
                    <th scope="col" className="py-3.5 px-4">
                      Owner
                    </th>
                  )}

                  {visibleColumns.created && (
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'createdAt'
                          ? sortOrder === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSort('createdAt', 'Added Date')}
                        className="w-full py-3.5 px-4 flex items-center gap-1.5 text-left hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>Added</span>
                        <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </th>
                  )}

                  <th scope="col" className="py-3.5 px-4 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={9} className="p-4">
                        <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-sm text-slate-500">
                      No leads match your current filters.
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => (
                    <tr
                      key={lead._id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <th
                        scope="row"
                        className="py-3.5 px-4 font-normal bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800/60"
                      >
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/leads/${lead._id}`}
                            className="font-semibold text-slate-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400"
                          >
                            {lead.contactName}
                          </Link>
                          <span className="text-[11px] font-mono text-slate-400">
                            {lead.leadNumber}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {lead.phone}
                          </span>
                          {lead.company && <span>· {lead.company}</span>}
                        </div>
                      </th>

                      {visibleColumns.service && (
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {lead.serviceInterest}
                        </td>
                      )}

                      {visibleColumns.channel && (
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: lead.channel?.color || '#FF7518' }}
                            />
                            {lead.channel?.name}
                          </span>
                        </td>
                      )}

                      {visibleColumns.stage && (
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {canEditLead(lead) ? (
                            <select
                              value={lead.stage}
                              onChange={(e) => initiateStageChange(lead, e.target.value)}
                              aria-label={`Change stage for ${lead.contactName}`}
                              className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${
                                STAGE_COLORS[lead.stage]?.bg || ''
                              } ${STAGE_COLORS[lead.stage]?.text || ''}`}
                            >
                              {stages.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                >
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-block text-xs font-medium px-2.5 py-1 rounded-lg border ${
                                STAGE_COLORS[lead.stage]?.bg || ''
                              } ${STAGE_COLORS[lead.stage]?.text || ''}`}
                            >
                              {lead.stage}
                            </span>
                          )}
                        </td>
                      )}

                      {visibleColumns.value && (
                        <td
                          className="py-3.5 px-4 text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums"
                          data-value={
                            lead.stage === 'Won (Converted)'
                              ? lead.actualValue
                              : lead.estimatedValue
                          }
                        >
                          {formatCurrency(
                            lead.stage === 'Won (Converted)'
                              ? lead.actualValue
                              : lead.estimatedValue,
                            currencySymbol
                          )}
                        </td>
                      )}

                      {visibleColumns.priority && (
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                              PRIORITY_BADGES[lead.priority]
                            }`}
                          >
                            {lead.priority}
                          </span>
                        </td>
                      )}

                      {visibleColumns.officer && (
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {lead.assignedTo?.name || 'Unassigned'}
                        </td>
                      )}

                      {visibleColumns.created && (
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDate(lead.createdAt)}
                        </td>
                      )}

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            to={`/leads/${lead._id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="View details"
                            aria-label={`View ${lead.contactName}`}
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          {canEditLead(lead) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(lead)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Edit lead"
                              aria-label={`Edit ${lead.contactName}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(lead)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title="Move to trash"
                              aria-label={`Delete ${lead.contactName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>
              Showing {leads.length} of {meta.total} leads · Page {meta.page} of{' '}
              {meta.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => fetchLeads(meta.page - 1)}
                className="px-3 py-1.5 rounded-lg btn-secondary text-xs font-medium"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => fetchLeads(meta.page + 1)}
                className="px-3 py-1.5 rounded-lg btn-secondary text-xs font-medium"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Lead Modal */}
      <Modal
        isOpen={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        title={editingLead ? `Edit ${editingLead.contactName}` : 'Add a new lead'}
        subtitle="Capture contact details, service interest, and where the enquiry came from."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveLead} className="space-y-4">
          {duplicates.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Possible duplicate lead
                </p>
                <p className="text-amber-700 dark:text-amber-300 mt-0.5">
                  A lead with this phone or email already exists:
                </p>
                <ul className="mt-1.5 space-y-1">
                  {duplicates.map((dup) => (
                    <li key={dup._id} className="font-medium">
                      · {dup.leadNumber}: <strong>{dup.contactName}</strong> ({dup.phone}) —{' '}
                      {dup.stage}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Contact name *</label>
              <input
                type="text"
                required
                autoFocus
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="input-field"
                placeholder="e.g. Samuel Adjei"
              />
            </div>

            <div>
              <label className="field-label">Company / organization</label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="input-field"
                placeholder="e.g. TransGhana Logistics Ltd"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="field-label">Phone number * (10 digits)</label>
              <input
                type="tel"
                inputMode="numeric"
                required
                minLength={10}
                maxLength={10}
                pattern="\d{10}"
                title="Phone number must be exactly 10 digits"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="input-field tabular-nums"
                placeholder="0240000000"
              />
              {phone.length > 0 && phone.length < 10 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                  {phone.length}/10 digits entered
                </p>
              )}
            </div>

            <div>
              <label className="field-label">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="client@company.com"
              />
            </div>

            <div>
              <label className="field-label">Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="input-field"
                placeholder="e.g. Tema, Accra"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="field-label">Service interest *</label>
              <select
                required
                value={serviceInterest}
                onChange={(e) => setServiceInterest(e.target.value)}
                className="input-field"
              >
                {serviceTypes.map((srv) => (
                  <option key={srv} value={srv}>
                    {srv}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Source channel *</label>
              <select
                required
                value={channelId}
                onChange={(e) => {
                  const nextChannel = e.target.value;
                  setChannelId(nextChannel);
                  if (campaignId) {
                    const matched = campaigns.find((c) => c._id === campaignId);
                    if (matched && matched.channel?._id !== nextChannel) {
                      setCampaignId('');
                    }
                  }
                }}
                className="input-field"
              >
                <option value="">Select source...</option>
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
              <label className="field-label">Campaign (optional)</label>
              <select
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                className="input-field"
              >
                <option value="">None / Organic</option>
                {campaigns
                  .filter((camp) => !channelId || camp.channel?._id === channelId || camp._id === campaignId)
                  .map((camp) => (
                    <option key={camp._id} value={camp._id}>
                      {camp.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <div>
              <label className="field-label">Est. value ({currencySymbol})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as LeadPriority)}
                className="input-field"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="field-label">Assigned to</label>
              <select
                value={canReassign ? assignedTo : editingLead ? assignedTo : user?._id || ''}
                disabled={!canReassign}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="input-field disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {canReassign ? (
                  <>
                    <option value="">Unassigned</option>
                    {officers
                      .filter((off) => off.isActive || off._id === assignedTo)
                      .map((off) => (
                        <option key={off._id} value={off._id}>
                          {off.name}
                        </option>
                      ))}
                  </>
                ) : (
                  <option value={editingLead ? assignedTo : user?._id || ''}>
                    {editingLead
                      ? editingLead.assignedTo?.name || user?.name || 'Assigned to you'
                      : user?.name || 'Assigned to you'}
                  </option>
                )}
              </select>
            </div>

            <div>
              <label className="field-label">Next follow-up</label>
              <input
                type="date"
                value={nextFollowUpAt}
                onChange={(e) => setNextFollowUpAt(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Tags (comma-separated)</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="input-field"
                placeholder="e.g. 10-Vans, Fuel-Sensor, Urgent"
              />
            </div>
            <div>
              <label className="field-label">
                {editingLead ? 'Stage' : 'Starting stage'}
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="input-field"
              >
                {stages.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {stage === 'Lost' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60">
              <div>
                <label className="field-label">Loss reason *</label>
                <select
                  required
                  value={modalLossReason}
                  onChange={(e) => setModalLossReason(e.target.value)}
                  className="input-field"
                >
                  {lossReasons.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Loss note (optional)</label>
                <input
                  type="text"
                  value={modalLossNote}
                  onChange={(e) => setModalLossNote(e.target.value)}
                  className="input-field"
                  placeholder="e.g. Budget postponed to next quarter"
                />
              </div>
            </div>
          )}

          {stage === 'Won (Converted)' && (
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
              <label className="field-label">Final deal value ({currencySymbol})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={actualValue}
                onChange={(e) => setActualValue(e.target.value)}
                className="input-field"
                placeholder={`Defaults to estimated value (${estimatedValue || 0})`}
              />
            </div>
          )}

          <div>
            <label className="field-label">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
              placeholder="Summary of client needs, fleet size, or quote details..."
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setLeadModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingLead}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {savingLead ? 'Saving...' : editingLead ? 'Save changes' : 'Add lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stage Transition Modal (Won / Lost) */}
      <Modal
        isOpen={!!stageTransitionLead}
        onClose={() => setStageTransitionLead(null)}
        title={`Move to ${targetStage}`}
        subtitle={`${stageTransitionLead?.contactName || ''} (${
          stageTransitionLead?.leadNumber || ''
        })`}
      >
        <form onSubmit={handleConfirmStageModal} className="space-y-4">
          {targetStage === 'Lost' && (
            <div>
              <label className="field-label">Why was this deal lost? *</label>
              <select
                required
                value={transitionLossReason}
                onChange={(e) => setTransitionLossReason(e.target.value)}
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

          {targetStage === 'Won (Converted)' && (
            <div>
              <label className="field-label">Confirmed deal value ({currencySymbol}) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                autoFocus
                value={transitionActualValue}
                onChange={(e) => setTransitionActualValue(e.target.value)}
                className="input-field"
              />
            </div>
          )}

          <div>
            <label className="field-label">Note (optional)</label>
            <textarea
              rows={2}
              value={transitionNote}
              onChange={(e) => setTransitionNote(e.target.value)}
              className="input-field"
              placeholder={
                targetStage === 'Lost'
                  ? 'e.g. Competitor offered lower hardware price'
                  : 'e.g. PO signed for 10 vehicles'
              }
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStageTransitionLead(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updatingStage}
              className={`px-4 py-2 rounded-xl text-white text-sm font-semibold transition-colors ${
                targetStage === 'Lost'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {updatingStage ? 'Updating...' : `Confirm ${targetStage}`}
            </button>
          </div>
        </form>
      </Modal>

      <CsvImportModal
        isOpen={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        onImported={() => fetchLeads(1)}
      />
    </div>
  );
};
