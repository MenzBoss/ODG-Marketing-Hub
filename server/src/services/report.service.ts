import mongoose from 'mongoose';
import { Lead } from '../models/Lead';
import { Channel } from '../models/Channel';
import { Campaign } from '../models/Campaign';
import { CampaignSpend } from '../models/CampaignSpend';
import { Activity } from '../models/Activity';
import { FollowUp } from '../models/FollowUp';
import { User } from '../models/User';
import { Target } from '../models/Target';
import { Setting, DEFAULT_PIPELINE_STAGES } from '../models/Setting';
import { KpiService } from './kpi.service';
import {
  calculateConversionRate,
  calculateQualificationRate,
  calculateCPL,
  calculateCPA,
  calculateROI,
  calculatePeriodChange,
  resolveDateRange,
  round2,
} from '../utils/kpiFormulas';
import { AppError } from '../utils/AppError';

export type ReportType =
  | 'summary'
  | 'channel-performance'
  | 'campaign-performance'
  | 'pipeline-funnel'
  | 'officer-performance'
  | 'source-trends'
  | 'lost-leads'
  | 'activity-followup'
  | 'master-leads';

export interface ReportColumn {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  format?: 'currency' | 'percent' | 'number' | 'text' | 'date';
}

export interface ReportPayload {
  reportType: ReportType;
  title: string;
  subtitle: string;
  generatedAt: string;
  currencySymbol: string;
  dateRange: {
    preset: string;
    startDate: string;
    endDate: string;
  };
  highlights: Array<{ label: string; value: string | number }>;
  columns: ReportColumn[];
  rows: Record<string, any>[];
}

export class ReportService {
  static async generateReport(
    reportType: ReportType,
    query: {
      preset?: string;
      startDate?: string;
      endDate?: string;
      channel?: string;
      stage?: string;
      officer?: string;
      serviceInterest?: string;
    }
  ): Promise<ReportPayload> {
    const window = resolveDateRange({
      preset: query.preset || 'all',
      startDate: query.startDate,
      endDate: query.endDate,
    });
    const settings = await Setting.findOne({ key: 'global' }).lean();
    const sym = settings?.currencySymbol || '₵';

    const baseMeta = {
      reportType,
      generatedAt: new Date().toISOString(),
      currencySymbol: sym,
      dateRange: {
        preset: window.preset,
        startDate: window.startDate.toISOString(),
        endDate: window.endDate.toISOString(),
      },
    };

    switch (reportType) {
      case 'summary':
        return this.buildSummaryReport(window, sym, baseMeta);
      case 'channel-performance':
        return this.buildChannelReport(window, sym, baseMeta);
      case 'campaign-performance':
        return this.buildCampaignReport(window, sym, baseMeta, query.channel);
      case 'pipeline-funnel':
        return this.buildPipelineReport(window, sym, baseMeta, settings?.pipelineStages);
      case 'officer-performance':
        return this.buildOfficerReport(window, sym, baseMeta, query.officer);
      case 'source-trends':
        return this.buildSourceTrendsReport(window, sym, baseMeta, query.channel);
      case 'lost-leads':
        return this.buildLostLeadsReport(window, sym, baseMeta, query);
      case 'activity-followup':
        return this.buildActivityReport(window, sym, baseMeta, query.officer);
      case 'master-leads':
        return this.buildMasterLeadsReport(window, sym, baseMeta, query);
      default:
        throw new AppError(`Unsupported report type: ${reportType}`, 400);
    }
  }

