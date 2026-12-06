export const ADMIN_ANALYTICS_TIMEZONE = 'America/Sao_Paulo';
const DAY = 86_400_000;

export type DateRange = { start: string; end: string };
export type AdminAnalyticsFilter = DateRange & { state?: string; city?: string; restaurantId?: string };
type PeriodMetrics = {
  placedOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  newStores: number;
  merchantVolumeCents: number;
  monthlyPaidCents: number;
  monthlyPaidCount: number;
  developmentFeeCents: number;
  developmentFeeOrders: number;
};
export type AdminAnalytics = {
  period: DateRange & { previousStart: string; previousEnd: string; timezone: string };
  current: PeriodMetrics;
  previous: PeriodMetrics;
  daily: Array<PeriodMetrics & { date: string }>;
  stores: {
    total: number;
    active: number;
    paused: number;
    blocked: number;
    byCity: Array<{ label: string; value: number }>;
    byType: Array<{ label: string; value: number }>;
  };
  users: number;
  whatsappConnected: number;
  aiConfigured: number;
  orderStatuses: Array<{ status: string; count: number }>;
  orderRanking: Array<{ restaurantId: string; name: string; count: number }>;
  invoiceDueStatuses: Array<{ status: string; count: number; amountCents: number }>;
  developmentFees: {
    orderCount: number;
    amountCents: number;
    byStore: Array<{ restaurantId: string; name: string; orderCount: number; amountCents: number }>;
    daily: Array<{ date: string; orderCount: number; amountCents: number }>;
  };
  filters: { states: string[]; establishments: Array<{ id: string; name: string; city: string; state: string }> };
};

const localDate = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: ADMIN_ANALYTICS_TIMEZONE });
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR');
const percentage = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export const moneyCents = (value: number) => brl.format(value / 100);
export const adminCount = (value: number) => number.format(value);
export const chartDate = (value: string) => shortDate.format(new Date(value + 'T00:00:00Z'));
export const formatAdminDate = (value: string) => fullDate.format(new Date(value + 'T00:00:00Z'));
export const periodLabel = ({ start, end }: DateRange) => start === end ? formatAdminDate(start) : formatAdminDate(start) + ' a ' + formatAdminDate(end);
export const changeLabel = (value: number, prior: number) => prior === 0
  ? (value === 0 ? 'Sem variação no período' : 'Sem base anterior')
  : percentage.format((value - prior) / prior * 100) + '% no período';

export const adminDateOptions = [
  ['TODAY', 'Hoje'],
  ['YESTERDAY', 'Ontem'],
  ['THIS_WEEK', 'Semana atual'],
  ['LAST_WEEK', 'Semana anterior'],
  ['THIS_MONTH', 'Mês atual'],
  ['LAST_MONTH', 'Mês anterior'],
  ['CUSTOM', 'Período personalizado'],
] as const;
export type AdminDatePreset = typeof adminDateOptions[number][0];

function offsetDate(date: string, days: number) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

export function trailingDates(days: number, now = new Date()): DateRange {
  const end = localDate.format(now);
  return { start: offsetDate(end, 1 - days), end };
}

export function adminDateRange(preset: Exclude<AdminDatePreset, 'CUSTOM'>, now = new Date()): DateRange {
  const today = localDate.format(now);
  const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
  const weekStart = offsetDate(today, -((weekday + 5) % 7));
  const monthStart = today.slice(0, 7) + '-01';
  switch (preset) {
    case 'TODAY': return { start: today, end: today };
    case 'YESTERDAY': {
      const yesterday = offsetDate(today, -1);
      return { start: yesterday, end: yesterday };
    }
    case 'THIS_WEEK': return { start: weekStart, end: today };
    case 'LAST_WEEK': return { start: offsetDate(weekStart, -7), end: offsetDate(weekStart, -1) };
    case 'THIS_MONTH': return { start: monthStart, end: today };
    case 'LAST_MONTH': {
      const end = offsetDate(monthStart, -1);
      return { start: end.slice(0, 7) + '-01', end };
    }
  }
}

export function adminAnalyticsQuery(filter: AdminAnalyticsFilter) {
  const query = new URLSearchParams({ start: filter.start, end: filter.end });
  if (filter.state) query.set('state', filter.state);
  if (filter.city) query.set('city', filter.city);
  if (filter.restaurantId) query.set('restaurantId', filter.restaurantId);
  return query.toString();
}
