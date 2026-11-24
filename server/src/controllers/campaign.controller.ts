import { Request, Response, NextFunction } from 'express';
import { CampaignService } from '../services/campaign.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class CampaignController {
  static async listCampaigns(req: Request, res: Response, next: NextFunction) {
    try {
      const campaigns = await CampaignService.listCampaigns(req.query as any);
      return sendSuccess(res, campaigns, 'Campaigns retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async getCampaign(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await CampaignService.getCampaignById(req.params.id as string);
      return sendSuccess(res, data, 'Campaign details retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async createCampaign(req: Request, res: Response, next: NextFunction) {
    try {
      const campaign = await CampaignService.createCampaign(req.body, req.user!.userId);

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'Campaign',
        entityId: String(campaign?._id),
        description: `Created campaign '${campaign?.name}'`,
      });

      return sendSuccess(res, campaign, 'Campaign created successfully', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateCampaign(req: Request, res: Response, next: NextFunction) {
    try {
      const campaign = await CampaignService.updateCampaign(req.params.id as string, req.body);

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'Campaign',
        entityId: String(campaign?._id),
        description: `Updated campaign '${campaign?.name}'`,
      });

      return sendSuccess(res, campaign, 'Campaign updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async deleteCampaign(req: Request, res: Response, next: NextFunction) {
    try {
      await CampaignService.deleteCampaign(req.params.id as string);

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'Campaign',
        entityId: req.params.id as string,
        description: `Deleted campaign ${req.params.id}`,
      });

      return sendSuccess(res, null, 'Campaign deleted');
    } catch (err) {
      next(err);
    }
  }

  static async addSpend(req: Request, res: Response, next: NextFunction) {
    try {
      const spend = await CampaignService.addSpend(
        req.params.id as string,
        req.body,
        req.user!.userId
      );

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'CampaignSpend',
        entityId: String(spend?._id),
        description: `Logged spend of ${req.body.amount} on campaign ${req.params.id}`,
      });

      return sendSuccess(res, spend, 'Campaign spend logged successfully', 201);
    } catch (err) {
      next(err);
    }
  }

  static async deleteSpend(req: Request, res: Response, next: NextFunction) {
    try {
      await CampaignService.deleteSpend(
        req.params.id as string,
        req.params.spendId as string
      );

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'CampaignSpend',
        entityId: req.params.spendId as string,
        description: `Deleted spend entry ${req.params.spendId}`,
      });

      return sendSuccess(res, null, 'Spend entry removed');
    } catch (err) {
      next(err);
    }
  }
}
