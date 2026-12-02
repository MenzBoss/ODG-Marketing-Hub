import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import {
  isValidId,
  serializeCampaign,
  serializeCampaignSpend,
  serializeLead,
} from '../utils/prisma';
import { AppError } from '../utils/AppError';
import { parseDateInput } from '../utils/kpiFormulas';

const CAMPAIGN_INCLUDE = {
  channel: { select: { id: true, name: true, category: true, color: true, icon: true } },
  owner: { select: { id: true, name: true, email: true, role: true } },
};

export class CampaignService {
  static async listCampaigns(query: {
    channel?: string;
    status?: string;
    search?: string;
  }) {
    const where: Prisma.CampaignWhereInput = {};
    if (query.channel) {
      if (!isValidId(query.channel)) {
        throw new AppError('Invalid channel identifier.', 400);
      }
      where.channelId = query.channel;
    }
    if (query.status) where.status = query.status;
    if (query.search && String(query.search).trim()) {
      where.name = { contains: String(query.search).trim(), mode: 'insensitive' };
    }

    const [campaigns, spendGroups, leads] = await Promise.all([
      prisma.campaign.findMany({
        where,
        include: CAMPAIGN_INCLUDE,
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.campaignSpend.groupBy({
        by: ['campaignId'],
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.lead.findMany({
        where: { isDeleted: false, campaignId: { not: null } },
        select: {
          campaignId: true,
          qualifiedAt: true,
          stage: true,
          actualValue: true,
        },
      }),
    ]);

    const spendMap = new Map(
      spendGroups.map((s) => [
        s.campaignId,
        { totalSpend: Number(s._sum.amount || 0), spendEntries: s._count._all },
      ])
    );

    const leadMap = new Map<
      string,
      { totalLeads: number; qualifiedLeads: number; wonLeads: number; revenueWon: number }
    >();
    for (const l of leads) {
      if (!l.campaignId) continue;
      const entry = leadMap.get(l.campaignId) || {
        totalLeads: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        revenueWon: 0,
      };
      entry.totalLeads += 1;
      if (l.qualifiedAt) entry.qualifiedLeads += 1;
      if (l.stage === 'Won (Converted)') {
        entry.wonLeads += 1;
        entry.revenueWon += Number(l.actualValue || 0);
      }
      leadMap.set(l.campaignId, entry);
    }

    return campaigns.map((camp) => {
      const s = spendMap.get(camp.id) || { totalSpend: 0, spendEntries: 0 };
      const l = leadMap.get(camp.id) || {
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
        ...serializeCampaign(camp),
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
    if (!isValidId(id)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: CAMPAIGN_INCLUDE,
    });

    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    const [spendHistory, leads] = await Promise.all([
      prisma.campaignSpend.findMany({
        where: { campaignId: id },
        include: { loggedBy: { select: { id: true, name: true, email: true } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.lead.findMany({
        where: { campaignId: id, isDeleted: false },
        include: { assignedTo: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    const totalSpend = spendHistory.reduce((acc, item) => acc + Number(item.amount || 0), 0);

    return {
      campaign: serializeCampaign(campaign),
      spendHistory: spendHistory.map(serializeCampaignSpend),
      totalSpend,
      leads: leads.map(serializeLead),
    };
  }

  static async createCampaign(input: Record<string, any>, actorUserId: string) {
    if (!isValidId(input.channel)) {
      throw new AppError('Invalid channel identifier.', 400);
    }
    const ownerId =
      input.owner && String(input.owner).trim() !== '' ? String(input.owner).trim() : actorUserId;
    if (ownerId && !isValidId(ownerId)) {
      throw new AppError('Invalid owner identifier.', 400);
    }

    const startDate = parseDateInput(String(input.startDate), 'noon');
    const endDate =
      input.endDate && String(input.endDate).trim() !== ''
        ? parseDateInput(String(input.endDate), 'noon')
        : null;

    if (endDate && endDate.getTime() < startDate.getTime()) {
      throw new AppError('Campaign end date cannot be earlier than start date.', 400);
    }

    const campaign = await prisma.campaign.create({
      data: {
        name: String(input.name).trim(),
        channelId: String(input.channel),
        objective: String(input.objective).trim(),
        startDate,
        endDate,
        budget: Number(input.budget) || 0,
        status: input.status || 'active',
        ownerId,
        notes: input.notes ? String(input.notes).trim() : null,
      },
      include: CAMPAIGN_INCLUDE,
    });

    return serializeCampaign(campaign);
  }

  static async updateCampaign(id: string, input: Record<string, any>) {
    if (!isValidId(id)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }

    const existing = await prisma.campaign.findUnique({
      where: { id },
      select: { id: true, channelId: true, startDate: true, endDate: true },
    });
    if (!existing) {
      throw new AppError('Campaign not found.', 404);
    }

    const updateData: Prisma.CampaignUncheckedUpdateInput = {};
    if (input.name !== undefined) updateData.name = String(input.name).trim();
    if (input.objective !== undefined) updateData.objective = String(input.objective).trim();
    if (input.budget !== undefined) updateData.budget = Number(input.budget) || 0;
    if (input.status !== undefined) updateData.status = String(input.status);
    if (input.notes !== undefined) updateData.notes = input.notes ? String(input.notes).trim() : null;

    if (input.channel !== undefined) {
      if (!isValidId(input.channel)) {
        throw new AppError('Invalid channel identifier.', 400);
      }
      updateData.channelId = String(input.channel);
    }

    if (input.owner !== undefined) {
      if (!input.owner || String(input.owner).trim() === '') {
        updateData.ownerId = null;
      } else {
        if (!isValidId(input.owner)) {
          throw new AppError('Invalid owner identifier.', 400);
        }
        updateData.ownerId = String(input.owner);
      }
    }

    let nextStart = existing.startDate;
    let nextEnd = existing.endDate;

    if (input.startDate) {
      nextStart = parseDateInput(String(input.startDate), 'noon');
      updateData.startDate = nextStart;
    }
    if (input.endDate === '' || input.endDate === null) {
      nextEnd = null;
      updateData.endDate = null;
    } else if (input.endDate) {
      nextEnd = parseDateInput(String(input.endDate), 'noon');
      updateData.endDate = nextEnd;
    }

    if (nextStart && nextEnd && new Date(nextEnd) < new Date(nextStart)) {
      throw new AppError('Campaign end date cannot be earlier than start date.', 400);
    }

    const campaign = await prisma.campaign.update({
      where: { id },
      data: updateData,
      include: CAMPAIGN_INCLUDE,
    });

    if (updateData.channelId && updateData.channelId !== existing.channelId) {
      await prisma.campaignSpend.updateMany({
        where: { campaignId: campaign.id },
        data: { channelId: String(updateData.channelId) },
      });
    }

    return serializeCampaign(campaign);
  }

  static async deleteCampaign(id: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }

    const campaign = await prisma.campaign.findUnique({ where: { id }, select: { id: true } });
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    await prisma.$transaction([
      prisma.campaignSpend.deleteMany({ where: { campaignId: id } }),
      prisma.lead.updateMany({ where: { campaignId: id }, data: { campaignId: null } }),
      prisma.plannerItem.updateMany({ where: { campaignId: id }, data: { campaignId: null } }),
      prisma.campaign.delete({ where: { id } }),
    ]);
  }

  static async addSpend(
    campaignId: string,
    input: { date?: string; amount: number; note?: string },
    actorUserId: string
  ) {
    if (!isValidId(campaignId)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true, channelId: true },
    });
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    const spend = await prisma.campaignSpend.create({
      data: {
        campaignId: campaign.id,
        channelId: campaign.channelId,
        date: input.date ? parseDateInput(String(input.date), 'noon') : new Date(),
        amount: Number(input.amount),
        note: input.note?.trim() || null,
        loggedById: actorUserId,
      },
      include: { loggedBy: { select: { id: true, name: true, email: true } } },
    });

    return serializeCampaignSpend(spend);
  }

  static async deleteSpend(campaignId: string, spendId: string) {
    if (!isValidId(campaignId) || !isValidId(spendId)) {
      throw new AppError('Invalid identifier.', 400);
    }

    const existing = await prisma.campaignSpend.findFirst({
      where: { id: spendId, campaignId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError('Spend entry not found.', 404);
    }
    await prisma.campaignSpend.delete({ where: { id: spendId } });
  }
}
