import { z } from 'zod';
import { SmsEncoding, SMS_TEMPLATE_CATEGORIES } from '../constants/defaults';

export const SENDER_ID_REGEX = /^[A-Za-z0-9 ._-]{2,11}$/;

const GSM_7_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
);
const GSM_7_EXTENDED = new Set('^{}\\[~]|€');

export interface SmsMetrics {
  characters: number;
  segments: number;
  encoding: SmsEncoding;
  maxPerSegment: number;
}

export function calculateSmsMetrics(content: string): SmsMetrics {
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
    return {
      characters: septets,
      segments,
      encoding: 'GSM-7',
      maxPerSegment: segments === 1 ? 160 : 153,
    };
  }

  const len = text.length;
  const segments = len === 0 ? 1 : len <= 70 ? 1 : Math.ceil(len / 67);
  return {
    characters: len,
    segments,
    encoding: 'Unicode',
    maxPerSegment: segments === 1 ? 70 : 67,
  };
}

export interface NormalizedPhone {
  displayPhone: string;
  msisdn: string;
}

/**
 * Normalizes a Ghana phone number (10-digit local 0XXXXXXXXX or 233XXXXXXXXX)
 * into Hubtel's required MSISDN format (233XXXXXXXXX).
 */
export function normalizeGhanaPhone(raw: string): NormalizedPhone | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (/^0\d{9}$/.test(digits)) {
    return {
      displayPhone: digits,
      msisdn: `233${digits.slice(1)}`,
    };
  }
  if (/^233\d{9}$/.test(digits)) {
    return {
      displayPhone: `0${digits.slice(3)}`,
      msisdn: digits,
    };
  }
  return null;
}

export const sendSingleSmsSchema = z
  .object({
    leadId: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    recipientName: z.string().trim().max(140).optional(),
    content: z
      .string()
      .trim()
      .min(1, 'Message content is required')
      .max(918, 'Message cannot exceed 918 characters (6 SMS segments)'),
    senderId: z
      .string()
      .trim()
      .regex(SENDER_ID_REGEX, 'Sender ID must be 2 to 11 alphanumeric characters')
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => Boolean(data.leadId || data.phone), {
    message: 'Select a lead or enter a recipient phone number',
    path: ['leadId'],
  });

const bulkFiltersSchema = z
  .object({
    stage: z.string().trim().optional(),
    channel: z.string().trim().optional(),
    serviceInterest: z.string().trim().optional(),
    priority: z.enum(['Low', 'Medium', 'High']).optional(),
    assignedTo: z.string().trim().optional(),
  })
  .optional();

export const previewBulkSmsSchema = z
  .object({
    leadIds: z.array(z.string().trim().min(1)).max(500).optional(),
    filters: bulkFiltersSchema,
    content: z.string().trim().max(918).optional().default(''),
  })
  .refine(
    (data) => Boolean((data.leadIds && data.leadIds.length > 0) || data.filters),
    {
      message: 'Provide selected leads or audience filters',
      path: ['leadIds'],
    }
  );

export const sendBulkSmsSchema = z
  .object({
    leadIds: z.array(z.string().trim().min(1)).max(500).optional(),
    filters: bulkFiltersSchema,
    content: z
      .string()
      .trim()
      .min(1, 'Message content is required')
      .max(918, 'Message cannot exceed 918 characters (6 SMS segments)'),
    senderId: z
      .string()
      .trim()
      .regex(SENDER_ID_REGEX, 'Sender ID must be 2 to 11 alphanumeric characters')
      .optional()
      .or(z.literal('')),
  })
  .refine(
    (data) => Boolean((data.leadIds && data.leadIds.length > 0) || data.filters),
    {
      message: 'Select at least one lead or apply audience filters',
      path: ['leadIds'],
    }
  );

export const createSmsTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Template name must be at least 2 characters')
    .max(60, 'Template name cannot exceed 60 characters'),
  category: z.enum(SMS_TEMPLATE_CATEGORIES as [string, ...string[]]).default('General'),
  body: z
    .string()
    .trim()
    .min(1, 'Template message body is required')
    .max(918, 'Template message cannot exceed 918 characters (6 SMS segments)'),
});

export const updateSmsTemplateSchema = createSmsTemplateSchema.partial().refine(
  (data) => data.name !== undefined || data.category !== undefined || data.body !== undefined,
  {
    message: 'Provide at least one field to update',
  }
);

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a YYYY-MM-DD calendar date (expanded inclusively to UTC start/end of day)
 * or a full ISO-8601 datetime string into a valid Date, returning null if invalid.
 */
export function parseDateRangeBound(raw: string, bound: 'start' | 'end'): Date | null {
  const value = String(raw || '').trim();
  if (!value) return null;

  if (DATE_ONLY_REGEX.test(value)) {
    const suffix = bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
    const d = new Date(`${value}${suffix}`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
      return null;
    }
    return d;
  }

  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const deleteSmsHistoryByDateSchema = z
  .object({
    startDate: z
      .string()
      .trim()
      .min(1, 'Start date is required')
      .refine((v) => parseDateRangeBound(v, 'start') !== null, 'Invalid start date'),
    endDate: z
      .string()
      .trim()
      .min(1, 'End date is required')
      .refine((v) => parseDateRangeBound(v, 'end') !== null, 'Invalid end date'),
    status: z.enum(['sent', 'simulated', 'failed']).optional().or(z.literal('')),
  })
  .refine(
    (data) => {
      const start = parseDateRangeBound(data.startDate, 'start');
      const end = parseDateRangeBound(data.endDate, 'end');
      return Boolean(start && end && start.getTime() <= end.getTime());
    },
    {
      message: 'End date must be on or after the start date',
      path: ['endDate'],
    }
  );
