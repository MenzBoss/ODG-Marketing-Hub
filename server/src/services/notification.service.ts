import mongoose from 'mongoose';
import { Notification, NotificationType } from '../models/Notification';
import { FollowUp } from '../models/FollowUp';
import { PlannerItem } from '../models/PlannerItem';
import { Lead } from '../models/Lead';
import { User, UserRole } from '../models/User';
import { Setting } from '../models/Setting';
import { AppError } from '../utils/AppError';

function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class NotificationService {
  /**
   * Inserts a deduplicated notification using (recipient, sourceKey) so
   * repeated live syncs never create duplicate alerts.
   */
  private static async upsertBySourceKey(payload: {
    recipient: string | mongoose.Types.ObjectId;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    sourceKey: string;
  }) {
    try {
      await Notification.updateOne(
        {
          recipient: payload.recipient,
          sourceKey: payload.sourceKey,
        },
        {
          $setOnInsert: {
            recipient: payload.recipient,
            type: payload.type,
            title: payload.title,
            message: payload.message,
            link: payload.link,
            sourceKey: payload.sourceKey,
            isRead: false,
          },
        },
        { upsert: true }
      );
    } catch {
      // Ignore concurrent duplicate key races
    }
  }

  /**
   * Automatically generates fresh, deduplicated notifications for:
   * - Overdue follow-ups
   * - Follow-ups due today
   * - Today's scheduled Planner meetings & content posts
   */
  static async syncLiveAlertsForUser(userId: string, role: UserRole): Promise<void> {
    if (!mongoose.Types.ObjectId.isValid(userId)) return;

    const now = new Date();
    const todayKey = getTodayKey(now);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const isLeader = role === 'admin' || role === 'manager';
    const deletedLeadIds = await Lead.find({ isDeleted: true }).distinct('_id');
    const activeLeadFilter = deletedLeadIds.length > 0 ? { lead: { $nin: deletedLeadIds } } : {};

    const followUpScope: Record<string, any> = {
      status: 'pending',
      ...activeLeadFilter,
      ...(isLeader ? {} : { assignedTo: new mongoose.Types.ObjectId(userId) }),
    };

    const plannerScope: Record<string, any> = {
      status: { $in: ['planned', 'in_progress'] },
      scheduledAt: { $gte: startOfToday, $lte: endOfToday },
      ...(isLeader ? {} : { assignedTo: new mongoose.Types.ObjectId(userId) }),
    };

    const [overdueFollowUps, todayFollowUps, todayPlannerItems] = await Promise.all([
      FollowUp.find({
        ...followUpScope,
        dueDate: { $lt: startOfToday },
      })
        .populate('lead', 'contactName leadNumber')
        .sort({ dueDate: 1 })
        .limit(8)
        .lean(),
      FollowUp.find({
        ...followUpScope,
        dueDate: { $gte: startOfToday, $lte: endOfToday },
      })
        .populate('lead', 'contactName leadNumber')
        .sort({ dueDate: 1 })
        .limit(8)
        .lean(),
      PlannerItem.find(plannerScope)
        .populate('channel', 'name')
        .sort({ scheduledAt: 1 })
        .limit(10)
        .lean(),
    ]);

    const ops: Promise<void>[] = [];

    for (const f of overdueFollowUps as any[]) {
      const leadLabel = f.lead?.contactName ? `${f.lead.contactName}` : 'a lead';
      const dueStr = new Date(f.dueDate).toLocaleDateString();
      ops.push(
        this.upsertBySourceKey({
          recipient: userId,
          type: 'followup_overdue',
          title: `Overdue follow-up: ${leadLabel}`,
          message: `${f.title} (was due ${dueStr})`,
          link: f.lead?._id ? `/leads/${f.lead._id}` : '/follow-ups?bucket=overdue',
          sourceKey: `followup:overdue:${f._id}:${todayKey}`,
        })
      );
    }

    for (const f of todayFollowUps as any[]) {
      const leadLabel = f.lead?.contactName ? `${f.lead.contactName}` : 'a lead';
      ops.push(
        this.upsertBySourceKey({
          recipient: userId,
          type: 'followup_due',
          title: `Due today: ${leadLabel}`,
          message: f.title,
          link: f.lead?._id ? `/leads/${f.lead._id}` : '/follow-ups?bucket=today',
          sourceKey: `followup:today:${f._id}:${todayKey}`,
        })
      );
    }

    for (const p of todayPlannerItems as any[]) {
      const timeStr = new Date(p.scheduledAt).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      });
      if (p.itemType === 'meeting') {
        ops.push(
          this.upsertBySourceKey({
            recipient: userId,
            type: 'planner_meeting',
            title: `Meeting today at ${timeStr}`,
            message: `${p.title}${p.location ? ` · ${p.location}` : ''}`,
            link: '/planner',
            sourceKey: `planner:meeting:${p._id}:${todayKey}`,
          })
        );
      } else {
        ops.push(
          this.upsertBySourceKey({
            recipient: userId,
            type: 'planner_content',
            title: `Content scheduled for ${timeStr}`,
            message: `${p.title}${p.channel?.name ? ` (${p.channel.name})` : ''}`,
            link: '/planner',
            sourceKey: `planner:content:${p._id}:${todayKey}`,
          })
        );
      }
    }

    await Promise.all(ops);
  }

  /**
   * Notifies admins & managers when a deal is marked Won (Converted).
   */
  static async notifyDealWon(
    lead: { _id: any; contactName: string; leadNumber: string; actualValue?: number; estimatedValue?: number },
    actor: { userId: string; name: string }
  ): Promise<void> {
    try {
      const [leaders, settings] = await Promise.all([
        User.find({ role: { $in: ['admin', 'manager'] }, isActive: true }).select('_id').lean(),
        Setting.findOne({ key: 'global' }).select('currencySymbol').lean(),
      ]);
      const sym = settings?.currencySymbol || '₵';
      const dealValue = Number(lead.actualValue || lead.estimatedValue || 0).toLocaleString();

      const recipients = leaders.filter((u) => String(u._id) !== String(actor.userId));
      if (recipients.length === 0) return;

      await Notification.insertMany(
        recipients.map((u) => ({
          recipient: u._id,
          type: 'deal_won' as const,
          title: `Deal won: ${lead.contactName}`,
          message: `${actor.name} closed ${lead.leadNumber} for ${sym}${dealValue}.`,
          link: `/leads/${lead._id}`,
          isRead: false,
        }))
      );
    } catch {
      // Never block stage transition on notification error
    }
  }

  /**
   * Sends a welcome notification to a newly registered user and alerts active admins.
   */
  static async notifyNewUserRegistered(newUser: {
    _id: any;
    name: string;
    email: string;
    role: string;
  }): Promise<void> {
    try {
      const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
      const docs: Array<{
        recipient: any;
        type: NotificationType;
        title: string;
        message: string;
        link: string;
        isRead: boolean;
      }> = [
        {
          recipient: newUser._id,
          type: 'system',
          title: 'Welcome to ODG Marketing Hub',
          message:
            'Your account is ready. Start adding leads, tracking campaigns, and planning follow-ups.',
          link: '/',
          isRead: false,
        },
      ];

      for (const admin of admins) {
        if (String(admin._id) === String(newUser._id)) continue;
        docs.push({
          recipient: admin._id,
          type: 'system',
          title: `Account awaiting approval: ${newUser.name}`,
          message: `${newUser.email} signed up and is waiting for your approval in Team.`,
          link: '/admin/users',
          isRead: false,
        });
      }

      await Notification.insertMany(docs);
    } catch {
      // Never block registration on notification error
    }
  }

  static async listForUser(
    userId: string,
    role: UserRole,
    query: { unreadOnly?: string; type?: string }
  ) {
    await this.syncLiveAlertsForUser(userId, role);

    const visibleFilter: Record<string, any> = {
      recipient: userId,
      isDismissed: { $ne: true },
    };
    const filter: Record<string, any> = { ...visibleFilter };
    if (query.unreadOnly === 'true') {
      filter.isRead = false;
    }
    if (query.type) {
      filter.type = query.type;
    }

    const [notifications, unreadCount, totalCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(40).lean(),
      Notification.countDocuments({ ...visibleFilter, isRead: false }),
      Notification.countDocuments(visibleFilter),
    ]);

    return { notifications, unreadCount, totalCount };
  }

  static async markRead(id: string, userId: string) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid notification ID', 400);
    }
    await Notification.findOneAndUpdate(
      { _id: id, recipient: userId },
      { $set: { isRead: true } }
    );
  }

  static async markAllRead(userId: string) {
    await Notification.updateMany(
      { recipient: userId, isRead: false, isDismissed: { $ne: true } },
      { $set: { isRead: true } }
    );
  }

  static async deleteOne(id: string, userId: string) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid notification ID', 400);
    }
    const existing = await Notification.findOne({ _id: id, recipient: userId });
    if (!existing) return;

    if (existing.sourceKey) {
      existing.isRead = true;
      existing.isDismissed = true;
      await existing.save();
    } else {
      await existing.deleteOne();
    }
  }

  static async clearRead(userId: string) {
    const [softRes, hardRes] = await Promise.all([
      Notification.updateMany(
        {
          recipient: userId,
          isRead: true,
          isDismissed: { $ne: true },
          sourceKey: { $exists: true, $type: 'string' },
        },
        { $set: { isDismissed: true } }
      ),
      Notification.deleteMany({
        recipient: userId,
        isRead: true,
        sourceKey: { $exists: false },
      }),
    ]);
    return (softRes.modifiedCount || 0) + (hardRes.deletedCount || 0);
  }
}
