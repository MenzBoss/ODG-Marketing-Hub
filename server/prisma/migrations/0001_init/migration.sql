-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "public"."users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'officer',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "approvalStatus" TEXT NOT NULL DEFAULT 'approved',
    "avatarUrl" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "refreshTokenHash" TEXT,
    "resetPasswordToken" TEXT,
    "resetPasswordExpires" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."channels" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "color" TEXT NOT NULL DEFAULT '#FF7518',
    "icon" TEXT NOT NULL DEFAULT 'Compass',
    "displayOrder" INTEGER NOT NULL DEFAULT 99,
    "description" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."campaigns" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "budget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'active',
    "ownerId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."campaign_spends" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amount" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "loggedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_spends_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."leads" (
    "id" TEXT NOT NULL,
    "leadNumber" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "company" TEXT,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "location" TEXT,
    "serviceInterest" TEXT NOT NULL DEFAULT 'Vehicle Tracking',
    "channelId" TEXT NOT NULL,
    "campaignId" TEXT,
    "assignedToId" TEXT,
    "estimatedValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "priority" TEXT NOT NULL DEFAULT 'Medium',
    "stage" TEXT NOT NULL DEFAULT 'New Enquiry',
    "lossReason" TEXT,
    "lossNote" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "qualifiedAt" TIMESTAMP(3),
    "wonAt" TIMESTAMP(3),
    "lostAt" TIMESTAMP(3),
    "lastContactAt" TIMESTAMP(3),
    "nextFollowUpAt" TIMESTAMP(3),
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."lead_stage_history" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "fromStage" TEXT,
    "toStage" TEXT NOT NULL,
    "changedById" TEXT,
    "changedByName" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "durationInPreviousStageDays" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "lead_stage_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."activities" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT,
    "outcome" TEXT,
    "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "performedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."follow_ups" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "assignedToId" TEXT,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'call',
    "priority" TEXT NOT NULL DEFAULT 'Medium',
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "completedAt" TIMESTAMP(3),
    "outcomeNote" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."planner_items" (
    "id" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'planned',
    "assignedToId" TEXT,
    "createdById" TEXT,
    "channelId" TEXT,
    "campaignId" TEXT,
    "contentFormat" TEXT,
    "assetLink" TEXT,
    "meetingType" TEXT,
    "location" TEXT,
    "meetingLink" TEXT,
    "attendees" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "leadId" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planner_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."targets" (
    "id" TEXT NOT NULL,
    "periodType" TEXT NOT NULL DEFAULT 'monthly',
    "year" INTEGER NOT NULL,
    "month" INTEGER,
    "quarter" INTEGER,
    "scope" TEXT NOT NULL DEFAULT 'overall',
    "channelId" TEXT,
    "officerId" TEXT,
    "totalLeadsTarget" INTEGER NOT NULL DEFAULT 0,
    "qualifiedLeadsTarget" INTEGER NOT NULL DEFAULT 0,
    "wonLeadsTarget" INTEGER NOT NULL DEFAULT 0,
    "revenueTarget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "conversionRateTarget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cplTarget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."notifications" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'system',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "sourceKey" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "isDismissed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."audit_logs" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorEmail" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "description" TEXT NOT NULL,
    "changes" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'global',
    "companyName" TEXT NOT NULL DEFAULT 'ODG Solutions & Tracking Hub',
    "companyTagline" TEXT NOT NULL DEFAULT 'GPS Vehicle Tracking & Enterprise IT Support Services',
    "currencyCode" TEXT NOT NULL DEFAULT 'GHS',
    "currencySymbol" TEXT NOT NULL DEFAULT '₵',
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "staleLeadDays" INTEGER NOT NULL DEFAULT 7,
    "smsSenderId" TEXT NOT NULL DEFAULT 'ODGHub',
    "smsTemplatesSeeded" BOOLEAN NOT NULL DEFAULT false,
    "pipelineStages" JSONB NOT NULL,
    "serviceTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lossReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reportPresets" JSONB NOT NULL DEFAULT '[]',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."sms_templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "body" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sms_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."sms_messages" (
    "id" TEXT NOT NULL,
    "leadId" TEXT,
    "recipientName" TEXT NOT NULL,
    "recipientPhone" TEXT NOT NULL,
    "msisdn" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "segments" INTEGER NOT NULL DEFAULT 1,
    "encoding" TEXT NOT NULL DEFAULT 'GSM-7',
    "sendType" TEXT NOT NULL DEFAULT 'single',
    "batchId" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'hubtel',
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerMessageId" TEXT,
    "providerStatus" INTEGER,
    "providerStatusDescription" TEXT,
    "providerRate" DOUBLE PRECISION,
    "networkId" TEXT,
    "sentById" TEXT,
    "activityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sms_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "public"."users"("email");

-- CreateIndex
CREATE INDEX "users_role_isActive_idx" ON "public"."users"("role", "isActive");

-- CreateIndex
CREATE INDEX "users_approvalStatus_idx" ON "public"."users"("approvalStatus");

-- CreateIndex
CREATE UNIQUE INDEX "channels_name_key" ON "public"."channels"("name");

-- CreateIndex
CREATE UNIQUE INDEX "channels_code_key" ON "public"."channels"("code");

-- CreateIndex
CREATE INDEX "channels_status_displayOrder_idx" ON "public"."channels"("status", "displayOrder");

-- CreateIndex
CREATE INDEX "channels_category_idx" ON "public"."channels"("category");

-- CreateIndex
CREATE INDEX "campaigns_channelId_status_idx" ON "public"."campaigns"("channelId", "status");

-- CreateIndex
CREATE INDEX "campaigns_startDate_idx" ON "public"."campaigns"("startDate");

-- CreateIndex
CREATE INDEX "campaigns_ownerId_idx" ON "public"."campaigns"("ownerId");

-- CreateIndex
CREATE INDEX "campaign_spends_campaignId_date_idx" ON "public"."campaign_spends"("campaignId", "date");

-- CreateIndex
CREATE INDEX "campaign_spends_channelId_date_idx" ON "public"."campaign_spends"("channelId", "date");

-- CreateIndex
CREATE INDEX "campaign_spends_date_idx" ON "public"."campaign_spends"("date");

-- CreateIndex
CREATE UNIQUE INDEX "leads_leadNumber_key" ON "public"."leads"("leadNumber");

-- CreateIndex
CREATE INDEX "leads_isDeleted_createdAt_idx" ON "public"."leads"("isDeleted", "createdAt");

-- CreateIndex
CREATE INDEX "leads_isDeleted_channelId_createdAt_idx" ON "public"."leads"("isDeleted", "channelId", "createdAt");

-- CreateIndex
CREATE INDEX "leads_isDeleted_stage_idx" ON "public"."leads"("isDeleted", "stage");

-- CreateIndex
CREATE INDEX "leads_isDeleted_assignedToId_stage_idx" ON "public"."leads"("isDeleted", "assignedToId", "stage");

-- CreateIndex
CREATE INDEX "leads_isDeleted_campaignId_idx" ON "public"."leads"("isDeleted", "campaignId");

-- CreateIndex
CREATE INDEX "leads_phone_idx" ON "public"."leads"("phone");

-- CreateIndex
CREATE INDEX "leads_email_idx" ON "public"."leads"("email");

-- CreateIndex
CREATE INDEX "leads_serviceInterest_idx" ON "public"."leads"("serviceInterest");

-- CreateIndex
CREATE INDEX "lead_stage_history_leadId_changedAt_idx" ON "public"."lead_stage_history"("leadId", "changedAt");

-- CreateIndex
CREATE INDEX "activities_leadId_performedAt_idx" ON "public"."activities"("leadId", "performedAt");

-- CreateIndex
CREATE INDEX "activities_performedById_performedAt_idx" ON "public"."activities"("performedById", "performedAt");

-- CreateIndex
CREATE INDEX "activities_type_idx" ON "public"."activities"("type");

-- CreateIndex
CREATE INDEX "follow_ups_assignedToId_status_dueDate_idx" ON "public"."follow_ups"("assignedToId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "follow_ups_status_dueDate_idx" ON "public"."follow_ups"("status", "dueDate");

-- CreateIndex
CREATE INDEX "follow_ups_leadId_idx" ON "public"."follow_ups"("leadId");

-- CreateIndex
CREATE INDEX "planner_items_itemType_scheduledAt_idx" ON "public"."planner_items"("itemType", "scheduledAt");

-- CreateIndex
CREATE INDEX "planner_items_assignedToId_scheduledAt_idx" ON "public"."planner_items"("assignedToId", "scheduledAt");

-- CreateIndex
CREATE INDEX "planner_items_status_scheduledAt_idx" ON "public"."planner_items"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "targets_periodType_year_month_quarter_scope_idx" ON "public"."targets"("periodType", "year", "month", "quarter", "scope");

-- CreateIndex
CREATE INDEX "targets_channelId_idx" ON "public"."targets"("channelId");

-- CreateIndex
CREATE INDEX "targets_officerId_idx" ON "public"."targets"("officerId");

-- CreateIndex
CREATE INDEX "notifications_recipientId_isRead_createdAt_idx" ON "public"."notifications"("recipientId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_recipientId_isDismissed_idx" ON "public"."notifications"("recipientId", "isDismissed");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_recipientId_sourceKey_key" ON "public"."notifications"("recipientId", "sourceKey");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "public"."audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_entityType_entityId_idx" ON "public"."audit_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_createdAt_idx" ON "public"."audit_logs"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "public"."audit_logs"("action");

-- CreateIndex
CREATE UNIQUE INDEX "settings_key_key" ON "public"."settings"("key");

-- CreateIndex
CREATE INDEX "sms_templates_createdAt_idx" ON "public"."sms_templates"("createdAt");

-- CreateIndex
CREATE INDEX "sms_templates_category_idx" ON "public"."sms_templates"("category");

-- CreateIndex
CREATE INDEX "sms_messages_createdAt_idx" ON "public"."sms_messages"("createdAt");

-- CreateIndex
CREATE INDEX "sms_messages_leadId_createdAt_idx" ON "public"."sms_messages"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "sms_messages_sentById_createdAt_idx" ON "public"."sms_messages"("sentById", "createdAt");

-- CreateIndex
CREATE INDEX "sms_messages_msisdn_idx" ON "public"."sms_messages"("msisdn");

-- CreateIndex
CREATE INDEX "sms_messages_batchId_idx" ON "public"."sms_messages"("batchId");

-- CreateIndex
CREATE INDEX "sms_messages_status_idx" ON "public"."sms_messages"("status");

-- AddForeignKey
ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "public"."channels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."campaign_spends" ADD CONSTRAINT "campaign_spends_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."campaign_spends" ADD CONSTRAINT "campaign_spends_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "public"."channels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."campaign_spends" ADD CONSTRAINT "campaign_spends_loggedById_fkey" FOREIGN KEY ("loggedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."leads" ADD CONSTRAINT "leads_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "public"."channels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."leads" ADD CONSTRAINT "leads_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "public"."campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."leads" ADD CONSTRAINT "leads_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."leads" ADD CONSTRAINT "leads_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."leads" ADD CONSTRAINT "leads_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."lead_stage_history" ADD CONSTRAINT "lead_stage_history_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."lead_stage_history" ADD CONSTRAINT "lead_stage_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."follow_ups" ADD CONSTRAINT "follow_ups_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."follow_ups" ADD CONSTRAINT "follow_ups_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."follow_ups" ADD CONSTRAINT "follow_ups_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."planner_items" ADD CONSTRAINT "planner_items_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."planner_items" ADD CONSTRAINT "planner_items_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."planner_items" ADD CONSTRAINT "planner_items_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "public"."channels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."planner_items" ADD CONSTRAINT "planner_items_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "public"."campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."planner_items" ADD CONSTRAINT "planner_items_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."targets" ADD CONSTRAINT "targets_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "public"."channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."targets" ADD CONSTRAINT "targets_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."targets" ADD CONSTRAINT "targets_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."settings" ADD CONSTRAINT "settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sms_templates" ADD CONSTRAINT "sms_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sms_templates" ADD CONSTRAINT "sms_templates_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sms_messages" ADD CONSTRAINT "sms_messages_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sms_messages" ADD CONSTRAINT "sms_messages_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sms_messages" ADD CONSTRAINT "sms_messages_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "public"."activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
