import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import {
  DEFAULT_LOSS_REASONS,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_SERVICE_TYPES,
  IPipelineStage,
  IReportPreset,
} from '../constants/defaults';
import { isValidId } from '../utils/prisma';
import { KpiService } from './kpi.service';
import {
  calculateConversionRate,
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
    const settings = await prisma.setting.findUnique({ where: { key: 'global' } });
    const sym = settings?.currencySymbol || '₵';
    const configuredStages = Array.isArray(settings?.pipelineStages)
      ? (settings!.pipelineStages as unknown as IPipelineStage[])
      : DEFAULT_PIPELINE_STAGES;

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
        return this.buildPipelineReport(window, sym, baseMeta, configuredStages);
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
      { metric: 'Total New Leads', current: cur.newLeads, previous: prev.newLeads },
      { metric: 'Qualified Leads', current: cur.qualifiedLeads, previous: prev.qualifiedLeads },
      { metric: 'Qualification Rate (%)', current: cur.qualificationRate, previous: prev.qualificationRate },
      { metric: 'Conversions (Won Deals)', current: cur.wonLeads, previous: prev.wonLeads },
      { metric: 'Conversion Rate (%)', current: cur.conversionRate, previous: prev.conversionRate },
      { metric: 'Lost Leads', current: cur.lostLeads, previous: prev.lostLeads },
      { metric: 'Lost Rate (%)', current: cur.lostRate, previous: prev.lostRate },
      { metric: `Revenue Won (${sym})`, current: cur.revenueWon, previous: prev.revenueWon },
      { metric: `Active Pipeline Value (${sym})`, current: cur.pipelineValue, previous: prev.pipelineValue },
      { metric: 'Average Sales Cycle (Days)', current: cur.avgSalesCycle, previous: prev.avgSalesCycle },
      { metric: `Total Marketing Spend (${sym})`, current: cur.totalSpend, previous: prev.totalSpend },
      { metric: `Cost per Lead - CPL (${sym})`, current: cur.cpl, previous: prev.cpl },
      { metric: `Cost per Acquisition - CPA (${sym})`, current: cur.cpa, previous: prev.cpa },
      { metric: 'Marketing ROI (%)', current: cur.roi, previous: prev.roi },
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

  private static async buildChannelReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any
  ): Promise<ReportPayload> {
    const rows = await KpiService.getChannelPerformanceTable(window.startDate, window.endDate);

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

  private static async buildCampaignReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    channelFilter?: string
  ): Promise<ReportPayload> {
    const where: Prisma.CampaignWhereInput = {};
    if (channelFilter && isValidId(channelFilter)) where.channelId = channelFilter;

    const [campaigns, spendGroups, leads] = await Promise.all([
      prisma.campaign.findMany({
        where,
        include: {
          channel: { select: { name: true, category: true } },
          owner: { select: { name: true } },
        },
        orderBy: { startDate: 'desc' },
      }),
      prisma.campaignSpend.groupBy({
        by: ['campaignId'],
        where: { date: { gte: window.startDate, lte: window.endDate } },
        _sum: { amount: true },
      }),
      prisma.lead.findMany({
        where: {
          isDeleted: false,
          campaignId: { not: null },
          createdAt: { gte: window.startDate, lte: window.endDate },
        },
        select: { campaignId: true, qualifiedAt: true, stage: true, actualValue: true },
      }),
    ]);

    const spendMap = new Map(
      spendGroups.map((s) => [s.campaignId, round2(Number(s._sum.amount || 0))])
    );
    const leadMap = new Map<
      string,
      { leads: number; qualified: number; won: number; revenue: number }
    >();
    for (const l of leads) {
      if (!l.campaignId) continue;
      const entry = leadMap.get(l.campaignId) || { leads: 0, qualified: 0, won: 0, revenue: 0 };
      entry.leads += 1;
      if (l.qualifiedAt) entry.qualified += 1;
      if (l.stage === 'Won (Converted)') {
        entry.won += 1;
        entry.revenue += Number(l.actualValue || 0);
      }
      leadMap.set(l.campaignId, entry);
    }

    const rows = campaigns.map((c) => {
      const spend = spendMap.get(c.id) || 0;
      const l = leadMap.get(c.id) || { leads: 0, qualified: 0, won: 0, revenue: 0 };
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

  private static async buildPipelineReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    configuredStages: IPipelineStage[] = DEFAULT_PIPELINE_STAGES
  ): Promise<ReportPayload> {
    const nowMs = Date.now();
    const leads = await prisma.lead.findMany({
      where: { isDeleted: false, createdAt: { gte: window.startDate, lte: window.endDate } },
      select: { stage: true, actualValue: true, estimatedValue: true, createdAt: true },
    });

    const map = new Map<string, { count: number; totalValue: number; ageSum: number }>();
    for (const l of leads) {
      const entry = map.get(l.stage) || { count: 0, totalValue: 0, ageSum: 0 };
      entry.count += 1;
      entry.totalValue +=
        l.stage === 'Won (Converted)'
          ? Number(l.actualValue || 0)
          : Number(l.estimatedValue || 0);
      entry.ageSum += (nowMs - new Date(l.createdAt).getTime()) / 86400000;
      map.set(l.stage, entry);
    }

    const totalCount = leads.length;

    const rows = [...configuredStages]
      .sort((a, b) => a.order - b.order)
      .map((st) => {
        const entry = map.get(st.name) || { count: 0, totalValue: 0, ageSum: 0 };
        return {
          order: st.order,
          stage: st.name,
          leadsCount: entry.count,
          sharePct: totalCount > 0 ? round2((entry.count / totalCount) * 100) : 0,
          stageValue: round2(entry.totalValue),
          avgAgeDays: entry.count > 0 ? round2(entry.ageSum / entry.count) : 0,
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

  private static async buildOfficerReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    officerFilter?: string
  ): Promise<ReportPayload> {
    const validOfficerId = officerFilter && isValidId(officerFilter) ? officerFilter : undefined;
    const now = new Date();

    const [officers, leads, actGroups, targetList] = await Promise.all([
      prisma.user.findMany({
        where: {
          role: { in: ['admin', 'manager', 'officer'] },
          ...(validOfficerId ? { id: validOfficerId } : {}),
        },
        select: { id: true, name: true, role: true },
      }),
      prisma.lead.findMany({
        where: {
          isDeleted: false,
          assignedToId: validOfficerId ? validOfficerId : { not: null },
          createdAt: { gte: window.startDate, lte: window.endDate },
        },
        select: { assignedToId: true, qualifiedAt: true, stage: true, actualValue: true },
      }),
      prisma.activity.groupBy({
        by: ['performedById'],
        where: {
          lead: { isDeleted: false },
          performedAt: { gte: window.startDate, lte: window.endDate },
          ...(validOfficerId ? { performedById: validOfficerId } : { performedById: { not: null } }),
        },
        _count: { _all: true },
      }),
      prisma.target.findMany({
        where: {
          periodType: 'monthly',
          year: now.getFullYear(),
          month: now.getMonth() + 1,
          scope: 'officer',
        },
      }),
    ]);

    const leadMap = new Map<
      string,
      { leadsHandled: number; qualifiedLeads: number; wonLeads: number; lostLeads: number; revenueWon: number }
    >();
    for (const l of leads) {
      if (!l.assignedToId) continue;
      const entry = leadMap.get(l.assignedToId) || {
        leadsHandled: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        lostLeads: 0,
        revenueWon: 0,
      };
      entry.leadsHandled += 1;
      if (l.qualifiedAt) entry.qualifiedLeads += 1;
      if (l.stage === 'Won (Converted)') {
        entry.wonLeads += 1;
        entry.revenueWon += Number(l.actualValue || 0);
      } else if (l.stage === 'Lost') {
        entry.lostLeads += 1;
      }
      leadMap.set(l.assignedToId, entry);
    }

    const actMap = new Map(
      actGroups.filter((a) => a.performedById).map((a) => [a.performedById!, a._count._all])
    );
    const targetMap = new Map(
      targetList.filter((t) => t.officerId).map((t) => [t.officerId!, t])
    );

    const rows = officers.map((off) => {
      const l = leadMap.get(off.id) || {
        leadsHandled: 0,
        qualifiedLeads: 0,
        wonLeads: 0,
        lostLeads: 0,
        revenueWon: 0,
      };
      const activitiesLogged = actMap.get(off.id) || 0;
      const t = targetMap.get(off.id);
      const revenueWon = round2(l.revenueWon || 0);
      const targetRev = t?.revenueTarget || 0;
      const targetAttainmentPct = targetRev > 0 ? round2((revenueWon / targetRev) * 100) : 0;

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
        { label: 'Total Team Conversions', value: rows.reduce((s, r) => s + r.wonLeads, 0) },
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

  private static async buildSourceTrendsReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    channelFilter?: string
  ): Promise<ReportPayload> {
    const where: Prisma.LeadWhereInput = {
      isDeleted: false,
      createdAt: { gte: window.startDate, lte: window.endDate },
      ...(channelFilter && isValidId(channelFilter) ? { channelId: channelFilter } : {}),
    };

    const leads = await prisma.lead.findMany({
      where,
      select: {
        createdAt: true,
        stage: true,
        actualValue: true,
        channelId: true,
        channel: { select: { name: true, category: true } },
      },
    });

    const grouped = new Map<
      string,
      { month: string; channel: string; category: string; leads: number; won: number; revenue: number }
    >();

    for (const l of leads) {
      if (!l.channel) continue;
      const month = new Date(l.createdAt).toISOString().slice(0, 7);
      const key = `${month}::${l.channelId}`;
      const entry = grouped.get(key) || {
        month,
        channel: l.channel.name,
        category: l.channel.category,
        leads: 0,
        won: 0,
        revenue: 0,
      };
      entry.leads += 1;
      if (l.stage === 'Won (Converted)') {
        entry.won += 1;
        entry.revenue += Number(l.actualValue || 0);
      }
      grouped.set(key, entry);
    }

    const rows = Array.from(grouped.values())
      .sort((a, b) => a.month.localeCompare(b.month) || b.leads - a.leads)
      .map((item) => ({
        month: item.month,
        channel: item.channel,
        category: item.category,
        leads: item.leads,
        won: item.won,
        conversionRate: calculateConversionRate(item.won, item.leads),
        revenue: round2(item.revenue),
      }));

    return {
      ...baseMeta,
      title: '6. Lead Source Month-over-Month Trend Report',
      subtitle: 'Monthly channel trajectory showing how each marketing avenue is growing over time.',
      highlights: [
        { label: 'Monthly Channel Records', value: rows.length },
        { label: 'Total Leads Tracked', value: rows.reduce((s, r) => s + r.leads, 0) },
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

  private static async buildLostLeadsReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    query: Record<string, any>
  ): Promise<ReportPayload> {
    const where: Prisma.LeadWhereInput = {
      isDeleted: false,
      stage: 'Lost',
      createdAt: { gte: window.startDate, lte: window.endDate },
    };
    if (query.channel && isValidId(query.channel)) where.channelId = query.channel;
    if (query.officer && isValidId(query.officer)) where.assignedToId = query.officer;
    if (query.serviceInterest) where.serviceInterest = query.serviceInterest;

    const lostLeads = await prisma.lead.findMany({
      where,
      include: {
        channel: { select: { name: true, category: true } },
        assignedTo: { select: { name: true } },
      },
      orderBy: [{ lostAt: 'desc' }, { updatedAt: 'desc' }],
    });

    const rows = lostLeads.map((l) => ({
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

  private static async buildActivityReport(
    window: ReturnType<typeof resolveDateRange>,
    _sym: string,
    baseMeta: any,
    officerFilter?: string
  ): Promise<ReportPayload> {
    const validOfficerId = officerFilter && isValidId(officerFilter) ? officerFilter : undefined;

    const [activities, followUpStats] = await Promise.all([
      prisma.activity.findMany({
        where: {
          lead: { isDeleted: false },
          performedAt: { gte: window.startDate, lte: window.endDate },
          ...(validOfficerId ? { performedById: validOfficerId } : {}),
        },
        include: {
          lead: { select: { leadNumber: true, contactName: true, company: true, stage: true, serviceInterest: true } },
          performedBy: { select: { name: true, role: true } },
        },
        orderBy: { performedAt: 'desc' },
        take: 300,
      }),
      prisma.followUp.groupBy({
        by: ['status'],
        where: {
          lead: { isDeleted: false },
          dueDate: { gte: window.startDate, lte: window.endDate },
          ...(validOfficerId ? { assignedToId: validOfficerId } : {}),
        },
        _count: { _all: true },
      }),
    ]);

    const statusMap = new Map(followUpStats.map((s) => [s.status, s._count._all]));

    const rows = activities.map((a) => ({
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
      subtitle: 'Chronological audit of calls, SMS, WhatsApp messages, demos, meetings, and quotations.',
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

  private static async buildMasterLeadsReport(
    window: ReturnType<typeof resolveDateRange>,
    sym: string,
    baseMeta: any,
    query: Record<string, any>
  ): Promise<ReportPayload> {
    const where: Prisma.LeadWhereInput = {
      isDeleted: false,
      createdAt: { gte: window.startDate, lte: window.endDate },
    };
    if (query.channel && isValidId(query.channel)) where.channelId = query.channel;
    if (query.stage) where.stage = query.stage;
    if (query.officer && isValidId(query.officer)) where.assignedToId = query.officer;
    if (query.serviceInterest) where.serviceInterest = query.serviceInterest;

    const leads = await prisma.lead.findMany({
      where,
      include: {
        channel: { select: { name: true, category: true } },
        campaign: { select: { name: true } },
        assignedTo: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    const rows = leads.map((l) => ({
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

  static async listPresets(): Promise<IReportPreset[]> {
    const setting = await prisma.setting.findUnique({ where: { key: 'global' } });
    return Array.isArray(setting?.reportPresets)
      ? (setting!.reportPresets as unknown as IReportPreset[])
      : [];
  }

  static async savePreset(
    input: { name: string; reportType: string; filters: Record<string, unknown> },
    actorName: string
  ): Promise<IReportPreset[]> {
    const preset: IReportPreset = {
      id: crypto.randomUUID(),
      name: input.name,
      reportType: input.reportType,
      filters: input.filters || {},
      createdBy: actorName,
      createdAt: new Date().toISOString(),
    };

    const existing = await prisma.setting.findUnique({ where: { key: 'global' } });
    const currentPresets: IReportPreset[] = Array.isArray(existing?.reportPresets)
      ? (existing!.reportPresets as unknown as IReportPreset[])
      : [];
    const nextPresets = [...currentPresets, preset];

    if (existing) {
      await prisma.setting.update({
        where: { key: 'global' },
        data: { reportPresets: nextPresets as unknown as Prisma.InputJsonValue },
      });
    } else {
      await prisma.setting.create({
        data: {
          key: 'global',
          pipelineStages: DEFAULT_PIPELINE_STAGES as unknown as Prisma.InputJsonValue,
          serviceTypes: DEFAULT_SERVICE_TYPES,
          lossReasons: DEFAULT_LOSS_REASONS,
          reportPresets: nextPresets as unknown as Prisma.InputJsonValue,
        },
      });
    }

    return nextPresets;
  }

  static async deletePreset(presetId: string): Promise<IReportPreset[]> {
    const existing = await prisma.setting.findUnique({ where: { key: 'global' } });
    const currentPresets: IReportPreset[] = Array.isArray(existing?.reportPresets)
      ? (existing!.reportPresets as unknown as IReportPreset[])
      : [];
    const nextPresets = currentPresets.filter((p) => p.id !== presetId);

    if (existing) {
      await prisma.setting.update({
        where: { key: 'global' },
        data: { reportPresets: nextPresets as unknown as Prisma.InputJsonValue },
      });
    }

    return nextPresets;
  }
}
