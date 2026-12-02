import { IPipelineStage, IReportPreset, DEFAULT_PIPELINE_STAGES } from '../constants/defaults';

const VALID_ID_REGEX =
  /^(?:[a-fA-F0-9]{24}|c[a-z0-9]{20,32}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

/**
 * Validates record IDs (Prisma CUID, UUID, or migrated 24-char hex ObjectId).
 */
export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID_REGEX.test(value.trim());
}

/**
 * Adds `_id` alias to any record with `id` while preserving all fields.
 */
export function withMongoId<T extends { id: string } | null | undefined>(
  doc: T
): T extends { id: string } ? T & { _id: string } : T {
  if (!doc) return doc as any;
  return { ...doc, _id: doc.id } as any;
}

export function serializeUser<T extends Record<string, any> | null | undefined>(user: T): any {
  if (!user) return null;
  const {
    passwordHash: _pw,
    refreshTokenHash: _rt,
    resetPasswordToken: _rst,
    resetPasswordExpires: _rse,
    ...safe
  } = user;
  return {
    ...safe,
    _id: safe.id,
  };
}

export function serializeChannel<T extends Record<string, any> | null | undefined>(ch: T): any {
  if (!ch) return null;
  return {
    ...ch,
    _id: ch.id,
  };
}

export function serializeCampaign<T extends Record<string, any> | null | undefined>(camp: T): any {
  if (!camp) return null;
  return {
    ...camp,
    _id: camp.id,
    channel: camp.channel ? serializeChannel(camp.channel) : camp.channelId,
    owner: camp.owner ? serializeUser(camp.owner) : camp.ownerId ?? null,
  };
}

export function serializeCampaignSpend<T extends Record<string, any> | null | undefined>(
  spend: T
): any {
  if (!spend) return null;
  return {
    ...spend,
    _id: spend.id,
    campaign: spend.campaign ? serializeCampaign(spend.campaign) : spend.campaignId,
    channel: spend.channel ? serializeChannel(spend.channel) : spend.channelId,
    loggedBy: spend.loggedBy ? serializeUser(spend.loggedBy) : spend.loggedById ?? null,
  };
}

export function serializeStageHistoryEntry(entry: Record<string, any>) {
  return {
    fromStage: entry.fromStage ?? null,
    toStage: entry.toStage,
    changedBy: entry.changedById ?? null,
    changedByName: entry.changedByName,
    changedAt: entry.changedAt,
    durationInPreviousStageDays: entry.durationInPreviousStageDays ?? 0,
    note: entry.note ?? undefined,
  };
}

export function serializeLead<T extends Record<string, any> | null | undefined>(lead: T): any {
  if (!lead) return null;
  return {
    ...lead,
    _id: lead.id,
    channel: lead.channel ? serializeChannel(lead.channel) : lead.channelId,
    campaign: lead.campaign ? serializeCampaign(lead.campaign) : lead.campaignId ?? null,
    assignedTo: lead.assignedTo ? serializeUser(lead.assignedTo) : lead.assignedToId ?? null,
    createdBy: lead.createdBy ? serializeUser(lead.createdBy) : lead.createdById ?? null,
    deletedBy: lead.deletedBy ? serializeUser(lead.deletedBy) : lead.deletedById ?? null,
    stageHistory: Array.isArray(lead.stageHistory)
      ? lead.stageHistory.map(serializeStageHistoryEntry)
      : [],
  };
}

export function serializeActivity<T extends Record<string, any> | null | undefined>(act: T): any {
  if (!act) return null;
  return {
    ...act,
    _id: act.id,
    lead: act.lead ? serializeLead(act.lead) : act.leadId,
    performedBy: act.performedBy ? serializeUser(act.performedBy) : act.performedById ?? null,
  };
}

export function serializeFollowUp<T extends Record<string, any> | null | undefined>(fu: T): any {
  if (!fu) return null;
  return {
    ...fu,
    _id: fu.id,
    lead: fu.lead ? serializeLead(fu.lead) : fu.leadId,
    assignedTo: fu.assignedTo ? serializeUser(fu.assignedTo) : fu.assignedToId ?? null,
    createdBy: fu.createdBy ? serializeUser(fu.createdBy) : fu.createdById ?? null,
  };
}

export function serializePlannerItem<T extends Record<string, any> | null | undefined>(item: T): any {
  if (!item) return null;
  return {
    ...item,
    _id: item.id,
    assignedTo: item.assignedTo ? serializeUser(item.assignedTo) : item.assignedToId ?? null,
    createdBy: item.createdBy ? serializeUser(item.createdBy) : item.createdById ?? null,
    channel: item.channel ? serializeChannel(item.channel) : item.channelId ?? null,
    campaign: item.campaign ? serializeCampaign(item.campaign) : item.campaignId ?? null,
    lead: item.lead ? serializeLead(item.lead) : item.leadId ?? null,
  };
}

export function serializeTarget<T extends Record<string, any> | null | undefined>(t: T): any {
  if (!t) return null;
  return {
    ...t,
    _id: t.id,
    channel: t.channel ? serializeChannel(t.channel) : t.channelId ?? null,
    officer: t.officer ? serializeUser(t.officer) : t.officerId ?? null,
    updatedBy: t.updatedBy ? serializeUser(t.updatedBy) : t.updatedById ?? null,
  };
}

export function serializeNotification<T extends Record<string, any> | null | undefined>(n: T): any {
  if (!n) return null;
  return {
    ...n,
    _id: n.id,
    recipient: n.recipientId,
  };
}

export function serializeAuditLog<T extends Record<string, any> | null | undefined>(log: T): any {
  if (!log) return null;
  return {
    ...log,
    _id: log.id,
    actor: log.actor ? serializeUser(log.actor) : log.actorId ?? null,
  };
}

export function serializeSetting<T extends Record<string, any> | null | undefined>(s: T): any {
  if (!s) return null;
  const stages = Array.isArray(s.pipelineStages)
    ? (s.pipelineStages as IPipelineStage[])
    : DEFAULT_PIPELINE_STAGES;
  const presets = Array.isArray(s.reportPresets) ? (s.reportPresets as IReportPreset[]) : [];
  return {
    ...s,
    _id: s.id,
    pipelineStages: stages,
    reportPresets: presets,
    updatedBy: s.updatedById ?? null,
  };
}

export function serializeSmsTemplate<T extends Record<string, any> | null | undefined>(tpl: T): any {
  if (!tpl) return null;
  return {
    ...tpl,
    _id: tpl.id,
    createdBy: tpl.createdBy ? serializeUser(tpl.createdBy) : tpl.createdById ?? null,
    updatedBy: tpl.updatedBy ? serializeUser(tpl.updatedBy) : tpl.updatedById ?? null,
  };
}

export function serializeSmsMessage<T extends Record<string, any> | null | undefined>(msg: T): any {
  if (!msg) return null;
  return {
    ...msg,
    _id: msg.id,
    lead: msg.lead ? serializeLead(msg.lead) : msg.leadId ?? null,
    sentBy: msg.sentBy ? serializeUser(msg.sentBy) : msg.sentById ?? null,
  };
}
