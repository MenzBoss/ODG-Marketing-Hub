import { z } from 'zod';

const pipelineStageSchema = z.object({
  name: z.string().min(1).max(80),
  order: z.coerce.number().int().min(1),
  color: z.string().min(1).max(30),
  isQualifiedStage: z.boolean().default(false),
  isWonStage: z.boolean().default(false),
  isLostStage: z.boolean().default(false),
});

export const updateSettingsSchema = z.object({
  companyName: z.string().min(1).max(160).optional(),
  companyTagline: z.string().max(240).optional(),
  currencyCode: z.string().min(1).max(10).optional(),
  currencySymbol: z.string().min(1).max(10).optional(),
  timezone: z.string().min(1).max(80).optional(),
  staleLeadDays: z.coerce.number().int().min(1).max(365).optional(),
  smsSenderId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 ._-]{2,11}$/, 'SMS Sender ID must be 2 to 11 alphanumeric characters')
    .optional(),
  pipelineStages: z.array(pipelineStageSchema).min(1).optional(),
  serviceTypes: z.array(z.string().min(1).max(100)).min(1, 'At least one service type is required').optional(),
  lossReasons: z.array(z.string().min(1).max(100)).min(1, 'At least one loss reason is required').optional(),
});
