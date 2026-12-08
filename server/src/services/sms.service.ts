import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { prisma } from '../config/db';
import {
  DEFAULT_LOSS_REASONS,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_SERVICE_TYPES,
  DEFAULT_SMS_TEMPLATES,
  SmsMode,
  SmsTemplateCategory,
} from '../constants/defaults';
import { isValidId, serializeSmsMessage, serializeSmsTemplate } from '../utils/prisma';
import { AppError } from '../utils/AppError';
import {
  calculateSmsMetrics,
  normalizeGhanaPhone,
  parseDateRangeBound,
  SENDER_ID_REGEX,
} from '../validators/sms.validator';

export interface SmsActor {
  userId: string;
  name: string;
  email?: string;
  role: string;
}

interface HubtelSingleResult {
  ok: boolean;
  messageId: string | null;
  status: number | null;
  statusDescription: string;
  rate: number | null;
  networkId: string | null;
}

interface HubtelBatchItemResult {
  recipient: string;
  messageId: string | null;
}

interface HubtelBatchResult {
  ok: boolean;
  batchId: string | null;
  status: number | null;
  statusDescription: string;
  items: HubtelBatchItemResult[];
}

interface ResolvedBulkRecipient {
  lead: {
    id: string;
    leadNumber: string;
    contactName: string;
    company: string | null;
    phone: string;
    stage: string;
  };
  displayPhone: string;
  msisdn: string;
}

const HUBTEL_BATCH_CHUNK_SIZE = 100;
const MAX_BULK_RECIPIENTS = 500;

function getGatewayCredentials() {
  const clientId = (env.HUBTEL_CLIENT_ID || '').trim();
  const clientSecret = (env.HUBTEL_CLIENT_SECRET || '').trim();
  const configured = Boolean(clientId && clientSecret);
  return { clientId, clientSecret, configured };
}

function resolveGatewayMode(): { mode: SmsMode; configured: boolean } {
  const { configured } = getGatewayCredentials();

  if (env.HUBTEL_SMS_MODE === 'sandbox') {
    return { mode: 'sandbox', configured };
  }
  if (env.HUBTEL_SMS_MODE === 'live') {
    if (!configured) {
      throw new AppError(
        'Hubtel SMS is set to live mode, but HUBTEL_CLIENT_ID or HUBTEL_CLIENT_SECRET is missing in server/.env.',
        503
      );
    }
    return { mode: 'live', configured: true };
  }

  return { mode: configured ? 'live' : 'sandbox', configured };
}

function buildHubtelAuthHeader(): string {
  const { clientId, clientSecret } = getGatewayCredentials();
  const token = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  return `Basic ${token}`;
}

function getHubtelBaseUrl(): string {
  return (env.HUBTEL_SMS_BASE_URL || 'https://sms.hubtel.com/v1/messages').replace(/\/+$/, '');
}

async function resolveSenderId(requested?: string): Promise<string> {
  const trimmedReq = String(requested || '').trim();
  if (trimmedReq) {
    if (!SENDER_ID_REGEX.test(trimmedReq)) {
      throw new AppError('Sender ID must be 2 to 11 alphanumeric characters.', 400);
    }
    return trimmedReq;
  }

  const settings = await prisma.setting.findUnique({
    where: { key: 'global' },
    select: { smsSenderId: true },
  });
  const configured = String(settings?.smsSenderId || '').trim();
  if (configured && SENDER_ID_REGEX.test(configured)) {
    return configured;
  }

  const fromEnv = String(env.HUBTEL_SENDER_ID || 'ODGHub').trim();
  return SENDER_ID_REGEX.test(fromEnv) ? fromEnv : 'ODGHub';
}

