import { Request, Response, NextFunction } from 'express';
import { SmsService } from '../services/sms.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class SmsController {
  static async getStatus(_req: Request, res: Response, next: NextFunction) {
    try {
      const status = await SmsService.getGatewayStatus();
      return sendSuccess(res, status, 'SMS gateway status retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async listMessages(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await SmsService.listMessages(req.query as Record<string, string>, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });
      return sendSuccess(res, { messages: data.messages, summary: data.summary }, 'SMS history retrieved', 200, data.meta);
    } catch (err) {
      next(err);
    }
  }

  static async deleteMessagesByDateRange(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await SmsService.deleteMessagesByDateRange(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });

      if (result.deletedCount > 0) {
        const statusPart = result.status ? ` (status: ${result.status})` : '';
        await logAudit({
          req,
          action: 'DELETE',
          entityType: 'SmsMessage',
          description: `Deleted ${result.deletedCount} SMS history record(s) from ${result.startDate.slice(0, 10)} to ${result.endDate.slice(0, 10)}${statusPart}`,
        });
      }

      return sendSuccess(
        res,
        result,
        result.deletedCount > 0
          ? `Deleted ${result.deletedCount} SMS history record(s)`
          : 'No SMS messages matched the selected date range'
      );
    } catch (err) {
      next(err);
    }
  }

  static async sendSingle(req: Request, res: Response, next: NextFunction) {
    try {
      const sms = await SmsService.sendSingleSms(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'SmsMessage',
        entityId: sms._id.toString(),
        description: `SMS ${sms.status} to ${sms.recipientName} (${sms.recipientPhone}) via Hubtel (${sms.mode})`,
      });

      if (sms.status === 'failed') {
        return res.status(502).json({
          success: false,
          message: sms.providerStatusDescription || 'Hubtel SMS delivery failed',
          data: sms,
        });
      }

      return sendSuccess(
        res,
        sms,
        sms.mode === 'sandbox'
          ? 'SMS simulated successfully (Hubtel Sandbox mode)'
          : 'SMS submitted to Hubtel successfully',
        201
      );
    } catch (err) {
      next(err);
    }
  }

  static async previewBulk(req: Request, res: Response, next: NextFunction) {
    try {
      const preview = await SmsService.previewBulkSms(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });
      return sendSuccess(res, preview, 'Bulk SMS audience preview ready');
    } catch (err) {
      next(err);
    }
  }

  static async sendBulk(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await SmsService.sendBulkSms(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'SmsMessage',
        entityId: result.batchIds[0] || undefined,
        description: `Bulk SMS dispatched to ${result.recipientCount} lead(s) via Hubtel (${result.mode}): ${result.sentCount} sent, ${result.simulatedCount} simulated, ${result.failedCount} failed`,
      });

      if (result.failedCount > 0 && result.sentCount === 0 && result.simulatedCount === 0) {
        return res.status(502).json({
          success: false,
          message: 'Hubtel rejected the bulk SMS batch. Check SMS History for gateway error details.',
          data: result,
        });
      }

      return sendSuccess(
        res,
        result,
        result.mode === 'sandbox'
          ? `Bulk SMS simulated for ${result.recipientCount} recipient(s) (Hubtel Sandbox mode)`
          : `Bulk SMS submitted to Hubtel for ${result.recipientCount} recipient(s)`,
        201
      );
    } catch (err) {
      next(err);
    }
  }

  static async listTemplates(_req: Request, res: Response, next: NextFunction) {
    try {
      const templates = await SmsService.listTemplates();
      return sendSuccess(res, templates, 'SMS templates retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async createTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const template = await SmsService.createTemplate(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'SmsTemplate',
        entityId: template._id.toString(),
        description: `Created SMS template "${template.name}"`,
      });

      return sendSuccess(res, template, 'SMS template created', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const template = await SmsService.updateTemplate(String(req.params.id), req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'SmsTemplate',
        entityId: template._id.toString(),
        description: `Updated SMS template "${template.name}"`,
      });

      return sendSuccess(res, template, 'SMS template updated');
    } catch (err) {
      next(err);
    }
  }

  static async deleteTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await SmsService.deleteTemplate(String(req.params.id), {
        userId: req.user!.userId,
        name: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'SmsTemplate',
        entityId: deleted.id,
        description: `Deleted SMS template "${deleted.name}"`,
      });

      return sendSuccess(res, deleted, 'SMS template deleted');
    } catch (err) {
      next(err);
    }
  }
}
