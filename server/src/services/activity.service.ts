import { FilterQuery } from 'mongoose';
import { Activity } from '../models/Activity';
import { FollowUp, IFollowUp } from '../models/FollowUp';
import { Lead } from '../models/Lead';
import { Notification } from '../models/Notification';
import { AppError } from '../utils/AppError';
import { parseDateInput } from '../utils/kpiFormulas';

export interface ActivityActor {
  userId: string;
  role: string;
}

export class ActivityService {
  static async syncLeadNextFollowUp(leadId: string) {
    const nextPending = await FollowUp.findOne({
      lead: leadId,
      status: 'pending',
    })
      .sort({ dueDate: 1 })
      .select('dueDate')
      .lean();

    await Lead.findByIdAndUpdate(leadId, {
      $set: { nextFollowUpAt: nextPending ? nextPending.dueDate : null },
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
    const actorUserId = typeof actor === 'string' ? actor : actor.userId;
    const actorRole = typeof actor === 'string' ? 'admin' : actor.role;

    const lead = await Lead.findOne({ _id: leadId, isDeleted: false });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (
      actorRole === 'officer' &&
      lead.assignedTo &&
      String(lead.assignedTo) !== String(actorUserId)
    ) {
      throw new AppError('Officers can only log activities on their own assigned leads.', 403);
    }

    const performedAt = input.performedAt ? parseDateInput(input.performedAt, 'noon') : new Date();

    const activity = await Activity.create({
      lead: lead._id,
      type: input.type,
      subject: input.subject,
      description: input.description,
      outcome: input.outcome,
      performedAt,
      performedBy: actorUserId,
    });

    if (!lead.lastContactAt || performedAt.getTime() > new Date(lead.lastContactAt).getTime()) {
      lead.lastContactAt = performedAt;
      await lead.save();
    }

    if (input.scheduleFollowUp) {
      await this.createFollowUp(
        {
          lead: String(lead._id),
          assignedTo: lead.assignedTo ? String(lead.assignedTo) : actorUserId,
          dueDate: input.scheduleFollowUp.dueDate,
          type: input.scheduleFollowUp.type || 'call',
          priority: input.scheduleFollowUp.priority || 'Medium',
          title: input.scheduleFollowUp.title,
          notes: input.scheduleFollowUp.notes,
        },
        { userId: actorUserId, role: actorRole }
      );
    }

    return Activity.findById(activity._id).populate('performedBy', 'name email role');
  }

  static async listActivitiesForLead(leadId: string) {
    const leadExists = await Lead.exists({ _id: leadId, isDeleted: false });
    if (!leadExists) {
      throw new AppError('Lead not found.', 404);
    }
    return Activity.find({ lead: leadId })
      .populate('performedBy', 'name email role')
      .sort({ performedAt: -1, createdAt: -1 })
      .lean();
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
    const actorUserId = typeof actor === 'string' ? actor : actor.userId;
    const actorRole = typeof actor === 'string' ? 'admin' : actor.role;

    const lead = await Lead.findOne({ _id: input.lead, isDeleted: false });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (
      actorRole === 'officer' &&
      lead.assignedTo &&
      String(lead.assignedTo) !== String(actorUserId)
    ) {
      throw new AppError('Officers can only schedule follow-ups for their own assigned leads.', 403);
    }

    const assignedTo =
      actorRole === 'officer'
        ? actorUserId
        : input.assignedTo || (lead.assignedTo ? String(lead.assignedTo) : actorUserId);

    const followUp = await FollowUp.create({
      lead: lead._id,
      assignedTo,
      dueDate: parseDateInput(input.dueDate, 'noon'),
      type: input.type || 'call',
      priority: input.priority || 'Medium',
      title: input.title,
      notes: input.notes,
      status: 'pending',
      createdBy: actorUserId,
    });

    await this.syncLeadNextFollowUp(String(lead._id));

    if (String(assignedTo) !== String(actorUserId)) {
      await Notification.create({
        recipient: assignedTo,
        type: 'followup_due',
        title: `Follow-Up Scheduled: ${lead.contactName}`,
        message: `${followUp.title} due on ${new Date(followUp.dueDate).toLocaleDateString()}`,
        link: `/leads/${lead._id}`,
      });
    }

    return FollowUp.findById(followUp._id)
      .populate('lead', 'leadNumber contactName company phone stage serviceInterest')
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email');
  }

  static async listFollowUps(query: {
    bucket?: 'overdue' | 'today' | 'upcoming' | 'completed' | 'all';
    assignedTo?: string;
    status?: string;
  }) {
    const deletedLeadIds = await Lead.find({ isDeleted: true }).distinct('_id');
    const activeLeadMatch = deletedLeadIds.length > 0 ? { lead: { $nin: deletedLeadIds } } : {};

    const filter: FilterQuery<IFollowUp> = { ...activeLeadMatch };

    if (query.assignedTo) {
      filter.assignedTo = query.assignedTo as any;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (query.bucket === 'overdue') {
      filter.status = 'pending';
      filter.dueDate = { $lt: startOfToday };
    } else if (query.bucket === 'today') {
      filter.status = 'pending';
      filter.dueDate = { $gte: startOfToday, $lte: endOfToday };
    } else if (query.bucket === 'upcoming') {
      filter.status = 'pending';
      filter.dueDate = { $gt: endOfToday };
    } else if (query.bucket === 'completed') {
      filter.status = 'completed';
    } else if (query.status) {
      filter.status = query.status as any;
    }

    const countBase: FilterQuery<IFollowUp> = {
      ...activeLeadMatch,
      ...(query.assignedTo ? { assignedTo: query.assignedTo as any } : {}),
    };

    const [followUps, overdueCount, todayCount, upcomingCount, completedCount] = await Promise.all([
      FollowUp.find(filter)
        .populate({
          path: 'lead',
          select: 'leadNumber contactName company phone stage serviceInterest channel isDeleted',
          populate: { path: 'channel', select: 'name color' },
        })
        .populate('assignedTo', 'name email role')
        .populate('createdBy', 'name email')
        .sort({ status: -1, dueDate: 1 })
        .limit(200)
        .lean(),
      FollowUp.countDocuments({
        ...countBase,
        status: 'pending',
        dueDate: { $lt: startOfToday },
      }),
      FollowUp.countDocuments({
        ...countBase,
        status: 'pending',
        dueDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      FollowUp.countDocuments({
        ...countBase,
        status: 'pending',
        dueDate: { $gt: endOfToday },
      }),
      FollowUp.countDocuments({
        ...countBase,
        status: 'completed',
      }),
    ]);

    return {
      followUps: followUps.filter((f: any) => f.lead && !f.lead.isDeleted),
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
    const actorUserId = typeof actor === 'string' ? actor : actor.userId;
    const actorRole = typeof actor === 'string' ? 'admin' : actor.role;

    const followUp = await FollowUp.findById(id);
    if (!followUp) {
      throw new AppError('Follow-up task not found.', 404);
    }

    const activeLead = await Lead.exists({ _id: followUp.lead, isDeleted: false });
    if (!activeLead) {
      throw new AppError('Associated lead is no longer active.', 404);
    }

    if (actorRole === 'officer' && String(followUp.assignedTo) !== String(actorUserId)) {
      throw new AppError('Officers can only update their own assigned follow-up tasks.', 403);
    }

    const prevStatus = followUp.status;
    followUp.status = input.status;
    followUp.outcomeNote = input.outcomeNote || followUp.outcomeNote;
    followUp.completedAt = input.status === 'completed' ? new Date() : null;
    await followUp.save();

    if (input.status === 'completed' && prevStatus !== 'completed') {
      const now = new Date();
      await Activity.create({
        lead: followUp.lead,
        type: followUp.type === 'other' ? 'note' : followUp.type,
        subject: `Completed follow-up: ${followUp.title}`,
        outcome: input.outcomeNote || 'Completed on schedule',
        performedAt: now,
        performedBy: actorUserId,
      });
      await Lead.findByIdAndUpdate(followUp.lead, {
        $set: { lastContactAt: now },
      });
    }

    if (input.status === 'completed' || input.status === 'cancelled') {
      await Notification.updateMany(
        {
          sourceKey: new RegExp(`^followup:(overdue|today):${followUp._id}:`),
          isDismissed: { $ne: true },
        },
        { $set: { isRead: true, isDismissed: true } }
      );
    }

    await this.syncLeadNextFollowUp(String(followUp.lead));

    return FollowUp.findById(followUp._id)
      .populate('lead', 'leadNumber contactName company phone stage')
      .populate('assignedTo', 'name email');
  }
}
