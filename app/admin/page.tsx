'use client';

import Link from 'next/link';
import {
  Activity, ArrowUpRight, BadgeDollarSign, Plug, CalendarDays, CircleCheck, CircleMinus, CircleX,
  CreditCard, ListFilter, MessagesSquare, ReceiptText, ShoppingBag, Sparkles, Store, Users, Wallet,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useDashboard } from '../../components/dashboard/DashboardContext';
import { WorkspaceActions } from '../../components/ui/WorkspaceActions';
import { ChartCard } from '../../components/ui/charts';
import { EmptyState, MetricCard, PageHeader, Panel, StatusBadge } from '../../components/ui/dashboard';
import {
  type AdminAnalytics, type AdminAnalyticsFilter, type AdminDatePreset, adminAnalyticsQuery,
  adminCount, adminDateOptions, adminDateRange, changeLabel, chartDate, moneyCents, periodLabel,
} from '../../lib/admin-analytics';

const orderLabels: Record<string, string> = {
  PENDING: 'Para aceitar', ACCEPTED: 'Aceitos', PREPARING: 'Em preparo', READY: 'Prontos',
  DELIVERED_TO_TABLE: 'Entregues na mesa', OUT_FOR_DELIVERY: 'Em entrega',
  COMPLETED: 'Concluídos', REJECTED: 'Recusados', CANCELLED: 'Cancelados',
};
const invoiceLabels: Record<string, string> = {
  OPEN: 'Pendentes', OVERDUE: 'Vencidas', PAID: 'Pagas', WAIVED: 'Isentas', CANCELLED: 'Canceladas',
};

