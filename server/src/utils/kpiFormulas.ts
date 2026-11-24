import { AppError } from './AppError';

/**
 * Exact KPI Formula Implementations (Section 6 of Project Brief)
 * All functions handle divide-by-zero gracefully and round to 2 decimal places.
 */

/**
 * Parses a date string (`YYYY-MM-DD` or ISO timestamp) safely without UTC-midnight
 * day-shift issues in negative-offset timezones.
 */
export function parseDateInput(
  raw: string,
  boundary: 'start' | 'end' | 'noon' = 'start'
): Date {
  const trimmed = raw.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  let parsed: Date;

  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    if (boundary === 'end') {
      parsed = new Date(year, month, day, 23, 59, 59, 999);
    } else if (boundary === 'noon') {
      parsed = new Date(year, month, day, 12, 0, 0, 0);
    } else {
      parsed = new Date(year, month, day, 0, 0, 0, 0);
    }
  } else {
    parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      if (boundary === 'end') parsed.setHours(23, 59, 59, 999);
      else if (boundary === 'start') parsed.setHours(0, 0, 0, 0);
    }
  }

  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid date provided: '${raw}'.`, 400);
  }
  return parsed;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Conversion Rate = Won leads ÷ Total leads in the period × 100
 */
export function calculateConversionRate(wonLeads: number, totalLeads: number): number {
  if (!totalLeads || totalLeads <= 0) return 0;
  return round2((wonLeads / totalLeads) * 100);
}

/**
 * Qualification Rate = Qualified leads ÷ Total leads × 100
 */
export function calculateQualificationRate(qualifiedLeads: number, totalLeads: number): number {
  if (!totalLeads || totalLeads <= 0) return 0;
  return round2((qualifiedLeads / totalLeads) * 100);
}

/**
 * Lost Rate = Lost leads ÷ Total leads × 100
 */
export function calculateLostRate(lostLeads: number, totalLeads: number): number {
  if (!totalLeads || totalLeads <= 0) return 0;
  return round2((lostLeads / totalLeads) * 100);
}

/**
 * Cost per Lead (CPL) = Total spend ÷ Total leads
 */
export function calculateCPL(totalSpend: number, totalLeads: number): number {
  if (!totalLeads || totalLeads <= 0) return 0;
  return round2(totalSpend / totalLeads);
}

/**
 * Cost per Acquisition (CPA) = Total spend ÷ Won leads
 */
export function calculateCPA(totalSpend: number, wonLeads: number): number {
  if (!wonLeads || wonLeads <= 0) return 0;
  return round2(totalSpend / wonLeads);
}

/**
 * ROI = (Revenue won − Spend) ÷ Spend × 100
 */
export function calculateROI(revenueWon: number, totalSpend: number): number {
  if (!totalSpend || totalSpend <= 0) return 0;
  return round2(((revenueWon - totalSpend) / totalSpend) * 100);
}

/**
 * Average Sales Cycle = Average days from lead creation to Won
 */
export function calculateAverageSalesCycle(cycleDaysList: number[]): number {
  if (!cycleDaysList || cycleDaysList.length === 0) return 0;
  const valid = cycleDaysList.filter((d) => Number.isFinite(d) && d >= 0);
  if (valid.length === 0) return 0;
  const sum = valid.reduce((acc, d) => acc + d, 0);
  return round2(sum / valid.length);
}

/**
 * Period-over-period change = (Current − Previous) ÷ Previous × 100
 * If Previous === 0 and Current > 0, returns 100%. If both are 0, returns 0%.
 */
export function calculatePeriodChange(current: number, previous: number): number {
  if (!previous || previous === 0) {
    if (current > 0) return 100;
    if (current < 0) return -100;
    return 0;
  }
  return round2(((current - previous) / Math.abs(previous)) * 100);
}

export interface DateRangeWindow {
  startDate: Date;
  endDate: Date;
  prevStartDate: Date;
  prevEndDate: Date;
  preset: string;
}

export function resolveDateRange(query: {
  preset?: string;
  startDate?: string;
  endDate?: string;
}): DateRangeWindow {
  const now = new Date();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );

  const preset = query.preset || '30d';
  let startDate: Date;
  let endDate: Date = endOfToday;

  if (preset === 'custom' && query.startDate && query.endDate) {
    startDate = parseDateInput(query.startDate, 'start');
    endDate = parseDateInput(query.endDate, 'end');
    if (startDate.getTime() > endDate.getTime()) {
      throw new AppError('Start date cannot be after end date.', 400);
    }
  } else if (preset === 'today') {
    startDate = startOfToday;
  } else if (preset === '7d') {
    startDate = new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000);
  } else if (preset === 'this_month') {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  } else if (preset === 'last_month') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  } else if (preset === 'this_quarter') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    startDate = new Date(now.getFullYear(), qStartMonth, 1, 0, 0, 0, 0);
  } else if (preset === 'this_year') {
    startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else if (preset === 'all') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 6, 1, 0, 0, 0, 0);
  } else {
    // Default: 30d
    startDate = new Date(startOfToday.getTime() - 29 * 24 * 60 * 60 * 1000);
  }

  const durationMs = Math.max(24 * 60 * 60 * 1000, endDate.getTime() - startDate.getTime() + 1);
  const prevEndDate = new Date(startDate.getTime() - 1);
  const prevStartDate = new Date(prevEndDate.getTime() - durationMs + 1);

  return {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    preset,
  };
}
