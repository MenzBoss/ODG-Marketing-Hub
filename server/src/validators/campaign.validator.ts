import { z } from 'zod';

export const createChannelSchema = z.object({
  name: z.string().min(2, 'Channel name is required').max(100),
  category: z.enum([
    'Social Media',
    'Direct/Call',
    'Digital',
    'Offline',
    'Referral',
    'Event',
    'Other',
  ]),
  status: z.enum(['active', 'inactive']).default('active'),
  color: z.string().default('#FF7518'),
  icon: z.string().default('Compass'),
  displayOrder: z.coerce.number().default(99),
  description: z.string().max(300).optional(),
});

export const updateChannelSchema = createChannelSchema.partial();

export const createCampaignSchema = z.object({
  name: z.string().min(2, 'Campaign name is required').max(160),
  channel: z.string().min(1, 'Marketing channel is required'),
  objective: z.string().min(2, 'Campaign objective is required').max(300),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().nullable().optional().or(z.literal('')),
  budget: z.coerce.number().min(0, 'Budget must be 0 or greater').default(0),
  status: z.enum(['planned', 'active', 'paused', 'completed']).default('active'),
  owner: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

export const updateCampaignSchema = createCampaignSchema.partial();

export const createSpendSchema = z.object({
  date: z.string().optional(),
  amount: z.coerce.number().positive('Spend amount must be greater than zero'),
  note: z.string().max(300).optional(),
});
