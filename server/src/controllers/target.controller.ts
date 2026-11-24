import { Request, Response, NextFunction } from 'express';
import { TargetService } from '../services/target.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class TargetController {
  static async listTargets(req: Request, res: Response, next: NextFunction) {
    try {
      const targets = await TargetService.listTargets(req.query as any);
      return sendSuccess(res, targets, 'KPI targets retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async upsertTarget(req: Request, res: Response, next: NextFunction) {
    try {
      const target = await TargetService.upsertTarget(req.body, req.user!.userId);

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'Target',
        entityId: String(target._id),
        description: `Configured ${target.periodType} KPI target (${target.scope}) for ${target.year}`,
      });

      return sendSuccess(res, target, 'KPI target saved successfully', 201);
    } catch (err) {
      next(err);
    }
  }

  static async deleteTarget(req: Request, res: Response, next: NextFunction) {
    try {
      await TargetService.deleteTarget(req.params.id as string);

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'Target',
        entityId: req.params.id as string,
        description: `Deleted KPI target ${req.params.id}`,
      });

      return sendSuccess(res, null, 'KPI target deleted');
    } catch (err) {
      next(err);
    }
  }
}
