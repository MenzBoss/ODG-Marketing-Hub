import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { DEFAULT_PIPELINE_STAGES, IPipelineStage } from '../constants/defaults';
import {
  isValidId,
  serializeActivity,
  serializeFollowUp,
  serializeLead,
  serializeTarget,
} from '../utils/prisma';
import { AppError } from '../utils/AppError';
import {
  calculateConversionRate,
  calculateQualificationRate,
  calculateLostRate,
  calculateCPL,
  calculateCPA,
  calculateROI,
  calculatePeriodChange,
  resolveDateRange,
  round2,
} from '../utils/kpiFormulas';

function formatDateBucket(date: Date, granularity: 'daily' | 'weekly' | 'monthly'): string {
  const d = new Date(date);
  if (granularity === 'daily') {
    return d.toISOString().slice(0, 10);
  }
  if (granularity === 'monthly') {
    return d.toISOString().slice(0, 7);
  }
  // ISO-8601 week (GGGG-WVV)
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export class KpiService {
  static async aggregatePeriodMetrics(startDate: Date, endDate: Date, officerId?: string) {
    const leadWhere: Prisma.LeadWhereInput = {
      isDeleted: false,
      createdAt: { gte: startDate, lte: endDate },
      ...(officerId && isValidId(officerId) ? { assignedToId: officerId } : {}),
    };

    const [leads, spendAgg] = await Promise.all([
      prisma.lead.findMany({
        where: leadWhere,
        select: {
          stage: true,
          qualifiedAt: true,
          actualValue: true,
          estimatedValue: true,
          wonAt: true,
          createdAt: true,
        },
      }),
      officerId
        ? Promise.resolve({ _sum: { amount: 0 } })
        : prisma.campaignSpend.aggregate({
            where: { date: { gte: startDate, lte: endDate } },
            _sum: { amount: true },
          }),
    ]);

    let qualifiedLeads = 0;
    let wonLeads = 0;
    let lostLeads = 0;
    let revenueWonRaw = 0;
    let pipelineValueRaw = 0;
    let cycleSum = 0;
    let cycleCount = 0;

    for (const l of leads) {
      if (l.qualifiedAt) qualifiedLeads += 1;
      if (l.stage === 'Won (Converted)') {
        wonLeads += 1;
        revenueWonRaw += Number(l.actualValue || 0);
        if (l.wonAt) {
          const days = (new Date(l.wonAt).getTime() - new Date(l.createdAt).getTime()) / 86400000;
          cycleSum += days;
          cycleCount += 1;
        }
      } else if (l.stage === 'Lost') {
        lostLeads += 1;
      } else {
        pipelineValueRaw += Number(l.estimatedValue || 0);
      }
    }

    const newLeads = leads.length;
    const totalSpend = Number(spendAgg._sum.amount || 0);
    const revenueWon = round2(revenueWonRaw);
    const pipelineValue = round2(pipelineValueRaw);
    const avgSalesCycle = round2(Math.max(0, cycleCount > 0 ? cycleSum / cycleCount : 0));

    const conversionRate = calculateConversionRate(wonLeads, newLeads);
    const qualificationRate = calculateQualificationRate(qualifiedLeads, newLeads);
    const lostRate = calculateLostRate(lostLeads, newLeads);
    const cpl = calculateCPL(totalSpend, newLeads);
    const cpa = calculateCPA(totalSpend, wonLeads);
    const roi = calculateROI(revenueWon, totalSpend);

    return {
      newLeads,
      qualifiedLeads,
      wonLeads,
      lostLeads,
      conversionRate,
      qualificationRate,
      lostRate,
      revenueWon,
      pipelineValue,
      avgSalesCycle,
      totalSpend: round2(totalSpend),
      cpl,
      cpa,
      roi,
    };
  }

  static async getExecutiveDashboard(query: {
    preset?: string;
    startDate?: string;
    endDate?: string;
    granularity?: 'daily' | 'weekly' | 'monthly';
  }) {
    const window = resolveDateRange(query);
    const granularity = query.granularity || 'monthly';

    const settings = await prisma.setting.findUnique({ where: { key: 'global' } });
    const configuredStages = Array.isArray(settings?.pipelineStages)
      ? (settings!.pipelineStages as unknown as IPipelineStage[])
      : DEFAULT_PIPELINE_STAGES;
    const staleDays = settings?.staleLeadDays || 7;
    const staleCutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const staleWhere: Prisma.LeadWhereInput = {
      isDeleted: false,
      stage: { notIn: ['Won (Converted)', 'Lost'] },
      OR: [
        { lastContactAt: { lt: staleCutoff } },
        { lastContactAt: null, createdAt: { lt: staleCutoff } },
      ],
    };

    const [
      currentMetrics,
      previousMetrics,
      totalLeadsAllTime,
      openPipelineAllTime,
      channelPerformance,
      trendSeries,
      pipelineFunnel,
      topOfficers,
      topCampaigns,
      overdueFollowUpsCount,
      dueTodayFollowUpsCount,
      staleLeadsCount,
      staleLeadsPreview,
    ] = await Promise.all([
      this.aggregatePeriodMetrics(window.startDate, window.endDate),
      this.aggregatePeriodMetrics(window.prevStartDate, window.prevEndDate),
      prisma.lead.count({ where: { isDeleted: false } }),
      prisma.lead.aggregate({
        where: { isDeleted: false, stage: { notIn: ['Won (Converted)', 'Lost'] } },
        _sum: { estimatedValue: true },
      }),
      this.getChannelPerformanceTable(window.startDate, window.endDate),
      this.getTrendSeries(window.startDate, window.endDate, granularity),
      this.getPipelineFunnel(window.startDate, window.endDate, configuredStages),
      this.getTopOfficers(window.startDate, window.endDate),
      this.getTopCampaigns(window.startDate, window.endDate),
      prisma.followUp.count({
        where: {
          lead: { isDeleted: false },
          status: 'pending',
          dueDate: { lt: startOfToday },
        },
      }),
      prisma.followUp.count({
        where: {
          lead: { isDeleted: false },
          status: 'pending',
          dueDate: { gte: startOfToday, lte: endOfToday },
        },
      }),
      prisma.lead.count({ where: staleWhere }),
      prisma.lead.findMany({
        where: staleWhere,
        include: {
          channel: { select: { id: true, name: true, color: true } },
          assignedTo: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 6,
      }),
    ]);

    const deltas = {
      newLeads: calculatePeriodChange(currentMetrics.newLeads, previousMetrics.newLeads),
      qualifiedLeads: calculatePeriodChange(
        currentMetrics.qualifiedLeads,
        previousMetrics.qualifiedLeads
      ),
      wonLeads: calculatePeriodChange(currentMetrics.wonLeads, previousMetrics.wonLeads),
      conversionRate: calculatePeriodChange(
        currentMetrics.conversionRate,
        previousMetrics.conversionRate
      ),
      qualificationRate: calculatePeriodChange(
        currentMetrics.qualificationRate,
        previousMetrics.qualificationRate
      ),
      lostRate: calculatePeriodChange(currentMetrics.lostRate, previousMetrics.lostRate),
      revenueWon: calculatePeriodChange(currentMetrics.revenueWon, previousMetrics.revenueWon),
      avgSalesCycle: calculatePeriodChange(
        currentMetrics.avgSalesCycle,
        previousMetrics.avgSalesCycle
      ),
      totalSpend: calculatePeriodChange(currentMetrics.totalSpend, previousMetrics.totalSpend),
      cpl: calculatePeriodChange(currentMetrics.cpl, previousMetrics.cpl),
      cpa: calculatePeriodChange(currentMetrics.cpa, previousMetrics.cpa),
      roi: calculatePeriodChange(currentMetrics.roi, previousMetrics.roi),
    };

    return {
      dateRange: {
        preset: window.preset,
        startDate: window.startDate,
        endDate: window.endDate,
        prevStartDate: window.prevStartDate,
        prevEndDate: window.prevEndDate,
      },
      summary: {
        totalLeadsAllTime,
        openPipelineValue: round2(
          Number(openPipelineAllTime._sum.estimatedValue || 0) || currentMetrics.pipelineValue
        ),
        ...currentMetrics,
        previous: previousMetrics,
        deltas,
      },
      channelPerformance,
      trendSeries,
      pipelineFunnel,
      topOfficers,
      topCampaigns,
      alerts: {
        overdueFollowUpsCount,
        dueTodayFollowUpsCount,
        staleLeadsCount,
        staleDaysThreshold: staleDays,
        staleLeadsPreview: staleLeadsPreview.map(serializeLead),
      },
    };
  }

  static async getChannelPerformanceTable(startDate: Date, endDate: Date) {
    const [channels, leads, spendGroups] = await Promise.all([
      prisma.channel.findMany({ orderBy: { displayOrder: 'asc' } }),
      prisma.lead.findMany({
        where: { isDeleted: false, createdAt: { gte: startDate, lte: endDate } },
        select: { channelId: true, qualifiedAt: true, stage: true, actualValue: true },
      }),
      prisma.campaignSpend.groupBy({
        by: ['channelId'],
        where: { date: { gte: startDate, lte: endDate } },
        _sum: { amount: true },
      }),
    ]);

    const leadMap = new Map<
      string,
      { leads: number; qualified: number; won: number; lost: number; revenue: number }
    >();
    for (const l of leads) {
      const entry = leadMap.get(l.channelId) || {
        leads: 0,
        qualified: 0,
        won: 0,
        lost: 0,
        revenue: 0,
      };
      entry.leads += 1;
      if (l.qualifiedAt) entry.qualified += 1;
      if (l.stage === 'Won (Converted)') {
        entry.won += 1;
        entry.revenue += Number(l.actualValue || 0);
      } else if (l.stage === 'Lost') {
        entry.lost += 1;
      }
      leadMap.set(l.channelId, entry);
    }

    const spendMap = new Map(
      spendGroups.map((item) => [item.channelId, Number(item._sum.amount || 0)])
    );

    const rows = channels
      .map((ch) => {
        const l = leadMap.get(ch.id) || { leads: 0, qualified: 0, won: 0, lost: 0, revenue: 0 };
        const spend = round2(spendMap.get(ch.id) || 0);
        const revenue = round2(l.revenue || 0);

        if (ch.status !== 'active' && l.leads === 0 && spend === 0) {
          return null;
        }

        return {
          channelId: ch.id,
          name: ch.name,
          category: ch.category,
          color: ch.color,
          leads: l.leads,
          qualified: l.qualified,
          qualificationRate: calculateQualificationRate(l.qualified, l.leads),
          won: l.won,
          lost: l.lost,
          conversionRate: calculateConversionRate(l.won, l.leads),
          revenue,
          spend,
          cpl: calculateCPL(spend, l.leads),
          cpa: calculateCPA(spend, l.won),
          roi: calculateROI(revenue, spend),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    return rows
      .sort((a, b) => b.revenue - a.revenue || b.won - a.won || b.leads - a.leads)
      .map((row, index) => ({ ...row, rank: index + 1 }));
  }

  static async getTrendSeries(
    startDate: Date,
    endDate: Date,
    granularity: 'daily' | 'weekly' | 'monthly' = 'monthly'
  ) {
    const effectiveStart =
      granularity === 'monthly'
        ? new Date(
            Math.min(
              startDate.getTime(),
              new Date(endDate.getFullYear(), endDate.getMonth() - 5, 1).getTime()
            )
          )
        : startDate;

    const [leads, spends] = await Promise.all([
      prisma.lead.findMany({
        where: { isDeleted: false, createdAt: { gte: effectiveStart, lte: endDate } },
        select: { createdAt: true, qualifiedAt: true, stage: true, actualValue: true },
      }),
      prisma.campaignSpend.findMany({
        where: { date: { gte: effectiveStart, lte: endDate } },
        select: { date: true, amount: true },
      }),
    ]);

    const leadByBucket = new Map<
      string,
      { leads: number; qualified: number; conversions: number; revenue: number }
    >();
    for (const l of leads) {
      const bucket = formatDateBucket(l.createdAt, granularity);
      const entry = leadByBucket.get(bucket) || {
        leads: 0,
        qualified: 0,
        conversions: 0,
        revenue: 0,
      };
      entry.leads += 1;
      if (l.qualifiedAt) entry.qualified += 1;
      if (l.stage === 'Won (Converted)') {
        entry.conversions += 1;
        entry.revenue += Number(l.actualValue || 0);
      }
      leadByBucket.set(bucket, entry);
    }

    const spendByBucket = new Map<string, number>();
    for (const s of spends) {
      const bucket = formatDateBucket(s.date, granularity);
      spendByBucket.set(bucket, round2((spendByBucket.get(bucket) || 0) + Number(s.amount || 0)));
    }

    const allPeriods = Array.from(
      new Set([...leadByBucket.keys(), ...spendByBucket.keys()])
    ).sort();

    return allPeriods.map((period, idx) => {
      const item = leadByBucket.get(period) || {
        leads: 0,
        qualified: 0,
        conversions: 0,
        revenue: 0,
      };
      const prevItem =
        idx > 0 ? leadByBucket.get(allPeriods[idx - 1]) || { leads: 0, conversions: 0 } : null;
      const spend = spendByBucket.get(period) || 0;
      const momLeadGrowth = prevItem ? calculatePeriodChange(item.leads, prevItem.leads) : 0;
      const momConversionGrowth = prevItem
        ? calculatePeriodChange(item.conversions, prevItem.conversions)
        : 0;

      return {
        period,
        leads: item.leads,
        qualified: item.qualified,
        conversions: item.conversions,
        conversionRate: calculateConversionRate(item.conversions, item.leads),
        revenue: round2(item.revenue || 0),
        spend,
        momLeadGrowth,
        momConversionGrowth,
      };
    });
  }

  static async getPipelineFunnel(
    startDate: Date,
    endDate: Date,
    configuredStages: IPipelineStage[] = DEFAULT_PIPELINE_STAGES
  ) {
    const leads = await prisma.lead.findMany({
      where: { isDeleted: false, createdAt: { gte: startDate, lte: endDate } },
      select: { stage: true, actualValue: true, estimatedValue: true },
    });

    const countMap = new Map<string, { count: number; value: number }>();
    for (const l of leads) {
      const entry = countMap.get(l.stage) || { count: 0, value: 0 };
      entry.count += 1;
      entry.value +=
        l.stage === 'Won (Converted)'
          ? Number(l.actualValue || 0)
          : Number(l.estimatedValue || 0);
      countMap.set(l.stage, entry);
    }

    const totalInPeriod = leads.length;
    const ordered = [...configuredStages].sort((a, b) => a.order - b.order);

    return ordered.map((st) => {
      const entry = countMap.get(st.name) || { count: 0, value: 0 };
      return {
        stage: st.name,
        color: st.color,
        count: entry.count,
        value: round2(entry.value || 0),
        shareOfTotalPct: totalInPeriod > 0 ? round2((entry.count / totalInPeriod) * 100) : 0,
      };
    });
  }

  static async getTopOfficers(startDate: Date, endDate: Date) {
    const leads = await prisma.lead.findMany({
      where: {
        isDeleted: false,
        assignedToId: { not: null },
        createdAt: { gte: startDate, lte: endDate },
      },
      select: {
        assignedToId: true,
        qualifiedAt: true,
        stage: true,
        actualValue: true,
        assignedTo: { select: { id: true, name: true, email: true } },
      },
    });

    const map = new Map<
      string,
      {
        officerId: string;
        name: string;
        email: string;
        leadsAssigned: number;
        qualifiedLeads: number;
        wonLeads: number;
        revenueWon: number;
      }
    >();

    for (const l of leads) {
      if (!l.assignedToId || !l.assignedTo) continue;
      const entry = map.get(l.assignedToId) || {
        officerId: l.assignedTo.id,
        name: l.assignedTo.name,
        email: l.assignedTo.email,
        leadsAssigned: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        revenueWon: 0,
      };
      entry.leadsAssigned += 1;
      if (l.qualifiedAt) entry.qualifiedLeads += 1;
      if (l.stage === 'Won (Converted)') {
        entry.wonLeads += 1;
        entry.revenueWon += Number(l.actualValue || 0);
      }
      map.set(l.assignedToId, entry);
    }

    return Array.from(map.values())
      .sort((a, b) => b.revenueWon - a.revenueWon || b.wonLeads - a.wonLeads)
      .slice(0, 10)
      .map((row) => ({
        officerId: row.officerId,
        name: row.name,
        email: row.email,
        leadsAssigned: row.leadsAssigned,
        qualifiedLeads: row.qualifiedLeads,
        wonLeads: row.wonLeads,
        conversionRate: calculateConversionRate(row.wonLeads, row.leadsAssigned),
        revenueWon: round2(row.revenueWon),
      }));
  }

  static async getTopCampaigns(startDate: Date, endDate: Date) {
    const [campaigns, leads, spendGroups] = await Promise.all([
      prisma.campaign.findMany({
        include: { channel: { select: { id: true, name: true, color: true } } },
      }),
      prisma.lead.findMany({
        where: {
          isDeleted: false,
          campaignId: { not: null },
          createdAt: { gte: startDate, lte: endDate },
        },
        select: { campaignId: true, stage: true, actualValue: true },
      }),
      prisma.campaignSpend.groupBy({
        by: ['campaignId'],
        where: { date: { gte: startDate, lte: endDate } },
        _sum: { amount: true },
      }),
    ]);

    const leadMap = new Map<string, { leads: number; won: number; revenue: number }>();
    for (const l of leads) {
      if (!l.campaignId) continue;
      const entry = leadMap.get(l.campaignId) || { leads: 0, won: 0, revenue: 0 };
      entry.leads += 1;
      if (l.stage === 'Won (Converted)') {
        entry.won += 1;
        entry.revenue += Number(l.actualValue || 0);
      }
      leadMap.set(l.campaignId, entry);
    }

    const spendMap = new Map(
      spendGroups.map((s) => [s.campaignId, Number(s._sum.amount || 0)])
    );

    return campaigns
      .map((c) => {
        const l = leadMap.get(c.id) || { leads: 0, won: 0, revenue: 0 };
        const spend = round2(spendMap.get(c.id) || 0);
        const revenue = round2(l.revenue || 0);
        return {
          campaignId: c.id,
          name: c.name,
          status: c.status,
          channelName: c.channel?.name || 'Channel',
          channelColor: c.channel?.color || '#FF7518',
          leads: l.leads,
          won: l.won,
          conversionRate: calculateConversionRate(l.won, l.leads),
          revenue,
          spend,
          cpl: calculateCPL(spend, l.leads),
          roi: calculateROI(revenue, spend),
        };
      })
      .sort((a, b) => b.revenue - a.revenue || b.leads - a.leads)
      .slice(0, 6);
  }

  static async getOfficerDashboard(
    officerId: string,
    query: { preset?: string; startDate?: string; endDate?: string }
  ) {
    if (!isValidId(officerId)) {
      throw new AppError('Invalid officer identifier.', 400);
    }

    const window = resolveDateRange(query);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      myMetrics,
      prevMetrics,
      teamMetrics,
      myAssignedLeads,
      myFollowUps,
      overdueCount,
      dueTodayCount,
      myRecentActivities,
      myMonthlyTarget,
    ] = await Promise.all([
      this.aggregatePeriodMetrics(window.startDate, window.endDate, officerId),
      this.aggregatePeriodMetrics(window.prevStartDate, window.prevEndDate, officerId),
      this.aggregatePeriodMetrics(window.startDate, window.endDate),
      prisma.lead.findMany({
        where: { isDeleted: false, assignedToId: officerId },
        select: { stage: true, actualValue: true, estimatedValue: true },
      }),
      prisma.followUp.findMany({
        where: { lead: { isDeleted: false }, assignedToId: officerId, status: 'pending' },
        include: {
          lead: {
            select: {
              id: true,
              leadNumber: true,
              contactName: true,
              company: true,
              phone: true,
              stage: true,
              serviceInterest: true,
            },
          },
        },
        orderBy: { dueDate: 'asc' },
        take: 10,
      }),
      prisma.followUp.count({
        where: {
          lead: { isDeleted: false },
          assignedToId: officerId,
          status: 'pending',
          dueDate: { lt: startOfToday },
        },
      }),
      prisma.followUp.count({
        where: {
          lead: { isDeleted: false },
          assignedToId: officerId,
          status: 'pending',
          dueDate: { gte: startOfToday, lte: endOfToday },
        },
      }),
      prisma.activity.findMany({
        where: { lead: { isDeleted: false }, performedById: officerId },
        include: {
          lead: { select: { id: true, leadNumber: true, contactName: true, stage: true } },
        },
        orderBy: { performedAt: 'desc' },
        take: 8,
      }),
      prisma.target.findFirst({
        where: {
          periodType: 'monthly',
          year: now.getFullYear(),
          month: now.getMonth() + 1,
          scope: 'officer',
          officerId,
        },
      }),
    ]);

    const stageMap = new Map<string, { count: number; value: number }>();
    for (const l of myAssignedLeads) {
      const entry = stageMap.get(l.stage) || { count: 0, value: 0 };
      entry.count += 1;
      entry.value +=
        l.stage === 'Won (Converted)'
          ? Number(l.actualValue || 0)
          : Number(l.estimatedValue || 0);
      stageMap.set(l.stage, entry);
    }

    return {
      dateRange: window,
      myMetrics: {
        ...myMetrics,
        deltas: {
          newLeads: calculatePeriodChange(myMetrics.newLeads, prevMetrics.newLeads),
          qualifiedLeads: calculatePeriodChange(
            myMetrics.qualifiedLeads,
            prevMetrics.qualifiedLeads
          ),
          wonLeads: calculatePeriodChange(myMetrics.wonLeads, prevMetrics.wonLeads),
          conversionRate: calculatePeriodChange(
            myMetrics.conversionRate,
            prevMetrics.conversionRate
          ),
          revenueWon: calculatePeriodChange(myMetrics.revenueWon, prevMetrics.revenueWon),
        },
      },
      teamSummary: {
        totalLeads: teamMetrics.newLeads,
        wonLeads: teamMetrics.wonLeads,
        conversionRate: teamMetrics.conversionRate,
        revenueWon: teamMetrics.revenueWon,
      },
      myStageBreakdown: Array.from(stageMap.entries()).map(([stage, s]) => ({
        stage,
        count: s.count,
        value: round2(s.value),
      })),
      myTarget: myMonthlyTarget ? serializeTarget(myMonthlyTarget) : null,
      followUps: {
        overdueCount,
        dueTodayCount,
        items: myFollowUps.map(serializeFollowUp),
      },
      recentActivities: myRecentActivities.map(serializeActivity),
    };
  }
}
