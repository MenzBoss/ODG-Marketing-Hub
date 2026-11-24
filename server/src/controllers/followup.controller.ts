import { Request, Response, NextFunction } from 'express';
import { ActivityService } from '../services/activity.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class FollowUpController {
  static async listFollowUps(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ActivityService.listFollowUps(req.query as any);
      return sendSuccess(res, data, 'Follow-ups retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async createFollowUp(req: Request, res: Response, next: NextFunction) {
    try {
      const followUp = await ActivityService.createFollowUp(req.body, {
        userId: req.user!.userId,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'FollowUp',
        entityId: String(followUp?._id),
        description: `Scheduled follow-up '${followUp?.title}'`,
      });

      return sendSuccess(res, followUp, 'Follow-up reminder scheduled', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const followUp = await ActivityService.updateFollowUpStatus(
        req.params.id as string,
        req.body,
        { userId: req.user!.userId, role: req.user!.role }
      );

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'FollowUp',
        entityId: String(followUp?._id),
        description: `Marked follow-up '${followUp?.title}' as ${req.body.status}`,
      });

      return sendSuccess(res, followUp, 'Follow-up status updated');
    } catch (err) {
      next(err);
    }
  }
}
