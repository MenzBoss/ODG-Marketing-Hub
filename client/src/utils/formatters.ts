export function formatCurrency(
  amount: number | undefined | null,
  symbol = '₵'
): string {
  const value = Number(amount) || 0;
  return `${symbol}${value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STAGE_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  'New Enquiry': {
    bg: 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800',
    text: 'text-blue-700 dark:text-blue-300',
    dot: '#3b82f6',
  },
  Contacted: {
    bg: 'bg-brand-50 dark:bg-brand-950/60 border-brand-200 dark:border-brand-800',
    text: 'text-brand-700 dark:text-brand-300',
    dot: '#FF7518',
  },
  Qualified: {
    bg: 'bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800',
    text: 'text-violet-700 dark:text-violet-300',
    dot: '#8b5cf6',
  },
  'Demo/Quotation Sent': {
    bg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
    text: 'text-amber-700 dark:text-amber-300',
    dot: '#f59e0b',
  },
  Negotiation: {
    bg: 'bg-pink-50 dark:bg-pink-950/60 border-pink-200 dark:border-pink-800',
    text: 'text-pink-700 dark:text-pink-300',
    dot: '#ec4899',
  },
  'Won (Converted)': {
    bg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
    text: 'text-emerald-700 dark:text-emerald-300',
    dot: '#10b981',
  },
  Lost: {
    bg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
    text: 'text-rose-700 dark:text-rose-300',
    dot: '#ef4444',
  },
};

export const PRIORITY_BADGES: Record<string, string> = {
  High: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  Medium:
    'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Low: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
};
