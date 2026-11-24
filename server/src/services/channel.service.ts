import { Channel } from '../models/Channel';
import { Lead } from '../models/Lead';
import { Campaign } from '../models/Campaign';
import { CampaignSpend } from '../models/CampaignSpend';
import { AppError } from '../utils/AppError';
import { escapeRegex } from '../utils/regex';

export class ChannelService {
  static async listChannels(includeInactive = true) {
    const filter = includeInactive ? {} : { status: 'active' };
    const channels = await Channel.find(filter).sort({ displayOrder: 1, name: 1 }).lean();

    // Aggregate lead & conversion counts per channel
    const [leadStats, spendStats, campaignStats] = await Promise.all([
      Lead.aggregate([
        { $match: { isDeleted: false } },
        {
          $group: {
            _id: '$channel',
            totalLeads: { $sum: 1 },
            qualifiedLeads: {
              $sum: {
                $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0],
              },
            },
            wonLeads: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0],
              },
            },
            revenueWon: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
          },
        },
      ]),
      CampaignSpend.aggregate([
        {
          $group: {
            _id: '$channel',
            totalSpend: { $sum: '$amount' },
          },
        },
      ]),
      Campaign.aggregate([
        {
          $group: {
            _id: '$channel',
            campaignCount: { $sum: 1 },
            activeCampaigns: {
              $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const leadMap = new Map(leadStats.map((s) => [String(s._id), s]));
    const spendMap = new Map(spendStats.map((s) => [String(s._id), s.totalSpend as number]));
    const campaignMap = new Map(campaignStats.map((s) => [String(s._id), s]));

    return channels.map((ch) => {
      const id = String(ch._id);
      const l = leadMap.get(id) || {
        totalLeads: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        revenueWon: 0,
      };
      const totalSpend = spendMap.get(id) || 0;
      const c = campaignMap.get(id) || { campaignCount: 0, activeCampaigns: 0 };
      const conversionRate =
        l.totalLeads > 0 ? Number(((l.wonLeads / l.totalLeads) * 100).toFixed(1)) : 0;

      return {
        ...ch,
        metrics: {
          totalLeads: l.totalLeads,
          qualifiedLeads: l.qualifiedLeads,
          wonLeads: l.wonLeads,
          revenueWon: l.revenueWon,
          conversionRate,
          totalSpend,
          campaignCount: c.campaignCount,
          activeCampaigns: c.activeCampaigns,
        },
      };
    });
  }

  static async createChannel(input: {
    name: string;
    category: any;
    status?: 'active' | 'inactive';
    color?: string;
    icon?: string;
    displayOrder?: number;
    description?: string;
  }) {
    const code = input.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const existing = await Channel.findOne({
      $or: [{ name: new RegExp(`^${escapeRegex(input.name.trim())}$`, 'i') }, { code }],
    });

    if (existing) {
      throw new AppError('A marketing channel with this name already exists.', 409);
    }

    const channel = await Channel.create({
      ...input,
      code,
      isDefault: false,
    });

    return channel;
  }

  static async updateChannel(id: string, input: Record<string, unknown>) {
    const channel = await Channel.findByIdAndUpdate(
      id,
      { $set: input },
      { new: true, runValidators: true }
    );

    if (!channel) {
      throw new AppError('Marketing channel not found.', 404);
    }

    return channel;
  }
}
