import mongoose from 'mongoose';
import { Campaign } from '../models/Campaign';
import { CampaignSpend } from '../models/CampaignSpend';
import { Lead } from '../models/Lead';
import { PlannerItem } from '../models/PlannerItem';
import { AppError } from '../utils/AppError';
import { escapeRegex } from '../utils/regex';
import { parseDateInput } from '../utils/kpiFormulas';

export class CampaignService {
  static async listCampaigns(query: {
    channel?: string;
    status?: string;
    search?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (query.channel) filter.channel = query.channel;
    if (query.status) filter.status = query.status;
    if (query.search) {
      filter.name = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    }

    const campaigns = await Campaign.find(filter)
      .populate('channel', 'name category color icon')
      .populate('owner', 'name email role')
      .sort({ startDate: -1, createdAt: -1 })
      .lean();

    const [spendAgg, leadAgg] = await Promise.all([
      CampaignSpend.aggregate([
        {
          $group: {
            _id: '$campaign',
            totalSpend: { $sum: '$amount' },
            spendEntries: { $sum: 1 },
          },
        },
      ]),
      Lead.aggregate([
        { $match: { isDeleted: false, campaign: { $ne: null } } },
        {
          $group: {
            _id: '$campaign',
            totalLeads: { $sum: 1 },
            qualifiedLeads: {
              $sum: { $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0] },
            },
            wonLeads: {
              $sum: { $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0] },
            },
            revenueWon: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
          },
        },
      ]),
    ]);

    const spendMap = new Map(spendAgg.map((s) => [String(s._id), s]));
    const leadMap = new Map(leadAgg.map((l) => [String(l._id), l]));

    return campaigns.map((camp) => {
      const id = String(camp._id);
      const s = spendMap.get(id) || { totalSpend: 0, spendEntries: 0 };
      const l = leadMap.get(id) || {
        totalLeads: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        revenueWon: 0,
      };

      const totalSpend = s.totalSpend;
      const cpl = l.totalLeads > 0 ? Number((totalSpend / l.totalLeads).toFixed(2)) : 0;
      const cpa = l.wonLeads > 0 ? Number((totalSpend / l.wonLeads).toFixed(2)) : 0;
      const roi =
        totalSpend > 0
          ? Number((((l.revenueWon - totalSpend) / totalSpend) * 100).toFixed(1))
          : 0;
      const conversionRate =
        l.totalLeads > 0 ? Number(((l.wonLeads / l.totalLeads) * 100).toFixed(1)) : 0;

      return {
        ...camp,
        metrics: {
          totalSpend,
          spendEntries: s.spendEntries,
          budgetUtilization:
            camp.budget > 0 ? Number(((totalSpend / camp.budget) * 100).toFixed(1)) : 0,
          totalLeads: l.totalLeads,
          qualifiedLeads: l.qualifiedLeads,
          wonLeads: l.wonLeads,
          revenueWon: l.revenueWon,
          conversionRate,
          cpl,
          cpa,
          roi,
        },
      };
    });
  }

  static async getCampaignById(id: string) {
    const campaign = await Campaign.findById(id)
      .populate('channel', 'name category color icon')
      .populate('owner', 'name email role')
      .lean();

    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    const [spendHistory, leads] = await Promise.all([
      CampaignSpend.find({ campaign: id })
        .populate('loggedBy', 'name email')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      Lead.find({ campaign: id, isDeleted: false })
        .populate('assignedTo', 'name email')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const totalSpend = spendHistory.reduce((acc, item) => acc + item.amount, 0);

    return {
      campaign,
      spendHistory,
      totalSpend,
      leads,
    };
  }

  static async createCampaign(input: Record<string, any>, actorUserId: string) {
    const startDate = parseDateInput(String(input.startDate), 'noon');
    const endDate =
      input.endDate && String(input.endDate).trim() !== ''
        ? parseDateInput(String(input.endDate), 'noon')
        : undefined;

    if (endDate && endDate.getTime() < startDate.getTime()) {
      throw new AppError('Campaign end date cannot be earlier than start date.', 400);
    }

    const campaign = await Campaign.create({
      ...input,
      owner: input.owner && String(input.owner).trim() !== '' ? input.owner : actorUserId,
      endDate,
      startDate,
    });

    return Campaign.findById(campaign._id)
      .populate('channel', 'name category color icon')
      .populate('owner', 'name email role');
  }

  static async updateCampaign(id: string, input: Record<string, any>) {
    const existing = await Campaign.findById(id).select('channel startDate endDate').lean();
    if (!existing) {
      throw new AppError('Campaign not found.', 404);
    }

    const updateData = { ...input };
    if (updateData.owner === '') {
      updateData.owner = null;
    }
    if (updateData.startDate) {
      updateData.startDate = parseDateInput(String(updateData.startDate), 'noon');
    }
    if (updateData.endDate === '' || updateData.endDate === null) {
      updateData.endDate = null;
    } else if (updateData.endDate) {
      updateData.endDate = parseDateInput(String(updateData.endDate), 'noon');
    }

    const effectiveStart = updateData.startDate || existing.startDate;
    const effectiveEnd = updateData.endDate !== undefined ? updateData.endDate : existing.endDate;
    if (effectiveStart && effectiveEnd && new Date(effectiveEnd) < new Date(effectiveStart)) {
      throw new AppError('Campaign end date cannot be earlier than start date.', 400);
    }

    const campaign = await Campaign.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    )
      .populate('channel', 'name category color icon')
      .populate('owner', 'name email role');

    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    if (updateData.channel && String(updateData.channel) !== String(existing.channel)) {
      await CampaignSpend.updateMany(
        { campaign: campaign._id },
        { $set: { channel: updateData.channel } }
      );
    }

    return campaign;
  }

  static async deleteCampaign(id: string) {
    const campaign = await Campaign.findById(id);
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }
    const campaignObjectId = new mongoose.Types.ObjectId(id);
    await Promise.all([
      CampaignSpend.deleteMany({ campaign: campaignObjectId }),
      Lead.updateMany({ campaign: campaignObjectId }, { $set: { campaign: null } }),
      PlannerItem.updateMany({ campaign: campaignObjectId }, { $set: { campaign: null } }),
    ]);
    await campaign.deleteOne();
  }

  static async addSpend(
    campaignId: string,
    input: { date?: string; amount: number; note?: string },
    actorUserId: string
  ) {
    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    const spend = await CampaignSpend.create({
      campaign: campaign._id,
      channel: campaign.channel,
      date: input.date ? parseDateInput(String(input.date), 'noon') : new Date(),
      amount: input.amount,
      note: input.note,
      loggedBy: actorUserId,
    });

    return CampaignSpend.findById(spend._id).populate('loggedBy', 'name email');
  }

  static async deleteSpend(campaignId: string, spendId: string) {
    const deleted = await CampaignSpend.findOneAndDelete({
      _id: spendId,
      campaign: campaignId,
    });
    if (!deleted) {
      throw new AppError('Spend entry not found.', 404);
    }
  }
}
