'use client';
import {CourierProgress} from '../../../components/couriers/Progress';

import Link from 'next/link';
import { ArrowUpRight, CalendarDays, CircleCheck, Clock3, Search, ShoppingBag, Truck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { useOrderSocket } from '../../../lib/order-socket';
import { BackgroundRefresh } from '../../../lib/background-refresh';

type Order = {
  _id: string;
  orderNumber?: string;
  publicToken?: string;
  courierStage?:string; deliveryCode?:string;
  status: string;
  fulfillment: string;
  createdAt?: string;
  totalCents?: number;
  total?: number;
  restaurantId?: { slug?:string;name?: string; tradeName?: string } | string;
  items?: Array<{ productId?:string;productName: string; quantity: number;addons?:{name:string}[] }>;
};

const labels: Record<string, string> = {
  PENDING: 'Aguardando aceitação',
  PENDING_TABLE_APPROVAL: 'Aguardando aprovação da equipe',
  ACCEPTED: 'Aceito',
  PREPARING: 'Em preparo',
  READY: 'Pronto',
  DELIVERED_TO_TABLE: 'Entregue à mesa',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  COMPLETED: 'Concluído',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado',
};

const filters = [
  ['all', 'Todos'],
  ['active', 'Em andamento'],
  ['completed', 'Concluídos'],
  ['cancelled', 'Cancelados ou recusados'],
] as const;

type Filter = typeof filters[number][0];
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function groupOf(status: string): Exclude<Filter, 'all'> {
  if (status === 'COMPLETED') return 'completed';
  if (status === 'CANCELLED' || status === 'REJECTED') return 'cancelled';
  return 'active';
}

export default function Page() {
  const { request } = useDashboard();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const refresh = useRef(new BackgroundRefresh());

  const load = useCallback((afterCurrent = false) => refresh.current.run('customer-orders', async ({ signal, isCurrent }) => {
    try {
      const result = await request<Order[]>('/customer/orders', { signal });
      if (!isCurrent()) return;
      setOrders(result);
      setLoaded(true);
      setError('');
    } catch (failure) {
      if (isCurrent()) setError(failure instanceof Error ? failure.message : 'Não foi possível carregar seus pedidos.');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, afterCurrent), [request]);

  useEffect(() => {
    setLoading(true); setLoaded(false); setOrders([]); setError('');
    void load();
    return () => refresh.current.cancel();
  }, [load]);
  useOrderSocket(useCallback(() => { void load(true); }, [load]), 'CUSTOMER');

  const counts = {
    all: orders.length,
    active: orders.filter((order) => groupOf(order.status) === 'active').length,
    completed: orders.filter((order) => groupOf(order.status) === 'completed').length,
  };
  const term = query.trim().toLocaleLowerCase('pt-BR');
  const displayed = orders.filter((order) => {
    if (filter !== 'all' && filter !== groupOf(order.status)) return false;
    return !term || [order.orderNumber, storeName(order), ...(order.items ?? []).map((item) => item.productName)]
      .some((value) => value?.toLocaleLowerCase('pt-BR').includes(term));
  });

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Meus pedidos" description="Acompanhe o andamento e consulte seu histórico de compras." />

      {error && loaded && <div role="status" className="mf-card flex flex-wrap items-center justify-between gap-3 border-warning/40 p-4 text-sm">
        <p className="min-w-0 flex-1">Não foi possível atualizar seus pedidos. Exibindo os últimos dados recebidos.</p>
        <button type="button" className="mf-button" onClick={() => void load(true)}>Atualizar pedidos</button>
      </div>}

      {!loading && loaded && (
        <div className="grid gap-3 mf-metric-grid">
          <MetricCard label="Pedidos no histórico" value={counts.all} icon={<ShoppingBag size={19} />} />
          <MetricCard label="Em andamento" value={counts.active} icon={<Clock3 size={19} />} />
          <MetricCard label="Concluídos" value={counts.completed} icon={<CircleCheck size={19} />} />
        </div>
      )}

      {orders.length > 0 && (
        <div className="mf-card flex flex-col gap-4 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar pedidos por situação">
            {filters.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={filter === value} className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${filter === value ? 'bg-lime text-[#0F141A]' : 'bg-background text-text-secondary hover:text-text-primary'}`} onClick={() => setFilter(value)}>{label}</button>
            ))}
          </div>
          <label className="relative block w-full xl:w-72">
            <span className="sr-only">Pesquisar no histórico</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-secondary" />
            <input className="field !mt-0 !min-h-10 !py-2 !pl-9 text-sm" placeholder="Pedido, loja ou produto" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </div>
      )}

      {loading ? (
        <LoadingState label="Carregando pedidos" />
      ) : error && !loaded ? (
        <ErrorState description={error} retry={() => void load(true)} />
      ) : displayed.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {displayed.map((order) => <OrderCard key={order._id} order={order} />)}
        </div>
      ) : (
        <Panel><EmptyState
          title={orders.length ? 'Nenhum pedido encontrado' : 'Você ainda não tem pedidos'}
          description={orders.length ? 'Experimente buscar outro termo ou selecionar outro filtro.' : 'Seus próximos pedidos aparecerão aqui.'}
          action={!orders.length && <Link href="/#explorar" className="mf-button mf-button--primary mt-3">Explorar estabelecimentos <ArrowUpRight aria-hidden="true" className="h-4 w-4" /></Link>}
        /></Panel>
      )}
    </section>
  );
}

function storeName(order: Order) {
  if (typeof order.restaurantId !== 'object' || !order.restaurantId) return '';
  return order.restaurantId.tradeName || order.restaurantId.name || '';
}

function OrderCard({ order }: { order: Order }) {
  const group = groupOf(order.status);
  const timestamp = order.createdAt ? new Date(order.createdAt) : null;
  const total = order.totalCents === undefined ? order.total : order.totalCents / 100;
  const fulfillment = order.fulfillment === 'DELIVERY' ? 'Entrega' : order.fulfillment === 'TABLE' ? 'Mesa' : 'Retirada';
  const HeadingIcon = order.fulfillment === 'DELIVERY' ? Truck : ShoppingBag;
  const itemCount = (order.items ?? []).reduce((count, item) => count + item.quantity, 0);
  const store = storeName(order);
  const slug=typeof order.restaurantId==='object'?order.restaurantId?.slug:undefined;
  const [repeatError,fail]=useState('');
  function repeat(){
    if(!slug||!order.items?.length||!/^[a-z0-9-]+$/i.test(slug))return;
    try{
      const key='menu-flow-cart:'+slug;
      const stored=JSON.parse(sessionStorage.getItem(key)??'[]');
      if(stored.length||sessionStorage.getItem('menu-flow-checkout-attempt:'+slug)){
        fail('Você já tem um carrinho ou uma confirmação em andamento. Confira a loja antes de repetir.');return;
      }
      // Resolve add-ons against the current menu. Never replay a previous checkout or price.
      const draft=order.items.map(item=>({productId:item.productId,quantity:item.quantity,addonNames:item.addons?.map(a=>a.name)}));
      sessionStorage.setItem(key,JSON.stringify(draft));
      location.assign('/'+encodeURIComponent(slug));
    }catch{fail('Para repetir o pedido, permita o armazenamento no navegador.')}
  }

  return (
    <article className="mf-card flex min-w-0 flex-col p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-background text-success"><HeadingIcon aria-hidden="true" className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h2 className="break-words font-bold text-text-primary">{store || 'Pedido'}{!store && order.orderNumber ? ` #${order.orderNumber}` : ''}</h2>
            {store && order.orderNumber && <p className="mt-1 text-sm text-text-secondary">#{order.orderNumber}</p>}
          </div>
        </div>
        <StatusBadge tone={group === 'completed' ? 'success' : group === 'cancelled' ? 'danger' : 'info'}>{labels[order.status] ?? order.status}</StatusBadge><CourierProgress order={order}/>
      </header>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 pb-4 text-sm text-text-secondary">
        {timestamp && Number.isFinite(timestamp.valueOf()) && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden="true" className="h-4 w-4" /><time dateTime={timestamp.toISOString()}>{dateTime.format(timestamp)}</time></span>}
        <span>{fulfillment}</span>
        {itemCount > 0 && <span>{itemCount} {itemCount === 1 ? 'item' : 'itens'}</span>}
      </div>
      <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        {typeof total === 'number' && Number.isFinite(total) && <span className="text-lg font-extrabold tabular-nums text-text-primary">{money.format(total)}</span>}
        {slug&&group==='completed'&&order.fulfillment!=='TABLE'&&!!order.items?.length&&<button className="mf-button" onClick={repeat}>Repetir pedido</button>}
        {repeatError&&<p role="alert">{repeatError} <Link href={'/'+slug} className="underline">Abrir cardápio</Link></p>}
        {order.orderNumber && order.publicToken && <Link href={`/acompanhar/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.publicToken)}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:border-success">Acompanhar pedido <ArrowUpRight aria-hidden="true" className="h-4 w-4" /></Link>}
      </footer>
    </article>
  );
}