async function dispatchHubtelSingle(params: {
  from: string;
  to: string;
  content: string;
  mode: SmsMode;
}): Promise<HubtelSingleResult> {
  if (params.mode === 'sandbox') {
    return {
      ok: true,
      messageId: `sim-${crypto.randomUUID()}`,
      status: 0,
      statusDescription:
        'Simulated in Hubtel Sandbox mode (add HUBTEL_CLIENT_ID & HUBTEL_CLIENT_SECRET in server/.env to send live SMS)',
      rate: 0,
      networkId: 'SIMULATED',
    };
  }

  const url = `${getHubtelBaseUrl()}/send`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: buildHubtelAuthHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        From: params.from,
        To: params.to,
        Content: params.content,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const rawText = await response.text();
    let payload: Record<string, any> = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch {
      payload = { statusDescription: rawText || response.statusText };
    }

    const statusCode =
      typeof payload.status === 'number' ? payload.status : response.ok ? 0 : response.status;
    const ok = response.ok && statusCode === 0;

    return {
      ok,
      messageId: payload.messageId || payload.MessageId || null,
      status: statusCode,
      statusDescription:
        payload.statusDescription ||
        payload.StatusDescription ||
        payload.message ||
        payload.Message ||
        (ok ? 'Request submitted successfully' : `Hubtel error (HTTP ${response.status})`),
      rate: typeof payload.rate === 'number' ? payload.rate : null,
      networkId: payload.networkId || payload.NetworkId || null,
    };
  } catch (err: any) {
    logger.error('Hubtel single SMS request failed:', err);
    return {
      ok: false,
      messageId: null,
      status: -1,
      statusDescription: err?.message || 'Failed to connect to Hubtel SMS gateway',
      rate: null,
      networkId: null,
    };
  }
}

async function dispatchHubtelBatchChunk(params: {
  from: string;
  recipients: ResolvedBulkRecipient[];
  content: string;
  mode: SmsMode;
}): Promise<HubtelBatchResult> {
  if (params.mode === 'sandbox') {
    return {
      ok: true,
      batchId: `sim-batch-${crypto.randomUUID()}`,
      status: 0,
      statusDescription:
        'Simulated batch in Hubtel Sandbox mode (add HUBTEL_CLIENT_ID & HUBTEL_CLIENT_SECRET in server/.env to send live SMS)',
      items: params.recipients.map((r) => ({
        recipient: r.msisdn,
        messageId: `sim-${crypto.randomUUID()}`,
      })),
    };
  }

  const endpoint = `${getHubtelBaseUrl()}/batch/simple/send`;
  const body = {
    From: params.from,
    Recipients: params.recipients.map((r) => r.msisdn),
    Content: params.content,
  };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: buildHubtelAuthHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });

    const rawText = await response.text();
    let payload: Record<string, any> = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch {
      payload = { statusDescription: rawText || response.statusText };
    }

    const statusCode =
      typeof payload.status === 'number' ? payload.status : response.ok ? 0 : response.status;
    const ok = response.ok && statusCode === 0;
    const dataArray = Array.isArray(payload.data) ? payload.data : [];

    return {
      ok,
      batchId: payload.batchId || payload.BatchId || null,
      status: statusCode,
      statusDescription:
        payload.statusDescription ||
        payload.message ||
        (ok ? 'Batch submitted to Hubtel successfully' : `Hubtel batch error (HTTP ${response.status})`),
      items: dataArray.map((item: any) => ({
        recipient: String(item.recipient || item.to || ''),
        messageId: item.messageId || item.MessageId || null,
      })),
    };
  } catch (err: any) {
    logger.error('Hubtel batch SMS request failed:', err);
    return {
      ok: false,
      batchId: null,
      status: -1,
      statusDescription: err?.message || 'Failed to connect to Hubtel batch SMS gateway',
      items: [],
    };
  }
}

