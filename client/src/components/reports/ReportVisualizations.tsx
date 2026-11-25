import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/formatters';

interface ReportVisualizationsProps {
  reportType: string;
  reportData: {
    currencySymbol?: string;
    rows?: Record<string, any>[];
  };
}

const CHART_PALETTE = [
  '#FF7518',
  '#10b981',
  '#0ea5e9',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#ef4444',
  '#14b8a6',
];

const STAGE_COLOR_MAP: Record<string, string> = {
  'New Enquiry': '#3b82f6',
  Contacted: '#FF7518',
  Qualified: '#8b5cf6',
  'Demo/Quotation Sent': '#f59e0b',
  Negotiation: '#ec4899',
  'Won (Converted)': '#10b981',
  Lost: '#ef4444',
};

function shortLabel(val: unknown, max = 18): string {
  const str = String(val ?? 'Other').trim();
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

const EmptyVisual: React.FC<{ message?: string }> = ({
  message = 'No data available yet to visualize for the selected filters.',
}) => (
  <div className="h-60 flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-6">
    <BarChart3 className="w-7 h-7 text-slate-300 dark:text-slate-700 mb-2" />
    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{message}</p>
  </div>
);

const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div
    data-report-chart-card=""
    data-chart-title={title}
    data-chart-subtitle={subtitle || ''}
    className="p-4 sm:p-5 rounded-xl bg-slate-50/75 dark:bg-slate-950/60 border border-slate-200/75 dark:border-slate-800/80 space-y-3 min-w-0"
  >
    <div>
      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">{title}</h3>
      {subtitle && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
      )}
    </div>
    {children}
  </div>
);