  /**
   * 1. Marketing Performance Summary Report
   */
  private static async buildSummaryReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any
  ): Promise<ReportPayload> {
    const [cur, prev] = await Promise.all([
      KpiService.aggregatePeriodMetrics(window.startDate, window.endDate),
      KpiService.aggregatePeriodMetrics(window.prevStartDate, window.prevEndDate),
    ]);

    const metricsList = [
      { metric: 'Total New Leads', current: cur.newLeads, previous: prev.newLeads, unit: 'count' },
      { metric: 'Qualified Leads', current: cur.qualifiedLeads, previous: prev.qualifiedLeads, unit: 'count' },
      { metric: 'Qualification Rate (%)', current: cur.qualificationRate, previous: prev.qualificationRate, unit: '%' },
      { metric: 'Conversions (Won Deals)', current: cur.wonLeads, previous: prev.wonLeads, unit: 'count' },
      { metric: 'Conversion Rate (%)', current: cur.conversionRate, previous: prev.conversionRate, unit: '%' },
      { metric: 'Lost Leads', current: cur.lostLeads, previous: prev.lostLeads, unit: 'count' },
      { metric: 'Lost Rate (%)', current: cur.lostRate, previous: prev.lostRate, unit: '%' },
      { metric: `Revenue Won (${sym})`, current: cur.revenueWon, previous: prev.revenueWon, unit: 'currency' },
      { metric: `Active Pipeline Value (${sym})`, current: cur.pipelineValue, previous: prev.pipelineValue, unit: 'currency' },
      { metric: 'Average Sales Cycle (Days)', current: cur.avgSalesCycle, previous: prev.avgSalesCycle, unit: 'days' },
      { metric: `Total Marketing Spend (${sym})`, current: cur.totalSpend, previous: prev.totalSpend, unit: 'currency' },
      { metric: `Cost per Lead - CPL (${sym})`, current: cur.cpl, previous: prev.cpl, unit: 'currency' },
      { metric: `Cost per Acquisition - CPA (${sym})`, current: cur.cpa, previous: prev.cpa, unit: 'currency' },
      { metric: 'Marketing ROI (%)', current: cur.roi, previous: prev.roi, unit: '%' },
    ];

    const rows = metricsList.map((m) => ({
      metric: m.metric,
      currentValue: m.current,
      previousValue: m.previous,
      changePct: `${calculatePeriodChange(m.current, m.previous)}%`,
    }));

    return {
      ...baseMeta,
      title: '1. Marketing Performance Summary Report',
      subtitle: 'Overall marketing KPIs compared against the preceding period of equal duration.',
      highlights: [
        { label: 'New Leads', value: cur.newLeads },
        { label: 'Conversions Won', value: cur.wonLeads },
        { label: 'Conversion Rate', value: `${cur.conversionRate}%` },
        { label: 'Revenue Won', value: `${sym}${cur.revenueWon.toLocaleString()}` },
        { label: 'Marketing ROI', value: `${cur.roi}%` },
      ],
      columns: [
        { key: 'metric', label: 'KPI Metric', align: 'left' },
        { key: 'currentValue', label: 'Current Period', align: 'right' },
        { key: 'previousValue', label: 'Previous Period', align: 'right' },
        { key: 'changePct', label: 'Period-over-Period Change', align: 'right' },
      ],
      rows,
    };
  }

  /**
   * 2. Channel Performance Report
   */
  private static async buildChannelReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any
  ): Promise<ReportPayload> {
    const rows = await KpiService.getChannelPerformanceTable(
      window.startDate,
      window.endDate
    );

    const totalLeads = rows.reduce((s, r) => s + r.leads, 0);
    const totalWon = rows.reduce((s, r) => s + r.won, 0);
    const totalRev = rows.reduce((s, r) => s + r.revenue, 0);
    const totalSpend = rows.reduce((s, r) => s + r.spend, 0);

    return {
      ...baseMeta,
      title: '2. Channel Performance & ROI Report',
      subtitle: 'Lead generation, conversion rate, revenue, CPL, CPA, and ROI per marketing channel.',
      highlights: [
        { label: 'Channels Analyzed', value: rows.length },
        { label: 'Total Leads', value: totalLeads },
        { label: 'Total Conversions', value: totalWon },
        { label: 'Total Revenue Won', value: `${sym}${totalRev.toLocaleString()}` },
        { label: 'Total Spend', value: `${sym}${totalSpend.toLocaleString()}` },
      ],
      columns: [
        { key: 'rank', label: 'Rank', align: 'center' },
        { key: 'name', label: 'Channel', align: 'left' },
        { key: 'category', label: 'Category', align: 'left' },
        { key: 'leads', label: 'Leads', align: 'right' },
        { key: 'qualified', label: 'Qualified', align: 'right' },
        { key: 'won', label: 'Won', align: 'right' },
        { key: 'conversionRate', label: 'Conv. Rate (%)', align: 'right' },
        { key: 'revenue', label: `Revenue (${sym})`, align: 'right' },
        { key: 'spend', label: `Spend (${sym})`, align: 'right' },
        { key: 'cpl', label: `CPL (${sym})`, align: 'right' },
        { key: 'cpa', label: `CPA (${sym})`, align: 'right' },
        { key: 'roi', label: 'ROI (%)', align: 'right' },
      ],
      rows,
    };
  }

  /**
   * 3. Campaign Report (Spend vs Results)
   */
  private static async buildCampaignReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    channelFilter?: string
  ): Promise<ReportPayload> {
    const filter: Record<string, any> = {};
    if (channelFilter) filter.channel = channelFilter;

    const campaigns = await Campaign.find(filter)
      .populate('channel', 'name category')
      .populate('owner', 'name')
      .sort({ startDate: -1 })
      .lean();

    const [spendAgg, leadAgg] = await Promise.all([
      CampaignSpend.aggregate([
        {
          $match: {
            date: { $gte: window.startDate, $lte: window.endDate },
          },
        },
        {
          $group: {
            _id: '$campaign',
            spend: { $sum: '$amount' },
          },
        },
      ]),
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            campaign: { $ne: null },
            createdAt: { $gte: window.startDate, $lte: window.endDate },
          },
        },
        {
          $group: {
            _id: '$campaign',
            leads: { $sum: 1 },
            qualified: {
              $sum: { $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0] },
            },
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
    ]);

    const spendMap = new Map(spendAgg.map((s) => [String(s._id), round2(s.spend || 0)]));
    const leadMap = new Map(leadAgg.map((l) => [String(l._id), l]));

    const rows = campaigns.map((c: any) => {
      const id = String(c._id);
      const spend = spendMap.get(id) || 0;
      const l = leadMap.get(id) || { leads: 0, qualified: 0, won: 0, revenue: 0 };
      const revenue = round2(l.revenue || 0);
      return {
        name: c.name,
        channel: c.channel?.name || '—',
        status: c.status,
        budget: c.budget,
        spend,
        budgetUsedPct: c.budget > 0 ? round2((spend / c.budget) * 100) : 0,
        leads: l.leads,
        qualified: l.qualified,
        won: l.won,
        conversionRate: calculateConversionRate(l.won, l.leads),
        revenue,
        cpl: calculateCPL(spend, l.leads),
        cpa: calculateCPA(spend, l.won),
        roi: calculateROI(revenue, spend),
      };
    });

    const totalSpend = rows.reduce((s, r) => s + r.spend, 0);
    const totalRev = rows.reduce((s, r) => s + r.revenue, 0);

    return {
      ...baseMeta,
      title: '3. Campaign Spend vs. Results Report',
      subtitle: 'Budget utilization, lead generation, CPL, CPA, and ROI across marketing campaigns.',
      highlights: [
        { label: 'Total Campaigns', value: rows.length },
        { label: 'Period Spend', value: `${sym}${totalSpend.toLocaleString()}` },
        { label: 'Attributed Revenue', value: `${sym}${totalRev.toLocaleString()}` },
        { label: 'Campaign ROI', value: `${calculateROI(totalRev, totalSpend)}%` },
      ],
      columns: [
        { key: 'name', label: 'Campaign Name', align: 'left' },
        { key: 'channel', label: 'Channel', align: 'left' },
        { key: 'status', label: 'Status', align: 'center' },
        { key: 'budget', label: `Budget (${sym})`, align: 'right' },
        { key: 'spend', label: `Spend (${sym})`, align: 'right' },
        { key: 'leads', label: 'Leads', align: 'right' },
        { key: 'won', label: 'Won', align: 'right' },
        { key: 'conversionRate', label: 'Conv. Rate (%)', align: 'right' },
        { key: 'revenue', label: `Revenue (${sym})`, align: 'right' },
        { key: 'cpl', label: `CPL (${sym})`, align: 'right' },
        { key: 'roi', label: 'ROI (%)', align: 'right' },
      ],
      rows,
    };
  }

  /**
   * 4. Lead Pipeline Report (Leads per stage, aging, conversion funnel)
   */
  private static async buildPipelineReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    configuredStages = DEFAULT_PIPELINE_STAGES
  ): Promise<ReportPayload> {
    const now = new Date();
    const stageAgg = await Lead.aggregate([
      {
        $match: {
          isDeleted: false,
          createdAt: { $gte: window.startDate, $lte: window.endDate },
        },
      },
      {
        $group: {
          _id: '$stage',
          count: { $sum: 1 },
          totalValue: {
            $sum: {
              $cond: [
                { $eq: ['$stage', 'Won (Converted)'] },
                '$actualValue',
                '$estimatedValue',
              ],
            },
          },
          avgAgeDays: {
            $avg: {
              $divide: [
                { $subtract: [now, '$createdAt'] },
                1000 * 60 * 60 * 24,
              ],
            },
          },
        },
      },
    ]);

    const map = new Map(stageAgg.map((s) => [String(s._id), s]));
    const totalCount = stageAgg.reduce((acc, s) => acc + s.count, 0);

    const rows = [...configuredStages]
      .sort((a, b) => a.order - b.order)
      .map((st) => {
        const entry = map.get(st.name) || { count: 0, totalValue: 0, avgAgeDays: 0 };
        return {
          order: st.order,
          stage: st.name,
          leadsCount: entry.count,
          sharePct: totalCount > 0 ? round2((entry.count / totalCount) * 100) : 0,
          stageValue: round2(entry.totalValue || 0),
          avgAgeDays: round2(entry.avgAgeDays || 0),
        };
      });

    return {
      ...baseMeta,
      title: '4. Sales Pipeline & Stage Aging Report',
      subtitle: 'Lead volume, deal value, stage share %, and average lead age per pipeline stage.',
      highlights: [
        { label: 'Total Leads in Period', value: totalCount },
        {
          label: 'Total Pipeline Value',
          value: `${sym}${rows.reduce((s, r) => s + r.stageValue, 0).toLocaleString()}`,
        },
      ],
      columns: [
        { key: 'order', label: 'Step', align: 'center' },
        { key: 'stage', label: 'Pipeline Stage', align: 'left' },
        { key: 'leadsCount', label: 'Lead Count', align: 'right' },
        { key: 'sharePct', label: 'Share of Total (%)', align: 'right' },
        { key: 'stageValue', label: `Total Value (${sym})`, align: 'right' },
        { key: 'avgAgeDays', label: 'Avg. Lead Age (Days)', align: 'right' },
      ],
      rows,
    };
  }

  /**
   * 5. Officer Performance Report
   */
  private static async buildOfficerReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    officerFilter?: string
  ): Promise<ReportPayload> {
    const userFilter: Record<string, any> = {
      role: { $in: ['admin', 'manager', 'officer'] },
    };
    if (officerFilter && mongoose.Types.ObjectId.isValid(officerFilter)) {
      userFilter._id = new mongoose.Types.ObjectId(officerFilter);
    }

    const [officers, deletedLeadIds] = await Promise.all([
      User.find(userFilter).lean(),
      Lead.find({ isDeleted: true }).distinct('_id'),
    ]);

    const now = new Date();
    const [leadAgg, actAgg, targetList] = await Promise.all([
      Lead.aggregate([
        {
          $match: {
            isDeleted: false,
            assignedTo:
              officerFilter && mongoose.Types.ObjectId.isValid(officerFilter)
                ? new mongoose.Types.ObjectId(officerFilter)
                : { $ne: null },
            createdAt: { $gte: window.startDate, $lte: window.endDate },
          },
        },
        {
          $group: {
            _id: '$assignedTo',
            leadsHandled: { $sum: 1 },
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
          },
        },
      ]),
      Activity.aggregate([
        {
          $match: {
            performedAt: { $gte: window.startDate, $lte: window.endDate },
            ...(deletedLeadIds.length > 0 ? { lead: { $nin: deletedLeadIds } } : {}),
            ...(officerFilter && mongoose.Types.ObjectId.isValid(officerFilter)
              ? { performedBy: new mongoose.Types.ObjectId(officerFilter) }
              : {}),
          },
        },
        {
          $group: {
            _id: '$performedBy',
            activitiesLogged: { $sum: 1 },
          },
        },
      ]),
      Target.find({
        periodType: 'monthly',
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        scope: 'officer',
      }).lean(),
    ]);

    const leadMap = new Map(leadAgg.map((l) => [String(l._id), l]));
    const actMap = new Map(actAgg.map((a) => [String(a._id), a.activitiesLogged as number]));
    const targetMap = new Map(targetList.map((t) => [String(t.officer), t]));

    const rows = officers.map((off) => {
      const id = String(off._id);
      const l = leadMap.get(id) || {
        leadsHandled: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        lostLeads: 0,
        revenueWon: 0,
      };
      const activitiesLogged = actMap.get(id) || 0;
      const t = targetMap.get(id);
      const revenueWon = round2(l.revenueWon || 0);
      const targetRev = t?.revenueTarget || 0;
      const targetAttainmentPct =
        targetRev > 0 ? round2((revenueWon / targetRev) * 100) : 0;

      return {
        officerName: off.name,
        role: off.role,
        leadsHandled: l.leadsHandled,
        qualifiedLeads: l.qualifiedLeads,
        activitiesLogged,
        wonLeads: l.wonLeads,
        lostLeads: l.lostLeads,
        conversionRate: calculateConversionRate(l.wonLeads, l.leadsHandled),
        revenueWon,
        revenueTarget: targetRev,
        targetAttainmentPct,
      };
    });

    return {
      ...baseMeta,
      title: '5. Marketing Officer Performance Report',
      subtitle: 'Leads handled, activities logged, conversions, revenue won, and target attainment per officer.',
      highlights: [
        { label: 'Team Members', value: rows.length },
        {
          label: 'Total Team Conversions',
          value: rows.reduce((s, r) => s + r.wonLeads, 0),
        },
        {
          label: 'Total Team Revenue',
          value: `${sym}${round2(rows.reduce((s, r) => s + r.revenueWon, 0)).toLocaleString()}`,
        },
      ],
      columns: [
        { key: 'officerName', label: 'Officer Name', align: 'left' },
        { key: 'leadsHandled', label: 'Leads Handled', align: 'right' },
        { key: 'qualifiedLeads', label: 'Qualified', align: 'right' },
        { key: 'activitiesLogged', label: 'Activities Logged', align: 'right' },
        { key: 'wonLeads', label: 'Conversions (Won)', align: 'right' },
        { key: 'conversionRate', label: 'Conv. Rate (%)', align: 'right' },
        { key: 'revenueWon', label: `Revenue Won (${sym})`, align: 'right' },
        { key: 'revenueTarget', label: `Monthly Target (${sym})`, align: 'right' },
        { key: 'targetAttainmentPct', label: 'Target Attainment (%)', align: 'right' },
      ],
      rows,
    };
  }

  /**
   * 6. Lead Source Trend Report (Month-over-Month Channel Growth/Decline)
   */
  private static async buildSourceTrendsReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    channelFilter?: string
  ): Promise<ReportPayload> {
    const matchFilter: Record<string, any> = {
      isDeleted: false,
      createdAt: { $gte: window.startDate, $lte: window.endDate },
    };
    if (channelFilter && mongoose.Types.ObjectId.isValid(channelFilter)) {
      matchFilter.channel = new mongoose.Types.ObjectId(channelFilter);
    }

    const agg = await Lead.aggregate([
      {
        $match: matchFilter,
      },
      {
        $group: {
          _id: {
            month: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            channel: '$channel',
          },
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
      {
        $lookup: {
          from: 'channels',
          localField: '_id.channel',
          foreignField: '_id',
          as: 'channelDoc',
        },
      },
      { $unwind: '$channelDoc' },
      { $sort: { '_id.month': 1, leads: -1 } },
    ]);

    const rows = agg.map((item) => ({
      month: item._id.month,
      channel: item.channelDoc.name,
      category: item.channelDoc.category,
      leads: item.leads,
      won: item.won,
      conversionRate: calculateConversionRate(item.won, item.leads),
      revenue: round2(item.revenue || 0),
    }));

    return {
      ...baseMeta,
      title: '6. Lead Source Month-over-Month Trend Report',
      subtitle: 'Monthly channel trajectory showing how each marketing avenue is growing over time.',
      highlights: [
        { label: 'Monthly Channel Records', value: rows.length },
        {
          label: 'Total Leads Tracked',
          value: rows.reduce((s, r) => s + r.leads, 0),
        },
      ],
      columns: [
        { key: 'month', label: 'Month (YYYY-MM)', align: 'left' },
        { key: 'channel', label: 'Marketing Channel', align: 'left' },
        { key: 'category', label: 'Category', align: 'left' },
        { key: 'leads', label: 'Leads Acquired', align: 'right' },
        { key: 'won', label: 'Won Conversions', align: 'right' },
        { key: 'conversionRate', label: 'Conv. Rate (%)', align: 'right' },
        { key: 'revenue', label: `Revenue Won (${sym})`, align: 'right' },
      ],
      rows,
    };
  }

  /**
   * 7. Lost Leads Analysis Report
   */
  private static async buildLostLeadsReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    query: Record<string, any>
  ): Promise<ReportPayload> {
    const filter: Record<string, any> = {
      isDeleted: false,
      stage: 'Lost',
      createdAt: { $gte: window.startDate, $lte: window.endDate },
    };
    if (query.channel) filter.channel = query.channel;
    if (query.officer) filter.assignedTo = query.officer;
    if (query.serviceInterest) filter.serviceInterest = query.serviceInterest;

    const lostLeads = await Lead.find(filter)
      .populate('channel', 'name category')
      .populate('assignedTo', 'name')
      .sort({ lostAt: -1, updatedAt: -1 })
      .lean();

    const rows = lostLeads.map((l: any) => ({
      leadNumber: l.leadNumber,
      contactName: l.contactName,
      company: l.company || '—',
      serviceInterest: l.serviceInterest,
      channel: l.channel?.name || '—',
      officer: l.assignedTo?.name || 'Unassigned',
      estimatedValue: l.estimatedValue || 0,
      lossReason: l.lossReason || 'Other',
      lossNote: l.lossNote || l.notes || '—',
      lostDate: l.lostAt
        ? new Date(l.lostAt).toISOString().slice(0, 10)
        : new Date(l.updatedAt).toISOString().slice(0, 10),
    }));

    const totalLostValue = rows.reduce((s, r) => s + r.estimatedValue, 0);

    return {
      ...baseMeta,
      title: '7. Lost Leads & Deal Attrition Analysis',
      subtitle: 'Analysis of lost opportunities by loss reason, marketing channel, and assigned officer.',
      highlights: [
        { label: 'Total Lost Leads', value: rows.length },
        { label: 'Lost Pipeline Value', value: `${sym}${totalLostValue.toLocaleString()}` },
      ],
      columns: [
        { key: 'leadNumber', label: 'Lead Code', align: 'left' },
        { key: 'contactName', label: 'Contact Name', align: 'left' },
        { key: 'company', label: 'Company', align: 'left' },
        { key: 'serviceInterest', label: 'Service', align: 'left' },
        { key: 'channel', label: 'Channel', align: 'left' },
        { key: 'officer', label: 'Officer', align: 'left' },
        { key: 'estimatedValue', label: `Est. Value (${sym})`, align: 'right' },
        { key: 'lossReason', label: 'Loss Reason', align: 'left' },
        { key: 'lossNote', label: 'Loss Details', align: 'left' },
        { key: 'lostDate', label: 'Date Lost', align: 'left' },
      ],
      rows,
    };
  }

  /**
   * 8. Follow-up & Activity Report
   */
  private static async buildActivityReport(
    window: ReturnType<typeof resolveDateRange>,
    _sym: string,
    baseMeta: any,
    officerFilter?: string
  ): Promise<ReportPayload> {
    const deletedLeadIds = await Lead.find({ isDeleted: true }).distinct('_id');
    const activeLeadFilter = deletedLeadIds.length > 0 ? { lead: { $nin: deletedLeadIds } } : {};

    const actFilter: Record<string, any> = {
      ...activeLeadFilter,
      performedAt: { $gte: window.startDate, $lte: window.endDate },
    };
    const followUpMatch: Record<string, any> = {
      ...activeLeadFilter,
      dueDate: { $gte: window.startDate, $lte: window.endDate },
    };

    if (officerFilter && mongoose.Types.ObjectId.isValid(officerFilter)) {
      actFilter.performedBy = officerFilter;
      followUpMatch.assignedTo = new mongoose.Types.ObjectId(officerFilter);
    }

    const [activities, followUpStats] = await Promise.all([
      Activity.find(actFilter)
        .populate('lead', 'leadNumber contactName company stage serviceInterest')
        .populate('performedBy', 'name role')
        .sort({ performedAt: -1 })
        .limit(300)
        .lean(),
      FollowUp.aggregate([
        { $match: followUpMatch },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const statusMap = new Map(followUpStats.map((s) => [String(s._id), s.count as number]));

    const rows = activities.map((a: any) => ({
      date: new Date(a.performedAt).toISOString().slice(0, 16).replace('T', ' '),
      type: String(a.type).toUpperCase(),
      leadNumber: a.lead?.leadNumber || '—',
      contactName: a.lead?.contactName || '—',
      stage: a.lead?.stage || '—',
      subject: a.subject,
      outcome: a.outcome || '—',
      performedBy: a.performedBy?.name || 'Team',
    }));

    return {
      ...baseMeta,
      title: '8. Follow-up & Sales Activity Report',
      subtitle: 'Chronological audit of calls, WhatsApp messages, demos, meetings, and quotations.',
      highlights: [
        { label: 'Activities Logged', value: rows.length },
        { label: 'Pending Follow-ups', value: statusMap.get('pending') || 0 },
        { label: 'Completed Follow-ups', value: statusMap.get('completed') || 0 },
      ],
      columns: [
        { key: 'date', label: 'Date & Time', align: 'left' },
        { key: 'type', label: 'Type', align: 'left' },
        { key: 'leadNumber', label: 'Lead Code', align: 'left' },
        { key: 'contactName', label: 'Lead Contact', align: 'left' },
        { key: 'stage', label: 'Stage', align: 'left' },
        { key: 'subject', label: 'Activity Summary', align: 'left' },
        { key: 'outcome', label: 'Outcome', align: 'left' },
        { key: 'performedBy', label: 'Officer', align: 'left' },
      ],
      rows,
    };
  }

  /**
   * 9. Customer / Lead Master List Export
   */
  private static async buildMasterLeadsReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    query: Record<string, any>
  ): Promise<ReportPayload> {
    const filter: Record<string, any> = {
      isDeleted: false,
      createdAt: { $gte: window.startDate, $lte: window.endDate },
    };
    if (query.channel) filter.channel = query.channel;
    if (query.stage) filter.stage = query.stage;
    if (query.officer) filter.assignedTo = query.officer;
    if (query.serviceInterest) filter.serviceInterest = query.serviceInterest;

    const leads = await Lead.find(filter)
      .populate('channel', 'name category')
      .populate('campaign', 'name')
      .populate('assignedTo', 'name')
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();

    const rows = leads.map((l: any) => ({
      leadNumber: l.leadNumber,
      contactName: l.contactName,
      company: l.company || '—',
      phone: l.phone,
      email: l.email || '—',
      location: l.location || '—',
      serviceInterest: l.serviceInterest,
      channel: l.channel?.name || '—',
      campaign: l.campaign?.name || 'Organic',
      stage: l.stage,
      priority: l.priority,
      estimatedValue: l.estimatedValue || 0,
      actualValue: l.actualValue || 0,
      officer: l.assignedTo?.name || 'Unassigned',
      createdAt: new Date(l.createdAt).toISOString().slice(0, 10),
    }));

    return {
      ...baseMeta,
      title: '9. Customer & Lead Master List',
      subtitle: 'Complete master directory of leads, enquiries, pipeline status, and deal values.',
      highlights: [
        { label: 'Total Records', value: rows.length },
        {
          label: 'Won Customers',
          value: rows.filter((r) => r.stage === 'Won (Converted)').length,
        },
        {
          label: 'Total Won Revenue',
          value: `${sym}${round2(
            rows
              .filter((r) => r.stage === 'Won (Converted)')
              .reduce((s, r) => s + r.actualValue, 0)
          ).toLocaleString()}`,
        },
      ],
      columns: [
        { key: 'leadNumber', label: 'Code', align: 'left' },
        { key: 'contactName', label: 'Contact Name', align: 'left' },
        { key: 'company', label: 'Company', align: 'left' },
        { key: 'phone', label: 'Phone', align: 'left' },
        { key: 'email', label: 'Email', align: 'left' },
        { key: 'serviceInterest', label: 'Service', align: 'left' },
        { key: 'channel', label: 'Channel', align: 'left' },
        { key: 'stage', label: 'Stage', align: 'left' },
        { key: 'priority', label: 'Priority', align: 'center' },
        { key: 'estimatedValue', label: `Est. Value (${sym})`, align: 'right' },
        { key: 'actualValue', label: `Won Value (${sym})`, align: 'right' },
        { key: 'officer', label: 'Officer', align: 'left' },
        { key: 'createdAt', label: 'Created Date', align: 'left' },
      ],
      rows,
    };
  }

  /**
   * Report Filter Presets CRUD
   */
  static async listPresets() {
    const setting = await Setting.findOne({ key: 'global' }).lean();
    return setting?.reportPresets || [];
  }

  static async savePreset(
    input: { name: string; reportType: string; filters: Record<string, unknown> },
    actorName: string
  ) {
    const preset = {
      id: new mongoose.Types.ObjectId().toString(),
      name: input.name,
      reportType: input.reportType,
      filters: input.filters || {},
      createdBy: actorName,
      createdAt: new Date(),
    };

    const setting = await Setting.findOneAndUpdate(
      { key: 'global' },
      { $push: { reportPresets: preset } },
      { new: true, upsert: true }
    ).lean();

    return setting?.reportPresets || [];
  }

  static async deletePreset(presetId: string) {
    const setting = await Setting.findOneAndUpdate(
      { key: 'global' },
      { $pull: { reportPresets: { id: presetId } } },
      { new: true }
    ).lean();

    return setting?.reportPresets || [];
  }
}