async function resolveBulkLeadAudience(input: {
  leadIds?: string[];
  filters?: {
    stage?: string;
    channel?: string;
    serviceInterest?: string;
    priority?: string;
    assignedTo?: string;
  };
  content: string;
}) {
  const where: Prisma.LeadWhereInput = { isDeleted: false };

  if (input.leadIds && input.leadIds.length > 0) {
    const validIds = input.leadIds.filter((id) => isValidId(id));
    if (validIds.length === 0) {
      throw new AppError('No valid lead identifiers were provided.', 400);
    }
    where.id = { in: validIds };
  } else if (input.filters) {
    if (input.filters.stage) where.stage = input.filters.stage;
    if (input.filters.channel) {
      if (!isValidId(input.filters.channel)) {
        throw new AppError('Invalid channel filter.', 400);
      }
      where.channelId = input.filters.channel;
    }
    if (input.filters.serviceInterest) where.serviceInterest = input.filters.serviceInterest;
    if (input.filters.priority) where.priority = input.filters.priority;
    if (input.filters.assignedTo) {
      if (input.filters.assignedTo === 'unassigned') {
        where.assignedToId = null;
      } else if (isValidId(input.filters.assignedTo)) {
        where.assignedToId = input.filters.assignedTo;
      } else {
        throw new AppError('Invalid assigned officer filter.', 400);
      }
    }
  }

  const matchedLeads = await prisma.lead.findMany({
    where,
    select: {
      id: true,
      leadNumber: true,
      contactName: true,
      company: true,
      phone: true,
      stage: true,
    },
    orderBy: { createdAt: 'desc' },
    take: MAX_BULK_RECIPIENTS + 1,
  });

  if (matchedLeads.length > MAX_BULK_RECIPIENTS) {
    throw new AppError(
      `Bulk SMS is capped at ${MAX_BULK_RECIPIENTS} recipients per batch. Narrow your filters and try again.`,
      400
    );
  }

  const recipients: ResolvedBulkRecipient[] = [];
  const seenMsisdns = new Set<string>();
  let skippedInvalidCount = 0;
  let skippedDuplicateCount = 0;

  for (const lead of matchedLeads) {
    const normalized = normalizeGhanaPhone(lead.phone);
    if (!normalized) {
      skippedInvalidCount += 1;
      continue;
    }
    if (seenMsisdns.has(normalized.msisdn)) {
      skippedDuplicateCount += 1;
      continue;
    }
    seenMsisdns.add(normalized.msisdn);

    recipients.push({
      lead,
      displayPhone: normalized.displayPhone,
      msisdn: normalized.msisdn,
    });
  }

  return {
    matchedLeadCount: matchedLeads.length,
    recipients,
    skippedInvalidCount,
    skippedDuplicateCount,
  };
}

export class SmsService {
  static async getGatewayStatus() {
    const { configured } = getGatewayCredentials();
    const senderId = await resolveSenderId();
    const effectiveMode: SmsMode =
      env.HUBTEL_SMS_MODE === 'sandbox'
        ? 'sandbox'
        : env.HUBTEL_SMS_MODE === 'live'
          ? 'live'
          : configured
            ? 'live'
            : 'sandbox';

    return {
      provider: 'hubtel' as const,
      configured,
      mode: effectiveMode,
      configMode: env.HUBTEL_SMS_MODE,
      senderId,
      baseUrl: getHubtelBaseUrl(),
      liveReady: configured && effectiveMode === 'live',
    };
  }

