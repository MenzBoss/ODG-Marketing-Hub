import { z } from 'zod';
import { requiredPhoneSchema } from './phone.validator';

export const createLeadSchema = z.object({
  contactName: z.string().min(2, 'Contact name is required').max(140),
  company: z.string().max(160).optional().or(z.literal('')),
  phone: requiredPhoneSchema,
  email: z.string().email('Invalid email format').optional().or(z.literal('')),
  location: z.string().max(140).optional().or(z.literal('')),
  serviceInterest: z.string().min(1, 'Service interest is required'),
  channel: z.string().min(1, 'Source marketing channel is required'),
  campaign: z.string().optional().nullable().or(z.literal('')),
  assignedTo: z.string().optional().nullable().or(z.literal('')),
  estimatedValue: z.coerce.number().min(0).default(0),
  actualValue: z.coerce.number().min(0).optional(),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  stage: z.string().default('New Enquiry'),
  lossReason: z.string().optional().nullable(),
  lossNote: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().default([]),
  notes: z.string().max(3000).optional().or(z.literal('')),
  nextFollowUpAt: z.string().optional().nullable().or(z.literal('')),
});

export const updateLeadSchema = createLeadSchema.partial();

export const changeLeadStageSchema = z.object({
  toStage: z.string().min(1, 'Target stage is required'),
  note: z.string().max(500).optional(),
  lossReason: z.string().optional().nullable(),
  lossNote: z.string().optional().nullable(),
  actualValue: z.coerce.number().min(0).optional(),
});

export const createActivitySchema = z.object({
  type: z.enum([
    'call',
    'sms',
    'whatsapp',
    'email',
    'meeting',
    'demo',
    'site_visit',
    'quotation_sent',
    'note',
  ]),
  subject: z.string().min(2, 'Activity summary/subject is required').max(200),
  description: z.string().max(2000).optional(),
  outcome: z.string().max(400).optional(),
  performedAt: z.string().optional(),
  scheduleFollowUp: z
    .object({
      dueDate: z.string().min(1),
      type: z
        .preprocess(
          (val) => (val === 'note' || val === 'quotation_sent' || val === 'sms' ? 'call' : val),
          z.enum(['call', 'whatsapp', 'email', 'meeting', 'demo', 'site_visit', 'other'])
        )
        .default('call'),
      priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
      title: z.string().min(2),
      notes: z.string().optional(),
    })
    .optional(),
});

export const createFollowUpSchema = z.object({
  lead: z.string().min(1, 'Lead is required'),
  assignedTo: z.string().optional(),
  dueDate: z.string().min(1, 'Due date is required'),
  type: z
    .enum(['call', 'whatsapp', 'email', 'meeting', 'demo', 'site_visit', 'other'])
    .default('call'),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  title: z.string().min(2, 'Follow-up title is required').max(200),
  notes: z.string().max(1000).optional(),
});

export const completeFollowUpSchema = z.object({
  status: z.enum(['completed', 'cancelled', 'pending']).default('completed'),
  outcomeNote: z.string().max(500).optional(),
});
