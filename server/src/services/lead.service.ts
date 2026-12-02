import { Prisma } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { prisma } from '../config/db';
import { NotificationService } from './notification.service';
import {
  isValidId,
  serializeActivity,
  serializeFollowUp,
  serializeLead,
} from '../utils/prisma';
import { AppError } from '../utils/AppError';
import { parseDateInput } from '../utils/kpiFormulas';

const QUALIFIED_STAGES = new Set([
  'Proposal / Negotiation',
  'Won (Converted)',
]);

const LEAD_LIST_INCLUDE = {
  channel: { select: { id: true, name: true, category: true, color: true, icon: true } },
  campaign: { select: { id: true, name: true, status: true } },
  assignedTo: { select: { id: true, name: true, email: true, role: true } },
  createdBy: { select: { id: true, name: true, email: true } },
  stageHistory: { orderBy: { changedAt: 'asc' as const } },
};

const LEAD_DETAIL_INCLUDE = {
  channel: { select: { id: true, name: true, category: true, color: true, icon: true } },
  campaign: { select: { id: true, name: true, status: true, budget: true } },
  assignedTo: { select: { id: true, name: true, email: true, phone: true, role: true } },
  createdBy: { select: { id: true, name: true, email: true } },
  stageHistory: { orderBy: { changedAt: 'asc' as const } },
};

export interface ListLeadsQuery {
  search?: string;
  channel?: string;
  campaign?: string;
  stage?: string;
  assignedTo?: string;
  serviceInterest?: string;
  priority?: string;
  startDate?: string;
  endDate?: string;
  staleOnly?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: string | number;
  limit?: string | number;
}

