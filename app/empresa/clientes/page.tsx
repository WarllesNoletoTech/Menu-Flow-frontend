'use client';
import { useEffect, useState } from 'react';
import { Users, ShoppingBag, Wallet, UserRound, Repeat } from 'lucide-react';
import { useAuth } from '../../../components/AuthProvider';
import { ChartCard } from '../../../components/ui/charts';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { Dialog, EmptyState, ErrorState, MetricCard, PageHeader, Pagination, Panel, StatusBadge, LoadingState } from '../../../components/ui/dashboard';
import { money } from '../../../lib/finance-display';

type Segment = 'new' | 'returning' | 'inactive';
type Profile = { phone: string; name: string; orders: number; totalCents: number; averageCents: number; firstPurchase: string; lastPurchase: string; segment: Segment };
type List = { summary: { customers: number; returning: number; inactive: number; new: number; orders: number; totalCents: number; averageCents: number }; rows: Profile[]; count: number; page: number; pageSize: number };
type Detail = { profile: Profile; history: { orderId: string; orderNumber?: string; purchasedAt: string; amountCents: number; fulfillment: string; items: {name: string; quantity: number}[]; itemCount: number }[]; favorites: {name: string; quantity: number}[]; count: number; page: number; pageSize: number };
const labels = {new: 'Primeira compra', returning: 'Recorrente', inactive: 'Inativo'} as const;
const tones = {new: 'info', returning: 'success', inactive: 'warning'} as const;
const date = (value: string) => new Date(value).toLocaleDateString('pt-BR', {timeZone: 'America/Belem'});
const phoneLabel = (phone: string) => `(${phone.slice(0,2)}) ${phone.slice(2,-4)}-${phone.slice(-4)}`;
const message = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível consultar.';
const body = (value: object, signal: AbortSignal): RequestInit => ({method: 'POST', body: JSON.stringify(value), signal, cache: 'no-store'});

export default function Page() {
  const {user} = useAuth();
  const {establishment} = useEmpresa();
  if (!user?.restaurantId || user.restaurantId !== establishment?._id) return <LoadingState label="Carregando estabelecimento"/>;
  return <CustomerCrm key={`${user.id}:${user.restaurantId}`} storeId={user.restaurantId}/>;
}

