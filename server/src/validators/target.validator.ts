import { z } from 'zod';

export const upsertTargetSchema = z.object({
  periodType: z.enum(['monthly', 'quarterly']).default('monthly'),
  year: z.coerce.number().min(2020).max(2035),
  month: z.coerce.number().min(1).max(12).optional().nullable(),
  quarter: z.coerce.number().min(1).max(4).optional().nullable(),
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
