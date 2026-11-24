import { Request, Response, NextFunction } from 'express';
import { PlannerService } from '../services/planner.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class PlannerController {
  static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await PlannerService.listItems(req.query as any);
      return sendSuccess(res, data, 'Planner items retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await PlannerService.createItem(req.body, {
        userId: req.user!.userId,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'PlannerItem',
        entityId: String(item?._id),
        description: `Scheduled ${item?.itemType === 'meeting' ? 'meeting' : 'content post'} '${item?.title}'`,
      });

      return sendSuccess(
        res,
        item,
        item?.itemType === 'meeting' ? 'Meeting scheduled' : 'Content post planned',
        201
      );
    } catch (err) {
      next(err);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await PlannerService.updateItem(req.params.id as string, req.body, {
        userId: req.user!.userId,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'PlannerItem',
        entityId: String(item?._id),
        description: `Updated scheduled ${item?.itemType === 'meeting' ? 'meeting' : 'content'} '${item?.title}'`,
      });

      return sendSuccess(res, item, 'Planner item updated');
    } catch (err) {
      next(err);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await PlannerService.updateStatus(
        req.params.id as string,
        req.body.status,
        {
          userId: req.user!.userId,
          role: req.user!.role,
        }
      );

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'PlannerItem',
        entityId: String(item?._id),
        description: `Marked '${item?.title}' as ${req.body.status}`,
      });

      return sendSuccess(res, item, 'Status updated');
    } catch (err) {
      next(err);
    }
  }

  static async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await PlannerService.deleteItem(req.params.id as string, {
        userId: req.user!.userId,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'PlannerItem',
        entityId: String(deleted._id),
        description: `Deleted scheduled ${deleted.itemType === 'meeting' ? 'meeting' : 'content'} '${deleted.title}'`,
      });

      return sendSuccess(res, { id: deleted._id }, 'Planner item deleted');
    } catch (err) {
      next(err);
    }
  }
}