export default function AdminPage() {
  const { request } = useDashboard();
  const [health,report]=useState('');
  async function checkHealth(){
    report('Verificando…');
    try{
      const status=await request<{database:string}>('/health',{signal:AbortSignal.timeout(6000)});
      report(status.database==='ok'?'API e banco respondendo':'Banco sem confirmação');
    }catch{report('Sem resposta da API ou do banco. Confira o serviço e tente novamente.')}
  }
  const [preset, setPreset] = useState<AdminDatePreset>('THIS_MONTH');
  const [draft, setDraft] = useState<AdminAnalyticsFilter>(() => adminDateRange('THIS_MONTH'));
  const [filter, setFilter] = useState(draft);
  const [data, setData] = useState<AdminAnalytics>();
  const [choices, setChoices] = useState<AdminAnalytics['filters']>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const storesInState = choices?.establishments.filter(store => !draft.state || store.state === draft.state) ?? [];
  const cities = [...new Set(storesInState.map(store => store.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const storesInCity = storesInState.filter(store => !draft.city || store.city === draft.city);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    request<AdminAnalytics>('/admin/analytics?' + adminAnalyticsQuery(filter), { signal: controller.signal, cache: 'no-store' })
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setChoices(result.filters);
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os indicadores.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filter, request]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter({ ...draft });
    setFiltersExpanded(false);
  }

  return <section className="space-y-6">
    <PageHeader
      title="Visão geral"
      description="Desempenho dos estabelecimentos, pedidos e receita registrada do Menu Flow."
      actions={<div className="flex flex-wrap gap-2">
        <Link href="/admin/restaurantes" className="mf-button"><Store size={17} aria-hidden="true" /> Estabelecimentos</Link>
        <Link href="/admin/pedidos" className="mf-button"><ShoppingBag size={17} aria-hidden="true" /> Pedidos</Link>
      </div>}
    />

    <WorkspaceActions label="Atalhos administrativos" actions={[
      { href: '/admin/restaurantes', title: 'Lojas', detail: 'Estabelecimentos e ajustes', icon: Store },
      { href: '/admin/cobrancas', title: 'Cobranças e planos', detail: 'Mensalidades e pagamentos', icon: CreditCard },
      { href: '/admin/integracoes', title: 'Integrações', detail: 'Conexões e aplicativos', icon: Plug },
      { href: '/admin/suporte', title: 'Chamados', detail: 'Atendimento dos lojistas', icon: MessagesSquare },
    ]} />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-semibold text-text-secondary" role="status">{health}</span>
      <button className="mf-button" disabled={health==='Verificando…'} onClick={checkHealth}><Activity size={17}/>Verificar serviço</button>
    </div>
    <Panel title="Filtros de análise"  description="Horário de Brasília. Semana de terça a segunda." actions={
      <div className="lg:hidden"><button type="button" className="mf-button" aria-expanded={filtersExpanded} aria-controls="admin-filters" onClick={() => setFiltersExpanded(value => !value)}>
        <ListFilter size={16} aria-hidden="true" /> {filtersExpanded ? 'Ocultar filtros' : 'Abrir filtros'}
      </button></div>
    }>
      <form id="admin-filters" className={`${filtersExpanded ? 'grid' : 'hidden lg:grid'} items-end gap-3 sm:grid-cols-2 xl:grid-cols-5`} onSubmit={apply}>
        <label className="text-sm font-semibold">Período<select className="field" value={preset} onChange={event => {
          const next = event.target.value as AdminDatePreset;
          setPreset(next);
          if (next !== 'CUSTOM') setDraft(value => ({ ...value, ...adminDateRange(next) }));
        }}>{adminDateOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {preset === 'CUSTOM' && <>
          <label className="text-sm font-semibold">Data inicial<input className="field" type="date" required value={draft.start} max={draft.end} onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
          <label className="text-sm font-semibold">Data final<input className="field" type="date" required value={draft.end} min={draft.start} onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
        </>}
        <label className="text-sm font-semibold">Estado<select className="field" value={draft.state ?? ''} onChange={event => setDraft({ ...draft, state: event.target.value, city: '', restaurantId: '' })}>
          <option value="">Todos</option>{choices?.states.map(state => <option key={state}>{state}</option>)}
        </select></label>
        <label className="text-sm font-semibold">Cidade<select className="field" value={draft.city ?? ''} onChange={event => setDraft({ ...draft, city: event.target.value, restaurantId: '' })}>
          <option value="">Todas</option>{cities.map(city => <option key={city}>{city}</option>)}
        </select></label>
        <label className="text-sm font-semibold">Estabelecimento<select className="field" value={draft.restaurantId ?? ''} onChange={event => setDraft({ ...draft, restaurantId: event.target.value })}>
          <option value="">Todas as lojas</option>{storesInCity.map(store => <option value={store.id} key={store.id}>{store.name}</option>)}
        </select></label>
        <button className="mf-button w-full" type="submit"><CalendarDays size={17} aria-hidden="true" /> Aplicar filtros</button>
      </form>
    </Panel>
    {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm font-semibold text-danger">{error}</p>}
    {loading && <div role="status" aria-label="Carregando indicadores" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="mf-card h-32 motion-safe:animate-pulse" />)}
    </div>}
    {!loading && !error && data && <DashboardResults data={data} linkedUsers={Boolean(filter.restaurantId || filter.state || filter.city)} />}
  </section>;
}

function DashboardResults({ data, linkedUsers }: { data: AdminAnalytics; linkedUsers: boolean }) {
  const pending = data.invoiceDueStatuses.find(item => item.status === 'OPEN');
  const overdue = data.invoiceDueStatuses.find(item => item.status === 'OVERDUE');
  const series = (key: keyof AdminAnalytics['current']) => data.daily.map(point => ({ label: chartDate(point.date), value: point[key] }));
  const comparison = (key: keyof AdminAnalytics['current']) => changeLabel(data.current[key], data.previous[key]);
  const byStatus = data.orderStatuses.map(item => ({ label: orderLabels[item.status] ?? item.status, value: item.count }));
  const invoiceSeries = data.invoiceDueStatuses.map(item => ({ label: invoiceLabels[item.status] ?? item.status, value: item.count }));
  const comparedPeriod = periodLabel({ start: data.period.previousStart, end: data.period.previousEnd });

  return <>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <StatusBadge>{periodLabel(data.period)}</StatusBadge>
      <span className="text-text-secondary">Comparação com {comparedPeriod}</span>
    </div>
    <div className="grid gap-3 mf-metric-grid">
      <MetricCard label="Faturamento dos estabelecimentos" value={moneyCents(data.current.merchantVolumeCents)} icon={<Activity size={19} />} detail={comparison('merchantVolumeCents')} />
      <MetricCard label="Receita registrada do Menu Flow" value={moneyCents(data.current.monthlyPaidCents)} icon={<Wallet size={19} />} detail={comparison('monthlyPaidCents')} />
      <MetricCard label="Taxa de desenvolvimento acumulada" value={moneyCents(data.current.developmentFeeCents)} icon={<BadgeDollarSign size={19} />} detail={adminCount(data.current.developmentFeeOrders) + ' pedidos concluídos com taxa'} />
      <MetricCard label="Pedidos registrados" value={adminCount(data.current.placedOrders)} icon={<ShoppingBag size={19} />} detail={comparison('placedOrders')} />
    </div>

    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard title="Evolução dos pedidos" description="Registros por dia, no período selecionado." data={series('placedOrders')} variant="line" format={adminCount} />
      <ChartCard title="Faturamento dos estabelecimentos" description="Pedidos concluídos e mesas encerradas. As taxas da plataforma são deduzidas." data={series('merchantVolumeCents')} variant="line" format={moneyCents} />
      <ChartCard title="Receita registrada do Menu Flow" description="Mensalidades baixadas no período, agrupadas pela data do pagamento." data={series('monthlyPaidCents')} variant="line" format={moneyCents} />
      <ChartCard title="Taxas de desenvolvimento por dia" description="Valor histórico gravado em pedidos concluídos." data={series('developmentFeeCents')} format={moneyCents} />
    </div>

    <Panel title="Operação" description="Status atual dos pedidos registrados no intervalo." actions={<Link href="/admin/pedidos" className="mf-button">Ver pedidos <ArrowUpRight size={15} /></Link>}>
      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Pedidos concluídos" value={adminCount(data.current.completedOrders)} icon={<CircleCheck size={19} />} detail={comparison('completedOrders')} />
        <MetricCard label="Pedidos cancelados" value={adminCount(data.current.cancelledOrders)} icon={<CircleX size={19} />} detail={comparison('cancelledOrders')} />
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <ChartCard title="Pedidos por status" data={byStatus} format={adminCount} />
        <ChartCard title="Ranking por volume de pedidos" data={data.orderRanking.map(store => ({ label: store.name, value: store.count }))} format={adminCount} />
      </div>
    </Panel>

    <Panel title="Estabelecimentos" description="Situação atual da base e novos cadastros no período." actions={<Link href="/admin/restaurantes" className="mf-button">Gerenciar lojas <ArrowUpRight size={15} /></Link>}>
      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Estabelecimentos" value={adminCount(data.stores.total)} icon={<Store size={18} />} />
        <MetricCard label="Ativos" value={adminCount(data.stores.active)} icon={<CircleCheck size={18} />} detail="Recebimento de pedidos habilitado" />
        <MetricCard label="Pausados" value={adminCount(data.stores.paused)} icon={<CircleMinus size={18} />} />
        <MetricCard label="Bloqueados" value={adminCount(data.stores.blocked)} icon={<CircleX size={18} />} />
        <MetricCard label="Novos cadastros" value={adminCount(data.current.newStores)} icon={<Store size={18} />} detail={comparison('newStores')} />
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        <ChartCard title="Crescimento da base" data={series('newStores')} variant="line" format={adminCount} />
        <ChartCard title="Lojas por cidade" data={data.stores.byCity.slice(0, 10)} format={adminCount} />
        <ChartCard title="Distribuição por segmento" data={data.stores.byType.slice(0, 10)} format={adminCount} />
      </div>
    </Panel>

    <Panel title="Recebimentos" actions={<Link href="/admin/cobrancas/mensalidades" className="mf-button">Ver mensalidades <ArrowUpRight size={15} /></Link>}>
      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Mensalidades recebidas" value={moneyCents(data.current.monthlyPaidCents)} icon={<CreditCard size={19} />} detail={adminCount(data.current.monthlyPaidCount) + ' pagamentos registrados'} />
        <MetricCard label="Mensalidades pendentes" value={moneyCents(pending?.amountCents ?? 0)} icon={<ReceiptText size={19} />} detail={adminCount(pending?.count ?? 0) + ' com vencimento no período'} />
        <MetricCard label="Mensalidades vencidas" value={moneyCents(overdue?.amountCents ?? 0)} icon={<CalendarDays size={19} />} detail={adminCount(overdue?.count ?? 0) + ' com vencimento no período'} />
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <ChartCard title="Mensalidades por situação" description="Cobranças que vencem no período, por status atual." data={invoiceSeries} format={adminCount} />
        <EmptyState title="Repasses da taxa de desenvolvimento" description="Os valores recebidos e pendentes de repasse estão indisponíveis. O sistema registra a taxa gravada nos pedidos." action={<Link href="/admin/taxa-de-desenvolvimento" className="mf-button">Consultar taxas <ArrowUpRight size={15} /></Link>} />
      </div>
    </Panel>

    <div className="grid gap-3 mf-metric-grid">
      <MetricCard label={linkedUsers ? 'Usuários vinculados aos estabelecimentos' : 'Usuários cadastrados'} value={adminCount(data.users)} icon={<Users size={19} />} />
      <MetricCard label="Lojas com WhatsApp conectado" value={adminCount(data.whatsappConnected)} icon={<MessagesSquare size={19} />} />
      <MetricCard label="Lojas com IA habilitada" value={adminCount(data.aiConfigured)} icon={<Sparkles size={19} />} detail="Configuração por estabelecimento" />
    </div>
  </>;
}
