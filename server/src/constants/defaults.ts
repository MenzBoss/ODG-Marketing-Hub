export type UserRole = 'admin' | 'manager' | 'officer' | 'viewer';
export type UserApprovalStatus = 'approved' | 'pending';

export type ChannelCategory =
  | 'Social Media'
  | 'Direct/Call'
  | 'Digital'
  | 'Offline'
  | 'Referral'
  | 'Event'
  | 'Other';

export type CampaignStatus = 'planned' | 'active' | 'paused' | 'completed';
export type LeadPriority = 'Low' | 'Medium' | 'High';

export type ActivityType =
  | 'call'
  | 'sms'
  | 'whatsapp'
  | 'email'
  | 'meeting'
  | 'demo'
  | 'site_visit'
  | 'quotation_sent'
  | 'note';

export type FollowUpType =
  | 'call'
  | 'whatsapp'
  | 'email'
  | 'meeting'
  | 'demo'
  | 'site_visit'
  | 'other';

export type FollowUpStatus = 'pending' | 'completed' | 'cancelled';

export type PlannerItemType = 'content' | 'meeting';
export type PlannerStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';
export type ContentFormat =
  | 'post'
  | 'reel_video'
  | 'story'
  | 'carousel'
  | 'blog_article'
  | 'newsletter'
  | 'ad_creative'
  | 'broadcast';
export type MeetingType =
  | 'client_demo'
  | 'sales_pitch'
  | 'team_sync'
  | 'onboarding'
  | 'partner'
  | 'other';

export type TargetPeriodType = 'monthly' | 'quarterly';
export type TargetScope = 'overall' | 'channel' | 'officer';

export type NotificationType =
  | 'lead_assigned'
  | 'deal_won'
  | 'followup_due'
  | 'followup_overdue'
  | 'planner_content'
  | 'planner_meeting'
  | 'system';

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'RESTORE'
  | 'STAGE_CHANGE'
  | 'IMPORT'
  | 'AUTH';

export type SmsStatus = 'sent' | 'simulated' | 'failed';
export type SmsMode = 'live' | 'sandbox';
export type SmsSendType = 'single' | 'bulk';
export type SmsEncoding = 'GSM-7' | 'Unicode';

export type SmsTemplateCategory =
  | 'Follow-up'
  | 'Quotation'
  | 'Appointment'
  | 'Onboarding'
  | 'Promotion'
  | 'General';

export const SMS_TEMPLATE_CATEGORIES: SmsTemplateCategory[] = [
  'Follow-up',
  'Quotation',
  'Appointment',
  'Onboarding',
  'Promotion',
  'General',
];

export interface IPipelineStage {
  name: string;
  order: number;
  color: string;
  isQualifiedStage: boolean;
  isWonStage: boolean;
  isLostStage: boolean;
}

export interface IReportPreset {
  id: string;
  name: string;
  reportType: string;
  filters: Record<string, unknown>;
  createdBy: string;
  createdAt: Date | string;
}

export const DEFAULT_PIPELINE_STAGES: IPipelineStage[] = [
  { name: 'New Enquiry', order: 1, color: '#3b82f6', isQualifiedStage: false, isWonStage: false, isLostStage: false },
  { name: 'Contacted', order: 2, color: '#FF7518', isQualifiedStage: false, isWonStage: false, isLostStage: false },
  { name: 'Proposal / Negotiation', order: 3, color: '#8b5cf6', isQualifiedStage: true, isWonStage: false, isLostStage: false },
  { name: 'Won (Converted)', order: 4, color: '#10b981', isQualifiedStage: true, isWonStage: true, isLostStage: false },
  { name: 'Lost', order: 5, color: '#ef4444', isQualifiedStage: false, isWonStage: false, isLostStage: true },
];

export const DEFAULT_SERVICE_TYPES = [
  'Vehicle Tracking',
  'Fleet Management',
  'IT Support',
  'Networking',
  'Software/Other',
];

export const DEFAULT_LOSS_REASONS = [
  'Price',
  'Competitor',
  'No Response',
  'Not Ready',
  'Other',
];

