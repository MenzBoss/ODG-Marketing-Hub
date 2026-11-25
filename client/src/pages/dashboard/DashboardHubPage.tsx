import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CalendarClock,
  Award,
  Megaphone,
  ArrowRight,
  Clock,
  Calendar,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, formatDate } from '../../utils/formatters';

const DATE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'this_quarter', label: 'This quarter' },
  { key: 'this_year', label: 'This year' },
  { key: 'all', label: 'Last 6 months' },
  { key: 'custom', label: 'Custom range' },
];

const getGreeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
};

interface DeltaBadgeProps {
  delta?: number;
  invertGood?: boolean;
}

const DeltaBadge: React.FC<DeltaBadgeProps> = ({ delta = 0, invertGood = false }) => {
  if (delta === 0) {
    return <span className="text-xs text-slate-400 tabular-nums">No change</span>;
  }
  const isPositive = delta > 0;
  const isGood = invertGood ? !isPositive : isPositive;

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
        isGood
          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
          : 'bg-rose-500/12 text-rose-700 dark:text-rose-400'
      }`}
    >
      {isPositive ? (
        <TrendingUp className="w-3 h-3" />
      ) : (
        <TrendingDown className="w-3 h-3" />
      )}
      {isPositive ? `+${delta}%` : `${delta}%`}
    </span>
  );
};

export const DashboardHubPage: React.FC = () => {
  const { user, settings } = useAuth();
  const { resolvedScheme } = useTheme();
  const { showToast } = useToast();
  const currencySymbol = settings?.currencySymbol || '₵';
  const isDark = resolvedScheme === 'dark';

  const chartTickStyle = { fontSize: 11, fill: isDark ? '#b6b0ab' : '#4b4744' };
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

  const [dashboardMode, setDashboardMode] = useState<'executive' | 'officer'>(
    user?.role === 'officer' ? 'officer' : 'executive'
  );

  const [preset, setPreset] = useState<string>('all');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  const [execData, setExecData] = useState<any>(null);
  const [officerData, setOfficerData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const firstName = user?.name?.split(' ')[0] || 'there';

  useEffect(() => {
    if (preset === 'custom') {
      if (!customStart || !customEnd) return;
      if (customStart > customEnd) {
        showToast('Invalid date range', 'error', 'Start date cannot be after end date.');
        return;
      }
    }

    const controller = new AbortController();
    setLoading(true);

    const params: Record<string, string | undefined> = {
      preset,
      startDate: preset === 'custom' ? customStart : undefined,
      endDate: preset === 'custom' ? customEnd : undefined,
      granularity,
    };

    const endpoint = dashboardMode === 'executive' ? '/kpis/executive' : '/kpis/officer';
    apiClient
      .get(endpoint, { params, signal: controller.signal })
      .then((res) => {
        if (dashboardMode === 'executive') {
          setExecData(res.data.data);
        } else {
          setOfficerData(res.data.data);
        }
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
        showToast('Failed to load dashboard', 'error', getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [dashboardMode, preset, customStart, customEnd, granularity, showToast]);

  const hasAlerts =
    execData?.alerts &&
    (execData.alerts.overdueFollowUpsCount > 0 ||
      execData.alerts.dueTodayFollowUpsCount > 0 ||
      execData.alerts.staleLeadsCount > 0);

  return (
    <div className="space-y-7">
      {/* Open, Calm Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {dashboardMode === 'executive'
              ? 'Here is how your channels, leads, and revenue are performing.'
              : 'Your personal leads, wins, and upcoming follow-ups at a glance.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented View Toggle */}
          <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setDashboardMode('executive')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                dashboardMode === 'executive'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setDashboardMode('officer')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                dashboardMode === 'officer'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              My performance
            </button>
          </div>

          {/* Clean Date Range Selector */}
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={preset}
              onChange={(e) => {
                const next = e.target.value;
                setPreset(next);
                if (next === 'custom' && (!customStart || !customEnd)) {
                  const end = new Date();
                  const start = new Date();
                  start.setDate(start.getDate() - 29);
                  setCustomStart(start.toISOString().slice(0, 10));
                  setCustomEnd(end.toISOString().slice(0, 10));
                }
              }}
              aria-label="Date range"
              className="pl-8 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
            >
              {DATE_PRESETS.map((p) => (
                <option key={p.key} value={p.key} className="bg-white dark:bg-slate-900">
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Custom start date"
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Custom end date"
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-32 surface-card animate-pulse" />
            ))}
          </div>
          <div className="h-20 surface-card animate-pulse" />
        </div>
      ) : dashboardMode === 'executive' && execData ? (
        /* ================= OVERVIEW DASHBOARD ================= */
        <div className="space-y-7">
          {/* Quiet Attention Strip — Only Shows Actionable Items */}
          {hasAlerts && (
            <div className="surface-card px-4 py-3 flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
                Needs attention
              </span>
              {execData.alerts.overdueFollowUpsCount > 0 && (
                <Link
                  to="/follow-ups?bucket=overdue"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-900/60 hover:border-rose-400 transition-colors"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{execData.alerts.overdueFollowUpsCount}</span>{' '}
                  overdue follow-ups
                  <ArrowRight className="w-3 h-3" />
                </Link>
              )}
              {execData.alerts.dueTodayFollowUpsCount > 0 && (
                <Link
                  to="/follow-ups?bucket=today"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900/60 hover:border-amber-400 transition-colors"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{execData.alerts.dueTodayFollowUpsCount}</span>{' '}
                  due today
                  <ArrowRight className="w-3 h-3" />
                </Link>
              )}
              {execData.alerts.staleLeadsCount > 0 && (
                <Link
                  to="/leads?staleOnly=true"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 hover:border-brand-400 transition-colors"
                >
                  <Clock className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                  <span className="tabular-nums">{execData.alerts.staleLeadsCount}</span> quiet
                  leads ({execData.alerts.staleDaysThreshold}+ days)
                  <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
          )}

          {/* Tier 1: 4 Hero KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="card-tint-brand p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                  New leads
                </span>
                <DeltaBadge delta={execData.summary.deltas.newLeads} />
              </div>
              <div>
                <p className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {execData.summary.newLeads}
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {execData.summary.totalLeadsAllTime} total active enquiries
                </p>
              </div>
            </div>

            <div className="card-tint-emerald p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Won customers
                </span>
                <DeltaBadge delta={execData.summary.deltas.wonLeads} />
              </div>
              <div>
                <p className="text-3xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {execData.summary.wonLeads}
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {execData.summary.conversionRate}% conversion rate
                </p>
              </div>
            </div>

            <div className="card-tint-sky p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                  Revenue won
                </span>
                <DeltaBadge delta={execData.summary.deltas.revenueWon} />
              </div>
              <div>
                <p className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums truncate">
                  {formatCurrency(execData.summary.revenueWon, currencySymbol)}
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums truncate">
                  {formatCurrency(execData.summary.openPipelineValue, currencySymbol)} open
                  pipeline
                </p>
              </div>
            </div>

            <div className="card-tint-violet p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                  Marketing ROI
                </span>
                <DeltaBadge delta={execData.summary.deltas.roi} />
              </div>
              <div>
                <p
                  className={`text-3xl font-bold tracking-tight tabular-nums ${
                    execData.summary.roi >= 0
                      ? 'text-violet-700 dark:text-violet-300'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {execData.summary.roi}%
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {formatCurrency(execData.summary.cpa, currencySymbol)} cost per win
                </p>
              </div>
            </div>
          </div>

          {/* Tier 2: Single Calm Summary Strip for Supporting Metrics */}
          <div className="surface-card grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-500 shrink-0" />
                Qualified leads
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {execData.summary.qualifiedLeads}
                </span>
                <span className="text-xs text-slate-400 tabular-nums">
                  {execData.summary.qualificationRate}%
                </span>
              </div>
            </div>

            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                Lost rate
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {execData.summary.lostRate}%
                </span>
                <DeltaBadge delta={execData.summary.deltas.lostRate} invertGood />
              </div>
            </div>

            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0" />
                Cost per lead
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(execData.summary.cpl, currencySymbol)}
                </span>
              </div>
            </div>

            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                Cost per win
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(execData.summary.cpa, currencySymbol)}
                </span>
              </div>
            </div>

            <div className="p-4 sm:px-5 col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                Avg. sales cycle
              </p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {execData.summary.avgSalesCycle}
                </span>
                <span className="text-xs text-slate-400">days</span>
              </div>
            </div>
          </div>

          {/* Performance Trend & Pipeline Stages */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Trend Chart */}
            <div className="lg:col-span-7 surface-card p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Performance over time
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Leads, qualified enquiries, and won customers.
                  </p>
                </div>

                <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 self-start">
                  {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGranularity(g)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                        granularity === g
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-72 w-full">
                {(execData.trendSeries || []).length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-6">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      No trend data yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Add your first leads to see enquiry and conversion growth over time.
                    </p>
                    <Link
                      to="/leads"
                      className="mt-3 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      Go to Leads →
                    </Link>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={execData.trendSeries || []}>
                      <defs>
                        <linearGradient id="colorLeads" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF7518" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#FF7518" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorWon" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                      <XAxis dataKey="period" tick={chartTickStyle} axisLine={false} tickLine={false} />
                      <YAxis tick={chartTickStyle} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Area
                        type="monotone"
                        dataKey="leads"
                        name="Total leads"
                        stroke="#FF7518"
                        strokeWidth={2.25}
                        fillOpacity={1}
                        fill="url(#colorLeads)"
                      />
                      <Area
                        type="monotone"
                        dataKey="qualified"
                        name="Qualified"
                        stroke="#8b5cf6"
                        strokeWidth={1.8}
                        fillOpacity={0}
                      />
                      <Area
                        type="monotone"
                        dataKey="conversions"
                        name="Won customers"
                        stroke="#10b981"
                        strokeWidth={2.25}
                        fillOpacity={1}
                        fill="url(#colorWon)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Pipeline Conversion Funnel */}
            <div className="lg:col-span-5 surface-card p-6">
              <div className="mb-5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Pipeline stages
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Where leads sit right now and their combined value.
                </p>
              </div>

              <div className="space-y-3.5">
                {(execData.pipelineFunnel || []).map((st: any) => (
                  <div key={st.stage} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="truncate">{st.stage}</span>
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        <strong className="font-semibold text-slate-900 dark:text-white">
                          {st.count}
                        </strong>{' '}
                        ({st.shareOfTotalPct}%) · {formatCurrency(st.value, currencySymbol)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${st.count > 0 ? Math.max(4, st.shareOfTotalPct) : 0}%`,
                          backgroundColor: st.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Leads & Conversions by Channel Chart */}
          <div className="surface-card p-6">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Leads & wins by channel
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compare enquiries generated against paying customers won for each channel.
              </p>
            </div>

            <div className="h-80 w-full">
              {(execData.channelPerformance || []).filter((c: any) => c.leads > 0 || c.spend > 0)
                .length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-6">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No channel activity in this period
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Leads and campaign spend logged by channel will appear here automatically.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={(execData.channelPerformance || []).filter(
                      (c: any) => c.leads > 0 || c.spend > 0
                    )}
                    margin={{ top: 8, right: 12, left: 0, bottom: 52 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#6f6965" opacity={0.14} />
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-30}
                      textAnchor="end"
                      height={64}
                      tick={chartTickStyle}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis tick={chartTickStyle} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="leads" name="Total leads" fill="#FF7518" radius={[5, 5, 0, 0]} />
                    <Bar
                      dataKey="qualified"
                      name="Qualified"
                      fill="#8b5cf6"
                      radius={[5, 5, 0, 0]}
                    />
                    <Bar
                      dataKey="won"
                      name="Won customers"
                      fill="#10b981"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Channel Performance Table */}
          <div className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Channel breakdown
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Ranked by won revenue across active channels.
                </p>
              </div>
              <Link
                to="/reports"
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline shrink-0"
              >
                Open full report →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Leads</th>
                    <th className="py-3 px-4 text-right">Qualified</th>
                    <th className="py-3 px-4 text-right">Won</th>
                    <th className="py-3 px-4 text-right">Conv. rate</th>
                    <th className="py-3 px-4 text-right">Revenue</th>
                    <th className="py-3 px-4 text-right">Spend</th>
                    <th className="py-3 px-4 text-right">CPL</th>
                    <th className="py-3 px-4 text-right">CPA</th>
                    <th className="py-3 px-4 text-right">ROI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs tabular-nums">
                  {(execData.channelPerformance || []).map((row: any) => (
                    <tr
                      key={row.channelId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 text-slate-400 font-medium">{row.rank}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: row.color || '#FF7518' }}
                          />
                          {row.name}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                        {row.category}
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-slate-800 dark:text-slate-200">
                        {row.leads}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-600 dark:text-slate-300">
                        {row.qualified}{' '}
                        <span className="text-slate-400">({row.qualificationRate}%)</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.won}
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-brand-600 dark:text-brand-400">
                        {row.conversionRate}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(row.revenue, currencySymbol)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-500 dark:text-slate-400">
                        {formatCurrency(row.spend, currencySymbol)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-600 dark:text-slate-300">
                        {formatCurrency(row.cpl, currencySymbol)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-600 dark:text-slate-300">
                        {formatCurrency(row.cpa, currencySymbol)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-semibold ${
                          row.roi > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : row.roi < 0
                            ? 'text-rose-500'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.spend > 0 ? `${row.roi}%` : 'Organic'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Officers & Top Campaigns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Officers */}
            <div className="surface-card p-6">
              <div className="flex items-center gap-2 mb-4">
                <Award className="w-4 h-4 text-brand-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Top team members
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {(execData.topOfficers || []).length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No officer activity in this period yet.
                  </p>
                ) : (
                  (execData.topOfficers || []).map((off: any, idx: number) => (
                    <div
                      key={off.officerId}
                      className="py-3.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {off.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {off.leadsAssigned} leads · {off.wonLeads} won ({off.conversionRate}%)
                          </p>
                        </div>
                      </div>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                        {formatCurrency(off.revenueWon, currencySymbol)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Top Campaigns */}
            <div className="surface-card p-6">
              <div className="flex items-center gap-2 mb-4">
                <Megaphone className="w-4 h-4 text-brand-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Top campaigns
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {(execData.topCampaigns || []).length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No campaign results in this period yet.
                  </p>
                ) : (
                  (execData.topCampaigns || []).map((c: any) => (
                    <div
                      key={c.campaignId}
                      className="py-3.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {c.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {c.channelName} · {c.leads} leads · {c.won} won · Spend{' '}
                          {formatCurrency(c.spend, currencySymbol)}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(c.revenue, currencySymbol)}
                        </p>
                        <p className="text-xs text-slate-400">ROI {c.roi}%</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : dashboardMode === 'officer' && officerData ? (
        /* ================= PERSONAL PERFORMANCE DASHBOARD ================= */
        <div className="space-y-7">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="card-tint-brand p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                  My new leads
                </span>
                <DeltaBadge delta={officerData.myMetrics.deltas.newLeads} />
              </div>
              <div>
                <p className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {officerData.myMetrics.newLeads}
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {officerData.myMetrics.qualifiedLeads} qualified
                </p>
              </div>
            </div>

            <div className="card-tint-emerald p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Won customers
                </span>
                <DeltaBadge delta={officerData.myMetrics.deltas.wonLeads} />
              </div>
              <div>
                <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {officerData.myMetrics.wonLeads}
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {officerData.myMetrics.conversionRate}% conv. (team avg{' '}
                  {officerData.teamSummary.conversionRate}%)
                </p>
              </div>
            </div>

            <div className="card-tint-sky p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                  My revenue won
                </span>
                <DeltaBadge delta={officerData.myMetrics.deltas.revenueWon} />
              </div>
              <div>
                <p className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                  {formatCurrency(officerData.myMetrics.revenueWon, currencySymbol)}
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  Avg. cycle {officerData.myMetrics.avgSalesCycle} days
                </p>
              </div>
            </div>

            <div className="card-tint-violet p-5 flex flex-col justify-between gap-3">
              <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                My open pipeline
              </span>
              <div>
                <p className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                  {formatCurrency(officerData.myMetrics.pipelineValue, currencySymbol)}
                </p>
                <p className="text-xs text-slate-400 mt-1">Active deals in progress</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* My Pending Follow-ups */}
            <div className="surface-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    My follow-up queue
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {officerData.followUps.overdueCount} overdue ·{' '}
                    {officerData.followUps.dueTodayCount} due today
                  </p>
                </div>
                <Link
                  to="/follow-ups"
                  className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Open queue →
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {(officerData.followUps.items || []).length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">
                    All caught up — no pending follow-ups.
                  </p>
                ) : (
                  (officerData.followUps.items || []).map((f: any) => (
                    <div
                      key={f._id}
                      className="py-3.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {f.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {f.lead?.contactName} ({f.lead?.phone})
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 font-medium tabular-nums shrink-0">
                        {formatDate(f.dueDate)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* My Stage Breakdown */}
            <div className="surface-card p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  My pipeline stages
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Your assigned leads grouped by current stage.
                </p>
              </div>
              {(officerData.myStageBreakdown || []).length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No leads assigned to you yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(officerData.myStageBreakdown || []).map((s: any) => (
                    <div
                      key={s.stage}
                      className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800"
                    >
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                        {s.stage}
                      </p>
                      <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                        {s.count} leads
                      </p>
                      <p className="text-xs text-brand-600 dark:text-brand-400 font-semibold tabular-nums mt-0.5">
                        {formatCurrency(s.value, currencySymbol)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
