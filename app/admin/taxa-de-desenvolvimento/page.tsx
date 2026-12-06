'use client';

import { BadgePercent, CalendarDays, ClipboardList, History, Save, WalletCards } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { FinanceNavigation } from '../../../components/finance/FinanceNavigation';
import { ChartCard } from '../../../components/ui/charts';
import { DataTable, EmptyState, MetricCard, PageHeader, Pagination, Panel } from '../../../components/ui/dashboard';
import { currentTuesdayMondayRange } from '../../../lib/date-range';
import { formatDevelopmentFee, parseDevelopmentFeeCents } from '../../../lib/development-fee';
import { money } from '../../../lib/finance-display';

type FeeChange = {
  revision: number;
  previousAmountCents: number;
  amountCents: number;
  changedAt: string;
  administratorId: string;
  administratorName: string;
};

type FeeSettings = { amountCents: number; history: FeeChange[]; nextBefore: number | null };
type FeeSeries = { orderCount: number; amountCents: number };
type FeeSummary = FeeSeries & {
  daily: Array<FeeSeries & { date: string }>;
  byStore: Array<FeeSeries & { restaurantId: string; name: string }>;
};

const settingsEndpoint = '/billing/settings/development-fee';
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const count = new Intl.NumberFormat('pt-BR');
const dayLabel = (value: string) => value.split('-').reverse().join('/');

