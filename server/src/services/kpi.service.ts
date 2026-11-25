import mongoose from 'mongoose';
import { Lead } from '../models/Lead';
import { CampaignSpend } from '../models/CampaignSpend';
import { Channel } from '../models/Channel';
import { Campaign } from '../models/Campaign';
import { FollowUp } from '../models/FollowUp';
import { Activity } from '../models/Activity';
import { Setting, DEFAULT_PIPELINE_STAGES } from '../models/Setting';
import { Target } from '../models/Target';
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

export class KpiService {
  /**
   * Computes aggregated period metrics from MongoDB for a given [startDate, endDate] and optional officer filter.
   */
  static async aggregatePeriodMetrics(
    startDate: Date,
    endDate: Date,
    officerId?: string
  ) {
    const matchFilter: Record<string, any> = {
      isDeleted: false,
      createdAt: { $gte: startDate, $lte: endDate },
    };
    if (officerId && mongoose.Types.ObjectId.isValid(officerId)) {
      matchFilter.assignedTo = new mongoose.Types.ObjectId(officerId);
    }

    const [leadAgg, spendAgg] = await Promise.all([
      Lead.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: null,
            newLeads: { $sum: 1 },
            qualifiedLeads: {
              $sum: { $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0] },
            },
            wonLeads: {
              $sum: { $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0] },
            },
            lostLeads: {
              $sum: { $cond: [{ $eq: ['$stage', 'Lost'] }, 1, 0] },
            },
            revenueWon: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
            pipelineValue: {
              $sum: {
                $cond: [
                  { $not: [{ $in: ['$stage', ['Won (Converted)', 'Lost']] }] },
                  '$estimatedValue',
                  0,
                ],
              },
            },
            avgSalesCycleDays: {
              $avg: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$stage', 'Won (Converted)'] },
                      { $ne: ['$wonAt', null] },
                    ],
                  },
                  {
                    $divide: [
                      { $subtract: ['$wonAt', '$createdAt'] },
                      1000 * 60 * 60 * 24,
                    ],
                  },
                  null,
                ],
              },
            },
          },
        },
      ]),
      officerId
        ? Promise.resolve([{ totalSpend: 0 }])
        : CampaignSpend.aggregate([
            {
              $match: {
                date: { $gte: startDate, $lte: endDate },
              },
            },
            {
              $group: {
                _id: null,
                totalSpend: { $sum: '$amount' },
              },
            },
          ]),
    ]);

    const l = leadAgg[0] || {
      newLeads: 0,
      qualifiedLeads: 0,
      wonLeads: 0,
      lostLeads: 0,
      revenueWon: 0,
      pipelineValue: 0,
      avgSalesCycleDays: 0,
    };

    const totalSpend = spendAgg[0]?.totalSpend || 0;
    const newLeads = l.newLeads || 0;
    const qualifiedLeads = l.qualifiedLeads || 0;
    const wonLeads = l.wonLeads || 0;
    const lostLeads = l.lostLeads || 0;
    const revenueWon = round2(l.revenueWon || 0);
    const pipelineValue = round2(l.pipelineValue || 0);
    const avgSalesCycle = round2(Math.max(0, l.avgSalesCycleDays || 0));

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

  /**
   * Executive / Manager Dashboard Payload
   */
  static async getExecutiveDashboard(query: {
    preset?: string;
    startDate?: string;
    endDate?: string;
    granularity?: 'daily' | 'weekly' | 'monthly';
  }) {
    const window = resolveDateRange(query);
    const granularity = query.granularity || 'monthly';

    const settings = await Setting.findOne({ key: 'global' }).lean();
    const deletedLeadIds = await Lead.find({ isDeleted: true }).distinct('_id');
    const activeLeadFilter = deletedLeadIds.length > 0 ? { lead: { $nin: deletedLeadIds } } : {};
    const staleDays = settings?.staleLeadDays || 7;
    const staleCutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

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
      Lead.countDocuments({ isDeleted: false }),
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            stage: { $nin: ['Won (Converted)', 'Lost'] },
          },
        },
        {
          $group: {
            _id: null,
            openValue: { $sum: '$estimatedValue' },
          },
        },
      ]),
      this.getChannelPerformanceTable(window.startDate, window.endDate),
      this.getTrendSeries(window.startDate, window.endDate, granularity),
      this.getPipelineFunnel(window.startDate, window.endDate, settings?.pipelineStages),
      this.getTopOfficers(window.startDate, window.endDate),
      this.getTopCampaigns(window.startDate, window.endDate),
      FollowUp.countDocuments({
        ...activeLeadFilter,
        status: 'pending',
        dueDate: { $lt: startOfToday },
      }),
      FollowUp.countDocuments({
        ...activeLeadFilter,
        status: 'pending',
        dueDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      Lead.countDocuments({
        isDeleted: false,
        stage: { $nin: ['Won (Converted)', 'Lost'] },
        $or: [
          { lastContactAt: { $lt: staleCutoff } },
          { lastContactAt: null, createdAt: { $lt: staleCutoff } },
        ],
      }),
      Lead.find({
        isDeleted: false,
        stage: { $nin: ['Won (Converted)', 'Lost'] },
        $or: [
          { lastContactAt: { $lt: staleCutoff } },
          { lastContactAt: null, createdAt: { $lt: staleCutoff } },
        ],
      })
        .populate('channel', 'name color')
        .populate('assignedTo', 'name')
        .sort({ createdAt: 1 })
        .limit(6)
        .lean(),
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
          openPipelineAllTime[0]?.openValue || currentMetrics.pipelineValue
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
        staleLeadsPreview,
      },
    };
  }

  /**
   * Channel Performance Ranking Table via MongoDB Aggregation
   */
  static async getChannelPerformanceTable(startDate: Date, endDate: Date) {
    const [channels, leadByChannel, spendByChannel] = await Promise.all([
      Channel.find().sort({ displayOrder: 1 }).lean(),
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            createdAt: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: '$channel',
            leads: { $sum: 1 },
            qualified: {
              $sum: { $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0] },
            },
            won: {
              $sum: { $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0] },
            },
            lost: {
              $sum: { $cond: [{ $eq: ['$stage', 'Lost'] }, 1, 0] },
            },
            revenue: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
          },
        },
      ]),
      CampaignSpend.aggregate([
        {
          $match: {
            date: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: '$channel',
            spend: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    const leadMap = new Map(leadByChannel.map((item) => [String(item._id), item]));
    const spendMap = new Map(spendByChannel.map((item) => [String(item._id), item.spend as number]));

    const rows = channels
      .map((ch) => {
        const id = String(ch._id);
        const l = leadMap.get(id) || { leads: 0, qualified: 0, won: 0, lost: 0, revenue: 0 };
        const spend = round2(spendMap.get(id) || 0);
        const revenue = round2(l.revenue || 0);

        if (ch.status !== 'active' && l.leads === 0 && spend === 0) {
          return null;
        }

        return {
          channelId: id,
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

    // Sort by Revenue descending, then Won descending, then Leads descending
    return rows
      .sort((a, b) => b.revenue - a.revenue || b.won - a.won || b.leads - a.leads)
      .map((row, index) => ({ ...row, rank: index + 1 }));
  }

  /**
   * Trend Series over time (Daily / Weekly / Monthly) via MongoDB Aggregation
   */
  static async getTrendSeries(
    startDate: Date,
    endDate: Date,
    granularity: 'daily' | 'weekly' | 'monthly' = 'monthly'
  ) {
    const dateFormat =
      granularity === 'daily'
        ? '%Y-%m-%d'
        : granularity === 'weekly'
        ? '%G-W%V'
        : '%Y-%m';

    // For monthly view, ensure we show at least the last 6 months so trends are clearly visible
    const effectiveStart =
      granularity === 'monthly'
        ? new Date(
            Math.min(
              startDate.getTime(),
              new Date(endDate.getFullYear(), endDate.getMonth() - 5, 1).getTime()
            )
          )
        : startDate;

    const [leadTrends, spendTrends] = await Promise.all([
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            createdAt: { $gte: effectiveStart, $lte: endDate },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: dateFormat, date: '$createdAt' },
            },
            leads: { $sum: 1 },
            qualified: {
              $sum: { $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0] },
            },
            conversions: {
              $sum: { $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0] },
            },
            revenue: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      CampaignSpend.aggregate([
        {
          $match: {
            date: { $gte: effectiveStart, $lte: endDate },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: dateFormat, date: '$date' },
            },
            spend: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const leadByBucket = new Map(leadTrends.map((l) => [String(l._id), l]));
    const spendByBucket = new Map(
      spendTrends.map((s) => [String(s._id), round2(s.spend || 0)])
    );

    const allPeriods = Array.from(
      new Set([...leadByBucket.keys(), ...spendByBucket.keys()])
    ).sort();

    const series = allPeriods.map((period, idx) => {
      const item = leadByBucket.get(period) || {
        leads: 0,
        qualified: 0,
        conversions: 0,
        revenue: 0,
      };
      const prevItem = idx > 0 ? leadByBucket.get(allPeriods[idx - 1]) || { leads: 0, conversions: 0 } : null;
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

    return series;
  }

  /**
   * Pipeline Funnel & Drop-off across stages
   */
  static async getPipelineFunnel(
    startDate: Date,
    endDate: Date,
    configuredStages = DEFAULT_PIPELINE_STAGES
  ) {
    const stageCounts = await Lead.aggregate([
      {
        $match: {
          isDeleted: false,
          createdAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$stage',
          count: { $sum: 1 },
          value: {
            $sum: {
              $cond: [
                { $eq: ['$stage', 'Won (Converted)'] },
                '$actualValue',
                '$estimatedValue',
              ],
            },
          },
        },
      },
    ]);

    const countMap = new Map(stageCounts.map((s) => [String(s._id), s]));
    const totalInPeriod = stageCounts.reduce((acc, s) => acc + s.count, 0);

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

  /**
   * Top-Performing Marketing Officers
   */
  static async getTopOfficers(startDate: Date, endDate: Date) {
    const agg = await Lead.aggregate([
      {
        $match: {
          isDeleted: false,
          assignedTo: { $ne: null },
          createdAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$assignedTo',
          leadsAssigned: { $sum: 1 },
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
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'officer',
        },
      },
      { $unwind: '$officer' },
      { $sort: { revenueWon: -1, wonLeads: -1 } },
      { $limit: 10 },
    ]);

    return agg.map((row) => ({
      officerId: String(row._id),
      name: row.officer.name,
      email: row.officer.email,
      leadsAssigned: row.leadsAssigned,
      qualifiedLeads: row.qualifiedLeads,
      wonLeads: row.wonLeads,
      conversionRate: calculateConversionRate(row.wonLeads, row.leadsAssigned),
      revenueWon: round2(row.revenueWon || 0),
    }));
  }

  /**
   * Top-Performing Campaigns
   */
  static async getTopCampaigns(startDate: Date, endDate: Date) {
    const campaigns = await Campaign.find()
      .populate('channel', 'name color')
      .lean();

    const [leadAgg, spendAgg] = await Promise.all([
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            campaign: { $ne: null },
            createdAt: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: '$campaign',
            leads: { $sum: 1 },
            won: {
              $sum: { $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0] },
            },
            revenue: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
          },
        },
      ]),
      CampaignSpend.aggregate([
        {
          $match: {
            date: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: '$campaign',
            spend: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    const leadMap = new Map(leadAgg.map((l) => [String(l._id), l]));
    const spendMap = new Map(spendAgg.map((s) => [String(s._id), s.spend as number]));

    return campaigns
      .map((c: any) => {
        const id = String(c._id);
        const l = leadMap.get(id) || { leads: 0, won: 0, revenue: 0 };
        const spend = round2(spendMap.get(id) || 0);
        const revenue = round2(l.revenue || 0);
        return {
          campaignId: id,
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

  /**
   * Officer Personal Dashboard
   */
  static async getOfficerDashboard(
    officerId: string,
    query: { preset?: string; startDate?: string; endDate?: string }
  ) {
    if (!mongoose.Types.ObjectId.isValid(officerId)) {
      throw new AppError('Invalid officer identifier.', 400);
    }

    const window = resolveDateRange(query);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const deletedLeadIds = await Lead.find({ isDeleted: true }).distinct('_id');
    const activeLeadFilter = deletedLeadIds.length > 0 ? { lead: { $nin: deletedLeadIds } } : {};

    const [
      myMetrics,
      prevMetrics,
      teamMetrics,
      myStageBreakdown,
      myFollowUps,
      overdueCount,
      dueTodayCount,
      myRecentActivities,
      myMonthlyTarget,
    ] = await Promise.all([
      this.aggregatePeriodMetrics(window.startDate, window.endDate, officerId),
      this.aggregatePeriodMetrics(window.prevStartDate, window.prevEndDate, officerId),
      this.aggregatePeriodMetrics(window.startDate, window.endDate),
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            assignedTo: new mongoose.Types.ObjectId(officerId),
          },
        },
        {
          $group: {
            _id: '$stage',
            count: { $sum: 1 },
            value: {
              $sum: {
                $cond: [
                  { $eq: ['$stage', 'Won (Converted)'] },
                  '$actualValue',
                  '$estimatedValue',
                ],
              },
            },
          },
        },
      ]),
      FollowUp.find({
        ...activeLeadFilter,
        assignedTo: officerId,
        status: 'pending',
      })
        .populate('lead', 'leadNumber contactName company phone stage serviceInterest')
        .sort({ dueDate: 1 })
        .limit(10)
        .lean(),
      FollowUp.countDocuments({
        ...activeLeadFilter,
        assignedTo: officerId,
        status: 'pending',
        dueDate: { $lt: startOfToday },
      }),
      FollowUp.countDocuments({
        ...activeLeadFilter,
        assignedTo: officerId,
        status: 'pending',
        dueDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      Activity.find({ ...activeLeadFilter, performedBy: officerId })
        .populate('lead', 'leadNumber contactName stage')
        .sort({ performedAt: -1 })
        .limit(8)
        .lean(),
      Target.findOne({
        periodType: 'monthly',
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        scope: 'officer',
        officer: officerId,
      }).lean(),
    ]);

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
      myStageBreakdown: myStageBreakdown.map((s) => ({
        stage: String(s._id),
        count: s.count,
        value: round2(s.value || 0),
      })),
      myTarget: myMonthlyTarget,
      followUps: {
        overdueCount,
        dueTodayCount,
        items: myFollowUps,
      },
      recentActivities: myRecentActivities,
    };
  }
}
