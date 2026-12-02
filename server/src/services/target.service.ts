import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { isValidId, serializeTarget } from '../utils/prisma';
import {
  calculateConversionRate,
  calculateCPL,
  round2,
} from '../utils/kpiFormulas';
import { AppError } from '../utils/AppError';

const EMPTY_TARGET_PROGRESS = {
  actuals: {
    totalLeads: 0,
    qualifiedLeads: 0,
    wonLeads: 0,
    revenue: 0,
    conversionRate: 0,
    cpl: 0,
    totalSpend: 0,
  },
  attainment: {
    totalLeadsPct: 0,
    qualifiedLeadsPct: 0,
    wonLeadsPct: 0,
    revenuePct: 0,
    conversionRatePct: 0,
  },
};

const TARGET_INCLUDE = {
  channel: { select: { id: true, name: true, category: true, color: true } },
  officer: { select: { id: true, name: true, email: true, role: true } },
};

export class TargetService {
  static getPeriodBounds(target: {
    periodType: 'monthly' | 'quarterly' | string;
    year: number;
    month?: number | null;
    quarter?: number | null;
  }): { startDate: Date; endDate: Date } {
    if (target.periodType === 'quarterly') {
      const q = target.quarter || 1;
      const startMonth = (q - 1) * 3;
      const startDate = new Date(target.year, startMonth, 1, 0, 0, 0, 0);
      const endDate = new Date(target.year, startMonth + 3, 0, 23, 59, 59, 999);
      return { startDate, endDate };
    }
    const m = (target.month || 1) - 1;
    const startDate = new Date(target.year, m, 1, 0, 0, 0, 0);
    const endDate = new Date(target.year, m + 1, 0, 23, 59, 59, 999);
    return { startDate, endDate };
  }

  static async computeActualsForTarget(target: Record<string, any>) {
    const { startDate, endDate } = this.getPeriodBounds(target as any);

    const leadWhere: Prisma.LeadWhereInput = {
      isDeleted: false,
      createdAt: { gte: startDate, lte: endDate },
    };

    const spendWhere: Prisma.CampaignSpendWhereInput = {
      date: { gte: startDate, lte: endDate },
    };

    if (target.scope === 'channel') {
      const chId = target.channelId || target.channel?.id || target.channel?._id || target.channel;
      if (!chId || !isValidId(String(chId))) {
        return EMPTY_TARGET_PROGRESS;
      }
      leadWhere.channelId = String(chId);
      spendWhere.channelId = String(chId);
    } else if (target.scope === 'officer') {
      const offId = target.officerId || target.officer?.id || target.officer?._id || target.officer;
      if (!offId || !isValidId(String(offId))) {
        return EMPTY_TARGET_PROGRESS;
      }
      leadWhere.assignedToId = String(offId);
    }

    const [leads, spendAgg] = await Promise.all([
      prisma.lead.findMany({
        where: leadWhere,
        select: { qualifiedAt: true, stage: true, actualValue: true },
      }),
      target.scope === 'officer'
        ? Promise.resolve({ _sum: { amount: 0 } })
        : prisma.campaignSpend.aggregate({
            where: spendWhere,
            _sum: { amount: true },
          }),
    ]);

    let qualifiedLeads = 0;
    let wonLeads = 0;
    let revenueRaw = 0;
    for (const l of leads) {
      if (l.qualifiedAt) qualifiedLeads += 1;
      if (l.stage === 'Won (Converted)') {
        wonLeads += 1;
        revenueRaw += Number(l.actualValue || 0);
      }
    }

    const totalLeads = leads.length;
    const totalSpend = Number(spendAgg._sum.amount || 0);
    const conversionRate = calculateConversionRate(wonLeads, totalLeads);
    const cpl = calculateCPL(totalSpend, totalLeads);

    const pct = (actual: number, goal: number) =>
      goal > 0 ? round2((actual / goal) * 100) : 0;

    return {
      actuals: {
        totalLeads,
        qualifiedLeads,
        wonLeads,
        revenue: round2(revenueRaw),
        conversionRate,
        cpl,
        totalSpend: round2(totalSpend),
      },
      attainment: {
        totalLeadsPct: pct(totalLeads, target.totalLeadsTarget),
        qualifiedLeadsPct: pct(qualifiedLeads, target.qualifiedLeadsTarget),
        wonLeadsPct: pct(wonLeads, target.wonLeadsTarget),
        revenuePct: pct(revenueRaw, target.revenueTarget),
        conversionRatePct: pct(conversionRate, target.conversionRateTarget),
      },
    };
  }