export default function Page() {
  const { request } = useDashboard();
  const [settings, setSettings] = useState<FeeSettings>();
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [range, setRange] = useState(currentTuesdayMondayRange);
  const [draft, setDraft] = useState(range);
  const [summary, setSummary] = useState<FeeSummary>();
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [storePage, setStorePage] = useState(1);

  const applySettings = useCallback((result: FeeSettings) => {
    setSettings(result);
    setAmount(formatDevelopmentFee(result.amountCents, 'input'));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      applySettings(await request<FeeSettings>(settingsEndpoint));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a taxa de desenvolvimento.');
    } finally {
      setLoading(false);
    }
  }, [applySettings, request]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryLoading(true);
    setSummary(undefined);
    setSummaryError('');
    const search = new URLSearchParams({ start: range.start, end: range.end });
    request<{ developmentFees: FeeSummary }>(`/admin/analytics?${search}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setSummary(result.developmentFees); })
      .catch((cause) => { if (!controller.signal.aborted) setSummaryError(cause instanceof Error ? cause.message : 'Não foi possível carregar os pedidos.'); })
      .finally(() => { if (!controller.signal.aborted) setSummaryLoading(false); });
    return () => controller.abort();
  }, [range, request]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !settings) return;
    setError('');
    setMessage('');
    const amountCents = parseDevelopmentFeeCents(amount);
    if (amountCents === null) {
      setError('Informe um valor em reais com até duas casas decimais.');
      return;
    }
    setBusy(true);
    try {
      applySettings(await request<FeeSettings>(settingsEndpoint, { method: 'PATCH', body: JSON.stringify({ amountCents }) }));
      setMessage('Valor global atualizado.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o valor global.');
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (busy || !settings || settings.nextBefore === null) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await request<FeeSettings>(`${settingsEndpoint}?before=${settings.nextBefore}`);
      setSettings({ ...settings, history: [...settings.history, ...next.history], nextBefore: next.nextBefore });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar mais alterações.');
    } finally {
      setBusy(false);
    }
  }

  function changeRange(next = draft) {
    if (!next.start || !next.end || next.start > next.end) { setFilterError('Informe um período válido.'); return; }
    setFilterError('');
    setStorePage(1);
    setDraft(next);
    setRange(next);
  }

  const weekly = useMemo(() => {
    const periods = new Map<string, FeeSeries & { start: string; end: string }>();
    for (const item of summary?.daily ?? []) {
      const span = currentTuesdayMondayRange(new Date(`${item.date}T12:00:00`));
      const period = periods.get(span.start) ?? { ...span, orderCount: 0, amountCents: 0 };
      period.orderCount += item.orderCount;
      period.amountCents += item.amountCents;
      periods.set(span.start, period);
    }
    return [...periods.values()].reverse();
  }, [summary]);

  const stores = summary?.byStore ?? [];
  const storePageSize = 12;
  const storePages = Math.ceil(stores.length / storePageSize);
  const visibleStores = stores.slice((storePage - 1) * storePageSize, storePage * storePageSize);

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Taxa de desenvolvimento" description="Configure o valor por pedido e acompanhe as taxas registradas nos pedidos concluídos." />
      <FinanceNavigation scope="admin" current="/admin/taxa-de-desenvolvimento" />

      <Panel title="Período de apuração" description="Os valores registrados correspondem ao momento da conclusão de cada pedido.">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); changeRange(); }}>
          <label className="w-full text-sm font-semibold sm:w-auto">Data inicial<input type="date" className="field" value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} required /></label>
          <label className="w-full text-sm font-semibold sm:w-auto">Data final<input type="date" className="field" value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} required /></label>
          <button type="submit" className="mf-button">Aplicar período</button>
          <button type="button" className="mf-button" onClick={() => changeRange(currentTuesdayMondayRange())}><CalendarDays size={16} aria-hidden="true" /> Terça a segunda</button>
        </form>
        {filterError && <p className="mt-3 text-sm text-danger" role="alert">{filterError}</p>}
        {summaryError && <p className="mt-3 text-sm text-danger" role="alert">{summaryError}</p>}
        {summaryLoading && <p className="mt-3 text-sm text-text-secondary" role="status">Carregando taxas do período…</p>}
      </Panel>

      <div className="grid gap-3 md:grid-cols-3">
        <MetricCard label="Valor unitário vigente" icon={<BadgePercent size={19} />} value={settings ? formatDevelopmentFee(settings.amountCents) : '—'} />
        <MetricCard label="Pedidos sujeitos à taxa" icon={<ClipboardList size={19} />} value={summary ? count.format(summary.orderCount) : '—'} detail="Pedidos concluídos com taxa registrada" />
        <MetricCard label="Taxas acumuladas" icon={<WalletCards size={19} />} value={summary ? money(summary.amountCents) : '—'} detail="Soma dos valores registrados nos pedidos" />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <ChartCard title="Taxas registradas por dia" description={`${dayLabel(range.start)} a ${dayLabel(range.end)}`} variant="line" format={money} data={(summary?.daily ?? []).map((day) => ({ label: dayLabel(day.date).slice(0, 5), value: day.amountCents }))} />
        <Panel title="Valor global" description="Aplicado em novas compras nos estabelecimentos com cobrança ativa.">
          {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
          {message && <p role="status" className="mb-3 text-sm text-success">{message}</p>}
          {loading ? <p role="status" className="text-sm text-text-secondary">Carregando configuração…</p> : settings ? (
            <form onSubmit={save} className="space-y-3">
              <label className="block text-sm font-semibold">Valor por pedido (R$)<input required className="field" inputMode="decimal" value={amount} disabled={busy} onChange={(event) => setAmount(event.target.value)} /></label>
              <button type="submit" disabled={busy} className="mf-button mf-button--primary"><Save size={17} aria-hidden="true" /> Salvar valor global</button>
            </form>
          ) : <button type="button" onClick={() => void load()} className="mf-button">Tentar novamente</button>}
        </Panel>
      </div>

      <Panel title="Taxas por estabelecimento">
        {visibleStores.length ? (
          <>
            <DataTable caption="Taxas por estabelecimento">
              <thead><tr><th scope="col">Estabelecimento</th><th scope="col" className="text-right">Pedidos</th><th scope="col" className="text-right">Total registrado</th></tr></thead>
              <tbody>{visibleStores.map((store) => <tr key={store.restaurantId}><th scope="row" className="text-left font-semibold">{store.name}</th><td className="text-right tabular-nums">{count.format(store.orderCount)}</td><td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(store.amountCents)}</td></tr>)}</tbody>
            </DataTable>
            <Pagination page={storePage} pages={storePages} onPageChange={setStorePage} label="Páginas de estabelecimentos" />
          </>
        ) : !summaryLoading && !summaryError && <EmptyState title="Nenhuma taxa no período" description="Taxas registradas aparecem após a conclusão dos pedidos." />}
      </Panel>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Registro semanal" description="Agrupado de terça a segunda, limitado ao período selecionado.">
          <DataTable caption="Taxas registradas por semana">
            <thead><tr><th scope="col">Semana</th><th scope="col" className="text-right">Pedidos</th><th scope="col" className="text-right">Registrado</th></tr></thead>
            <tbody>{weekly.map((week) => <tr key={week.start}><td>{dayLabel(week.start)} a {dayLabel(week.end)}</td><td className="text-right tabular-nums">{count.format(week.orderCount)}</td><td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(week.amountCents)}</td></tr>)}</tbody>
          </DataTable>
        </Panel>
        <Panel title="Repasses" description="A plataforma ainda não registra a liquidação das taxas.">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4"><dt className="text-sm text-text-secondary">Pendentes de repasse</dt><dd className="mt-1 font-semibold">Indisponível</dd></div>
            <div className="rounded-xl border border-border p-4"><dt className="text-sm text-text-secondary">Recebidos</dt><dd className="mt-1 font-semibold">Indisponível</dd></div>
          </dl>
        </Panel>
      </div>

      {settings && <Panel title="Histórico de alterações" actions={<History size={20} aria-hidden="true" />}>
        {settings.history.length ? (
          <DataTable caption="Alterações no valor global da taxa">
            <thead><tr><th scope="col">Data</th><th scope="col">Administrador</th><th scope="col" className="text-right">Valor anterior</th><th scope="col" className="text-right">Novo valor</th></tr></thead>
            <tbody>{settings.history.map((change) => <tr key={change.revision}><td className="whitespace-nowrap"><time dateTime={change.changedAt}>{dateFormat.format(new Date(change.changedAt))}</time></td><td>{change.administratorName || change.administratorId}</td><td className="whitespace-nowrap text-right tabular-nums">{formatDevelopmentFee(change.previousAmountCents)}</td><td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatDevelopmentFee(change.amountCents)}</td></tr>)}</tbody>
          </DataTable>
        ) : <EmptyState title="Nenhuma alteração registrada" />}
        {settings.nextBefore !== null && <button type="button" disabled={busy} onClick={() => void loadMore()} className="mf-button mt-3">Carregar mais</button>}
      </Panel>}
    </section>
  );
}
