import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Plus,
  Settings2,
  BookmarkPlus,
  X,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Lead,
  SmsGatewayStatus,
  SmsTemplateCategory,
  SmsTemplateItem,
} from '../../types';
import { Modal } from '../common/Modal';
import {
  calculateSmsMetrics,
  formatHubtelMsisdn,
  SMS_TEMPLATE_CATEGORIES,
} from '../../utils/sms';

interface SendSmsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Pick<
    Lead,
    '_id' | 'leadNumber' | 'contactName' | 'company' | 'phone' | 'serviceInterest'
  >;
  onSent?: () => void;
}

export const SendSmsModal: React.FC<SendSmsModalProps> = ({
  isOpen,
  onClose,
  lead,
  onSent,
}) => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const canCreateTemplate = hasRole('admin', 'manager', 'officer');

  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState<SmsGatewayStatus | null>(null);
  const [templates, setTemplates] = useState<SmsTemplateItem[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  // Inline quick-save template drawer (avoids nested modal dialogs)
  const [showSaveDrawer, setShowSaveDrawer] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplCategory, setNewTplCategory] = useState<SmsTemplateCategory>('Follow-up');
  const [savingTpl, setSavingTpl] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setContent('');
    setSelectedTemplateId(null);
    setShowSaveDrawer(false);
    setNewTplName('');

    let active = true;
    Promise.all([
      apiClient.get('/sms/status').catch(() => null),
      apiClient.get('/sms/templates').catch(() => null),
    ]).then(([statusRes, tplRes]) => {
      if (!active) return;
      if (statusRes?.data?.data) setGatewayStatus(statusRes.data.data);
      if (Array.isArray(tplRes?.data?.data)) setTemplates(tplRes.data.data);
    });

    return () => {
      active = false;
    };
  }, [isOpen, lead._id]);

  const metrics = useMemo(() => calculateSmsMetrics(content), [content]);
  const msisdn = useMemo(() => formatHubtelMsisdn(lead.phone), [lead.phone]);

  const applyStarter = (tpl: SmsTemplateItem) => {
    setSelectedTemplateId(tpl._id);
    setContent(tpl.body);
  };

  const handleQuickSaveTemplate = async () => {
    if (!newTplName.trim() || !content.trim()) {
      showToast('Enter both a template name and message body', 'error');
      return;
    }
    setSavingTpl(true);
    try {
      const res = await apiClient.post('/sms/templates', {
        name: newTplName.trim(),
        category: newTplCategory,
        body: content.trim(),
      });
      const created: SmsTemplateItem = res.data.data;
      setTemplates((prev) => [...prev, created]);
      setSelectedTemplateId(created._id);
      setShowSaveDrawer(false);
      setNewTplName('');
      showToast('Template saved', 'success', `"${created.name}" added to Quick message starters.`);
    } catch (err) {
      showToast('Failed to save template', 'error', getErrorMessage(err));
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      const res = await apiClient.post('/sms/send', {
        leadId: lead._id,
        content: trimmed,
      });
      const mode = res.data.data?.mode;
      showToast(
        mode === 'sandbox' ? 'SMS simulated (Sandbox)' : 'SMS sent via Hubtel',
        'success',
        mode === 'sandbox'
          ? `Logged to ${lead.contactName}'s timeline. Add Hubtel API keys in server/.env to deliver live SMS.`
          : `Delivered to Hubtel for ${lead.contactName} (${lead.phone}) and logged to timeline.`
      );
      onClose();
      onSent?.();
    } catch (err) {
      showToast('SMS delivery failed', 'error', getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Send SMS via Hubtel"
      subtitle={`1-to-1 message to ${lead.contactName} · auto-logged to activity timeline`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Recipient + Gateway Status Bar */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {lead.contactName}
                {lead.company ? (
                  <span className="font-normal text-slate-500"> · {lead.company}</span>
                ) : null}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {lead.phone}
                {msisdn ? (
                  <span className="text-slate-400"> (Hubtel MSISDN: +{msisdn})</span>
                ) : (
                  <span className="text-rose-500 font-medium"> · Invalid Ghana phone format</span>
                )}
              </p>
            </div>
          </div>

          {gatewayStatus && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                From: {gatewayStatus.senderId}
              </span>
              {gatewayStatus.mode === 'live' ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                  <ShieldCheck className="w-3 h-3" />
                  Hubtel Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                  <AlertTriangle className="w-3 h-3" />
                  Sandbox Mode
                </span>
              )}
            </div>
          )}
        </div>

        {/* Customizable Quick Message Starters */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand-500" />
              Quick message starters
            </p>
            <div className="flex items-center gap-2">
              {canCreateTemplate && content.trim() && !showSaveDrawer && (
                <button
                  type="button"
                  onClick={() => setShowSaveDrawer(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  Save draft as template
                </button>
              )}
              <Link
                to="/sms?tab=templates"
                onClick={onClose}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <Settings2 className="w-3 h-3" />
                Manage
              </Link>
            </div>
          </div>

          {templates.length === 0 ? (
            <p className="text-xs text-slate-400">
              No saved templates yet. Type a message below and save it as a starter, or add templates in SMS Center.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => {
                const isActive = selectedTemplateId === tpl._id;
                return (
                  <button
                    key={tpl._id}
                    type="button"
                    onClick={() => applyStarter(tpl)}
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

        {/* Inline Save-as-Template Drawer */}
        {showSaveDrawer && canCreateTemplate && (
          <div className="p-3.5 rounded-xl bg-brand-50/60 dark:bg-brand-950/25 border border-brand-200/80 dark:border-brand-800/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-brand-500" />
                Save current message as reusable template
              </p>
              <button
                type="button"
                onClick={() => setShowSaveDrawer(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                maxLength={60}
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="Template name (e.g. Quote Follow-up)"
                className="input-field py-1.5 text-xs sm:col-span-2"
              />
              <select
                value={newTplCategory}
                onChange={(e) => setNewTplCategory(e.target.value as SmsTemplateCategory)}
                className="input-field py-1.5 text-xs"
              >
                {SMS_TEMPLATE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingTpl || !newTplName.trim() || !content.trim()}
                onClick={handleQuickSaveTemplate}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold btn-brand disabled:opacity-50"
              >
                {savingTpl ? 'Saving...' : 'Save template'}
              </button>
            </div>
          </div>
        )}

        {/* Message Composer */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="field-label mb-0">Message *</label>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {metrics.characters} chars ·{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {metrics.segments} SMS {metrics.segments === 1 ? 'segment' : 'segments'}
              </strong>{' '}
              ({metrics.encoding})
            </span>
          </div>
          <textarea
            rows={4}
            required
            maxLength={918}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (selectedTemplateId) setSelectedTemplateId(null);
            }}
            placeholder={`Write your SMS to ${lead.contactName}...`}
            className="input-field"
          />

          {metrics.encoding === 'Unicode' && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
              Special symbols (like ₵ or emojis) switch SMS to Unicode (70 chars/segment instead of 160). Use &ldquo;GHS&rdquo; to keep messages to 1 segment.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            Auto-logged to lead timeline &amp; updates last contact time
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || !content.trim() || !msisdn}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold btn-brand disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : gatewayStatus?.mode === 'sandbox' ? 'Send (Sandbox)' : 'Send SMS'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
