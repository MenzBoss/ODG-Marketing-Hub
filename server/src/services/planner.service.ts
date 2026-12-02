import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { PlannerStatus, UserRole } from '../constants/defaults';
import { isValidId, serializePlannerItem } from '../utils/prisma';
import { AppError } from '../utils/AppError';
import { parseDateInput } from '../utils/kpiFormulas';

interface Actor {
  userId: string;
  role: UserRole;
}

const PLANNER_INCLUDE = {
  assignedTo: { select: { id: true, name: true, email: true, role: true } },
  createdBy: { select: { id: true, name: true, email: true, role: true } },
  channel: { select: { id: true, name: true, category: true, color: true, icon: true } },
  campaign: { select: { id: true, name: true, status: true } },
  lead: {
    select: {
      id: true,
      leadNumber: true,
      contactName: true,
      company: true,
      phone: true,
      stage: true,
      isDeleted: true,
    },
  },
};

function validateOptionalId(value: string | null | undefined, label: string): string | null {
  if (!value) return null;
  if (!isValidId(value)) {
    throw new AppError(`Invalid ${label} ID`, 400);
  }
  return value;
}

function getStartOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function toLocalDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export class PlannerService {
  static async listItems(query: {
    itemType?: 'content' | 'meeting';
    status?: PlannerStatus;
    channel?: string;
    assignedTo?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }) {
    const where: Prisma.PlannerItemWhereInput = {};

    if (query.itemType && ['content', 'meeting'].includes(query.itemType)) {
      where.itemType = query.itemType;
    }

    if (query.status && ['planned', 'in_progress', 'completed', 'cancelled'].includes(query.status)) {
      where.status = query.status;
    }

    if (query.channel && isValidId(query.channel)) {
      where.channelId = query.channel;
    }

    if (query.assignedTo && isValidId(query.assignedTo)) {
      where.assignedToId = query.assignedTo;
    }

    if (query.startDate || query.endDate) {
      const scheduledFilter: Prisma.DateTimeFilter = {};
      if (query.startDate) scheduledFilter.gte = parseDateInput(query.startDate, 'start');
      if (query.endDate) scheduledFilter.lte = parseDateInput(query.endDate, 'end');
      where.scheduledAt = scheduledFilter;
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { location: { contains: term, mode: 'insensitive' } },
        { attendees: { has: term } },
      ];
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const [items, scheduledPosts, upcomingMeetings, todayCount, completedCount] = await Promise.all([
      prisma.plannerItem.findMany({
        where,
        include: PLANNER_INCLUDE,
        orderBy: { scheduledAt: 'asc' },
        take: 500,
      }),
      prisma.plannerItem.count({
        where: {
          itemType: 'content',
          status: { in: ['planned', 'in_progress'] },
        },
      }),
      prisma.plannerItem.count({
        where: {
          itemType: 'meeting',
          status: { in: ['planned', 'in_progress'] },
          scheduledAt: { gte: startOfToday },
        },
      }),
      prisma.plannerItem.count({
        where: {
          status: { in: ['planned', 'in_progress'] },
          scheduledAt: { gte: startOfToday, lte: endOfToday },
        },
      }),
      prisma.plannerItem.count({ where: { status: 'completed' } }),
    ]);

    const sanitizedItems = items.map((item) => {
      const mapped = serializePlannerItem(item);
      if (mapped.lead?.isDeleted) {
        mapped.lead = null;
      }
      return mapped;
    });

    return {
      items: sanitizedItems,
      counts: {
        scheduledPosts,
        upcomingMeetings,
        today: todayCount,
        completed: completedCount,
      },
    };
  }

  static async createItem(data: Record<string, any>, actor: Actor) {
    const scheduledAt = new Date(data.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new AppError('Invalid scheduled date & time', 400);
    }

    if (scheduledAt.getTime() < getStartOfToday().getTime()) {
      throw new AppError('You cannot plan content or meetings on a past date.', 400);
    }

    let endAt: Date | null = null;
    if (data.endAt) {
      const parsedEnd = new Date(data.endAt);
      if (Number.isNaN(parsedEnd.getTime())) {
        throw new AppError('Invalid end date & time', 400);
      }
      if (parsedEnd < scheduledAt) {
        throw new AppError('End time must be after start time', 400);
      }
      endAt = parsedEnd;
    }

    const assignedToId = validateOptionalId(data.assignedTo, 'assigned user') || actor.userId;
    const channelId = validateOptionalId(data.channel, 'channel');
    const campaignId = validateOptionalId(data.campaign, 'campaign');
    const leadId = validateOptionalId(data.lead, 'lead');

    const status: PlannerStatus = data.status || 'planned';

    const created = await prisma.plannerItem.create({
      data: {
        itemType: data.itemType,
        title: String(data.title).trim(),
        description: data.description || '',
        scheduledAt,
        endAt,
        status,
        assignedToId,
        createdById: actor.userId,
        channelId: data.itemType === 'content' ? channelId : null,
        campaignId: data.itemType === 'content' ? campaignId : null,
        contentFormat: data.itemType === 'content' ? data.contentFormat || 'post' : null,
        assetLink: data.itemType === 'content' ? data.assetLink || '' : '',
        meetingType: data.itemType === 'meeting' ? data.meetingType || 'client_demo' : null,
        location: data.itemType === 'meeting' ? data.location || '' : '',
        meetingLink: data.itemType === 'meeting' ? data.meetingLink || '' : '',
        attendees:
          data.itemType === 'meeting' && Array.isArray(data.attendees) ? data.attendees : [],
        leadId: data.itemType === 'meeting' ? leadId : null,
        completedAt: status === 'completed' ? new Date() : null,
      },
      include: PLANNER_INCLUDE,
    });

    if (assignedToId && assignedToId !== actor.userId) {
      await prisma.notification.create({
        data: {
          recipientId: assignedToId,
          type: data.itemType === 'meeting' ? 'planner_meeting' : 'planner_content',
          title:
            data.itemType === 'meeting'
              ? 'New meeting scheduled'
              : 'New content post assigned',
          message: `${data.title} scheduled for ${scheduledAt.toLocaleString()}`,
          link: '/planner',
        },
      });
    }

    return serializePlannerItem(created);
  }

  static async updateItem(id: string, data: Record<string, any>, actor: Actor) {
    if (!isValidId(id)) {
      throw new AppError('Invalid planner item ID', 400);
    }

    const existing = await prisma.plannerItem.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Scheduled item not found', 404);
    }

    const isOwner =
      existing.createdById === actor.userId ||
      (existing.assignedToId && existing.assignedToId === actor.userId);

    if (actor.role === 'officer' && !isOwner) {
      throw new AppError('You can only edit content or meetings you created or own', 403);
    }

    const nextType = data.itemType || existing.itemType;
    const prevAssignee = existing.assignedToId || null;
    const updateData: Prisma.PlannerItemUncheckedUpdateInput = { itemType: nextType };

    if (data.title !== undefined) updateData.title = String(data.title).trim();
    if (data.description !== undefined) updateData.description = data.description;

    let nextScheduledAt = existing.scheduledAt;
    if (data.scheduledAt !== undefined) {
      const parsedStart = new Date(data.scheduledAt);
      if (Number.isNaN(parsedStart.getTime())) {
        throw new AppError('Invalid scheduled date & time', 400);
      }
      const prevDayKey = toLocalDayKey(existing.scheduledAt);
      const nextDayKey = toLocalDayKey(parsedStart);
      if (parsedStart.getTime() < getStartOfToday().getTime() && nextDayKey !== prevDayKey) {
        throw new AppError('You cannot reschedule content or meetings to a past date.', 400);
      }
      nextScheduledAt = parsedStart;
      updateData.scheduledAt = parsedStart;
    }

    let nextEndAt = existing.endAt;
    if (data.endAt !== undefined) {
      if (!data.endAt) {
        nextEndAt = null;
        updateData.endAt = null;
      } else {
        const parsedEnd = new Date(data.endAt);
        if (Number.isNaN(parsedEnd.getTime())) {
          throw new AppError('Invalid end date & time', 400);
        }
        nextEndAt = parsedEnd;
        updateData.endAt = parsedEnd;
      }
    }

    if (nextEndAt && nextEndAt < nextScheduledAt) {
      throw new AppError('End time must be after start time', 400);
    }

    if (data.status !== undefined) {
      updateData.status = data.status;
      updateData.completedAt = data.status === 'completed' ? new Date() : null;
    }

    if (data.assignedTo !== undefined) {
      updateData.assignedToId = validateOptionalId(data.assignedTo, 'assigned user');
    }

    if (nextType === 'content') {
      if (data.channel !== undefined) {
        updateData.channelId = validateOptionalId(data.channel, 'channel');
      }
      if (data.campaign !== undefined) {
        updateData.campaignId = validateOptionalId(data.campaign, 'campaign');
      }
      if (data.contentFormat !== undefined) updateData.contentFormat = data.contentFormat;
      if (data.assetLink !== undefined) updateData.assetLink = data.assetLink;
      updateData.meetingType = null;
      updateData.location = '';
      updateData.meetingLink = '';
      updateData.attendees = [];
      updateData.leadId = null;
    } else {
      if (data.meetingType !== undefined) updateData.meetingType = data.meetingType;
      if (data.location !== undefined) updateData.location = data.location;
      if (data.meetingLink !== undefined) updateData.meetingLink = data.meetingLink;
      if (data.attendees !== undefined) updateData.attendees = data.attendees;
      if (data.lead !== undefined) {
        updateData.leadId = validateOptionalId(data.lead, 'lead');
      }
      updateData.channelId = null;
      updateData.campaignId = null;
      updateData.contentFormat = null;
      updateData.assetLink = '';
    }

    const updated = await prisma.plannerItem.update({
      where: { id },
      data: updateData,
      include: PLANNER_INCLUDE,
    });

    const nextAssigneeStr = updated.assignedToId || null;
    if (nextAssigneeStr && nextAssigneeStr !== prevAssignee && nextAssigneeStr !== actor.userId) {
      await prisma.notification.create({
        data: {
          recipientId: nextAssigneeStr,
          type: updated.itemType === 'meeting' ? 'planner_meeting' : 'planner_content',
          title:
            updated.itemType === 'meeting'
              ? 'Meeting assigned to you'
              : 'Content post assigned to you',
          message: `${updated.title} scheduled for ${updated.scheduledAt.toLocaleString()}`,
          link: '/planner',
        },
      });
    }

    if (updated.status === 'completed' || updated.status === 'cancelled') {
      await prisma.notification.updateMany({
        where: {
          OR: [
            { sourceKey: { startsWith: `planner:meeting:${updated.id}:` } },
            { sourceKey: { startsWith: `planner:content:${updated.id}:` } },
          ],
          isDismissed: false,
        },
        data: { isRead: true, isDismissed: true },
      });
    }

    return serializePlannerItem(updated);
  }

  static async updateStatus(id: string, status: PlannerStatus, actor: Actor) {
    return this.updateItem(id, { status }, actor);
  }

  static async deleteItem(id: string, actor: Actor) {
    if (!isValidId(id)) {
      throw new AppError('Invalid planner item ID', 400);
    }

    const existing = await prisma.plannerItem.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Scheduled item not found', 404);
    }

    const isOwner =
      existing.createdById === actor.userId ||
      (existing.assignedToId && existing.assignedToId === actor.userId);

    if (actor.role === 'officer' && !isOwner) {
      throw new AppError('You can only delete content or meetings you created or own', 403);
    }

    await prisma.plannerItem.delete({ where: { id } });
    await prisma.notification.updateMany({
      where: {
        OR: [
          { sourceKey: { startsWith: `planner:meeting:${id}:` } },
          { sourceKey: { startsWith: `planner:content:${id}:` } },
        ],
        isDismissed: false,
      },
      data: { isRead: true, isDismissed: true },
    });

    return serializePlannerItem(existing);
  }
}
