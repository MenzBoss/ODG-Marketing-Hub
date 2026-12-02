import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { NotificationType, UserRole } from '../constants/defaults';
import { isValidId, serializeNotification } from '../utils/prisma';
import { AppError } from '../utils/AppError';

function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class NotificationService {
  private static async upsertBySourceKey(payload: {
    recipient: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    sourceKey: string;
  }) {
    try {
      await prisma.notification.upsert({
        where: {
          recipientId_sourceKey: {
            recipientId: payload.recipient,
            sourceKey: payload.sourceKey,
          },
        },
        create: {
          recipientId: payload.recipient,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          link: payload.link || null,
          sourceKey: payload.sourceKey,
          isRead: false,
          isDismissed: false,
        },
        update: {},
      });
    } catch {
      // Ignore concurrent unique races
    }
  }

  static async syncLiveAlertsForUser(userId: string, role: UserRole): Promise<void> {
    if (!isValidId(userId)) return;

    const now = new Date();
    const todayKey = getTodayKey(now);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const isLeader = role === 'admin' || role === 'manager';

    const followUpBaseWhere: Prisma.FollowUpWhereInput = {
      status: 'pending',
      lead: { isDeleted: false },
      ...(isLeader ? {} : { assignedToId: userId }),
    };

    const plannerWhere: Prisma.PlannerItemWhereInput = {
      status: { in: ['planned', 'in_progress'] },
      scheduledAt: { gte: startOfToday, lte: endOfToday },
      ...(isLeader ? {} : { assignedToId: userId }),
    };

    const [overdueFollowUps, todayFollowUps, todayPlannerItems] = await Promise.all([
      prisma.followUp.findMany({
        where: {
          ...followUpBaseWhere,
          dueDate: { lt: startOfToday },
        },
        include: {
          lead: { select: { id: true, contactName: true, leadNumber: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 8,
      }),
      prisma.followUp.findMany({
        where: {
          ...followUpBaseWhere,
          dueDate: { gte: startOfToday, lte: endOfToday },
        },
        include: {
          lead: { select: { id: true, contactName: true, leadNumber: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 8,
      }),
      prisma.plannerItem.findMany({
        where: plannerWhere,
        include: {
          channel: { select: { name: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 10,
      }),
    ]);

    const ops: Promise<void>[] = [];

    for (const f of overdueFollowUps) {
      const leadLabel = f.lead?.contactName ? f.lead.contactName : 'a lead';
      const dueStr = new Date(f.dueDate).toLocaleDateString();
      ops.push(
        this.upsertBySourceKey({
          recipient: userId,
          type: 'followup_overdue',
          title: `Overdue follow-up: ${leadLabel}`,
          message: `${f.title} (was due ${dueStr})`,
          link: f.lead?.id ? `/leads/${f.lead.id}` : '/follow-ups?bucket=overdue',
          sourceKey: `followup:overdue:${f.id}:${todayKey}`,
        })
      );
    }

    for (const f of todayFollowUps) {
      const leadLabel = f.lead?.contactName ? f.lead.contactName : 'a lead';
      ops.push(
        this.upsertBySourceKey({
          recipient: userId,
          type: 'followup_due',
          title: `Due today: ${leadLabel}`,
          message: f.title,
          link: f.lead?.id ? `/leads/${f.lead.id}` : '/follow-ups?bucket=today',
          sourceKey: `followup:today:${f.id}:${todayKey}`,
        })
      );
    }

    for (const p of todayPlannerItems) {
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
            sourceKey: `planner:meeting:${p.id}:${todayKey}`,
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
            sourceKey: `planner:content:${p.id}:${todayKey}`,
          })
        );
      }
    }

    await Promise.all(ops);
  }

  static async notifyDealWon(
    lead: { id?: string; _id?: any; contactName: string; leadNumber: string; actualValue?: number; estimatedValue?: number },
    actor: { userId: string; name: string }
  ): Promise<void> {
    try {
      const leadId = String(lead.id || lead._id);
      const [leaders, settings] = await Promise.all([
        prisma.user.findMany({
          where: { role: { in: ['admin', 'manager'] }, isActive: true },
          select: { id: true },
        }),
        prisma.setting.findUnique({
          where: { key: 'global' },
          select: { currencySymbol: true },
        }),
      ]);
      const sym = settings?.currencySymbol || '₵';
      const dealValue = Number(lead.actualValue || lead.estimatedValue || 0).toLocaleString();

      const recipients = leaders.filter((u) => u.id !== String(actor.userId));
      if (recipients.length === 0) return;

      await prisma.notification.createMany({
        data: recipients.map((u) => ({
          recipientId: u.id,
          type: 'deal_won',
          title: `Deal won: ${lead.contactName}`,
          message: `${actor.name} closed ${lead.leadNumber} for ${sym}${dealValue}.`,
          link: `/leads/${leadId}`,
          isRead: false,
        })),
      });
    } catch {
      // Never block stage transition on notification error
    }
  }

  static async notifyNewUserRegistered(newUser: {
    _id: any;
    name: string;
    email: string;
    role: string;
  }): Promise<void> {
    try {
      const newUserId = String(newUser._id);
      const admins = await prisma.user.findMany({
        where: { role: 'admin', isActive: true },
        select: { id: true },
      });
      const docs: Prisma.NotificationCreateManyInput[] = [
        {
          recipientId: newUserId,
          type: 'system',
          title: 'Welcome to ODG Marketing Hub',
          message:
            'Your account is ready. Start adding leads, tracking campaigns, and planning follow-ups.',
          link: '/',
          isRead: false,
        },
      ];

      for (const admin of admins) {
        if (admin.id === newUserId) continue;
        docs.push({
          recipientId: admin.id,
          type: 'system',
          title: `Account awaiting approval: ${newUser.name}`,
          message: `${newUser.email} signed up and is waiting for your approval in Team.`,
          link: '/admin/users',
          isRead: false,
        });
      }

      await prisma.notification.createMany({ data: docs });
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

    const visibleWhere: Prisma.NotificationWhereInput = {
      recipientId: userId,
      isDismissed: false,
    };
    const filterWhere: Prisma.NotificationWhereInput = { ...visibleWhere };
    if (query.unreadOnly === 'true') {
      filterWhere.isRead = false;
    }
    if (query.type) {
      filterWhere.type = query.type;
    }

    const [notifications, unreadCount, totalCount] = await Promise.all([
      prisma.notification.findMany({
        where: filterWhere,
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.notification.count({ where: { ...visibleWhere, isRead: false } }),
      prisma.notification.count({ where: visibleWhere }),
    ]);

    return {
      notifications: notifications.map(serializeNotification),
      unreadCount,
      totalCount,
    };
  }

  static async markRead(id: string, userId: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid notification ID', 400);
    }
    await prisma.notification.updateMany({
      where: { id, recipientId: userId },
      data: { isRead: true },
    });
  }

  static async markAllRead(userId: string) {
    await prisma.notification.updateMany({
      where: { recipientId: userId, isRead: false, isDismissed: false },
      data: { isRead: true },
    });
  }

  static async deleteOne(id: string, userId: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid notification ID', 400);
    }
    const existing = await prisma.notification.findFirst({
      where: { id, recipientId: userId },
    });
    if (!existing) return;

    if (existing.sourceKey) {
      await prisma.notification.update({
        where: { id: existing.id },
        data: { isRead: true, isDismissed: true },
      });
    } else {
      await prisma.notification.delete({ where: { id: existing.id } });
    }
  }

  static async clearRead(userId: string) {
    const [softRes, hardRes] = await Promise.all([
      prisma.notification.updateMany({
        where: {
          recipientId: userId,
          isRead: true,
          isDismissed: false,
          sourceKey: { not: null },
        },
        data: { isDismissed: true },
      }),
      prisma.notification.deleteMany({
        where: {
          recipientId: userId,
          isRead: true,
          sourceKey: null,
        },
      }),
    ]);
    return (softRes.count || 0) + (hardRes.count || 0);
  }
}
