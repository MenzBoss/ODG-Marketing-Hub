import { SmsTemplateCategory } from '../types';

const GSM_7_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
);
const GSM_7_EXTENDED = new Set('^{}\\[~]|€');

export const SMS_TEMPLATE_CATEGORIES: SmsTemplateCategory[] = [
  'Follow-up',
  'Quotation',
  'Appointment',
  'Onboarding',
  'Promotion',
  'General',
];

export interface ClientSmsMetrics {
  characters: number;
  segments: number;
  encoding: 'GSM-7' | 'Unicode';
  maxPerSegment: number;
  remainingInSegment: number;
}

export function calculateSmsMetrics(content: string): ClientSmsMetrics {
  const text = content || '';
  let isGsm = true;
  let septets = 0;

  for (const ch of text) {
    if (GSM_7_BASIC.has(ch)) {
      septets += 1;
    } else if (GSM_7_EXTENDED.has(ch)) {
      septets += 2;
    } else {
      isGsm = false;
      break;
    }
  }

  if (isGsm) {
    const segments = septets === 0 ? 1 : septets <= 160 ? 1 : Math.ceil(septets / 153);
    const capacity = segments === 1 ? 160 : segments * 153;
    return {
      characters: septets,
      segments,
      encoding: 'GSM-7',
      maxPerSegment: segments === 1 ? 160 : 153,
      remainingInSegment: Math.max(0, capacity - septets),
    };
  }

  const len = text.length;
  const segments = len === 0 ? 1 : len <= 70 ? 1 : Math.ceil(len / 67);
  const capacity = segments === 1 ? 70 : segments * 67;
  return {
    characters: len,
    segments,
    encoding: 'Unicode',
    maxPerSegment: segments === 1 ? 70 : 67,
    remainingInSegment: Math.max(0, capacity - len),
  };
}

export function formatHubtelMsisdn(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (/^0\d{9}$/.test(digits)) return `233${digits.slice(1)}`;
  if (/^233\d{9}$/.test(digits)) return digits;
  return null;
}
