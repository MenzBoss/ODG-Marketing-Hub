import { Request, Response, NextFunction } from 'express';
import { KpiService } from '../services/kpi.service';
import { sendSuccess } from '../utils/apiResponse';

export class KpiController {
  static async getExecutiveDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await KpiService.getExecutiveDashboard(req.query as any);
      return sendSuccess(res, data, 'Executive KPI dashboard retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async getOfficerDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const officerId =
        req.user!.role === 'officer'
          ? req.user!.userId
          : (req.query.officerId as string) || req.user!.userId;

      const data = await KpiService.getOfficerDashboard(officerId, req.query as any);
      return sendSuccess(res, data, 'Officer KPI dashboard retrieved');
    } catch (err) {
      next(err);
    }
  }
}