export const DEFAULT_CHANNELS: Array<{
  name: string;
  code: string;
  category: ChannelCategory;
  color: string;
  icon: string;
  displayOrder: number;
  description: string;
}> = [
  { name: 'Facebook', code: 'facebook', category: 'Social Media', color: '#1877F2', icon: 'Facebook', displayOrder: 1, description: 'Facebook Page posts, Messenger & Meta Lead Ads' },
  { name: 'Instagram', code: 'instagram', category: 'Social Media', color: '#E4405F', icon: 'Instagram', displayOrder: 2, description: 'Instagram Reels, Stories, DMs & Ads' },
  { name: 'TikTok', code: 'tiktok', category: 'Social Media', color: '#00F2FE', icon: 'Video', displayOrder: 3, description: 'TikTok short videos & paid promotions' },
  { name: 'WhatsApp', code: 'whatsapp', category: 'Direct/Call', color: '#25D366', icon: 'MessageCircle', displayOrder: 4, description: 'Direct WhatsApp Business enquiries & broadcasts' },
  { name: 'LinkedIn', code: 'linkedin', category: 'Social Media', color: '#0A66C2', icon: 'Linkedin', displayOrder: 5, description: 'B2B fleet management & corporate IT outreach' },
  { name: 'X/Twitter', code: 'twitter', category: 'Social Media', color: '#64748B', icon: 'Twitter', displayOrder: 6, description: 'X/Twitter posts, threads & DMs' },
  { name: 'YouTube', code: 'youtube', category: 'Social Media', color: '#FF0000', icon: 'Youtube', displayOrder: 7, description: 'Product demos, GPS tutorials & video ads' },
  { name: 'Google/SEO', code: 'google_seo', category: 'Digital', color: '#4285F4', icon: 'Search', displayOrder: 8, description: 'Google Search Ads, Google Business Profile & organic SEO' },
  { name: 'Website Form', code: 'website_form', category: 'Digital', color: '#FF7518', icon: 'Globe', displayOrder: 9, description: 'Website quote requests & contact forms' },
  { name: 'Phone Call (Inbound)', code: 'phone_inbound', category: 'Direct/Call', color: '#10B981', icon: 'PhoneIncoming', displayOrder: 10, description: 'Direct inbound customer phone enquiries' },
  { name: 'Cold Call (Outbound)', code: 'cold_call', category: 'Direct/Call', color: '#F59E0B', icon: 'PhoneOutgoing', displayOrder: 11, description: 'Proactive outbound telesales calls' },
  { name: 'Walk-in', code: 'walk_in', category: 'Offline', color: '#8B5CF6', icon: 'Store', displayOrder: 12, description: 'Customers visiting ODG office/showroom directly' },
  { name: 'Referral', code: 'referral', category: 'Referral', color: '#EC4899', icon: 'Users', displayOrder: 13, description: 'Word-of-mouth & existing client referrals' },
  { name: 'Flyers/Billboards', code: 'flyers_billboards', category: 'Offline', color: '#F97316', icon: 'FileText', displayOrder: 14, description: 'Printed flyers, banners, posters & roadside billboards' },
  { name: 'Radio/TV', code: 'radio_tv', category: 'Offline', color: '#6366F1', icon: 'Radio', displayOrder: 15, description: 'Radio spots, jingles & TV interviews/commercials' },
  { name: 'Events/Exhibitions', code: 'events', category: 'Event', color: '#A855F7', icon: 'Calendar', displayOrder: 16, description: 'Trade shows, auto expos & corporate tech summits' },
  { name: 'Other', code: 'other', category: 'Other', color: '#94A3B8', icon: 'MoreHorizontal', displayOrder: 17, description: 'Miscellaneous or uncategorized lead avenues' },
];

export const DEFAULT_SMS_TEMPLATES: Array<{
  name: string;
  category: SmsTemplateCategory;
  body: string;
  isDefault: boolean;
}> = [
  {
    name: 'Quick follow-up',
    category: 'Follow-up',
    body: 'Hello, thank you for contacting ODG Solutions. Let us know a good time to chat or schedule a quick demo.',
    isDefault: true,
  },
  {
    name: 'Quotation sent',
    category: 'Quotation',
    body: 'Hello, we have sent over your quotation from ODG Solutions. Please reply or call us if you have any questions.',
    isDefault: true,
  },
  {
    name: 'Demo / installation',
    category: 'Appointment',
    body: 'Hello, this is a friendly reminder from ODG Solutions about your upcoming demo or installation session. We look forward to speaking with you.',
    isDefault: true,
  },
  {
    name: 'Thank you',
    category: 'Onboarding',
    body: 'Thank you for choosing ODG Solutions! We truly appreciate your trust and business. Please reach out anytime if you need assistance.',
    isDefault: true,
  },
];
