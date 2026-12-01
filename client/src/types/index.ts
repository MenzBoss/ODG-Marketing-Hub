export type UserRole = 'admin' | 'manager' | 'officer' | 'viewer';

export interface User {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  approvalStatus?: 'approved' | 'pending';
  avatarUrl?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStageConfig {
  name: string;
  order: number;
  color: string;
  isQualifiedStage: boolean;
  isWonStage: boolean;
  isLostStage: boolean;
}

export interface SystemSettings {
  _id: string;
  key: string;
  companyName: string;
  companyTagline: string;
  currencyCode: string;
  currencySymbol: string;
  timezone: string;
  staleLeadDays: number;
  smsSenderId?: string;
  pipelineStages: PipelineStageConfig[];
  serviceTypes: string[];
  lossReasons: string[];
}

export type ChannelCategory =
  | 'Social Media'
  | 'Direct/Call'
  | 'Digital'
  | 'Offline'
  | 'Referral'
  | 'Event'
  | 'Other';

export interface Channel {
  _id: string;
  name: string;
  code: string;
  category: ChannelCategory;
  status: 'active' | 'inactive';
  color: string;
  icon: string;
  displayOrder: number;
  description?: string;
  isDefault: boolean;
  metrics?: {
    totalLeads: number;
    qualifiedLeads: number;
    wonLeads: number;
    revenueWon: number;
    conversionRate: number;
    totalSpend: number;
    campaignCount: number;
    activeCampaigns: number;
  };
}

export type CampaignStatus = 'planned' | 'active' | 'paused' | 'completed';

export interface Campaign {
  _id: string;
  name: string;
  channel: {
    _id: string;
    name: string;
    category: ChannelCategory;
    color: string;
    icon: string;
  };
  objective: string;
  startDate: string;
  endDate?: string;
  budget: number;
  status: CampaignStatus;
  owner?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  notes?: string;
  createdAt: string;
  metrics?: {
    totalSpend: number;
    spendEntries: number;
    budgetUtilization: number;
    totalLeads: number;
    qualifiedLeads: number;
    wonLeads: number;
    revenueWon: number;
    conversionRate: number;
    cpl: number;
    cpa: number;
    roi: number;
  };
}

export interface CampaignSpendItem {
  _id: string;
  campaign: string;
  channel: string;
  date: string;
  amount: number;
  note?: string;
  loggedBy?: {
    _id: string;
    name: string;
    email: string;
  };
  createdAt: string;
}

export type LeadPriority = 'Low' | 'Medium' | 'High';

export interface StageHistoryEntry {
  fromStage: string | null;
  toStage: string;
  changedBy: string;
  changedByName: string;
  changedAt: string;
  durationInPreviousStageDays: number;
  note?: string;
}

export interface Lead {
  _id: string;
  leadNumber: string;
  contactName: string;
  company?: string;
  phone: string;
  email?: string;
  location?: string;
  serviceInterest: string;
  channel: {
    _id: string;
    name: string;
    category?: string;
    color?: string;
    icon?: string;
  };
  campaign?: {
    _id: string;
    name: string;
    status?: string;
  } | null;
  assignedTo?: {
    _id: string;
    name: string;
    email: string;
    phone?: string;
    role?: UserRole;
  } | null;
  estimatedValue: number;
  actualValue: number;
  priority: LeadPriority;
  stage: string;
  lossReason?: string | null;
  lossNote?: string | null;
  tags: string[];
  notes?: string;
  stageHistory: StageHistoryEntry[];
  qualifiedAt?: string | null;
  wonAt?: string | null;
  lostAt?: string | null;
  lastContactAt?: string | null;
  nextFollowUpAt?: string | null;
  isDeleted: boolean;
  deletedAt?: string | null;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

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

export interface ActivityItem {
  _id: string;
  lead: string;
  type: ActivityType;
  subject: string;
  description?: string;
  outcome?: string;
  performedAt: string;
  performedBy?: {
    _id: string;
    name: string;
    email: string;
    role?: UserRole;
  };
  createdAt: string;
}

export type FollowUpType =
  | 'call'
  | 'whatsapp'
  | 'email'
  | 'meeting'
  | 'demo'
  | 'site_visit'
  | 'other';

export interface FollowUpItem {
  _id: string;
  lead: {
    _id: string;
    leadNumber: string;
    contactName: string;
    company?: string;
    phone: string;
    stage: string;
    serviceInterest?: string;
    channel?: {
      _id: string;
      name: string;
      color: string;
    };
  };
  assignedTo?: {
    _id: string;
    name: string;
    email: string;
  };
  dueDate: string;
  type: FollowUpType;
  priority: LeadPriority;
  title: string;
  notes?: string;
  status: 'pending' | 'completed' | 'cancelled';
  completedAt?: string | null;
  outcomeNote?: string | null;
  createdAt: string;
}

export type NotificationType =
  | 'lead_assigned'
  | 'deal_won'
  | 'followup_due'
  | 'followup_overdue'
  | 'planner_content'
  | 'planner_meeting'
  | 'system';

export interface NotificationItem {
  _id: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  _id: string;
  actor?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  actorName: string;
  actorEmail?: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'RESTORE' | 'STAGE_CHANGE' | 'IMPORT' | 'AUTH';
  entityType: string;
  entityId?: string;
  description: string;
  changes?: {
    before?: unknown;
    after?: unknown;
  };
  ipAddress?: string;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface KpiTargetItem {
  _id: string;
  periodType: 'monthly' | 'quarterly';
  year: number;
  month?: number | null;
  quarter?: number | null;
  scope: 'overall' | 'channel' | 'officer';
  channel?: {
    _id: string;
    name: string;
    category: string;
    color: string;
  } | null;
  officer?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  totalLeadsTarget: number;
  qualifiedLeadsTarget: number;
  wonLeadsTarget: number;
  revenueTarget: number;
  conversionRateTarget: number;
  cplTarget: number;
  notes?: string;
  actuals: {
    totalLeads: number;
    qualifiedLeads: number;
    wonLeads: number;
    revenue: number;
    conversionRate: number;
    cpl: number;
    totalSpend: number;
  };
  attainment: {
    totalLeadsPct: number;
    qualifiedLeadsPct: number;
    wonLeadsPct: number;
    revenuePct: number;
    conversionRatePct: number;
  };
}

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

export interface PlannerItem {
  _id: string;
  itemType: PlannerItemType;
  title: string;
  description?: string;
  scheduledAt: string;
  endAt?: string | null;
  status: PlannerStatus;
  assignedTo?: {
    _id: string;
    name: string;
    email: string;
    role?: UserRole;
  } | null;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  channel?: {
    _id: string;
    name: string;
    category?: string;
    color?: string;
    icon?: string;
  } | null;
  campaign?: {
    _id: string;
    name: string;
    status?: string;
  } | null;
  contentFormat?: ContentFormat | null;
  assetLink?: string;
  meetingType?: MeetingType | null;
  location?: string;
  meetingLink?: string;
  attendees: string[];
  lead?: {
    _id: string;
    leadNumber: string;
    contactName: string;
    company?: string;
    phone?: string;
    stage?: string;
  } | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SmsStatus = 'sent' | 'simulated' | 'failed';
export type SmsMode = 'live' | 'sandbox';
export type SmsSendType = 'single' | 'bulk';
export type SmsTemplateCategory =
  | 'Follow-up'
  | 'Quotation'
  | 'Appointment'
  | 'Onboarding'
  | 'Promotion'
  | 'General';

export interface SmsTemplateItem {
  _id: string;
  name: string;
  category: SmsTemplateCategory;
  body: string;
  isDefault: boolean;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  updatedBy?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface SmsGatewayStatus {
  provider: 'hubtel';
  configured: boolean;
  mode: SmsMode;
  configMode: 'auto' | 'live' | 'sandbox';
  senderId: string;
  baseUrl: string;
  liveReady: boolean;
}

export interface SmsMessageItem {
  _id: string;
  lead?: {
    _id: string;
    leadNumber: string;
    contactName: string;
    company?: string;
    phone: string;
    stage: string;
  } | null;
  recipientName: string;
  recipientPhone: string;
  msisdn: string;
  senderId: string;
  content: string;
  segments: number;
  encoding: 'GSM-7' | 'Unicode';
  sendType: SmsSendType;
  batchId?: string | null;
  provider: 'hubtel';
  mode: SmsMode;
  status: SmsStatus;
  providerMessageId?: string | null;
  providerStatus?: number | null;
  providerStatusDescription?: string | null;
  providerRate?: number | null;
  networkId?: string | null;
  sentBy?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  activityId?: string | null;
  createdAt: string;
}

export interface SmsSummary {
  totalMessages: number;
  sentCount: number;
  simulatedCount: number;
  failedCount: number;
  totalSegments: number;
  totalCost: number;
}

export interface BulkSmsPreview {
  matchedLeadCount: number;
  recipientCount: number;
  skippedInvalidCount: number;
  skippedDuplicateCount: number;
  totalSegments: number;
  recipientsPreview: Array<{
    leadId: string;
    leadNumber: string;
    contactName: string;
    company: string;
    phone: string;
    stage: string;
  }>;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta;
}
