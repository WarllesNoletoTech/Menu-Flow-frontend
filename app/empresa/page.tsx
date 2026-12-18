'use client';

import { ArrowUpRight, BarChart3, CircleAlert, Clock3, ReceiptText, ShoppingBag, Store, Wallet, UtensilsCrossed, Users, Bike, BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useEmpresa } from '../../components/empresa/EmpresaContext';
import { WorkspaceActions } from '../../components/ui/WorkspaceActions';
import { ChartCard } from '../../components/ui/charts';
import { EmptyState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../../components/ui/dashboard';
import type { DateRange } from '../../lib/date-range';
import { count, dateAtShop, dateLabel, merchantPeriods, money, numberOfDays, precedingRange, presetRange, salesTrend, timeAtShop, type MerchantPeriod, type MerchantSales } from '../../lib/merchant-insights';
import { useOrderSocket } from '../../lib/order-socket';
import { paymentMethodLabel } from '../../lib/payment-methods';

type Bucket<T = string> = { _id: T; count: number };
type RecentOrder = { _id: string; orderNumber?: string; customerName: string; status: string; createdAt: string; total?: number; totalCents?: number; fulfillment: string };
type Live = { recent: RecentOrder[]; statuses: Bucket[]; tables: { total: number; occupied: number }; availableProducts: number; employeeCount: number };
type Activity = { statuses: Bucket[]; fulfillment: Bucket[]; hourly: Bucket<number>[]; weekdays: Bucket<number>[]; customers: { total: number; recurring: number } };
type Breakdown = 'payments' | 'categories' | 'hourly' | 'weekdays' | 'waiters';
const orderLabels: Record<string, string> = {
  PENDING: 'Para aceitar', ACCEPTED: 'Aceito', PREPARING: 'Em preparo', READY: 'Pronto',
  DELIVERED_TO_TABLE: 'Entregue à mesa', OUT_FOR_DELIVERY: 'Saiu para entrega',
  COMPLETED: 'Concluído', REJECTED: 'Recusado', CANCELLED: 'Cancelado',
};
const fulfillmentLabels: Record<string, string> = { DELIVERY: 'Entrega', PICKUP: 'Retirada', TABLE: 'Mesa' };
const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const breakdowns: Record<Breakdown, string> = { payments: 'Pagamentos', categories: 'Categorias', hourly: 'Horários', weekdays: 'Dias da semana', waiters: 'Garçons' };
const lookup = <T,>(buckets: Bucket<T>[], key: T) => buckets.find(item => item._id === key)?.count ?? 0;
const valueOrDash = (value: number | undefined, format = count) => value === undefined ? '—' : format(value);

export default function EmpresaPage() {
  const { establishment, developmentSettings, settings, request } = useEmpresa();
  const timezone = establishment?.timezone ?? 'America/Sao_Paulo';
  const [today, setToday] = useState(() => dateAtShop(timezone));
  const [preset, setPreset] = useState<MerchantPeriod>('week');
  const [customRange, setCustomRange] = useState<DateRange>(() => presetRange('week', today));
  const [draft, setDraft] = useState(customRange);
  const [rangeError, setRangeError] = useState('');
  const [activity, setActivity] = useState<Activity>();
  const [sales, setSales] = useState<MerchantSales>();
  const [comparison, setComparison] = useState<MerchantSales>();
  const [live, setLive] = useState<Live>();
  const [liveError, setLiveError] = useState(false);
  const [failed, setFailed] = useState({ activity: false, sales: false });
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [group, setGroup] = useState<'day' | 'week' | 'month'>('day');
  const [breakdown, setBreakdown] = useState<Breakdown>('payments');
  const liveRequest = useRef<AbortController | undefined>(undefined);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const range = preset === 'custom' ? customRange : presetRange(preset, today);
  const { start, end } = range;
  const shopId = establishment?._id;

  useEffect(() => {
    const update = () => setToday(dateAtShop(timezone));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  const loadLive = useCallback(async () => {
    if (!shopId) return;
    liveRequest.current?.abort();
    const controller = new AbortController();
    liveRequest.current = controller;
    try {
      const result = await request<Live>('/restaurants/me/overview/live', { signal: controller.signal });
      if (!controller.signal.aborted) { setLive(result); setLiveError(false); }
    } catch {
      if (!controller.signal.aborted) setLiveError(true);
    }
  }, [request, shopId]);

  useEffect(() => {
    void loadLive();
    return () => {
      liveRequest.current?.abort();
      clearTimeout(liveTimer.current);
    };
  }, [loadLive, revision]);

  useOrderSocket(useCallback(() => {
    clearTimeout(liveTimer.current);
    liveTimer.current = setTimeout(() => void loadLive(), 450);
  }, [loadLive]));

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();
    const previous = precedingRange({ start, end });
    const query = (period: DateRange) => new URLSearchParams(period).toString();
    const init = { signal: controller.signal };
    setActivity(undefined);
    setSales(undefined);
    setComparison(undefined);
    setFailed({ activity: false, sales: false });
    setLoading(true);

    void Promise.allSettled([
      request<Activity>(`/restaurants/me/overview?${query({ start, end })}`, init),
      request<MerchantSales>(`/billing/me/sales-report?${query({ start, end })}`, init),
      request<MerchantSales>(`/billing/me/sales-report?${query(previous)}`, init),
    ]).then(([period, currentSales, previousSales]) => {
      if (controller.signal.aborted) return;
      if (period.status === 'fulfilled') setActivity(period.value);
      if (currentSales.status === 'fulfilled') setSales(currentSales.value);
      if (previousSales.status === 'fulfilled') setComparison(previousSales.value);
      setFailed({ activity: period.status === 'rejected', sales: currentSales.status === 'rejected' });
      setLoading(false);
    });
    return () => controller.abort();
  }, [end, request, revision, shopId, start]);

  function applyRange(event: FormEvent) {
    event.preventDefault();
    const days = numberOfDays(draft);
    if (!Number.isInteger(days) || days < 1 || days > 31 || draft.end > today) {
      setRangeError('Escolha datas até hoje, com um intervalo de 1 a 31 dias.');
      return;
    }
    setRangeError('');
    setCustomRange(draft);
  }

  const salesMetrics = sales?.salesMetrics;
  const periodStatuses = activity?.statuses ?? [];
  const liveStatuses = live?.statuses ?? [];
  const pending = lookup(liveStatuses, 'PENDING');
  const progressing = ['ACCEPTED', 'PREPARING', 'READY', 'DELIVERED_TO_TABLE', 'OUT_FOR_DELIVERY'].reduce((sum, status) => sum + lookup(liveStatuses, status), 0);
  const completed = lookup(periodStatuses, 'COMPLETED');
  const canceled = lookup(periodStatuses, 'REJECTED') + lookup(periodStatuses, 'CANCELLED');
  const salesChange = salesMetrics && comparison ? variation(salesMetrics.grossSalesCents, comparison.salesMetrics.grossSalesCents) : undefined;
  const available = establishment?.canAcceptOrdersNow;
  const productCount = sales?.details.products.reduce((sum, product) => sum + product.quantity, 0);
  const trend = sales ? salesTrend(sales.details.daily, range, group) : [];
  const distribution = activity?.fulfillment.map(item => ({ label: fulfillmentLabels[item._id] ?? item._id, value: item.count })) ?? [];
  const detail = chartBreakdown(breakdown, sales, activity);

  return <section className="space-y-5 pb-8">
    <PageHeader
      title="Visão geral"
      description={`Acompanhe as vendas e a operação de ${establishment?.tradeName || establishment?.name || 'sua loja'}.`}
      actions={<Link href="/empresa/pedidos" className="mf-button mf-button--primary">Ver pedidos <ArrowUpRight size={16} /></Link>}
    />

    <WorkspaceActions label="Atalhos da operação" actions={[
      { href: '/empresa/pedidos?status=pending', title: 'Novos pedidos', detail: live ? `${count(pending)} para aceitar` : 'Ver fila de pedidos', icon: ShoppingBag },
      { href: '/empresa/pedidos?status=in-progress', title: 'Em preparo', detail: live ? `${count(lookup(liveStatuses,'PREPARING'))} em preparo · ${count(lookup(liveStatuses,'READY'))} prontos` : 'Acompanhar produção', icon: ReceiptText },
      ...(settings?.tableServiceEnabled ? [{ href: '/empresa/mesas', title: 'Mesas e caixa', detail: 'Atendimento presencial', icon: UtensilsCrossed }] : []),
      { href: '/empresa/entregadores', title: 'Entregas', detail: 'Acompanhar operação', icon: Bike },
      { href: '/empresa/cardapio', title: 'Cardápio', detail: 'Produtos e preços', icon: BookOpen },
      { href: '/empresa/funcionarios', title: 'Equipe e acessos', detail: 'Gerenciar funcionários', icon: Users },
    ]} />
    <div className="mf-card flex flex-wrap items-end justify-between gap-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          Período
          <select className="field !mt-0 !w-auto" value={preset} onChange={event => { setRangeError(''); setPreset(event.target.value as MerchantPeriod); }}>
            {Object.entries(merchantPeriods).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>
        <span className="text-sm text-stone-500">{dateLabel(start)} a {dateLabel(end)}{preset === 'week' || preset === 'lastWeek' ? ' · Terça a segunda' : ''}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">Faturamento por
          <select className="field !mt-0 !w-auto" value={group} onChange={event => setGroup(event.target.value as typeof group)}>
            <option value="day">Dia</option><option value="week">Semana</option><option value="month">Mês</option>
          </select>
        </label>
        <button className="mf-button" type="button" onClick={() => setRevision(value => value + 1)}>Atualizar dados</button>
      </div>
      {preset === 'custom' && <form onSubmit={applyRange} className="flex w-full flex-wrap items-end gap-3 border-t border-border pt-3">
        <label className="text-sm font-semibold">Início<input type="date" className="field" required max={today} value={draft.start} onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
        <label className="text-sm font-semibold">Fim<input type="date" className="field" required max={today} value={draft.end} onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
        <button type="submit" className="mf-button">Aplicar período</button>
        {rangeError && <p role="alert" className="w-full text-sm text-danger">{rangeError}</p>}
      </form>}
    </div>

    {(failed.activity || failed.sales || liveError) && <p role="alert" className="flex gap-2 rounded-xl border border-danger/25 bg-danger/10 p-3 text-sm text-danger"><CircleAlert size={18} className="shrink-0" /> Alguns indicadores ficaram indisponíveis. Use Atualizar dados para tentar novamente.</p>}

    <div className="grid gap-3 mf-metric-grid">
      <MetricCard label="Faturamento" value={valueOrDash(salesMetrics?.grossSalesCents, money)} icon={<BarChart3 size={19} />} detail={salesChange ?? 'Vendas da loja no período'} />
      <MetricCard label="Total de pedidos" value={valueOrDash(activity && periodStatuses.reduce((sum, item) => sum + item.count, 0))} icon={<ShoppingBag size={19} />} detail="Pedidos criados no período" />
      <MetricCard label="Ticket médio" value={valueOrDash(salesMetrics?.averageTicketCents, money)} icon={<Wallet size={19} />} detail="Por venda finalizada" />
      <MetricCard label="Pedidos finalizados" value={valueOrDash(activity && completed)} icon={<ReceiptText size={19} />} detail="Pedidos do período marcados como concluídos" />
    </div>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      {loading ? <Panel title="Faturamento no período"><LoadingState label="Carregando faturamento" /></Panel>
        : <ChartCard title="Faturamento no período" description="Vendas concluídas e mesas fechadas, descontadas as taxas da plataforma." data={trend} format={money} />}
      <Panel title="Fila de pedidos" description="A operação em tempo real">
        <div className="divide-y divide-border">
          <LiveRow label="Para aceitar" value={valueOrDash(live && pending)} />
          <LiveRow label="Em andamento" value={valueOrDash(live && progressing)} />
          <LiveRow label="Em preparo" value={valueOrDash(live && lookup(liveStatuses, 'PREPARING'))} />
          <LiveRow label="Prontos" value={valueOrDash(live && lookup(liveStatuses, 'READY'))} />
          <LiveRow label="Saiu para entrega" value={valueOrDash(live && lookup(liveStatuses, 'OUT_FOR_DELIVERY'))} />
          <LiveRow label="Cancelados no período" value={valueOrDash(activity && canceled)} />
        </div>
        <Link href="/empresa/pedidos?status=pending" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">Abrir fila <ArrowUpRight size={15} /></Link>
      </Panel>
    </div>

    <Panel title="Pedidos recentes" description="Últimos pedidos desta loja" actions={<Link href="/empresa/pedidos" className="text-sm font-semibold text-primary hover:underline">Ver todos</Link>}>
      {!live ? <p role="status" className="py-6 text-sm text-stone-500">{liveError ? 'Não foi possível carregar os pedidos.' : 'Carregando pedidos…'}</p>
        : live.recent.length === 0 ? <EmptyState title="Nenhum pedido recebido" description="Os novos pedidos aparecerão aqui automaticamente." />
          : <div className="divide-y divide-border">{live.recent.map(order => <RecentRow key={order._id} order={order} timezone={timezone} />)}</div>}
    </Panel>

    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Análise de vendas" description="Explore os dados do período selecionado.">
        <div className="mb-4 flex flex-wrap gap-1.5">
          {Object.entries(breakdowns).map(([key, label]) => <button key={key} type="button" onClick={() => setBreakdown(key as Breakdown)} aria-pressed={breakdown === key} className={`rounded-lg px-3 py-2 text-xs font-bold ${breakdown === key ? 'bg-lime text-[#0F141A]' : 'border border-border hover:bg-background'}`}>{label}</button>)}
        </div>
        <ChartCard title={detail.title} data={detail.data} format={detail.format} />
      </Panel>
      <div className="min-w-0 space-y-5">
        <ChartCard title="Pedidos por modalidade" description="Entrega, retirada e mesa registradas no pedido." data={distribution} format={count} />
        {salesMetrics && comparison && <ChartCard title="Comparação de faturamento" description="Períodos com a mesma quantidade de dias." data={[
          { label: 'Período anterior', value: comparison.salesMetrics.grossSalesCents },
          { label: 'Período selecionado', value: salesMetrics.grossSalesCents },
        ]} format={money} />}
        <Panel title="Distribuição por status" description="Estado atual dos pedidos criados no período.">
          <div className="grid grid-cols-2 gap-2">{Object.entries(orderLabels).map(([status, label]) => <div key={status} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs sm:text-sm"><span>{label}</span><strong>{valueOrDash(activity && lookup(periodStatuses, status))}</strong></div>)}</div>
        </Panel>
      </div>
    </div>

    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Produtos mais vendidos" description="Quantidade registrada nas vendas concluídas" actions={<Link href="/empresa/cardapio?tab=performance" className="text-sm font-semibold text-primary hover:underline">Ver cardápio</Link>}>
        {sales?.details.products.length ? <ol className="space-y-1">{sales.details.products.slice(0, 6).map((item, index) => <li key={`${item.productName}-${index}`} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0"><div className="min-w-0 text-sm"><strong className="mr-2 text-stone-500">{index + 1}.</strong>{item.productName}</div><strong className="shrink-0 text-sm">{count(item.quantity)} un.</strong></li>)}</ol>
          : <p className="py-3 text-sm text-stone-500">{loading ? 'Carregando produtos…' : sales ? 'Nenhuma venda de produto no período.' : 'Dados indisponíveis.'}</p>}
      </Panel>
      <Panel title="Relacionamento e operação" description="Clientes identificados em pedidos digitais concluídos dentro do período.">
        <div className="divide-y divide-border">
          <LiveRow label="Clientes atendidos" value={valueOrDash(activity?.customers.total)} />
          <LiveRow label="Clientes com 2 ou mais pedidos" value={valueOrDash(activity?.customers.recurring)} />
          <LiveRow label="Produtos vendidos" value={valueOrDash(productCount)} />
          {developmentSettings?.developmentFeeEnabled && <LiveRow label="Taxas de desenvolvimento dos pedidos" value={valueOrDash(salesMetrics?.developmentFeeTotalCents, money)} />}
          {settings?.tableServiceEnabled && <LiveRow label="Mesas atualmente ocupadas" value={live ? `${live.tables.occupied} de ${live.tables.total}` : '—'} />}
        </div>
      </Panel>
    </div>

    <Panel title="Sua loja" actions={<StatusBadge tone={available ? 'success' : 'warning'}>{available ? 'Recebendo pedidos' : 'Pedidos pausados ou fora do horário'}</StatusBadge>}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Shortcut href="/empresa/cardapio" label="Editar cardápio" detail={live ? `${count(live.availableProducts)} produtos disponíveis` : 'Gerenciar produtos'} icon={<ShoppingBag size={19} />} />
        <Shortcut href="/empresa/dados" label="Dados da loja" detail={live ? `${count(live.employeeCount)} pessoas na equipe` : 'Identidade e contato'} icon={<Store size={19} />} />
        <Shortcut href="/empresa/horarios" label="Horários" detail="Consultar ou editar expediente" icon={<Clock3 size={19} />} />
      </div>
    </Panel>
  </section>;
}

function variation(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 'Sem vendas em ambos os períodos' : 'Período anterior sem vendas';
  const change = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format((current - previous) / previous);
  return `${change} vs. mesmo número de dias anteriores`;
}

function chartBreakdown(view: Breakdown, sales?: MerchantSales, activity?: Activity) {
  const best = <T,>(items: T[] | undefined) => items?.slice(0, 8) ?? [];
  switch (view) {
    case 'payments': return { title: 'Vendas por pagamento', format: money, data: best(sales?.details.paymentMethods).map(item => ({ label: paymentMethodLabel(item.method), value: item.salesCents })) };
    case 'categories': return { title: 'Vendas por categoria', format: money, data: best(sales?.details.categories).map(item => ({ label: item.categoryName, value: item.salesCents })) };
    case 'waiters': return { title: 'Vendas por garçom', format: money, data: best(sales?.details.waiters).map(item => ({ label: item.waiterName, value: item.salesCents })) };
    case 'hourly': return { title: 'Pedidos por hora de entrada', format: count, data: activity?.hourly.length ? Array.from({ length: 24 }, (_, hour) => ({ label: `${hour}h`, value: lookup(activity.hourly, hour) })) : [] };
    case 'weekdays': return { title: 'Pedidos por dia da semana', format: count, data: activity?.weekdays.length ? weekdays.map((label, index) => ({ label, value: lookup(activity.weekdays, index + 1) })) : [] };
  }
}

function LiveRow({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="text-stone-600">{label}</span><strong className="text-ink">{value}</strong></div>;
}

function RecentRow({ order, timezone }: { order: RecentOrder; timezone: string }) {
  const tone = ['REJECTED', 'CANCELLED'].includes(order.status) ? 'danger'
    : ['COMPLETED', 'READY'].includes(order.status) ? 'success'
    : order.status === 'PENDING' ? 'warning' : 'info';
  return <Link href="/empresa/pedidos" className="grid min-w-0 gap-2 rounded-lg px-2 py-3 text-sm hover:bg-background sm:grid-cols-[minmax(0,1fr)_8rem_7rem_7rem] sm:items-center">
    <span className="min-w-0"><strong>#{order.orderNumber || order._id.slice(-6)}</strong><span className="ml-2 break-words text-stone-600">{order.customerName || 'Cliente'}</span></span>
    <span className="text-text-secondary">{fulfillmentLabels[order.fulfillment] ?? order.fulfillment} · {timeAtShop(order.createdAt, timezone)}</span>
    <strong>{money(order.totalCents ?? Math.round((order.total ?? 0) * 100))}</strong>
    <span><StatusBadge tone={tone}>{orderLabels[order.status] ?? order.status}</StatusBadge></span>
  </Link>;
}

function Shortcut({ href, label, detail, icon }: { href: string; label: string; detail: string; icon: React.ReactNode }) {
  return <Link href={href} className="flex items-center gap-3 rounded-xl border border-border p-3 hover:bg-background">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden>{icon}</span>
    <span className="min-w-0"><strong className="block text-sm">{label}</strong><small className="block text-stone-600">{detail}</small></span>
  </Link>;
}
