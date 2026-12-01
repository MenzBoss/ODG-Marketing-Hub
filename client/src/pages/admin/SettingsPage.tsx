import React, { useEffect, useState } from 'react';
import {
  Settings,
  Plus,
  X,
  Save,
  Layers,
  Briefcase,
  AlertOctagon,
  MessageSquareText,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PipelineStageConfig, SmsGatewayStatus } from '../../types';

const CURRENCIES = [
  { code: 'GHS', symbol: '₵', label: 'Ghanaian Cedi (₵)' },
  { code: 'USD', symbol: '$', label: 'US Dollar ($)' },
  { code: 'NGN', symbol: '₦', label: 'Nigerian Naira (₦)' },
  { code: 'KES', symbol: 'KSh', label: 'Kenyan Shilling (KSh)' },
  { code: 'ZAR', symbol: 'R', label: 'South African Rand (R)' },
  { code: 'GBP', symbol: '£', label: 'British Pound (£)' },
  { code: 'EUR', symbol: '€', label: 'Euro (€)' },
];

export const SettingsPage: React.FC = () => {
  const { settings, refreshSettings } = useAuth();
  const { showToast } = useToast();

  const [companyName, setCompanyName] = useState('ODG Solutions & Tracking Hub');
  const [companyTagline, setCompanyTagline] = useState(
    'GPS Vehicle Tracking & Enterprise IT Support Services'
  );
  const [currencyCode, setCurrencyCode] = useState('GHS');
  const [currencySymbol, setCurrencySymbol] = useState('₵');
  const [timezone, setTimezone] = useState('UTC');
  const [staleLeadDays, setStaleLeadDays] = useState(7);
  const [smsSenderId, setSmsSenderId] = useState('ODGHub');
  const [smsStatus, setSmsStatus] = useState<SmsGatewayStatus | null>(null);

  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [newService, setNewService] = useState('');

  const [lossReasons, setLossReasons] = useState<string[]>([]);
  const [newLossReason, setNewLossReason] = useState('');

  const [pipelineStages, setPipelineStages] = useState<PipelineStageConfig[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setCompanyName(settings.companyName || '');
      setCompanyTagline(settings.companyTagline || '');
      setCurrencyCode(settings.currencyCode || 'GHS');
      setCurrencySymbol(settings.currencySymbol || '₵');
      setTimezone(settings.timezone || 'UTC');
      setStaleLeadDays(settings.staleLeadDays || 7);
      setSmsSenderId(settings.smsSenderId || 'ODGHub');
      setServiceTypes(settings.serviceTypes || []);
      setLossReasons(settings.lossReasons || []);
      setPipelineStages(settings.pipelineStages || []);
    }
  }, [settings]);

  useEffect(() => {
    apiClient
      .get('/sms/status')
      .then((res) => setSmsStatus(res.data.data))
      .catch(() => {
        // ignore non-critical status check
      });
  }, []);

  const handleCurrencyChange = (code: string) => {
    const found = CURRENCIES.find((c) => c.code === code);
    setCurrencyCode(code);
    if (found) setCurrencySymbol(found.symbol);
  };

  const addServiceType = () => {
    const trimmed = newService.trim();
    if (!trimmed || serviceTypes.includes(trimmed)) return;
    setServiceTypes((prev) => [...prev, trimmed]);
    setNewService('');
  };

  const removeServiceType = (srv: string) => {
    if (serviceTypes.length <= 1) {
      showToast('Cannot remove', 'error', 'At least one service type must remain.');
      return;
    }
    setServiceTypes((prev) => prev.filter((s) => s !== srv));
  };

  const addLossReason = () => {
    const trimmed = newLossReason.trim();
    if (!trimmed || lossReasons.includes(trimmed)) return;
    setLossReasons((prev) => [...prev, trimmed]);
    setNewLossReason('');
  };

  const removeLossReason = (reason: string) => {
    if (lossReasons.length <= 1) {
      showToast('Cannot remove', 'error', 'At least one loss reason must remain.');
      return;
    }
    setLossReasons((prev) => prev.filter((r) => r !== reason));
  };

  const handleStageColorChange = (idx: number, color: string) => {
    setPipelineStages((prev) =>
      prev.map((st, i) => (i === idx ? { ...st, color } : st))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.put('/settings', {
        companyName,
        companyTagline,
        currencyCode,
        currencySymbol,
        timezone,
        staleLeadDays: Number(staleLeadDays) || 7,
        smsSenderId: smsSenderId.trim() || 'ODGHub',
        serviceTypes,
        lossReasons,
        pipelineStages,
      });
      await refreshSettings();
      apiClient
        .get('/sms/status')
        .then((res) => setSmsStatus(res.data.data))
        .catch(() => {});
      showToast('Settings saved', 'success', 'Workspace preferences updated.');
    } catch (err) {
      showToast('Failed to save settings', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Customize workspace details, currency, services, loss reasons, and stage colors.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold btn-brand self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save settings'}
        </button>
      </div>

      {/* General & Regional */}
      <div className="surface-card p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Settings className="w-5 h-5 text-brand-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            General & regional
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="field-label">Company name</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="field-label">Tagline</label>
            <input
              type="text"
              value={companyTagline}
              onChange={(e) => setCompanyTagline(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="field-label">Currency</label>
            <select
              value={currencyCode}
              onChange={(e) => handleCurrencyChange(e.target.value)}
              className="input-field"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="input-field"
            >
              <option value="UTC">UTC (GMT+0 / Accra)</option>
              <option value="Africa/Lagos">Africa/Lagos (WAT / GMT+1)</option>
              <option value="Africa/Nairobi">Africa/Nairobi (EAT / GMT+3)</option>
              <option value="Africa/Johannesburg">Africa/Johannesburg (SAST / GMT+2)</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York (EST)</option>
            </select>
          </div>

          <div>
            <label className="field-label">Quiet lead threshold (days)</label>
            <input
              type="number"
              min="1"
              max="90"
              value={staleLeadDays}
              onChange={(e) => setStaleLeadDays(Number(e.target.value))}
              className="input-field"
            />
            <p className="text-xs text-slate-400 mt-1">
              Flag open leads with no activity after this many days.
            </p>
          </div>
        </div>
      </div>

      {/* Service Lines & Loss Reasons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-5 h-5 text-brand-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Services offered
              </h2>
              <p className="text-xs text-slate-500">Options available when adding a lead</p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newService}
              onChange={(e) => setNewService(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addServiceType();
                }
              }}
              placeholder="e.g. CCTV & Access Control"
              className="input-field py-2 text-xs flex-1"
            />
            <button
              type="button"
              onClick={addServiceType}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 btn-brand shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {serviceTypes.map((srv) => (
              <span
                key={srv}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-800 dark:text-brand-300 border border-brand-200/70 dark:border-brand-800/60 text-xs font-medium"
              >
                {srv}
                <button
                  type="button"
                  onClick={() => removeServiceType(srv)}
                  aria-label={`Remove ${srv}`}
                  className="hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <AlertOctagon className="w-5 h-5 text-rose-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Loss reasons
              </h2>
              <p className="text-xs text-slate-500">Shown when a lead is marked Lost</p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newLossReason}
              onChange={(e) => setNewLossReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addLossReason();
                }
              }}
              placeholder="e.g. Budget frozen"
              className="input-field py-2 text-xs flex-1"
            />
            <button
              type="button"
              onClick={addLossReason}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 btn-brand shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {lossReasons.map((reason) => (
              <span
                key={reason}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 text-xs font-medium"
              >
                {reason}
                <button
                  type="button"
                  onClick={() => removeLossReason(reason)}
                  aria-label={`Remove ${reason}`}
                  className="hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Hubtel SMS Gateway */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MessageSquareText className="w-5 h-5 text-brand-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Hubtel SMS gateway
              </h2>
              <p className="text-xs text-slate-500">
                Configure the approved Sender ID used for customer 1-to-1 and bulk SMS.
              </p>
            </div>
          </div>

          {smsStatus && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full self-start sm:self-auto ${
                smsStatus.mode === 'live'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
              }`}
            >
              {smsStatus.mode === 'live' ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Hubtel Live Connected
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Sandbox Simulation Mode
                </>
              )}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div>
            <label className="field-label">Approved Hubtel Sender ID (max 11 chars)</label>
            <input
              type="text"
              maxLength={11}
              minLength={2}
              value={smsSenderId}
              onChange={(e) => setSmsSenderId(e.target.value)}
              placeholder="e.g. ODGHub"
              className="input-field font-mono"
            />
            <p className="text-xs text-slate-400 mt-1">
              Must match a pre-approved Sender ID on your Hubtel account (2–11 alphanumeric characters).
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p className="font-semibold text-slate-900 dark:text-white">
              {smsStatus?.configured ? 'Hubtel API credentials detected' : 'Go live with Hubtel'}
            </p>
            <p className="leading-relaxed">
              {smsStatus?.configured
                ? 'HUBTEL_CLIENT_ID and HUBTEL_CLIENT_SECRET are loaded securely on the server. Outbound messages are submitted directly to Hubtel SMS API v1.'
                : 'Set HUBTEL_CLIENT_ID and HUBTEL_CLIENT_SECRET in server/.env and restart the server to switch from Sandbox Simulation to live Hubtel SMS delivery.'}
            </p>
          </div>
        </div>
      </div>

      {/* Pipeline Stages */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers className="w-5 h-5 text-brand-500" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pipeline stages
            </h2>
            <p className="text-xs text-slate-500">
              Pick badge colors for each stage across your board and dashboard.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {pipelineStages.map((st, idx) => (
            <div
              key={st.name}
              className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {st.order}. {st.name}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {st.isWonStage
                    ? 'Closed won'
                    : st.isLostStage
                    ? 'Closed lost'
                    : st.isQualifiedStage
                    ? 'Counts as qualified'
                    : 'Early stage'}
                </p>
              </div>
              <input
                type="color"
                value={st.color}
                onChange={(e) => handleStageColorChange(idx, e.target.value)}
                aria-label={`Color for ${st.name}`}
                className="w-7 h-7 rounded-lg cursor-pointer border-0 shrink-0"
              />
            </div>
          ))}
        </div>
      </div>
    </form>
  );
};
