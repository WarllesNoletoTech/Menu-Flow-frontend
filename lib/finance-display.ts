import { apiUrl } from './api';
import { getSession } from './auth';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

export type InvoiceStatus = 'OPEN' | 'PAID' | 'OVERDUE' | 'WAIVED' | 'CANCELLED';

export const invoiceStatuses = {
  OPEN: { label: 'Pendente', tone: 'warning' },
  PAID: { label: 'Paga', tone: 'success' },
  OVERDUE: { label: 'Vencida', tone: 'danger' },
  WAIVED: { label: 'Isenta', tone: 'neutral' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
} as const;

export function money(cents: number) { return brl.format(cents / 100); }

export function monthLabel(period: string) { return month.format(new Date(`${period}-01T12:00:00Z`)); }

export function financeDate(value?: string) { return value ? date.format(new Date(value)) : '—'; }

export function currentBillingMonth(now = new Date()) {
  const dateParts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo' }).formatToParts(now);
  return `${dateParts.find(({ type }) => type === 'year')?.value}-${dateParts.find(({ type }) => type === 'month')?.value}`;
}

export function previousBillingMonth(period: string) {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

export function tierLabel(tier: { minRevenueCents: number; maxRevenueCents: number | null }) {
  if (tier.maxRevenueCents === null) return `A partir de ${money(tier.minRevenueCents)}`;
  if (tier.minRevenueCents === 0) return `Até ${money(tier.maxRevenueCents)}`;
  return `${money(tier.minRevenueCents)} a ${money(tier.maxRevenueCents)}`;
}

export function saveFinanceFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function downloadFinancePdf(path: string, filename: string) {
  const session = getSession();
  if (!session) throw new Error('Entre na sua conta para baixar o PDF.');
  const response = await fetch(apiUrl(path), { headers: { Authorization: `Bearer ${session.accessToken}` }, cache: 'no-store' });
  if (!response.ok) throw new Error('Não foi possível gerar o PDF.');
  saveFinanceFile(await response.blob(), filename);
}
