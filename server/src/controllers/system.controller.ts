import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import {
  DEFAULT_LOSS_REASONS,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_SERVICE_TYPES,
} from '../constants/defaults';
import { NotificationService } from '../services/notification.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';
import { serializeAuditLog, serializeSetting } from '../utils/prisma';

async function getOrCreateGlobalSetting() {
  let settings = await prisma.setting.findUnique({ where: { key: 'global' } });
  if (!settings) {
    settings = await prisma.setting.create({
      data: {
        key: 'global',
        pipelineStages: DEFAULT_PIPELINE_STAGES as unknown as Prisma.InputJsonValue,
        serviceTypes: DEFAULT_SERVICE_TYPES,
        lossReasons: DEFAULT_LOSS_REASONS,
        reportPresets: [] as unknown as Prisma.InputJsonValue,
      },
    });
  }
  return settings;
}

export class SystemController {
  static async getSettings(_req: Request, res: Response, next: NextFunction) {
    try {
      const settings = await getOrCreateGlobalSetting();
      return sendSuccess(res, serializeSetting(settings), 'System settings retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async updateSettings(req: Request, res: Response, next: NextFunction) {
    try {
      await getOrCreateGlobalSetting();
      const body = req.body || {};
      const updateData: Prisma.SettingUncheckedUpdateInput = {
        updatedById: req.user?.userId || null,
      };
      if (body.companyName !== undefined) updateData.companyName = body.companyName;
      if (body.companyTagline !== undefined) updateData.companyTagline = body.companyTagline;
      if (body.currencyCode !== undefined) updateData.currencyCode = body.currencyCode;
      if (body.currencySymbol !== undefined) updateData.currencySymbol = body.currencySymbol;
      if (body.timezone !== undefined) updateData.timezone = body.timezone;
      if (body.staleLeadDays !== undefined) updateData.staleLeadDays = Number(body.staleLeadDays);
      if (body.smsSenderId !== undefined) updateData.smsSenderId = body.smsSenderId;
      if (body.pipelineStages !== undefined) {
        updateData.pipelineStages = body.pipelineStages as Prisma.InputJsonValue;
      }
      if (body.serviceTypes !== undefined) updateData.serviceTypes = body.serviceTypes;
      if (body.lossReasons !== undefined) updateData.lossReasons = body.lossReasons;

      const settings = await prisma.setting.update({
        where: { key: 'global' },
        data: updateData,
      });

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'Setting',
        entityId: settings.id,
        description: 'Updated system configuration settings',
      });

      return sendSuccess(res, serializeSetting(settings), 'Settings updated successfully');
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

      const where: Prisma.AuditLogWhereInput = {};
      if (req.query.action) where.action = String(req.query.action);
      if (req.query.entityType) where.entityType = String(req.query.entityType);
      if (req.query.actor) where.actorId = String(req.query.actor);
      if (req.query.search && String(req.query.search).trim()) {
        where.description = {
          contains: String(req.query.search).trim(),
          mode: 'insensitive',
        };
      }

      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            actor: { select: { id: true, name: true, email: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.auditLog.count({ where }),
      ]);

      return sendSuccess(res, logs.map(serializeAuditLog), 'Audit logs retrieved', 200, {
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
