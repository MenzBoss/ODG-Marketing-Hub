import React, { useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { SmsTemplateCategory, SmsTemplateItem } from '../../types';
import { Modal } from '../common/Modal';
import { calculateSmsMetrics, SMS_TEMPLATE_CATEGORIES } from '../../utils/sms';

interface SmsTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTemplate?: SmsTemplateItem | null;
  initialBody?: string;
  onSaved: (template: SmsTemplateItem) => void;
}

export const SmsTemplateModal: React.FC<SmsTemplateModalProps> = ({
  isOpen,
  onClose,
  editingTemplate,
  initialBody = '',
  onSaved,
}) => {
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<SmsTemplateCategory>('Follow-up');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingTemplate) {
      setName(editingTemplate.name);
      setCategory(editingTemplate.category || 'General');
      setBody(editingTemplate.body);
    } else {
      setName('');
      setCategory('Follow-up');
      setBody(initialBody);
    }
  }, [isOpen, editingTemplate, initialBody]);

  const metrics = useMemo(() => calculateSmsMetrics(body), [body]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        body: body.trim(),
      };
      const res = editingTemplate
        ? await apiClient.patch(`/sms/templates/${editingTemplate._id}`, payload)
        : await apiClient.post('/sms/templates', payload);

      showToast(
        editingTemplate ? 'Template updated' : 'Template created',
        'success',
        `"${res.data.data.name}" is now available in Quick message starters.`
      );
      onSaved(res.data.data);
      onClose();
    } catch (err) {
      showToast(
        editingTemplate ? 'Failed to update template' : 'Failed to create template',
        'error',
        getErrorMessage(err)
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingTemplate ? 'Edit SMS template' : 'New SMS template'}
      subtitle="Reusable message starter for 1-to-1 Lead SMS and Bulk broadcasts"
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label className="field-label">Template name *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. GPS Installation Reminder"
              className="input-field"
            />
          </div>

          <div>
            <label className="field-label">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SmsTemplateCategory)}
              className="input-field"
            >
              {SMS_TEMPLATE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Message body */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="field-label mb-0">Message body *</label>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {metrics.characters} chars ·{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {metrics.segments} seg
              </strong>{' '}
              ({metrics.encoding})
            </span>
          </div>
          <textarea
            rows={4}
            required
            maxLength={918}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Hello, thank you for reaching out to ODG Solutions. Let us know a good time to chat..."
            className="input-field"
          />
          {metrics.encoding === 'Unicode' && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
              Symbols like ₵ or emojis switch SMS to Unicode (70 chars/segment vs 160 for GSM-7).
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim() || !body.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold btn-brand disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : editingTemplate ? 'Save changes' : 'Create template'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