export class LeadService {
  static async getNextLeadSequence(): Promise<number> {
    const existing = await prisma.lead.findMany({
      where: { leadNumber: { startsWith: 'ODG-' } },
      select: { leadNumber: true },
    });

    let maxNum = 0;
    for (const row of existing) {
      const m = /^ODG-(\d+)$/.exec(row.leadNumber);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxNum) {
          maxNum = n;
        }
      }
    }

    if (maxNum > 0) {
      return maxNum + 1;
    }
    const count = await prisma.lead.count();
    return 1001 + count;
  }

  static async generateLeadNumber(): Promise<string> {
    const nextNum = await this.getNextLeadSequence();
    return `ODG-${String(nextNum).padStart(4, '0')}`;
  }

  static async checkDuplicates(phone?: string, email?: string, excludeId?: string) {
    const cleanPhone = (phone || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const digitsOnly = cleanPhone.replace(/\D/g, '');
    const tail = digitsOnly.length >= 6 ? digitsOnly.slice(-7) : '';

    const orClauses: Prisma.LeadWhereInput[] = [];
    if (tail) {
      orClauses.push({ phone: { contains: tail } });
      orClauses.push({ phone: { contains: digitsOnly.slice(-4) } });
    } else if (cleanPhone.length >= 5) {
      orClauses.push({ phone: { contains: cleanPhone, mode: 'insensitive' } });
    }
    if (cleanEmail.length >= 4) {
      orClauses.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
    }

    if (orClauses.length === 0) {
      return [];
    }

    const where: Prisma.LeadWhereInput = {
      isDeleted: false,
      OR: orClauses,
      ...(excludeId && isValidId(excludeId) ? { id: { not: excludeId } } : {}),
    };

    const candidates = await prisma.lead.findMany({
      where,
      select: {
        id: true,
        leadNumber: true,
        contactName: true,
        company: true,
        phone: true,
        email: true,
        stage: true,
        createdAt: true,
        channel: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
      },
      take: 25,
    });

    const filtered = candidates.filter((c) => {
      if (cleanEmail.length >= 4 && (c.email || '').toLowerCase() === cleanEmail) {
        return true;
      }
      if (tail) {
        const cDigits = (c.phone || '').replace(/\D/g, '');
        return cDigits.endsWith(tail);
      }
      if (cleanPhone.length >= 5) {
        return (c.phone || '').toLowerCase().includes(cleanPhone.toLowerCase());
      }
      return false;
    });

    return filtered.slice(0, 5).map(serializeLead);
  }

  static async listLeads(query: ListLeadsQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.LeadWhereInput = { isDeleted: false };
    const andClauses: Prisma.LeadWhereInput[] = [];

    if (query.channel) {
      if (!isValidId(query.channel)) throw new AppError('Invalid channel identifier.', 400);
      where.channelId = query.channel;
    }
    if (query.campaign) {
      if (!isValidId(query.campaign)) throw new AppError('Invalid campaign identifier.', 400);
      where.campaignId = query.campaign;
    }
    if (query.stage) where.stage = query.stage;
    if (query.assignedTo) {
      if (query.assignedTo === 'unassigned') {
        where.assignedToId = null;
      } else {
        if (!isValidId(query.assignedTo)) {
          throw new AppError('Invalid assigned user identifier.', 400);
        }
        where.assignedToId = query.assignedTo;
      }
    }
    if (query.serviceInterest) where.serviceInterest = query.serviceInterest;
    if (query.priority) where.priority = query.priority;

    if (query.startDate || query.endDate) {
      const createdFilter: Prisma.DateTimeFilter = {};
      if (query.startDate) {
        createdFilter.gte = parseDateInput(query.startDate, 'start');
      }
      if (query.endDate) {
        createdFilter.lte = parseDateInput(query.endDate, 'end');
      }
      where.createdAt = createdFilter;
    }

    if (query.staleOnly === 'true') {
      if (query.stage === 'Won (Converted)' || query.stage === 'Lost') {
        return {
          leads: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        };
      }
      const settings = await prisma.setting.findUnique({
        where: { key: 'global' },
        select: { staleLeadDays: true },
      });
      const staleDays = settings?.staleLeadDays || 7;
      const cutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
      if (!query.stage) {
        where.stage = { notIn: ['Won (Converted)', 'Lost'] };
      }
      andClauses.push({
        OR: [
          { lastContactAt: { lt: cutoff } },
          { lastContactAt: null, createdAt: { lt: cutoff } },
        ],
      });
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      andClauses.push({
        OR: [
          { leadNumber: { contains: term, mode: 'insensitive' } },
          { contactName: { contains: term, mode: 'insensitive' } },
          { company: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { location: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    const allowedSortFields = new Set([
      'createdAt',
      'contactName',
      'estimatedValue',
      'actualValue',
      'lastContactAt',
      'nextFollowUpAt',
      'priority',
      'stage',
    ]);

    const sortField = allowedSortFields.has(query.sortBy || '') ? query.sortBy! : 'createdAt';
    const sortDir: Prisma.SortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        include: LEAD_LIST_INCLUDE,
        orderBy: [{ [sortField]: sortDir }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.lead.count({ where }),
    ]);

    return {
      leads: leads.map(serializeLead),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  static async getLeadById(id: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const lead = await prisma.lead.findFirst({
      where: { id, isDeleted: false },
      include: LEAD_DETAIL_INCLUDE,
    });

    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    const [activities, followUps] = await Promise.all([
      prisma.activity.findMany({
        where: { leadId: id },
        include: { performedBy: { select: { id: true, name: true, email: true, role: true } } },
        orderBy: [{ performedAt: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.followUp.findMany({
        where: { leadId: id },
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ status: 'desc' }, { dueDate: 'asc' }],
      }),
    ]);

    return {
      lead: serializeLead(lead),
      activities: activities.map(serializeActivity),
      followUps: followUps.map(serializeFollowUp),
    };
  }

  static async createLead(
    input: Record<string, any>,
    actor: { userId: string; name: string; role?: string }
  ) {
    const stage = input.stage || 'New Enquiry';
    if (stage === 'Lost' && !input.lossReason) {
      throw new AppError('A loss reason is required when marking a lead as Lost.', 400);
    }

    if (!isValidId(input.channel)) {
      throw new AppError('Invalid channel identifier.', 400);
    }
    if (input.campaign && !isValidId(input.campaign)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }
    if (input.assignedTo && !isValidId(input.assignedTo)) {
      throw new AppError('Invalid assigned user identifier.', 400);
    }

    if (
      actor.role === 'officer' &&
      input.assignedTo &&
      String(input.assignedTo) !== String(actor.userId)
    ) {
      throw new AppError(
        'Only admins or managers can assign a lead to another team member.',
        403
      );
    }

    const leadNumber = await this.generateLeadNumber();
    const now = new Date();

    const isQualified = QUALIFIED_STAGES.has(stage);
    const isWon = stage === 'Won (Converted)';
    const isLost = stage === 'Lost';

    const assignedToId =
      actor.role === 'officer'
        ? actor.userId
        : input.assignedTo === undefined
          ? actor.userId
          : input.assignedTo && input.assignedTo !== ''
            ? String(input.assignedTo)
            : null;

    const nextFollowUpDate =
      input.nextFollowUpAt && String(input.nextFollowUpAt).trim() !== ''
        ? parseDateInput(String(input.nextFollowUpAt), 'noon')
        : null;

    const lead = await prisma.lead.create({
      data: {
        leadNumber,
        contactName: String(input.contactName).trim(),
        company: input.company ? String(input.company).trim() : null,
        phone: String(input.phone).trim(),
        email: input.email ? String(input.email).trim().toLowerCase() : null,
        location: input.location ? String(input.location).trim() : null,
        serviceInterest: input.serviceInterest,
        channelId: String(input.channel),
        campaignId: input.campaign && input.campaign !== '' ? String(input.campaign) : null,
        assignedToId,
        estimatedValue: Number(input.estimatedValue) || 0,
        actualValue: isWon
          ? Number(input.actualValue ?? input.estimatedValue) || 0
          : Number(input.actualValue) || 0,
        priority: input.priority || 'Medium',
        stage,
        lossReason: isLost ? input.lossReason : null,
        lossNote: isLost ? input.lossNote || null : null,
        tags: Array.isArray(input.tags) ? input.tags : [],
        notes: input.notes ? String(input.notes).trim() : null,
        nextFollowUpAt: nextFollowUpDate,
        qualifiedAt: isQualified ? now : null,
        wonAt: isWon ? now : null,
        lostAt: isLost ? now : null,
        createdById: actor.userId,
        stageHistory: {
          create: [
            {
              fromStage: null,
              toStage: stage,
              changedById: actor.userId,
              changedByName: actor.name,
              changedAt: now,
              durationInPreviousStageDays: 0,
              note: 'Initial lead creation',
            },
          ],
        },
      },
      include: LEAD_LIST_INCLUDE,
    });

    if (nextFollowUpDate) {
      await prisma.followUp.create({
        data: {
          leadId: lead.id,
          assignedToId: assignedToId || actor.userId,
          dueDate: nextFollowUpDate,
          type: 'call',
          priority: lead.priority || 'Medium',
          title: `Follow up with ${lead.contactName} (${lead.serviceInterest})`,
          notes: lead.notes || null,
          status: 'pending',
          createdById: actor.userId,
        },
      });
    }

    if (isWon) {
      await NotificationService.notifyDealWon(lead, actor);
    }

    if (assignedToId && assignedToId !== String(actor.userId)) {
      await prisma.notification.create({
        data: {
          recipientId: assignedToId,
          type: 'lead_assigned',
          title: `New Lead Assigned: ${lead.contactName}`,
          message: `${actor.name} assigned lead ${lead.leadNumber} (${lead.serviceInterest}) to you.`,
          link: `/leads/${lead.id}`,
        },
      });
    }

    return serializeLead(lead);
  }

  static async updateLead(
    id: string,
    input: Record<string, any>,
    actor: { userId: string; name: string; role: string }
  ) {
    if (!isValidId(id)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const lead = await prisma.lead.findFirst({ where: { id, isDeleted: false } });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (actor.role === 'officer' && lead.assignedToId && lead.assignedToId !== actor.userId) {
      throw new AppError('Officers can only update leads assigned to themselves.', 403);
    }

    const prevAssignedTo = lead.assignedToId || null;
    const stageChanged = Boolean(input.stage && input.stage !== lead.stage);

    if (
      actor.role === 'officer' &&
      input.assignedTo !== undefined &&
      String(input.assignedTo || '') !== (prevAssignedTo || '')
    ) {
      if (input.assignedTo && String(input.assignedTo) !== actor.userId) {
        throw new AppError('Only admins or managers can reassign leads to another team member.', 403);
      }
    }

    if (stageChanged && input.stage === 'Lost' && !input.lossReason && !lead.lossReason) {
      throw new AppError('A loss reason is required when marking a lead as Lost.', 400);
    }

    if (input.channel && !isValidId(input.channel)) {
      throw new AppError('Invalid channel identifier.', 400);
    }
    if (input.campaign && !isValidId(input.campaign)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }
    if (input.assignedTo && !isValidId(input.assignedTo)) {
      throw new AppError('Invalid assigned user identifier.', 400);
    }

    const updateData: Prisma.LeadUncheckedUpdateInput = {};

    if (input.contactName !== undefined) updateData.contactName = String(input.contactName).trim();
    if (input.company !== undefined) updateData.company = input.company ? String(input.company).trim() : null;
    if (input.phone !== undefined) updateData.phone = String(input.phone).trim();
    if (input.email !== undefined) {
      updateData.email = input.email ? String(input.email).trim().toLowerCase() : null;
    }
    if (input.location !== undefined) {
      updateData.location = input.location ? String(input.location).trim() : null;
    }
    if (input.serviceInterest !== undefined) updateData.serviceInterest = input.serviceInterest;
    if (input.channel !== undefined) updateData.channelId = String(input.channel);
    if (input.priority !== undefined) updateData.priority = input.priority;
    if (input.estimatedValue !== undefined) updateData.estimatedValue = Number(input.estimatedValue) || 0;
    if (input.actualValue !== undefined) updateData.actualValue = Number(input.actualValue) || 0;
    if (input.tags !== undefined) updateData.tags = Array.isArray(input.tags) ? input.tags : [];
    if (input.notes !== undefined) updateData.notes = input.notes ? String(input.notes).trim() : null;

    const prevNextFollowUpDay = lead.nextFollowUpAt
      ? new Date(lead.nextFollowUpAt).toISOString().slice(0, 10)
      : null;

    if (input.campaign !== undefined) {
      updateData.campaignId = input.campaign ? String(input.campaign) : null;
    }
    if (input.assignedTo !== undefined) {
      updateData.assignedToId = input.assignedTo ? String(input.assignedTo) : null;
    }
    if (input.nextFollowUpAt !== undefined) {
      updateData.nextFollowUpAt =
        input.nextFollowUpAt && String(input.nextFollowUpAt).trim() !== ''
          ? parseDateInput(String(input.nextFollowUpAt), 'noon')
          : null;
    }
    if (!stageChanged && lead.stage === 'Lost') {
      if (input.lossReason !== undefined) {
        updateData.lossReason = input.lossReason || lead.lossReason || 'Other';
      }
      if (input.lossNote !== undefined) {
        updateData.lossNote = input.lossNote || null;
      }
    }

    const updated = await prisma.lead.update({
      where: { id },
      data: updateData,
    });

    if (input.nextFollowUpAt !== undefined) {
      if (updated.nextFollowUpAt) {
        const nextDay = new Date(updated.nextFollowUpAt).toISOString().slice(0, 10);
        const existingPending = await prisma.followUp.findFirst({
          where: { leadId: updated.id, status: 'pending' },
          orderBy: { dueDate: 'asc' },
        });

        if (!existingPending) {
          await prisma.followUp.create({
            data: {
              leadId: updated.id,
              assignedToId: updated.assignedToId || actor.userId,
              dueDate: updated.nextFollowUpAt,
              type: 'call',
              priority: updated.priority || 'Medium',
              title: `Follow up with ${updated.contactName} (${updated.serviceInterest})`,
              notes: updated.notes || null,
              status: 'pending',
              createdById: actor.userId,
            },
          });
        } else if (nextDay !== prevNextFollowUpDay) {
          await prisma.followUp.update({
            where: { id: existingPending.id },
            data: {
              dueDate: updated.nextFollowUpAt,
              ...(updated.assignedToId ? { assignedToId: updated.assignedToId } : {}),
            },
          });
        }
      } else if (prevNextFollowUpDay) {
        await prisma.followUp.updateMany({
          where: { leadId: updated.id, status: 'pending' },
          data: { status: 'cancelled' },
        });
      }
    }

    const newAssignedTo = updated.assignedToId || null;
    if (newAssignedTo && newAssignedTo !== prevAssignedTo) {
      await prisma.followUp.updateMany({
        where: { leadId: updated.id, status: 'pending' },
        data: { assignedToId: newAssignedTo },
      });
    }

    if (stageChanged) {
      await this.changeStage(
        id,
        {
          toStage: input.stage,
          lossReason: input.lossReason,
          lossNote: input.lossNote,
          actualValue: input.actualValue,
          note: 'Stage updated via lead edit',
        },
        actor
      );
    }

    if (newAssignedTo && newAssignedTo !== prevAssignedTo && newAssignedTo !== actor.userId) {
      await prisma.notification.create({
        data: {
          recipientId: newAssignedTo,
          type: 'lead_assigned',
          title: `Lead Assigned: ${updated.contactName}`,
          message: `${actor.name} assigned lead ${updated.leadNumber} to you.`,
          link: `/leads/${updated.id}`,
        },
      });
    }

    const finalLead = await prisma.lead.findUnique({
      where: { id },
      include: LEAD_LIST_INCLUDE,
    });

    return serializeLead(finalLead);
  }

  static async changeStage(
    id: string,
    input: {
      toStage: string;
      note?: string;
      lossReason?: string | null;
      lossNote?: string | null;
      actualValue?: number;
    },
    actor: { userId: string; name: string; role: string }
  ) {
    if (!isValidId(id)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const lead = await prisma.lead.findFirst({
      where: { id, isDeleted: false },
      include: { stageHistory: { orderBy: { changedAt: 'asc' } } },
    });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (actor.role === 'officer' && lead.assignedToId && lead.assignedToId !== actor.userId) {
      throw new AppError('Officers can only change stages on their own assigned leads.', 403);
    }

    const fromStage = lead.stage;
    const toStage = input.toStage;

    if (toStage === 'Lost' && !input.lossReason && !lead.lossReason) {
      throw new AppError('A loss reason is required when marking a lead as Lost.', 400);
    }

    const now = new Date();
    const lastStageChangeAt =
      lead.stageHistory.length > 0
        ? lead.stageHistory[lead.stageHistory.length - 1].changedAt
        : lead.createdAt;

    const durationDays = Math.max(
      0,
      Number(((now.getTime() - new Date(lastStageChangeAt).getTime()) / (1000 * 60 * 60 * 24)).toFixed(2))
    );

    const updateData: Prisma.LeadUncheckedUpdateInput = { stage: toStage };

    if (QUALIFIED_STAGES.has(toStage)) {
      if (!lead.qualifiedAt) {
        updateData.qualifiedAt = now;
      }
    } else if (toStage !== 'Lost') {
      updateData.qualifiedAt = null;
    }

    if (toStage === 'Won (Converted)') {
      updateData.wonAt = lead.wonAt || now;
      updateData.lostAt = null;
      updateData.lossReason = null;
      updateData.lossNote = null;
      if (input.actualValue !== undefined) {
        updateData.actualValue = Number(input.actualValue);
      } else if (!lead.actualValue || lead.actualValue === 0) {
        updateData.actualValue = lead.estimatedValue;
      }
    } else if (toStage === 'Lost') {
      updateData.lostAt = now;
      updateData.wonAt = null;
      updateData.actualValue = 0;
      updateData.lossReason = input.lossReason || lead.lossReason || 'Other';
      updateData.lossNote = input.lossNote ?? lead.lossNote ?? null;
    } else {
      updateData.wonAt = null;
      updateData.lostAt = null;
      updateData.actualValue = 0;
      updateData.lossReason = null;
      updateData.lossNote = null;
    }

    const updated = await prisma.lead.update({
      where: { id },
      data: {
        ...updateData,
        ...(fromStage !== toStage
          ? {
              stageHistory: {
                create: {
                  fromStage,
                  toStage,
                  changedById: actor.userId,
                  changedByName: actor.name,
                  changedAt: now,
                  durationInPreviousStageDays: durationDays,
                  note:
                    input.note || (toStage === 'Lost' ? `Lost: ${input.lossReason}` : null),
                },
              },
            }
          : {}),
      },
      include: LEAD_LIST_INCLUDE,
    });

    if (fromStage !== 'Won (Converted)' && toStage === 'Won (Converted)') {
      await NotificationService.notifyDealWon(updated, actor);
    }

    return serializeLead(updated);
  }

  static async softDeleteLead(id: string, actorUserId: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const existing = await prisma.lead.findFirst({
      where: { id, isDeleted: false },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError('Lead not found.', 404);
    }

    const lead = await prisma.lead.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        deletedById: actorUserId,
      },
    });

    await prisma.notification.updateMany({
      where: { link: `/leads/${id}`, isDismissed: false },
      data: { isRead: true, isDismissed: true },
    });

    return serializeLead(lead);
  }

  static async listTrashLeads() {
    const deleted = await prisma.lead.findMany({
      where: { isDeleted: true },
      include: {
        channel: { select: { id: true, name: true, category: true, color: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        deletedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    });
    return deleted.map(serializeLead);
  }

  static async restoreLead(id: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const existing = await prisma.lead.findFirst({
      where: { id, isDeleted: true },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError('Deleted lead not found.', 404);
    }

    const lead = await prisma.lead.update({
      where: { id },
      data: {
        isDeleted: false,
        deletedAt: null,
        deletedById: null,
      },
    });

    return serializeLead(lead);
  }

  static async previewCsvImport(csvText: string, columnMapping?: Record<string, string>) {
    if (!csvText || !csvText.trim()) {
      throw new AppError('CSV content cannot be empty.', 400);
    }

    let rawRecords: Record<string, string>[] = [];
    try {
      rawRecords = parse(csvText.trim(), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch (err: any) {
      throw new AppError(`Invalid CSV format: ${err.message}`, 400);
    }

    if (rawRecords.length === 0) {
      throw new AppError('No data rows found in the CSV.', 400);
    }

    const headers = Object.keys(rawRecords[0]);

    const autoPick = (candidates: string[]) =>
      headers.find((h) =>
        candidates.some((c) => h.toLowerCase().replace(/[^a-z0-9]/g, '') === c)
      ) || '';

    const suggestedMapping: Record<string, string> = {
      contactName:
        columnMapping?.contactName ??
        autoPick(['contactname', 'name', 'fullname', 'customer', 'clientname']),
      company:
        columnMapping?.company ??
        autoPick(['company', 'organization', 'business', 'companyname']),
      phone:
        columnMapping?.phone ??
        autoPick(['phone', 'phonenumber', 'mobile', 'tel', 'telephone', 'contact']),
      email:
        columnMapping?.email ??
        autoPick(['email', 'emailaddress', 'mail']),
      location:
        columnMapping?.location ??
        autoPick(['location', 'city', 'town', 'address', 'region']),
      serviceInterest:
        columnMapping?.serviceInterest ??
        autoPick(['serviceinterest', 'service', 'product', 'interest']),
      channel:
        columnMapping?.channel ??
        autoPick(['channel', 'source', 'leadsource', 'marketingchannel']),
      estimatedValue:
        columnMapping?.estimatedValue ??
        autoPick(['estimatedvalue', 'value', 'dealvalue', 'amount', 'budget']),
      priority:
        columnMapping?.priority ??
        autoPick(['priority', 'urgency']),
      stage:
        columnMapping?.stage ??
        autoPick(['stage', 'status', 'pipelinestage']),
      notes:
        columnMapping?.notes ??
        autoPick(['notes', 'note', 'comments', 'description']),
    };

    const existingLeads = await prisma.lead.findMany({
      where: { isDeleted: false },
      select: { phone: true, email: true, contactName: true, leadNumber: true },
    });

    const existingPhones = new Set(
      existingLeads
        .map((l) => (l.phone || '').replace(/\D/g, '').slice(-7))
        .filter((p) => p.length >= 6)
    );
    const existingEmails = new Set(
      existingLeads
        .map((l) => (l.email || '').toLowerCase().trim())
        .filter(Boolean)
    );

    const seenBatchPhones = new Set<string>();
    const seenBatchEmails = new Set<string>();

    const previewRows = rawRecords.slice(0, 5000).map((row, index) => {
      const getVal = (field: string) => {
        const col = suggestedMapping[field];
        return col && row[col] !== undefined ? String(row[col]).trim() : '';
      };

      const contactName = getVal('contactName');
      const company = getVal('company');
      const phone = getVal('phone');
      const email = getVal('email').toLowerCase();
      const location = getVal('location');
      const serviceInterest = getVal('serviceInterest') || 'Vehicle Tracking';
      const channelName = getVal('channel') || 'Website Form';
      const estimatedValue = Number(getVal('estimatedValue').replace(/[^0-9.]/g, '')) || 0;
      const priorityRaw = getVal('priority');
      const priority = ['Low', 'Medium', 'High'].includes(priorityRaw) ? priorityRaw : 'Medium';
      const stage = getVal('stage') || 'New Enquiry';
      const notes = getVal('notes');

      const errors: string[] = [];
      if (!contactName || contactName.length < 2) {
        errors.push('Missing Contact Name');
      }
      if (!phone || !/^\d{10}$/.test(phone)) {
        errors.push('Phone must be exactly 10 digits');
      }

      const phoneTail = phone.replace(/\D/g, '').slice(-7);
      const isDuplicate =
        (phoneTail.length >= 6 &&
          (existingPhones.has(phoneTail) || seenBatchPhones.has(phoneTail))) ||
        (email.length > 3 && (existingEmails.has(email) || seenBatchEmails.has(email)));

      if (errors.length === 0) {
        if (phoneTail.length >= 6) seenBatchPhones.add(phoneTail);
        if (email.length > 3) seenBatchEmails.add(email);
      }

      return {
        rowNumber: index + 1,
        contactName,
        company,
        phone,
        email,
        location,
        serviceInterest,
        channelName,
        estimatedValue,
        priority,
        stage,
        notes,
        isValid: errors.length === 0,
        isDuplicate,
        errors,
      };
    });

    return {
      headers,
      suggestedMapping,
      totalRows: previewRows.length,
      validRowsCount: previewRows.filter((r) => r.isValid).length,
      invalidRowsCount: previewRows.filter((r) => !r.isValid).length,
      duplicateRowsCount: previewRows.filter((r) => r.isDuplicate).length,
      previewRows,
    };
  }

  static async commitCsvImport(
    input: {
      csvText: string;
      columnMapping?: Record<string, string>;
      skipDuplicates?: boolean;
    },
    actor: { userId: string; name: string }
  ) {
    const preview = await this.previewCsvImport(input.csvText, input.columnMapping);
    const skipDuplicates = input.skipDuplicates !== false;

    const channels = await prisma.channel.findMany();
    const defaultChannel = channels.find((c) => c.code === 'website_form') || channels[0];

    if (!defaultChannel) {
      throw new AppError(
        'No marketing channels configured. Add a channel before importing leads.',
        400
      );
    }

    const findChannelId = (name: string) => {
      const clean = (name || '').toLowerCase().trim();
      if (!clean) return defaultChannel.id;
      const exactMatch = channels.find(
        (c) => c.name.toLowerCase() === clean || c.code.toLowerCase() === clean
      );
      if (exactMatch) return exactMatch.id;
      if (clean.length >= 3) {
        const partialMatch = channels.find((c) => c.name.toLowerCase().includes(clean));
        if (partialMatch) return partialMatch.id;
      }
      return defaultChannel.id;
    };

    let seq = await this.getNextLeadSequence();
    const now = new Date();
    const rowsToCreate: Array<{
      leadNumber: string;
      contactName: string;
      company: string | null;
      phone: string;
      email: string | null;
      location: string | null;
      serviceInterest: string;
      channelId: string;
      assignedToId: string;
      estimatedValue: number;
      actualValue: number;
      priority: string;
      stage: string;
      lossReason: string | null;
      notes: string | null;
      qualifiedAt: Date | null;
      wonAt: Date | null;
      lostAt: Date | null;
      createdById: string;
    }> = [];

    let skippedDuplicatesCount = 0;
    let errorsCount = 0;

    for (const row of preview.previewRows) {
      if (!row.isValid) {
        errorsCount++;
        continue;
      }
      if (row.isDuplicate && skipDuplicates) {
        skippedDuplicatesCount++;
        continue;
      }

      const leadNumber = `ODG-${String(seq++).padStart(4, '0')}`;
      const isQualified = QUALIFIED_STAGES.has(row.stage);
      const isWon = row.stage === 'Won (Converted)';
      const isLost = row.stage === 'Lost';

      rowsToCreate.push({
        leadNumber,
        contactName: row.contactName,
        company: row.company || null,
        phone: row.phone,
        email: row.email || null,
        location: row.location || null,
        serviceInterest: row.serviceInterest,
        channelId: findChannelId(row.channelName),
        assignedToId: actor.userId,
        estimatedValue: row.estimatedValue,
        actualValue: isWon ? row.estimatedValue : 0,
        priority: row.priority,
        stage: row.stage,
        lossReason: isLost ? 'Other' : null,
        notes: row.notes || null,
        qualifiedAt: isQualified ? now : null,
        wonAt: isWon ? now : null,
        lostAt: isLost ? now : null,
        createdById: actor.userId,
      });
    }

    if (rowsToCreate.length > 0) {
      await prisma.$transaction(
        rowsToCreate.map((rowData) =>
          prisma.lead.create({
            data: {
              ...rowData,
              stageHistory: {
                create: {
                  fromStage: null,
                  toStage: rowData.stage,
                  changedById: actor.userId,
                  changedByName: actor.name,
                  changedAt: now,
                  durationInPreviousStageDays: 0,
                  note: 'Imported via CSV Bulk Import',
                },
              },
            },
          })
        )
      );
    }

    return {
      importedCount: rowsToCreate.length,
      skippedDuplicatesCount,
      errorsCount,
    };
  }
}