  static async listTargets(query: {
    periodType?: 'monthly' | 'quarterly';
    year?: string | number;
    month?: string | number;
    quarter?: string | number;
    scope?: 'overall' | 'channel' | 'officer';
  }) {
    const where: Prisma.TargetWhereInput = {};
    if (query.periodType) where.periodType = query.periodType;
    if (query.year && Number.isFinite(Number(query.year))) where.year = Number(query.year);
    if (query.month && Number.isFinite(Number(query.month))) where.month = Number(query.month);
    if (query.quarter && Number.isFinite(Number(query.quarter))) where.quarter = Number(query.quarter);
    if (query.scope) where.scope = query.scope;

    const targets = await prisma.target.findMany({
      where,
      include: TARGET_INCLUDE,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { quarter: 'desc' }, { scope: 'asc' }],
    });

    return Promise.all(
      targets.map(async (t) => {
        const serialized = serializeTarget(t);
        const progress = await this.computeActualsForTarget(serialized);
        return {
          ...serialized,
          ...progress,
        };
      })
    );
  }

  static async upsertTarget(input: Record<string, any>, actorUserId: string) {
    const periodType = input.periodType || 'monthly';
    const year = Number(input.year) || new Date().getFullYear();
    const month = periodType === 'monthly' ? Number(input.month) || new Date().getMonth() + 1 : null;
    const quarter = periodType === 'quarterly' ? Number(input.quarter) || 1 : null;
    const scope = input.scope || 'overall';

    if (scope === 'channel') {
      if (!input.channel) {
        throw new AppError('Channel is required when target scope is set to channel.', 400);
      }
      if (!isValidId(String(input.channel))) {
        throw new AppError('Invalid channel identifier.', 400);
      }
    }
    if (scope === 'officer') {
      if (!input.officer) {
        throw new AppError('Marketing officer is required when target scope is set to officer.', 400);
      }
      if (!isValidId(String(input.officer))) {
        throw new AppError('Invalid marketing officer identifier.', 400);
      }
    }

    const channelId = scope === 'channel' && input.channel ? String(input.channel) : null;
    const officerId = scope === 'officer' && input.officer ? String(input.officer) : null;

    const existing = await prisma.target.findFirst({
      where: {
        periodType,
        year,
        month,
        quarter,
        scope,
        channelId,
        officerId,
      },
      select: { id: true },
    });

    const data = {
      periodType,
      year,
      month,
      quarter,
      scope,
      channelId,
      officerId,
      totalLeadsTarget: Number(input.totalLeadsTarget) || 0,
      qualifiedLeadsTarget: Number(input.qualifiedLeadsTarget) || 0,
      wonLeadsTarget: Number(input.wonLeadsTarget) || 0,
      revenueTarget: Number(input.revenueTarget) || 0,
      conversionRateTarget: Number(input.conversionRateTarget) || 0,
      cplTarget: Number(input.cplTarget) || 0,
      notes: input.notes ? String(input.notes).trim() : '',
      updatedById: actorUserId,
    };

    const target = existing
      ? await prisma.target.update({
          where: { id: existing.id },
          data,
          include: TARGET_INCLUDE,
        })
      : await prisma.target.create({
          data,
          include: TARGET_INCLUDE,
        });

    const serialized = serializeTarget(target);
    const progress = await this.computeActualsForTarget(serialized);
    return {
      ...serialized,
      ...progress,
    };
  }

  static async deleteTarget(id: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid target identifier.', 400);
    }
    const existing = await prisma.target.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      throw new AppError('Target not found.', 404);
    }
    await prisma.target.delete({ where: { id } });
  }
}
