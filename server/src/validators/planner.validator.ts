import { z } from 'zod';

const optionalObjectId = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const basePlannerObject = z.object({
  itemType: z.enum(['content', 'meeting']),
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
  description: z.string().trim().max(3000).optional().default(''),
  scheduledAt: z.string().min(1, 'Schedule date & time is required'),
  endAt: z.string().optional().nullable(),
  status: z.enum(['planned', 'in_progress', 'completed', 'cancelled']).optional(),
  assignedTo: optionalObjectId,
  // Content fields
  channel: optionalObjectId,
  campaign: optionalObjectId,
  contentFormat: z
    .enum([
      'post',
      'reel_video',
      'story',
      'carousel',
      'blog_article',
      'newsletter',
      'ad_creative',
      'broadcast',
    ])
    .optional()
    .nullable(),
  assetLink: z.string().trim().max(500).optional().default(''),
  // Meeting fields
  meetingType: z
    .enum(['client_demo', 'sales_pitch', 'team_sync', 'onboarding', 'partner', 'other'])
    .optional()
    .nullable(),
  location: z.string().trim().max(200).optional().default(''),
  meetingLink: z.string().trim().max(500).optional().default(''),
  attendees: z.array(z.string().trim().min(1)).optional().default([]),
  lead: optionalObjectId,
});

export const createPlannerItemSchema = basePlannerObject.refine(
  (data) => {
    if (!data.endAt) return true;
    const start = new Date(data.scheduledAt).getTime();
    const end = new Date(data.endAt).getTime();
    if (Number.isNaN(start) || Number.isNaN(end)) return false;
    return end >= start;
  },
  {
    message: 'End time must be after start time',
    path: ['endAt'],
  }
);

export const updatePlannerItemSchema = basePlannerObject.partial().refine(
  (data) => {
    if (!data.scheduledAt || !data.endAt) return true;
    const start = new Date(data.scheduledAt).getTime();
    const end = new Date(data.endAt).getTime();
    if (Number.isNaN(start) || Number.isNaN(end)) return false;
    return end >= start;
  },
  {
    message: 'End time must be after start time',
    path: ['endAt'],
  }
);

export const updatePlannerStatusSchema = z.object({
  status: z.enum(['planned', 'in_progress', 'completed', 'cancelled']),
});
