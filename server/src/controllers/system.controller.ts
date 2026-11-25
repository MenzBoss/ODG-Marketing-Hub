import { Request, Response, NextFunction } from 'express';
import { Setting } from '../models/Setting';
import { AuditLog } from '../models/AuditLog';
import { NotificationService } from '../services/notification.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';
import { escapeRegex } from '../utils/regex';

export class SystemController {
  static async getSettings(_req: Request, res: Response, next: NextFunction) {
    try {
      let settings = await Setting.findOne({ key: 'global' });
      if (!settings) {
        settings = await Setting.create({ key: 'global' });
      }
      return sendSuccess(res, settings, 'System settings retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async updateSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const settings = await Setting.findOneAndUpdate(
        { key: 'global' },
        { $set: { ...req.body, updatedBy: req.user?.userId } },
        { new: true, upsert: true, runValidators: true }
      );

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'Setting',
        entityId: settings._id.toString(),
        description: 'Updated system configuration settings',
      });

      return sendSuccess(res, settings, 'Settings updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async getNotifications(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await NotificationService.listForUser(
        req.user!.userId,
        req.user!.role,
        req.query as { unreadOnly?: string; type?: string }
      );
      return sendSuccess(res, data, 'Notifications retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async markNotificationRead(req: Request, res: Response, next: NextFunction) {
    try {
      await NotificationService.markRead(String(req.params.id), req.user!.userId);
      return sendSuccess(res, null, 'Notification marked as read');
    } catch (err) {
      next(err);
    }
  }

  static async markAllNotificationsRead(req: Request, res: Response, next: NextFunction) {
    try {
      await NotificationService.markAllRead(req.user!.userId);
      return sendSuccess(res, null, 'All notifications marked as read');
    } catch (err) {
      next(err);
    }
  }

  static async deleteNotification(req: Request, res: Response, next: NextFunction) {
    try {
      await NotificationService.deleteOne(String(req.params.id), req.user!.userId);
      return sendSuccess(res, null, 'Notification dismissed');
    } catch (err) {
      next(err);
    }
  }

  static async clearReadNotifications(req: Request, res: Response, next: NextFunction) {
    try {
      const deletedCount = await NotificationService.clearRead(req.user!.userId);
      return sendSuccess(res, { deletedCount }, 'Read notifications cleared');
    } catch (err) {
      next(err);
    }
  }

  static async getAuditLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = {};
      if (req.query.action) filter.action = req.query.action;
      if (req.query.entityType) filter.entityType = req.query.entityType;
      if (req.query.actor) filter.actor = req.query.actor;
      if (req.query.search) {
        filter.description = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      }

      const [logs, total] = await Promise.all([
        AuditLog.find(filter)
          .populate('actor', 'name email role')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        AuditLog.countDocuments(filter),
      ]);

      return sendSuccess(res, logs, 'Audit logs retrieved', 200, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      });
    } catch (err) {
      next(err);
    }
  }
}
