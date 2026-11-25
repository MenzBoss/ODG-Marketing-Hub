import { z } from 'zod';

const emptyToNullNumber = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.coerce.number().min(min).max(max).nullable()
  ).optional();

export const upsertTargetSchema = z.object({
  periodType: z.enum(['monthly', 'quarterly']).default('monthly'),
  year: z.coerce.number().min(2020).max(2035),
  month: emptyToNullNumber(1, 12),
  quarter: emptyToNullNumber(1, 4),
  scope: z.enum(['overall', 'channel', 'officer']).default('overall'),
  channel: z.string().optional().nullable().or(z.literal('')),
  officer: z.string().optional().nullable().or(z.literal('')),
  totalLeadsTarget: z.coerce.number().min(0).default(0),
  qualifiedLeadsTarget: z.coerce.number().min(0).default(0),
  wonLeadsTarget: z.coerce.number().min(0).default(0),
  revenueTarget: z.coerce.number().min(0).default(0),
  conversionRateTarget: z.coerce.number().min(0).max(100).default(0),
  cplTarget: z.coerce.number().min(0).default(0),
  notes: z.string().max(500).optional(),
});