export const ReportVisualizations: React.FC<ReportVisualizationsProps> = ({
  reportType,
  reportData,
}) => {
  const { resolvedScheme } = useTheme();
  const isDark = resolvedScheme === 'dark';
  const sym = reportData?.currencySymbol || '₵';
  const rows = useMemo(() => reportData?.rows || [], [reportData?.rows]);

  const tickStyle = { fontSize: 11, fill: isDark ? '#b5afaa' : '#5a5552' };
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#242221',
        borderColor: '#45413f',
        borderRadius: '0.75rem',
        color: '#faf9f7',
        fontSize: '12px',
      }
    : {
        backgroundColor: '#ffffff',
        borderColor: '#e5e2de',
        borderRadius: '0.75rem',
        color: '#161514',
        fontSize: '12px',
      };

  const currencyFormatter = (value: number) => formatCurrency(Number(value || 0), sym);

  // 1. Performance Summary
  if (reportType === 'summary') {
    const findMetric = (prefix: string) =>
      rows.find((r) => String(r.metric || '').startsWith(prefix));

    const volumeData = [
      { label: 'New Leads', match: 'Total New Leads' },
      { label: 'Qualified', match: 'Qualified Leads' },
      { label: 'Won Deals', match: 'Conversions (Won Deals)' },
      { label: 'Lost Leads', match: 'Lost Leads' },
    ].map((item) => {
      const found = findMetric(item.match);
      return {
        name: item.label,
        current: Number(found?.currentValue || 0),
        previous: Number(found?.previousValue || 0),
      };
    });

    const financeData = [
      { label: 'Revenue Won', match: 'Revenue Won' },
      { label: 'Open Pipeline', match: 'Active Pipeline Value' },
      { label: 'Marketing Spend', match: 'Total Marketing Spend' },
    ].map((item) => {
      const found = findMetric(item.match);
      return {
        name: item.label,
        current: Number(found?.currentValue || 0),
        previous: Number(found?.previousValue || 0),
      };
    });

    const hasVolume = volumeData.some((d) => d.current > 0 || d.previous > 0);
    const hasFinance = financeData.some((d) => d.current > 0 || d.previous > 0);

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Lead Volume: Current vs. Previous Period"
          subtitle="Side-by-side comparison of enquiries, qualified leads, wins, and losses."
        >
          {!hasVolume ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeData} margin={{ top: 6, right: 8, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis dataKey="name" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="current" name="Current period" fill="#FF7518" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="previous" name="Previous period" fill="#94a3b8" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title={`Financial Comparison (${sym})`}
          subtitle="Revenue won, active pipeline value, and marketing spend."
        >
          {!hasFinance ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeData} margin={{ top: 6, right: 8, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis dataKey="name" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => currencyFormatter(v)} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="current" name="Current period" fill="#10b981" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="previous" name="Previous period" fill="#0ea5e9" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 2. Channel Performance
  if (reportType === 'channel-performance') {
    const activeChannels = rows
      .filter((r) => Number(r.leads || 0) > 0 || Number(r.spend || 0) > 0 || Number(r.revenue || 0) > 0)
      .slice(0, 10)
      .map((r) => ({
        name: shortLabel(r.name, 14),
        leads: Number(r.leads || 0),
        qualified: Number(r.qualified || 0),
        won: Number(r.won || 0),
        revenue: Number(r.revenue || 0),
        spend: Number(r.spend || 0),
      }));

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Leads, Qualified & Won by Channel"
          subtitle="Top performing marketing sources ranked by volume and conversions."
        >
          {activeChannels.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeChannels} margin={{ top: 6, right: 8, left: -12, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={52}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="leads" name="Leads" fill="#FF7518" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="qualified" name="Qualified" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="won" name="Won" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title={`Revenue vs. Ad Spend (${sym})`}
          subtitle="Compare revenue generated against spend logged per channel."
        >
          {activeChannels.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeChannels} margin={{ top: 6, right: 8, left: 4, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={52}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => currencyFormatter(v)} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="revenue" name="Revenue won" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="spend" name="Spend" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 3. Campaign Results
  if (reportType === 'campaign-performance') {
    const campData = rows.slice(0, 10).map((r) => ({
      name: shortLabel(r.name, 16),
      budget: Number(r.budget || 0),
      spend: Number(r.spend || 0),
      revenue: Number(r.revenue || 0),
      leads: Number(r.leads || 0),
      won: Number(r.won || 0),
    }));

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title={`Budget vs. Spend vs. Revenue (${sym})`}
          subtitle="Track how effectively each campaign converts budget into revenue."
        >
          {campData.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campData} margin={{ top: 6, right: 8, left: 4, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                    height={54}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => currencyFormatter(v)} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="budget" name="Budget" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="spend" name="Spend" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="revenue" name="Revenue won" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Leads & Won Deals by Campaign"
          subtitle="Total enquiries vs. converted customers per campaign."
        >
          {campData.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campData} margin={{ top: 6, right: 8, left: -12, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                    height={54}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="leads" name="Leads" fill="#FF7518" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="won" name="Won" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 4. Pipeline & Stage Aging
  if (reportType === 'pipeline-funnel') {
    const stageData = rows.map((r, idx) => ({
      name: shortLabel(r.stage, 18),
      fullStage: String(r.stage || ''),
      leadsCount: Number(r.leadsCount || 0),
      stageValue: Number(r.stageValue || 0),
      avgAgeDays: Number(r.avgAgeDays || 0),
      color: STAGE_COLOR_MAP[String(r.stage || '')] || CHART_PALETTE[idx % CHART_PALETTE.length],
    }));

    const hasAny = stageData.some((d) => d.leadsCount > 0 || d.stageValue > 0);

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Lead Distribution Across Pipeline Stages"
          subtitle="Spot bottlenecks where enquiries accumulate."
        >
          {!hasAny ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stageData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={118}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="leadsCount" name="Leads" radius={[0, 5, 5, 0]}>
                    {stageData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title={`Deal Value by Stage (${sym})`}
          subtitle="Combined monetary value sitting in each pipeline step."
        >
          {!hasAny ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stageData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={118}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => currencyFormatter(v)} />
                  <Bar dataKey="stageValue" name="Total value" radius={[0, 5, 5, 0]}>
                    {stageData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 5. Team Performance
  if (reportType === 'officer-performance') {
    const teamData = rows.slice(0, 10).map((r) => ({
      name: shortLabel(r.officerName, 16),
      leadsHandled: Number(r.leadsHandled || 0),
      qualifiedLeads: Number(r.qualifiedLeads || 0),
      wonLeads: Number(r.wonLeads || 0),
      revenueWon: Number(r.revenueWon || 0),
      revenueTarget: Number(r.revenueTarget || 0),
    }));

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Leads Handled, Qualified & Won by Team Member"
          subtitle="Workload and conversion output per officer."
        >
          {teamData.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={teamData} margin={{ top: 6, right: 8, left: -12, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis dataKey="name" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="leadsHandled" name="Handled" fill="#FF7518" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="qualifiedLeads" name="Qualified" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="wonLeads" name="Won" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title={`Revenue Won vs. Target (${sym})`}
          subtitle="Closed revenue compared against each member's monthly revenue goal."
        >
          {teamData.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={teamData} margin={{ top: 6, right: 8, left: 4, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis dataKey="name" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => currencyFormatter(v)} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="revenueWon" name="Revenue won" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="revenueTarget" name="Monthly target" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 6. Source Trends
  if (reportType === 'source-trends') {
    const byMonthMap = new Map<string, { month: string; leads: number; won: number; revenue: number }>();
    const byChannelMap = new Map<string, { name: string; leads: number; won: number }>();

    for (const r of rows) {
      const m = String(r.month || '');
      const curM = byMonthMap.get(m) || { month: m, leads: 0, won: 0, revenue: 0 };
      curM.leads += Number(r.leads || 0);
      curM.won += Number(r.won || 0);
      curM.revenue += Number(r.revenue || 0);
      byMonthMap.set(m, curM);

      const ch = shortLabel(r.channel, 18);
      const curCh = byChannelMap.get(ch) || { name: ch, leads: 0, won: 0 };
      curCh.leads += Number(r.leads || 0);
      curCh.won += Number(r.won || 0);
      byChannelMap.set(ch, curCh);
    }

    const monthlyTrend = Array.from(byMonthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
    const channelTotals = Array.from(byChannelMap.values())
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 8);

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Month-over-Month Lead & Conversion Trajectory"
          subtitle="Track overall acquisition growth and won deals across months."
        >
          {monthlyTrend.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrend} margin={{ top: 6, right: 10, left: -12, bottom: 4 }}>
                  <defs>
                    <linearGradient id="repLeadsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF7518" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#FF7518" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="repWonGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis dataKey="month" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area
                    type="monotone"
                    dataKey="leads"
                    name="Leads acquired"
                    stroke="#FF7518"
                    strokeWidth={2.2}
                    fill="url(#repLeadsGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="won"
                    name="Won conversions"
                    stroke="#10b981"
                    strokeWidth={2.2}
                    fill="url(#repWonGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Top Channels Over Selected Period"
          subtitle="Cumulative leads and wins contributed by each source."
        >
          {channelTotals.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={channelTotals}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="leads" name="Leads" fill="#FF7518" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="won" name="Won" fill="#10b981" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 7. Lost Leads
  if (reportType === 'lost-leads') {
    const reasonMap = new Map<string, { name: string; count: number; value: number }>();
    for (const r of rows) {
      const key = String(r.lossReason || 'Other');
      const cur = reasonMap.get(key) || { name: key, count: 0, value: 0 };
      cur.count += 1;
      cur.value += Number(r.estimatedValue || 0);
      reasonMap.set(key, cur);
    }
    const reasonData = Array.from(reasonMap.values()).sort((a, b) => b.count - a.count);

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Lost Deals by Reason"
          subtitle="Understand the biggest drivers of lost opportunities."
        >
          {reasonData.length === 0 ? (
            <EmptyVisual message="No lost leads in this period — great work!" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={reasonData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {reasonData.map((_, i) => (
                      <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title={`Lost Pipeline Value by Reason (${sym})`}
          subtitle="Estimated deal value lost for each attrition category."
        >
          {reasonData.length === 0 ? (
            <EmptyVisual message="No lost value recorded in this period." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={reasonData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={105}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => currencyFormatter(v)} />
                  <Bar dataKey="value" name="Lost value" fill="#ef4444" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 8. Follow-ups & Activity
  if (reportType === 'activity-followup') {
    const typeMap = new Map<string, number>();
    const officerMap = new Map<string, number>();

    for (const r of rows) {
      const t = String(r.type || 'OTHER').replace(/_/g, ' ');
      typeMap.set(t, (typeMap.get(t) || 0) + 1);
      const off = shortLabel(r.performedBy || 'Team', 18);
      officerMap.set(off, (officerMap.get(off) || 0) + 1);
    }

    const typeData = Array.from(typeMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    const officerData = Array.from(officerMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Sales Activities by Touchpoint Type"
          subtitle="Breakdown of calls, WhatsApp chats, demos, meetings, and quotes."
        >
          {typeData.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={typeData} margin={{ top: 6, right: 8, left: -12, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis dataKey="name" tick={tickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Activities" radius={[5, 5, 0, 0]}>
                    {typeData.map((_, i) => (
                      <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Activities Logged by Team Member"
          subtitle="Engagement volume per marketing officer."
        >
          {officerData.length === 0 ? (
            <EmptyVisual />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={officerData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                  <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Activities" fill="#0ea5e9" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    );
  }

  // 9. Lead Master List (default fallback)
  const stageMap = new Map<string, number>();
  const serviceMap = new Map<string, number>();
  for (const r of rows) {
    const st = String(r.stage || 'Other');
    stageMap.set(st, (stageMap.get(st) || 0) + 1);
    const srv = shortLabel(r.serviceInterest || 'Other', 18);
    serviceMap.set(srv, (serviceMap.get(srv) || 0) + 1);
  }

  const stagePie = Array.from(stageMap.entries()).map(([name, value], idx) => ({
    name,
    value,
    color: STAGE_COLOR_MAP[name] || CHART_PALETTE[idx % CHART_PALETTE.length],
  }));
  const serviceBars = Array.from(serviceMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <ChartCard
        title="Leads by Pipeline Stage"
        subtitle="Proportional breakdown of all leads in the filtered master list."
      >
        {stagePie.length === 0 ? (
          <EmptyVisual />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stagePie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="48%"
                  innerRadius={48}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {stagePie.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Leads by Service Interest"
        subtitle="Demand split across GPS tracking, fleet management, and IT services."
      >
        {serviceBars.length === 0 ? (
          <EmptyVisual />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={serviceBars}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={tickStyle}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Leads" fill="#FF7518" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>
    </div>
  );
};