  static async sendSingleSms(
    input: {
      leadId?: string;
      phone?: string;
      recipientName?: string;
      content: string;
      senderId?: string;
    },
    actor: SmsActor
  ) {
    if (!['admin', 'manager', 'officer'].includes(actor.role)) {
      throw new AppError('Your role does not have permission to send SMS messages.', 403);
    }

    let lead: { id: string; contactName: string; phone: string; assignedToId: string | null } | null =
      null;

    if (input.leadId) {
      if (!isValidId(input.leadId)) {
        throw new AppError('Invalid lead identifier.', 400);
      }
      lead = await prisma.lead.findFirst({
        where: { id: input.leadId, isDeleted: false },
        select: { id: true, contactName: true, phone: true, assignedToId: true },
      });
      if (!lead) {
        throw new AppError('Lead not found.', 404);
      }

      if (actor.role === 'officer' && lead.assignedToId && lead.assignedToId !== actor.userId) {
        throw new AppError('Officers can only send SMS to leads assigned to themselves.', 403);
      }
    } else if (actor.role === 'officer') {
      throw new AppError(
        'Officers can only send 1-to-1 SMS to leads assigned to themselves.',
        403
      );
    }

    const rawPhone = lead ? lead.phone : String(input.phone || '').trim();
    const normalized = normalizeGhanaPhone(rawPhone);
    if (!normalized) {
      throw new AppError(
        'Invalid Ghana phone number. Use a 10-digit number (e.g., 0248112233) or 233XXXXXXXXX.',
        400
      );
    }

    const recipientName = lead
      ? lead.contactName
      : String(input.recipientName || '').trim() || normalized.displayPhone;

    const messageContent = input.content.trim();
    const metrics = calculateSmsMetrics(messageContent);
    const senderId = await resolveSenderId(input.senderId);
    const { mode } = resolveGatewayMode();

    const gatewayResult = await dispatchHubtelSingle({
      from: senderId,
      to: normalized.msisdn,
      content: messageContent,
      mode,
    });

    const status = gatewayResult.ok
      ? mode === 'sandbox'
        ? 'simulated'
        : 'sent'
      : 'failed';

    let activityId: string | null = null;
    if (lead && gatewayResult.ok) {
      const activity = await prisma.activity.create({
        data: {
          leadId: lead.id,
          type: 'sms',
          subject:
            mode === 'sandbox'
              ? `SMS sent to ${normalized.displayPhone} (Sandbox)`
              : `SMS sent to ${normalized.displayPhone}`,
          description: messageContent,
          outcome:
            mode === 'sandbox'
              ? `Simulated via Hubtel Sandbox (Sender: ${senderId}, ${metrics.segments} seg)`
              : `Submitted via Hubtel (ID: ${gatewayResult.messageId || 'pending'}, Sender: ${senderId}, ${metrics.segments} seg)`,
          performedAt: new Date(),
          performedById: actor.userId,
        },
      });
      activityId = activity.id;

      await prisma.lead.update({
        where: { id: lead.id },
        data: { lastContactAt: new Date() },
      });
    }

    const saved = await prisma.smsMessage.create({
      data: {
        leadId: lead ? lead.id : null,
        recipientName,
        recipientPhone: normalized.displayPhone,
        msisdn: normalized.msisdn,
        senderId,
        content: messageContent,
        segments: metrics.segments,
        encoding: metrics.encoding,
        sendType: 'single',
        batchId: null,
        provider: 'hubtel',
        mode,
        status,
        providerMessageId: gatewayResult.messageId,
        providerStatus: gatewayResult.status,
        providerStatusDescription: gatewayResult.statusDescription,
        providerRate: gatewayResult.rate,
        networkId: gatewayResult.networkId,
        sentById: actor.userId,
        activityId,
      },
      include: {
        lead: {
          select: { id: true, leadNumber: true, contactName: true, company: true, phone: true, stage: true },
        },
        sentBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    return serializeSmsMessage(saved);
  }

  static async previewBulkSms(
    input: {
      leadIds?: string[];
      filters?: {
        stage?: string;
        channel?: string;
        serviceInterest?: string;
        priority?: string;
        assignedTo?: string;
      };
      content: string;
    },
    actor: SmsActor
  ) {
    if (!['admin', 'manager'].includes(actor.role)) {
      throw new AppError('Only admins and marketing managers can send bulk SMS.', 403);
    }

    const audience = await resolveBulkLeadAudience(input);
    const messageContent = (input.content || '').trim();
    const perRecipientSegments = calculateSmsMetrics(messageContent || ' ').segments;
    const totalSegments = audience.recipients.length * perRecipientSegments;

    return {
      matchedLeadCount: audience.matchedLeadCount,
      recipientCount: audience.recipients.length,
      skippedInvalidCount: audience.skippedInvalidCount,
      skippedDuplicateCount: audience.skippedDuplicateCount,
      totalSegments,
      recipientsPreview: audience.recipients.slice(0, 25).map((r) => ({
        leadId: r.lead.id,
        leadNumber: r.lead.leadNumber,
        contactName: r.lead.contactName,
        company: r.lead.company || '',
        phone: r.displayPhone,
        stage: r.lead.stage,
      })),
    };
  }

  static async sendBulkSms(
    input: {
      leadIds?: string[];
      filters?: {
        stage?: string;
        channel?: string;
        serviceInterest?: string;
        priority?: string;
        assignedTo?: string;
      };
      content: string;
      senderId?: string;
    },
    actor: SmsActor
  ) {
    if (!['admin', 'manager'].includes(actor.role)) {
      throw new AppError('Only admins and marketing managers can send bulk SMS.', 403);
    }

    const audience = await resolveBulkLeadAudience(input);
    if (audience.recipients.length === 0) {
      throw new AppError(
        'No eligible leads with valid Ghana phone numbers matched your selection.',
        400
      );
    }

    const messageContent = input.content.trim();
    const metrics = calculateSmsMetrics(messageContent);
    const senderId = await resolveSenderId(input.senderId);
    const { mode } = resolveGatewayMode();
    const now = new Date();

    const sampleMessageIds: string[] = [];
    let sentCount = 0;
    let simulatedCount = 0;
    let failedCount = 0;
    let totalSegments = 0;
    const batchIds: string[] = [];

    for (let i = 0; i < audience.recipients.length; i += HUBTEL_BATCH_CHUNK_SIZE) {
      const chunk = audience.recipients.slice(i, i + HUBTEL_BATCH_CHUNK_SIZE);
      const chunkResult = await dispatchHubtelBatchChunk({
        from: senderId,
        recipients: chunk,
        content: messageContent,
        mode,
      });

      const chunkBatchId = chunkResult.batchId || `batch-${crypto.randomUUID()}`;
      batchIds.push(chunkBatchId);

      const messageIdByRecipient = new Map<string, string | null>();
      for (const item of chunkResult.items) {
        if (item.recipient) {
          messageIdByRecipient.set(item.recipient, item.messageId);
        }
      }

      const chunkStatus = chunkResult.ok
        ? mode === 'sandbox'
          ? 'simulated'
          : 'sent'
        : 'failed';

      const activityByLeadId = new Map<string, string>();

      if (chunkResult.ok) {
        const createdActivities = await prisma.$transaction(
          chunk.map((r) =>
            prisma.activity.create({
              data: {
                leadId: r.lead.id,
                type: 'sms',
                subject:
                  mode === 'sandbox'
                    ? `Bulk SMS sent to ${r.displayPhone} (Sandbox)`
                    : `Bulk SMS sent to ${r.displayPhone}`,
                description: messageContent,
                outcome:
                  mode === 'sandbox'
                    ? `Simulated bulk SMS via Hubtel Sandbox (Sender: ${senderId}, ${metrics.segments} seg)`
                    : `Submitted in Hubtel batch ${chunkBatchId} (Sender: ${senderId}, ${metrics.segments} seg)`,
                performedAt: now,
                performedById: actor.userId,
              },
              select: { id: true, leadId: true },
            })
          )
        );
        for (const act of createdActivities) {
          activityByLeadId.set(act.leadId, act.id);
        }

        await prisma.lead.updateMany({
          where: { id: { in: chunk.map((r) => r.lead.id) } },
          data: { lastContactAt: now },
        });
      }

      const createdSms = await prisma.$transaction(
        chunk.map((r) => {
          totalSegments += metrics.segments;
          if (chunkStatus === 'sent') sentCount += 1;
          else if (chunkStatus === 'simulated') simulatedCount += 1;
          else failedCount += 1;

          return prisma.smsMessage.create({
            data: {
              leadId: r.lead.id,
              recipientName: r.lead.contactName,
              recipientPhone: r.displayPhone,
              msisdn: r.msisdn,
              senderId,
              content: messageContent,
              segments: metrics.segments,
              encoding: metrics.encoding,
              sendType: 'bulk',
              batchId: chunkBatchId,
              provider: 'hubtel',
              mode,
              status: chunkStatus,
              providerMessageId: messageIdByRecipient.get(r.msisdn) || null,
              providerStatus: chunkResult.status,
              providerStatusDescription: chunkResult.statusDescription,
              providerRate: null,
              networkId: mode === 'sandbox' ? 'SIMULATED' : null,
              sentById: actor.userId,
              activityId: activityByLeadId.get(r.lead.id) || null,
            },
            select: { id: true },
          });
        })
      );

      for (const m of createdSms) {
        if (sampleMessageIds.length < 5) sampleMessageIds.push(m.id);
      }
    }

    return {
      batchIds,
      mode,
      senderId,
      recipientCount: audience.recipients.length,
      sentCount,
      simulatedCount,
      failedCount,
      skippedInvalidCount: audience.skippedInvalidCount,
      skippedDuplicateCount: audience.skippedDuplicateCount,
      totalSegments,
      sampleMessageIds,
    };
  }

  static async listMessages(
    query: {
      leadId?: string;
      status?: string;
      mode?: string;
      sendType?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
      page?: string | number;
      limit?: string | number;
    },
    actor: SmsActor
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.SmsMessageWhereInput = {};
    const andClauses: Prisma.SmsMessageWhereInput[] = [];

    if (actor.role === 'officer') {
      andClauses.push({
        OR: [{ sentById: actor.userId }, { lead: { assignedToId: actor.userId, isDeleted: false } }],
      });
    }

    if (query.leadId) {
      if (!isValidId(query.leadId)) {
        throw new AppError('Invalid lead identifier.', 400);
      }
      where.leadId = query.leadId;
    }

    if (query.status && ['sent', 'simulated', 'failed'].includes(query.status)) {
      where.status = query.status;
    }
    if (query.mode && ['live', 'sandbox'].includes(query.mode)) {
      where.mode = query.mode;
    }
    if (query.sendType && ['single', 'bulk'].includes(query.sendType)) {
      where.sendType = query.sendType;
    }

    if (query.startDate || query.endDate) {
      const start = query.startDate ? parseDateRangeBound(query.startDate, 'start') : null;
      const end = query.endDate ? parseDateRangeBound(query.endDate, 'end') : null;

      if (query.startDate && !start) {
        throw new AppError('Invalid startDate parameter.', 400);
      }
      if (query.endDate && !end) {
        throw new AppError('Invalid endDate parameter.', 400);
      }
      if (start && end && start.getTime() > end.getTime()) {
        throw new AppError('endDate must be on or after startDate.', 400);
      }

      where.createdAt = {
        ...(start ? { gte: start } : {}),
        ...(end ? { lte: end } : {}),
      };
    }

    if (query.search && String(query.search).trim()) {
      const term = String(query.search).trim();
      andClauses.push({
        OR: [
          { recipientName: { contains: term, mode: 'insensitive' } },
          { recipientPhone: { contains: term, mode: 'insensitive' } },
          { content: { contains: term, mode: 'insensitive' } },
          { senderId: { contains: term, mode: 'insensitive' } },
          { providerMessageId: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    const [messages, total, statusGroups, sums] = await Promise.all([
      prisma.smsMessage.findMany({
        where,
        include: {
          lead: {
            select: { id: true, leadNumber: true, contactName: true, company: true, phone: true, stage: true },
          },
          sentBy: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.smsMessage.count({ where }),
      prisma.smsMessage.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      prisma.smsMessage.aggregate({
        where,
        _sum: { segments: true, providerRate: true },
      }),
    ]);

    const statusCountMap = new Map(statusGroups.map((g) => [g.status, g._count._all]));

    return {
      messages: messages.map(serializeSmsMessage),
      summary: {
        totalMessages: total,
        sentCount: statusCountMap.get('sent') || 0,
        simulatedCount: statusCountMap.get('simulated') || 0,
        failedCount: statusCountMap.get('failed') || 0,
        totalSegments: Number(sums._sum.segments || 0),
        totalCost: Number((Number(sums._sum.providerRate || 0)).toFixed(4)),
      },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  static async deleteMessagesByDateRange(
    input: {
      startDate: string;
      endDate: string;
      status?: string;
    },
    actor: SmsActor
  ) {
    if (!['admin', 'manager'].includes(actor.role)) {
      throw new AppError('Only admins and marketing managers can delete SMS history.', 403);
    }

    const start = parseDateRangeBound(input.startDate, 'start');
    const end = parseDateRangeBound(input.endDate, 'end');
    if (!start || !end) {
      throw new AppError('Both valid startDate and endDate are required.', 400);
    }
    if (start.getTime() > end.getTime()) {
      throw new AppError('End date must be on or after the start date.', 400);
    }

    const where: Prisma.SmsMessageWhereInput = {
      createdAt: {
        gte: start,
        lte: end,
      },
    };

    const statusFilter =
      input.status && ['sent', 'simulated', 'failed'].includes(input.status)
        ? input.status
        : null;
    if (statusFilter) {
      where.status = statusFilter;
    }

    const result = await prisma.smsMessage.deleteMany({ where });

    return {
      deletedCount: result.count,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      status: statusFilter,
    };
  }

  static async ensureDefaultTemplatesSeeded(): Promise<void> {
    const existingSetting = await prisma.setting.findUnique({
      where: { key: 'global' },
      select: { id: true, smsTemplatesSeeded: true },
    });

    if (existingSetting?.smsTemplatesSeeded) return;

    if (existingSetting) {
      const claim = await prisma.setting.updateMany({
        where: { key: 'global', smsTemplatesSeeded: false },
        data: { smsTemplatesSeeded: true },
      });
      if (claim.count === 0) return;
    } else {
      await prisma.setting.create({
        data: {
          key: 'global',
          smsTemplatesSeeded: true,
          pipelineStages: DEFAULT_PIPELINE_STAGES as unknown as Prisma.InputJsonValue,
          serviceTypes: DEFAULT_SERVICE_TYPES,
          lossReasons: DEFAULT_LOSS_REASONS,
          reportPresets: [] as unknown as Prisma.InputJsonValue,
        },
      });
    }

    const count = await prisma.smsTemplate.count();
    if (count === 0) {
      await prisma.smsTemplate.createMany({ data: DEFAULT_SMS_TEMPLATES });
    }
  }

  static async listTemplates() {
    await SmsService.ensureDefaultTemplatesSeeded();
    const templates = await prisma.smsTemplate.findMany({
      include: {
        createdBy: { select: { id: true, name: true, email: true, role: true } },
        updatedBy: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return templates.map(serializeSmsTemplate);
  }

  static async createTemplate(
    input: { name: string; category?: SmsTemplateCategory; body: string },
    actor: SmsActor
  ) {
    if (!['admin', 'manager', 'officer'].includes(actor.role)) {
      throw new AppError('Your role does not have permission to create SMS templates.', 403);
    }

    await SmsService.ensureDefaultTemplatesSeeded();

    const name = input.name.trim();
    const duplicate = await prisma.smsTemplate.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError('An SMS template with this name already exists.', 409);
    }

    const created = await prisma.smsTemplate.create({
      data: {
        name,
        category: input.category || 'General',
        body: input.body.trim(),
        isDefault: false,
        createdById: actor.userId,
        updatedById: actor.userId,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true, role: true } },
        updatedBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    return serializeSmsTemplate(created);
  }

  static async updateTemplate(
    id: string,
    input: { name?: string; category?: SmsTemplateCategory; body?: string },
    actor: SmsActor
  ) {
    if (!['admin', 'manager', 'officer'].includes(actor.role)) {
      throw new AppError('Your role does not have permission to update SMS templates.', 403);
    }
    if (!isValidId(id)) {
      throw new AppError('Invalid SMS template identifier.', 400);
    }

    const template = await prisma.smsTemplate.findUnique({ where: { id } });
    if (!template) {
      throw new AppError('SMS template not found.', 404);
    }

    if (actor.role === 'officer' && (!template.createdById || template.createdById !== actor.userId)) {
      throw new AppError('Officers can only edit SMS templates they created.', 403);
    }

    const updateData: Prisma.SmsTemplateUncheckedUpdateInput = {
      updatedById: actor.userId,
    };

    if (input.name !== undefined) {
      const nextName = input.name.trim();
      const duplicate = await prisma.smsTemplate.findFirst({
        where: {
          id: { not: template.id },
          name: { equals: nextName, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError('Another SMS template with this name already exists.', 409);
      }
      updateData.name = nextName;
    }

    if (input.category !== undefined) updateData.category = input.category;
    if (input.body !== undefined) updateData.body = input.body.trim();

    const updated = await prisma.smsTemplate.update({
      where: { id },
      data: updateData,
      include: {
        createdBy: { select: { id: true, name: true, email: true, role: true } },
        updatedBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    return serializeSmsTemplate(updated);
  }

  static async deleteTemplate(id: string, actor: SmsActor): Promise<{ id: string; name: string }> {
    if (!['admin', 'manager', 'officer'].includes(actor.role)) {
      throw new AppError('Your role does not have permission to delete SMS templates.', 403);
    }
    if (!isValidId(id)) {
      throw new AppError('Invalid SMS template identifier.', 400);
    }

    const template = await prisma.smsTemplate.findUnique({ where: { id } });
    if (!template) {
      throw new AppError('SMS template not found.', 404);
    }

    if (actor.role === 'officer' && (!template.createdById || template.createdById !== actor.userId)) {
      throw new AppError('Officers can only delete SMS templates they created.', 403);
    }

    await prisma.smsTemplate.delete({ where: { id } });
    return { id, name: template.name };
  }
}
