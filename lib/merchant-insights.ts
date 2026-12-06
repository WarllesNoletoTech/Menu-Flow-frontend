import type { DateRange } from './date-range';

export type MerchantPeriod = 'today' | 'yesterday' | 'week' | 'lastWeek' | 'month' | 'lastMonth' | 'custom';
export const merchantPeriods: Record<MerchantPeriod, string> = {
  today: 'Hoje', yesterday: 'Ontem', week: 'Esta semana', lastWeek: 'Semana anterior',
  month: 'Este mês', lastMonth: 'Mês anterior', custom: 'Personalizado',
};

export type MerchantSales = {
  salesMetrics: {
    completedOrders: number;
    grossSalesCents: number;
    averageTicketCents: number;
    developmentFeeTotalCents?: number;
  };
  details: {
    products: Array<{ productName: string; quantity: number; productRevenueCents: number }>;
    categories: Array<{ categoryName: string; salesCents: number }>;
    paymentMethods: Array<{ method: string; salesCents: number }>;
    daily: Array<{ date: string; orders: number; salesCents: number }>;
    waiters: Array<{ waiterId: string; waiterName: string; tables: number; salesCents: number }>;
  };
};

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal = new Intl.NumberFormat('pt-BR');
export const money = (cents: number) => currency.format(cents / 100);
export const count = (value: number) => decimal.format(value);
const dayMs = 86_400_000;
const asDate = (date: string) => new Date(date + 'T00:00:00Z');
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const moveDay = (date: string, amount: number) => dateKey(new Date(asDate(date).getTime() + amount * dayMs));
export const dateLabel = (date: string) => asDate(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });

function shopDateFormatter(locale: string, options: Intl.DateTimeFormatOptions, timezone: string) {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: timezone });
  } catch {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'America/Sao_Paulo' });
  }
}

export function dateAtShop(timezone: string, now = new Date()) {
  const formatter = shopDateFormatter('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }, timezone);
  const parts = Object.fromEntries(formatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function timeAtShop(date: string, timezone: string) {
  return shopDateFormatter('pt-BR', { hour: '2-digit', minute: '2-digit' }, timezone).format(new Date(date));
}

function tuesday(date: string) {
  return moveDay(date, -((asDate(date).getUTCDay() + 5) % 7));
}

export function presetRange(preset: Exclude<MerchantPeriod, 'custom'>, today: string): DateRange {
  const startOfWeek = tuesday(today);
  const startOfMonth = today.slice(0, 7) + '-01';
  switch (preset) {
    case 'today': return { start: today, end: today };
    case 'yesterday': return { start: moveDay(today, -1), end: moveDay(today, -1) };
    case 'week': return { start: startOfWeek, end: today };
    case 'lastWeek': return { start: moveDay(startOfWeek, -7), end: moveDay(startOfWeek, -1) };
    case 'month': return { start: startOfMonth, end: today };
    case 'lastMonth': {
      const end = moveDay(startOfMonth, -1);
      return { start: end.slice(0, 7) + '-01', end };
    }
  }
}

export function numberOfDays(range: DateRange) {
  return (asDate(range.end).getTime() - asDate(range.start).getTime()) / dayMs + 1;
}

export function precedingRange(range: DateRange): DateRange {
  return { start: moveDay(range.start, -numberOfDays(range)), end: moveDay(range.start, -1) };
}

export function salesTrend(rows: MerchantSales['details']['daily'], range: DateRange, grouping: 'day' | 'week' | 'month') {
  if (!rows.length) return [];
  const sales = new Map(rows.map(row => [row.date, row.salesCents]));
  const points = new Map<string, { label: string; value: number }>();
  for (let offset = 0; offset < numberOfDays(range); offset += 1) {
    const day = moveDay(range.start, offset);
    const key = grouping === 'month' ? day.slice(0, 7) : grouping === 'week' ? tuesday(day) : day;
    const label = grouping === 'month' ? key.split('-').reverse().join('/') : dateLabel(key);
    const point = points.get(key) ?? { label, value: 0 };
    point.value += sales.get(day) ?? 0;
    points.set(key, point);
  }
  return [...points.values()];
}