function CustomerCrm({storeId}: {storeId: string}) {
  const {request} = useEmpresa();
  const [input, setInput] = useState(''); const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('all'); const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1); const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<List>(); const [error, setError] = useState('');
  const [selected, setSelected] = useState<string>(); const [detailPage, setDetailPage] = useState(1);
  const [detail, setDetail] = useState<Detail>(); const [detailError, setDetailError] = useState('');
  const [detailRefresh, setDetailRefresh] = useState(0);
  useEffect(() => {
    if (!storeId) return;
    const controller = new AbortController(); setData(undefined); setError('');
    request<List>('/merchant/crm/list', body({page, search, segment, sort}, controller.signal))
      .then(result => {if (!controller.signal.aborted) setData(result);})
      .catch(e => {if (!controller.signal.aborted) setError(message(e));});
    return () => controller.abort();
  }, [storeId, request, page, search, segment, sort, refresh]);
  useEffect(() => {
    if (!selected || !storeId) return;
    const controller = new AbortController(); setDetail(undefined); setDetailError('');
    request<Detail>('/merchant/crm/detail', body({phone: selected, page: detailPage}, controller.signal))
      .then(result => {if (!controller.signal.aborted) setDetail(result);})
      .catch(e => {if (!controller.signal.aborted) setDetailError(message(e));});
    return () => controller.abort();
  }, [selected, detailPage, detailRefresh, storeId, request]);
  const summary = data?.summary;
  return <section className="mx-auto max-w-7xl space-y-5">
    <PageHeader title="Clientes" description="Conheça quem compra na sua loja, acompanhe a frequência e consulte o histórico de compras." actions={<button type="button" className="mf-button" onClick={()=>setRefresh(v=>v+1)}>Atualizar</button>}/>
    {summary && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <MetricCard label="Clientes identificados" value={summary.customers} icon={<Users size={19}/>}/>
      <MetricCard label="Primeira compra recente" value={summary.new} icon={<UserRound size={19}/>}/>
      <MetricCard label="Recorrentes ativos" value={summary.returning} icon={<Repeat size={19}/>}/>
      <MetricCard label="Inativos" value={summary.inactive} icon={<ShoppingBag size={19}/>} detail="Sem compra há mais de 30 dias"/>
      <MetricCard label="Ticket médio" value={money(summary.averageCents)} icon={<Wallet size={19}/>} detail={`${summary.orders} compras concluídas identificadas`}/>
    </div>}
    {summary && summary.customers > 0 && <ChartCard title="Perfil dos clientes" description="Segmentos exclusivos: primeira compra recente, recorrentes ativos e inativos." data={[{label: 'Primeira compra', value: summary.new}, {label: 'Recorrentes', value: summary.returning}, {label: 'Inativos', value: summary.inactive}]}/>}
    <Panel title="Carteira de clientes" description="Apenas pedidos concluídos com telefone em formato brasileiro. Compras são agrupadas pelo telefone; números compartilhados aparecem juntos. Não inclui mesas sem telefone.">
      <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();setPage(1);setSearch(input.trim());}}>
        <label className="min-w-0 flex-1 text-sm font-semibold">Nome ou telefone<input className="field" value={input} maxLength={80} placeholder="Buscar cliente" onChange={e=>setInput(e.target.value)}/></label>
        <button className="mf-button mf-button--primary" type="submit">Buscar</button>
        <label className="text-sm font-semibold">Perfil<select className="field" value={segment} onChange={e=>{setPage(1);setSegment(e.target.value);}}><option value="all">Todos</option><option value="new">Primeira compra recente</option><option value="returning">Recorrentes ativos</option><option value="inactive">Inativos</option></select></label>
        <label className="text-sm font-semibold">Ordenar por<select className="field" value={sort} onChange={e=>{setPage(1);setSort(e.target.value);}}><option value="recent">Compra mais recente</option><option value="spent">Maior valor comprado</option><option value="orders">Mais pedidos</option></select></label>
      </form>
      {error ? <ErrorState description={error} retry={()=>setRefresh(v=>v+1)}/> : !data ? <LoadingState label="Carregando clientes"/> : <>
        <p className="mb-2 text-sm text-text-secondary">{data.count} clientes encontrados</p>
        {data.rows.length ? <div className="divide-y divide-border">{data.rows.map(row=><article key={row.phone} className="grid items-center gap-3 py-4 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,.8fr))_auto]"><div className="min-w-0"><StatusBadge tone={tones[row.segment]}>{labels[row.segment]}</StatusBadge><h3 className="mt-2 break-words font-bold">{row.name || 'Cliente'}</h3><p className="text-sm text-text-secondary">{phoneLabel(row.phone)}</p></div><div><p className="text-xs text-text-secondary">Compras</p><strong>{row.orders}</strong></div><div><p className="text-xs text-text-secondary">Total comprado</p><strong>{money(row.totalCents)}</strong></div><div><p className="text-xs text-text-secondary">Última compra</p><strong>{date(row.lastPurchase)}</strong></div><button type="button" className="mf-button" onClick={()=>{setDetail(undefined);setDetailError('');setDetailPage(1);setSelected(row.phone);}}>Ver cliente</button></article>)}</div> : <EmptyState title="Nenhum cliente encontrado" description="Os clientes aparecem após compras concluídas com telefone em formato brasileiro."/>}
        <Pagination page={page} pages={Math.min(10000, Math.max(1, Math.ceil(data.count/data.pageSize)))} onPageChange={setPage}/>
      </>}
    </Panel>
    {selected && <Dialog wide title={detail?.profile.name || 'Histórico do cliente'} onClose={()=>{setSelected(undefined);setDetail(undefined);}} description={phoneLabel(selected)}>
      {detailError ? <ErrorState description={detailError} retry={()=>setDetailRefresh(v=>v+1)}/> : !detail ? <LoadingState label="Carregando histórico"/> : <div className="space-y-5">
        <StatusBadge tone={tones[detail.profile.segment]}>{labels[detail.profile.segment]}</StatusBadge>
        <div className="grid gap-3 sm:grid-cols-3"><MetricCard label="Compras" value={detail.profile.orders}/><MetricCard label="Total comprado" value={money(detail.profile.totalCents)}/><MetricCard label="Ticket médio" value={money(detail.profile.averageCents)}/></div>
        <p className="text-sm text-text-secondary">Primeira compra: {date(detail.profile.firstPurchase)} · Última compra: {date(detail.profile.lastPurchase)}</p>
        <Panel title="Produtos favoritos" description="Até cinco produtos por quantidade comprada, usando os nomes registrados nos pedidos.">{detail.favorites.length ? <div className="divide-y divide-border">{detail.favorites.map(item=><div key={item.name} className="flex justify-between gap-3 py-2 text-sm"><span className="break-words">{item.name}</span><strong>{item.quantity} un.</strong></div>)}</div> : <p className="text-sm text-text-secondary">Nenhum produto registrado.</p>}</Panel>
        <Panel title="Histórico de compras">{detail.history.map(order=><article key={order.orderId} className="border-b border-border py-3"><div className="flex flex-wrap justify-between gap-2"><strong>Pedido {order.orderNumber || '—'} · {date(order.purchasedAt)}</strong><strong>{money(order.amountCents)}</strong></div><p className="text-xs text-text-secondary">{order.fulfillment === 'DELIVERY' ? 'Entrega' : order.fulfillment === 'PICKUP' ? 'Retirada' : 'Mesa'}</p><p className="mt-1 break-words text-sm">{order.items.map(item=>`${item.quantity}× ${item.name}`).join(' · ')}{order.itemCount>order.items.length ? ` · +${order.itemCount-order.items.length} itens` : ''}</p></article>)}<Pagination page={detailPage} pages={Math.min(10000, Math.max(1, Math.ceil(detail.count/detail.pageSize)))} onPageChange={setDetailPage}/></Panel>
      </div>}
    </Dialog>}
  </section>;
}
