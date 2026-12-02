import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { isValidId, serializeActivity, serializeFollowUp } from '../utils/prisma';
import { AppError } from '../utils/AppError';
import { parseDateInput } from '../utils/kpiFormulas';

export interface ActivityActor {
  userId: string;
  role: string;
}

export class ActivityService {
  static async syncLeadNextFollowUp(leadId: string) {
    const nextPending = await prisma.followUp.findFirst({
      where: {
        leadId,
        status: 'pending',
      },
      orderBy: { dueDate: 'asc' },
      select: { dueDate: true },
    });

    await prisma.lead.update({
      where: { id: leadId },
      data: { nextFollowUpAt: nextPending ? nextPending.dueDate : null },
    });
  }

  static async createActivity(
    leadId: string,
    input: {
      type: any;
      subject: string;
      description?: string;
      outcome?: string;
      performedAt?: string;
      scheduleFollowUp?: {
        dueDate: string;
        type?: any;
        priority?: 'Low' | 'Medium' | 'High';
        title: string;
        notes?: string;
      };
    },
    actor: ActivityActor | string
  ) {
    if (!isValidId(leadId)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const actorUserId = typeof actor === 'string' ? actor : actor.userId;
    const actorRole = typeof actor === 'string' ? 'admin' : actor.role;

    const lead = await prisma.lead.findFirst({
      where: { id: leadId, isDeleted: false },
    });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (
      actorRole === 'officer' &&
      lead.assignedToId &&
      lead.assignedToId !== String(actorUserId)
    ) {
      throw new AppError('Officers can only log activities on their own assigned leads.', 403);
    }

    const performedAt = input.performedAt ? parseDateInput(input.performedAt, 'noon') : new Date();

    const activity = await prisma.activity.create({
      data: {
        leadId: lead.id,
        type: input.type,
        subject: input.subject.trim(),
        description: input.description?.trim() || null,
        outcome: input.outcome?.trim() || null,
        performedAt,
        performedById: actorUserId,
      },
      include: {
        performedBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    if (!lead.lastContactAt || performedAt.getTime() > new Date(lead.lastContactAt).getTime()) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { lastContactAt: performedAt },
      });
    }

    if (input.scheduleFollowUp) {
      await this.createFollowUp(
        {
          lead: lead.id,
          assignedTo: lead.assignedToId || actorUserId,
          dueDate: input.scheduleFollowUp.dueDate,
          type: input.scheduleFollowUp.type || 'call',
          priority: input.scheduleFollowUp.priority || 'Medium',
          title: input.scheduleFollowUp.title,
          notes: input.scheduleFollowUp.notes,
        },
        { userId: actorUserId, role: actorRole }
      );
    }

    return serializeActivity(activity);
  }

  static async listActivitiesForLead(leadId: string) {
    if (!isValidId(leadId)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const leadExists = await prisma.lead.findFirst({
      where: { id: leadId, isDeleted: false },
      select: { id: true },
    });
    if (!leadExists) {
      throw new AppError('Lead not found.', 404);
    }

    const activities = await prisma.activity.findMany({
      where: { leadId },
      include: {
        performedBy: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: [{ performedAt: 'desc' }, { createdAt: 'desc' }],
    });

    return activities.map(serializeActivity);
  }

  static async createFollowUp(
    input: {
      lead: string;
      assignedTo?: string;
      dueDate: string;
      type?: any;
      priority?: 'Low' | 'Medium' | 'High';
      title: string;
      notes?: string;
    },
    actor: ActivityActor | string
  ) {
    if (!isValidId(input.lead)) {
      throw new AppError('Invalid lead identifier.', 400);
    }

    const actorUserId = typeof actor === 'string' ? actor : actor.userId;
    const actorRole = typeof actor === 'string' ? 'admin' : actor.role;

    const lead = await prisma.lead.findFirst({
      where: { id: input.lead, isDeleted: false },
    });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (
      actorRole === 'officer' &&
      lead.assignedToId &&
      lead.assignedToId !== String(actorUserId)
    ) {
      throw new AppError(
        'Officers can only schedule follow-ups for their own assigned leads.',
        403
      );
    }

    const assignedTo =
      actorRole === 'officer'
        ? actorUserId
        : input.assignedTo || lead.assignedToId || actorUserId;

    if (assignedTo && !isValidId(assignedTo)) {
      throw new AppError('Invalid assigned user identifier.', 400);
    }

    const dueDate = parseDateInput(input.dueDate, 'noon');

    const followUp = await prisma.followUp.create({
      data: {
        leadId: lead.id,
        assignedToId: assignedTo,
        dueDate,
        type: input.type || 'call',
        priority: input.priority || 'Medium',
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        status: 'pending',
        createdById: actorUserId,
      },
      include: {
        lead: {
          select: {
            id: true,
            leadNumber: true,
            contactName: true,
            company: true,
            phone: true,
            stage: true,
            serviceInterest: true,
          },
        },
        assignedTo: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    await this.syncLeadNextFollowUp(lead.id);

    if (String(assignedTo) !== String(actorUserId)) {
      await prisma.notification.create({
        data: {
          recipientId: assignedTo,
          type: 'followup_due',
          title: `Follow-Up Scheduled: ${lead.contactName}`,
          message: `${followUp.title} due on ${new Date(followUp.dueDate).toLocaleDateString()}`,
          link: `/leads/${lead.id}`,
        },
      });
    }

    return serializeFollowUp(followUp);
  }

  static async listFollowUps(query: {
    bucket?: 'overdue' | 'today' | 'upcoming' | 'completed' | 'all';
    assignedTo?: string;
    status?: string;
  }) {
    const baseWhere: Prisma.FollowUpWhereInput = {
      lead: { isDeleted: false },
    };

    if (query.assignedTo) {
      if (!isValidId(query.assignedTo)) {
        throw new AppError('Invalid assigned user identifier.', 400);
      }
      baseWhere.assignedToId = query.assignedTo;
    }

    const filter: Prisma.FollowUpWhereInput = { ...baseWhere };

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (query.bucket === 'overdue') {
      filter.status = 'pending';
      filter.dueDate = { lt: startOfToday };
    } else if (query.bucket === 'today') {
      filter.status = 'pending';
      filter.dueDate = { gte: startOfToday, lte: endOfToday };
    } else if (query.bucket === 'upcoming') {
      filter.status = 'pending';
      filter.dueDate = { gt: endOfToday };
    } else if (query.bucket === 'completed') {
      filter.status = 'completed';
    } else if (query.status) {
      filter.status = query.status;
    }

    const [followUps, overdueCount, todayCount, upcomingCount, completedCount] = await Promise.all([
      prisma.followUp.findMany({
        where: filter,
        include: {
          lead: {
            select: {
              id: true,
              leadNumber: true,
              contactName: true,
              company: true,
              phone: true,
              stage: true,
              serviceInterest: true,
              isDeleted: true,
              channel: { select: { id: true, name: true, color: true } },
            },
          },
          assignedTo: { select: { id: true, name: true, email: true, role: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ status: 'desc' }, { dueDate: 'asc' }],
        take: 200,
      }),
      prisma.followUp.count({
        where: { ...baseWhere, status: 'pending', dueDate: { lt: startOfToday } },
      }),
      prisma.followUp.count({
        where: { ...baseWhere, status: 'pending', dueDate: { gte: startOfToday, lte: endOfToday } },
      }),
      prisma.followUp.count({
        where: { ...baseWhere, status: 'pending', dueDate: { gt: endOfToday } },
      }),
      prisma.followUp.count({
        where: { ...baseWhere, status: 'completed' },
      }),
    ]);

    return {
      followUps: followUps.filter((f) => f.lead && !f.lead.isDeleted).map(serializeFollowUp),
      counts: {
        overdue: overdueCount,
        today: todayCount,
        upcoming: upcomingCount,
        completed: completedCount,
      },
    };
  }

  static async updateFollowUpStatus(
    id: string,
    input: { status: 'completed' | 'cancelled' | 'pending'; outcomeNote?: string },
    actor: ActivityActor | string
  ) {
    if (!isValidId(id)) {
      throw new AppError('Invalid follow-up identifier.', 400);
    }

    const actorUserId = typeof actor === 'string' ? actor : actor.userId;
    const actorRole = typeof actor === 'string' ? 'admin' : actor.role;

    const followUp = await prisma.followUp.findUnique({
      where: { id },
      include: { lead: { select: { id: true, isDeleted: true } } },
    });
    if (!followUp) {
      throw new AppError('Follow-up task not found.', 404);
    }

    if (!followUp.lead || followUp.lead.isDeleted) {
      throw new AppError('Associated lead is no longer active.', 404);
    }

    if (actorRole === 'officer' && followUp.assignedToId !== String(actorUserId)) {
      throw new AppError('Officers can only update their own assigned follow-up tasks.', 403);
    }

    const prevStatus = followUp.status;
    const updated = await prisma.followUp.update({
      where: { id },
      data: {
        status: input.status,
        outcomeNote: input.outcomeNote !== undefined ? input.outcomeNote : followUp.outcomeNote,
        completedAt: input.status === 'completed' ? new Date() : null,
      },
      include: {
        lead: {
          select: { id: true, leadNumber: true, contactName: true, company: true, phone: true, stage: true },
        },
        assignedTo: { select: { id: true, name: true, email: true } },
      },
    });

    if (input.status === 'completed' && prevStatus !== 'completed') {
      const now = new Date();
      await prisma.activity.create({
        data: {
          leadId: followUp.leadId,
          type: followUp.type === 'other' ? 'note' : followUp.type,
          subject: `Completed follow-up: ${followUp.title}`,
          outcome: input.outcomeNote || 'Completed on schedule',
          performedAt: now,
          performedById: actorUserId,
        },
      });
      await prisma.lead.update({
        where: { id: followUp.leadId },
        data: { lastContactAt: now },
      });
    }

    if (input.status === 'completed' || input.status === 'cancelled') {
      await prisma.notification.updateMany({
        where: {
          OR: [
            { sourceKey: { startsWith: `followup:overdue:${followUp.id}:` } },
            { sourceKey: { startsWith: `followup:today:${followUp.id}:` } },
          ],
          isDismissed: false,
        },
        data: { isRead: true, isDismissed: true },
      });
    }

    await this.syncLeadNextFollowUp(followUp.leadId);

    return serializeFollowUp(updated);
  }
}
