import { prisma } from '../config/db';
import { isValidId, serializeChannel } from '../utils/prisma';
import { AppError } from '../utils/AppError';

export class ChannelService {
  static async listChannels(includeInactive = true) {
    const where = includeInactive ? {} : { status: 'active' };
    const [channels, leads, spendGroups, campaignGroups] = await Promise.all([
      prisma.channel.findMany({
        where,
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.lead.findMany({
        where: { isDeleted: false },
        select: {
          channelId: true,
          qualifiedAt: true,
          stage: true,
          actualValue: true,
        },
      }),
      prisma.campaignSpend.groupBy({
        by: ['channelId'],
        _sum: { amount: true },
      }),
      prisma.campaign.groupBy({
        by: ['channelId', 'status'],
        _count: { _all: true },
      }),
    ]);

    const leadMap = new Map<
      string,
      { totalLeads: number; qualifiedLeads: number; wonLeads: number; revenueWon: number }
    >();
    for (const l of leads) {
      const entry = leadMap.get(l.channelId) || {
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
      leadMap.set(l.channelId, entry);
    }

    const spendMap = new Map(
      spendGroups.map((s) => [s.channelId, Number(s._sum.amount || 0)])
    );

    const campaignMap = new Map<string, { campaignCount: number; activeCampaigns: number }>();
    for (const cg of campaignGroups) {
      const entry = campaignMap.get(cg.channelId) || { campaignCount: 0, activeCampaigns: 0 };
      entry.campaignCount += cg._count._all;
      if (cg.status === 'active') entry.activeCampaigns += cg._count._all;
      campaignMap.set(cg.channelId, entry);
    }

    return channels.map((ch) => {
      const l = leadMap.get(ch.id) || {
        totalLeads: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        revenueWon: 0,
      };
      const totalSpend = spendMap.get(ch.id) || 0;
      const c = campaignMap.get(ch.id) || { campaignCount: 0, activeCampaigns: 0 };
      const conversionRate =
        l.totalLeads > 0 ? Number(((l.wonLeads / l.totalLeads) * 100).toFixed(1)) : 0;

      return {
        ...serializeChannel(ch),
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
    const cleanName = input.name.trim();
    const code = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const existing = await prisma.channel.findFirst({
      where: {
        OR: [{ name: { equals: cleanName, mode: 'insensitive' } }, { code }],
      },
      select: { id: true },
    });

    if (existing) {
      throw new AppError('A marketing channel with this name already exists.', 409);
    }

    const channel = await prisma.channel.create({
      data: {
        name: cleanName,
        code,
        category: input.category,
        status: input.status || 'active',
        color: input.color || '#FF7518',
        icon: input.icon || 'Compass',
        displayOrder: input.displayOrder ?? 99,
        description: input.description?.trim() || null,
        isDefault: false,
      },
    });

    return serializeChannel(channel);
  }

  static async updateChannel(id: string, input: Record<string, unknown>) {
    if (!isValidId(id)) {
      throw new AppError('Invalid channel identifier.', 400);
    }

    const existing = await prisma.channel.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      throw new AppError('Marketing channel not found.', 404);
    }

    const updateData: Record<string, any> = {};
    if (input.name !== undefined) updateData.name = String(input.name).trim();
    if (input.category !== undefined) updateData.category = String(input.category);
    if (input.status !== undefined) updateData.status = String(input.status);
    if (input.color !== undefined) updateData.color = String(input.color);
    if (input.icon !== undefined) updateData.icon = String(input.icon);
    if (input.displayOrder !== undefined) updateData.displayOrder = Number(input.displayOrder);
    if (input.description !== undefined) {
      updateData.description = input.description ? String(input.description).trim() : null;
    }

    const channel = await prisma.channel.update({
      where: { id },
      data: updateData,
    });

    return serializeChannel(channel);
  }
}
