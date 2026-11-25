import mongoose from 'mongoose';
import { PlannerItem, PlannerStatus } from '../models/PlannerItem';
import { Notification } from '../models/Notification';
import { AppError } from '../utils/AppError';
import { UserRole } from '../models/User';
import { parseDateInput } from '../utils/kpiFormulas';

interface Actor {
  userId: string;
  role: UserRole;
}

const POPULATE_FIELDS = [
  { path: 'assignedTo', select: 'name email role' },
  { path: 'createdBy', select: 'name email role' },
  { path: 'channel', select: 'name category color icon' },
  { path: 'campaign', select: 'name status' },
  { path: 'lead', select: 'leadNumber contactName company phone stage isDeleted' },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateOptionalObjectId(value: string | null | undefined, label: string): string | null {
  if (!value) return null;
  if (!mongoose.Types.ObjectId.isValid(value)) {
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
    const filter: Record<string, any> = {};

    if (query.itemType && ['content', 'meeting'].includes(query.itemType)) {
      filter.itemType = query.itemType;
    }

    if (query.status && ['planned', 'in_progress', 'completed', 'cancelled'].includes(query.status)) {
      filter.status = query.status;
    }

    if (query.channel && mongoose.Types.ObjectId.isValid(query.channel)) {
      filter.channel = query.channel;
    }

    if (query.assignedTo && mongoose.Types.ObjectId.isValid(query.assignedTo)) {
      filter.assignedTo = query.assignedTo;
    }

    if (query.startDate || query.endDate) {
      filter.scheduledAt = {};
      if (query.startDate) {
        filter.scheduledAt.$gte = parseDateInput(query.startDate, 'start');
      }
      if (query.endDate) {
        filter.scheduledAt.$lte = parseDateInput(query.endDate, 'end');
      }
      if (Object.keys(filter.scheduledAt).length === 0) {
        delete filter.scheduledAt;
      }
    }

    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [
        { title: regex },
        { description: regex },
        { location: regex },
        { attendees: regex },
      ];
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const [items, scheduledPosts, upcomingMeetings, todayCount, completedCount] = await Promise.all([
      PlannerItem.find(filter)
        .populate(POPULATE_FIELDS)
        .sort({ scheduledAt: 1 })
        .limit(500)
        .lean(),
      PlannerItem.countDocuments({
        itemType: 'content',
        status: { $in: ['planned', 'in_progress'] },
      }),
      PlannerItem.countDocuments({
        itemType: 'meeting',
        status: { $in: ['planned', 'in_progress'] },
        scheduledAt: { $gte: startOfToday },
      }),
      PlannerItem.countDocuments({
        status: { $in: ['planned', 'in_progress'] },
        scheduledAt: { $gte: startOfToday, $lte: endOfToday },
      }),
      PlannerItem.countDocuments({ status: 'completed' }),
    ]);

    const sanitizedItems = items.map((item: any) =>
      item.lead?.isDeleted ? { ...item, lead: null } : item
    );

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

    const assignedTo =
      validateOptionalObjectId(data.assignedTo, 'assigned user') || actor.userId;
    const channel = validateOptionalObjectId(data.channel, 'channel');
    const campaign = validateOptionalObjectId(data.campaign, 'campaign');
    const lead = validateOptionalObjectId(data.lead, 'lead');

    const status: PlannerStatus = data.status || 'planned';

    const created = await PlannerItem.create({
      itemType: data.itemType,
      title: data.title,
      description: data.description || '',
      scheduledAt,
      endAt,
      status,
      assignedTo,
      createdBy: actor.userId,
      channel: data.itemType === 'content' ? channel : null,
      campaign: data.itemType === 'content' ? campaign : null,
      contentFormat: data.itemType === 'content' ? data.contentFormat || 'post' : null,
      assetLink: data.itemType === 'content' ? data.assetLink || '' : '',
      meetingType: data.itemType === 'meeting' ? data.meetingType || 'client_demo' : null,
      location: data.itemType === 'meeting' ? data.location || '' : '',
      meetingLink: data.itemType === 'meeting' ? data.meetingLink || '' : '',
      attendees:
        data.itemType === 'meeting' && Array.isArray(data.attendees) ? data.attendees : [],
      lead: data.itemType === 'meeting' ? lead : null,
      completedAt: status === 'completed' ? new Date() : null,
    });

    if (assignedTo && String(assignedTo) !== actor.userId) {
      await Notification.create({
        recipient: assignedTo,
        type: data.itemType === 'meeting' ? 'planner_meeting' : 'planner_content',
        title:
          data.itemType === 'meeting'
            ? 'New meeting scheduled'
            : 'New content post assigned',
        message: `${data.title} scheduled for ${scheduledAt.toLocaleString()}`,
        link: '/planner',
      });
    }

    return PlannerItem.findById(created._id).populate(POPULATE_FIELDS).lean();
  }

  static async updateItem(id: string, data: Record<string, any>, actor: Actor) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid planner item ID', 400);
    }

    const existing = await PlannerItem.findById(id);
    if (!existing) {
      throw new AppError('Scheduled item not found', 404);
    }

    const isOwner =
      String(existing.createdBy) === actor.userId ||
      (existing.assignedTo && String(existing.assignedTo) === actor.userId);

    if (actor.role === 'officer' && !isOwner) {
      throw new AppError('You can only edit content or meetings you created or own', 403);
    }

    const nextType = data.itemType || existing.itemType;
    existing.itemType = nextType;

    if (data.title !== undefined) existing.title = data.title;
    if (data.description !== undefined) existing.description = data.description;

    const prevAssignee = existing.assignedTo ? String(existing.assignedTo) : null;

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
      existing.scheduledAt = parsedStart;
    }

    if (data.endAt !== undefined) {
      if (!data.endAt) {
        existing.endAt = null;
      } else {
        const parsedEnd = new Date(data.endAt);
        if (Number.isNaN(parsedEnd.getTime())) {
          throw new AppError('Invalid end date & time', 400);
        }
        existing.endAt = parsedEnd;
      }
    }

    if (existing.endAt && existing.endAt < existing.scheduledAt) {
      throw new AppError('End time must be after start time', 400);
    }

    if (data.status !== undefined) {
      existing.status = data.status;
      existing.completedAt = data.status === 'completed' ? new Date() : null;
    }

    if (data.assignedTo !== undefined) {
      const nextAssignee = validateOptionalObjectId(data.assignedTo, 'assigned user');
      existing.assignedTo = nextAssignee
        ? new mongoose.Types.ObjectId(nextAssignee)
        : null;
    }

    if (nextType === 'content') {
      if (data.channel !== undefined) {
        const ch = validateOptionalObjectId(data.channel, 'channel');
        existing.channel = ch ? new mongoose.Types.ObjectId(ch) : null;
      }
      if (data.campaign !== undefined) {
        const camp = validateOptionalObjectId(data.campaign, 'campaign');
        existing.campaign = camp ? new mongoose.Types.ObjectId(camp) : null;
      }
      if (data.contentFormat !== undefined) existing.contentFormat = data.contentFormat;
      if (data.assetLink !== undefined) existing.assetLink = data.assetLink;
      // Clear meeting-only fields if switched to content
      existing.meetingType = null;
      existing.location = '';
      existing.meetingLink = '';
      existing.attendees = [];
      existing.lead = null;
    } else {
      if (data.meetingType !== undefined) existing.meetingType = data.meetingType;
      if (data.location !== undefined) existing.location = data.location;
      if (data.meetingLink !== undefined) existing.meetingLink = data.meetingLink;
      if (data.attendees !== undefined) existing.attendees = data.attendees;
      if (data.lead !== undefined) {
        const leadId = validateOptionalObjectId(data.lead, 'lead');
        existing.lead = leadId ? new mongoose.Types.ObjectId(leadId) : null;
      }
      // Clear content-only fields if switched to meeting
      existing.channel = null;
      existing.campaign = null;
      existing.contentFormat = null;
      existing.assetLink = '';
    }

    await existing.save();

    const nextAssigneeStr = existing.assignedTo ? String(existing.assignedTo) : null;
    if (nextAssigneeStr && nextAssigneeStr !== prevAssignee && nextAssigneeStr !== actor.userId) {
      await Notification.create({
        recipient: nextAssigneeStr,
        type: existing.itemType === 'meeting' ? 'planner_meeting' : 'planner_content',
        title:
          existing.itemType === 'meeting'
            ? 'Meeting assigned to you'
            : 'Content post assigned to you',
        message: `${existing.title} scheduled for ${existing.scheduledAt.toLocaleString()}`,
        link: '/planner',
      });
    }

    if (existing.status === 'completed' || existing.status === 'cancelled') {
      await Notification.updateMany(
        {
          sourceKey: new RegExp(`^planner:(meeting|content):${existing._id}:`),
          isDismissed: { $ne: true },
        },
        { $set: { isRead: true, isDismissed: true } }
      );
    }

    return PlannerItem.findById(existing._id).populate(POPULATE_FIELDS).lean();
  }

  static async updateStatus(id: string, status: PlannerStatus, actor: Actor) {
    return this.updateItem(id, { status }, actor);
  }

  static async deleteItem(id: string, actor: Actor) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid planner item ID', 400);
    }

    const existing = await PlannerItem.findById(id);
    if (!existing) {
      throw new AppError('Scheduled item not found', 404);
    }

    const isOwner =
      String(existing.createdBy) === actor.userId ||
      (existing.assignedTo && String(existing.assignedTo) === actor.userId);

    if (actor.role === 'officer' && !isOwner) {
      throw new AppError('You can only delete content or meetings you created or own', 403);
    }

    const snapshot = existing.toObject();
    await existing.deleteOne();
    await Notification.updateMany(
      {
        sourceKey: new RegExp(`^planner:(meeting|content):${id}:`),
        isDismissed: { $ne: true },
      },
      { $set: { isRead: true, isDismissed: true } }
    );
    return snapshot;
  }
}
