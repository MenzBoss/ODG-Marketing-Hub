import { Request, Response, NextFunction } from 'express';
import { ChannelService } from '../services/channel.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class ChannelController {
  static async listChannels(req: Request, res: Response, next: NextFunction) {
    try {
      const includeInactive = req.query.activeOnly !== 'true';
      const channels = await ChannelService.listChannels(includeInactive);
      return sendSuccess(res, channels, 'Marketing channels retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async createChannel(req: Request, res: Response, next: NextFunction) {
    try {
      const channel = await ChannelService.createChannel(req.body);

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'Channel',
        entityId: channel._id.toString(),
        description: `Created marketing channel '${channel.name}' (${channel.category})`,
      });

      return sendSuccess(res, channel, 'Marketing channel created', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateChannel(req: Request, res: Response, next: NextFunction) {
    try {
      const channel = await ChannelService.updateChannel(req.params.id as string, req.body);

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'Channel',
        entityId: channel._id.toString(),
        description: `Updated marketing channel '${channel.name}'`,
      });

      return sendSuccess(res, channel, 'Marketing channel updated');
    } catch (err) {
      next(err);
    }
  }
}
