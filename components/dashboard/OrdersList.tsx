'use client';
import { customerWhatsAppHref } from '../../lib/whatsapp';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, Bike, CalendarRange, CheckCircle2, CircleSlash, Clock3, CreditCard, History, MapPin, MessageCircle, Package, Printer, Search, Store, Timer, UsersRound } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { BackgroundRefresh } from '../../lib/background-refresh';
import { ApiError } from '../../lib/authenticated-request';
import { browserPrint } from '../../lib/browser-print';
import { currentTuesdayMondayRange, type DateRange } from '../../lib/date-range';
import { formatDevelopmentFee } from '../../lib/development-fee';
import { paymentMethodLabel } from '../../lib/payment-methods';
import { useOrderSocket } from '../../lib/order-socket';
import { DevelopmentFeeRow } from '../DevelopmentFeeRow';
import { useEmpresa } from '../empresa/EmpresaContext';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, StatusBadge } from '../ui/dashboard';
import { combinedCounts, mergeOrders, orderOrigin, type IfoodSummary, type OrderCounts } from '../../lib/order-channels';
import { IfoodOrderCard, useIfoodOrders } from './IfoodOrders';
import { useDashboard } from './DashboardContext';

type RestaurantRef = string | { _id:string; name?:string; tradeName?:string; city?:string; state?:string; blocked?:boolean };
type Order = {
  checkoutSource?:'WEB'|'AI';
  _id:string; orderNumber:string; publicToken?:string; customerName:string; phone:string;
  total:number; totalCents?:number; subtotalCents?:number; deliveryFeeCents?:number;
  customerServiceFeeCents?:number; developmentFeeCents?:number; discountCents?:number; status:string; createdAt:string;
  acceptedAt?:string; completedAt?:string; rejectedAt?:string; cancelledAt?:string;
  statusHistory?:Array<{status:string;changedAt:string}>;
  fulfillment:string; paymentMethod:string; needsChange?:boolean; changeForCents?:number;
  expectedChangeCents?:number; rejectionReason?:string; cancellationReason?:string;
  address?:Record<string,string>;
  items:Array<{productName:string;unitPrice?:number;unitPriceCents?:number;quantity:number;observation?:string;addons:Array<{name:string;groupName?:string;price?:number;priceCents?:number}>}>;
  rappidexSyncRequested?:boolean; rappidexSyncStatus?:string; rappidexDeliveryId?:string;
  rappidexStatus?:string; rappidexStatusLabel?:string; rappidexLastUpdateAt?:string; rappidexSyncError?:string;
  rappidexMotoboyName?:string; rappidexMotoboyPhone?:string;
  restaurantId?:RestaurantRef;
};

type ActiveCity = { city:string; state:string; count?:number; restaurants?:number };
type CityOption = { key:string; city:string; state:string; label:string };

export const orderStatus: Record<string,string> = {
  PENDING:'Aguardando aceitação', NEW:'Novo', ACCEPTED:'Aceito', PREPARING:'Em preparo',
  READY:'Pronto', DELIVERED_TO_TABLE:'Entregue na mesa', OUT_FOR_DELIVERY:'Saiu para entrega', COMPLETED:'Concluído',
  REJECTED:'Recusado', CANCELLED:'Cancelado',
};
const actions: Record<string,Array<[string,string]>> = {
  PENDING:[['REJECTED','Recusar'],['ACCEPTED','Aceitar pedido']],
  ACCEPTED:[['PREPARING','Iniciar preparo'],['CANCELLED','Cancelar pedido']],
  PREPARING:[['READY','Marcar como pronto'],['CANCELLED','Cancelar pedido']],
  READY:[['DELIVERED_TO_TABLE','Entregue na mesa'],['OUT_FOR_DELIVERY','Saiu para entrega'],['COMPLETED','Concluir'],['CANCELLED','Cancelar pedido']],
  DELIVERED_TO_TABLE:[],
  OUT_FOR_DELIVERY:[['COMPLETED','Concluir'],['CANCELLED','Cancelar pedido']],
};
const money = (value:number) => (value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const itemTotalCents = (item:Order['items'][number]) => {
  const unitPriceCents = item.unitPriceCents ?? Math.round((item.unitPrice ?? 0) * 100);
  const addonsCents = (item.addons ?? []).reduce((sum,addon)=>sum+(addon.priceCents ?? Math.round((addon.price ?? 0) * 100)),0);
  return Math.max(0,item.quantity) * (unitPriceCents + addonsCents);
};
const rappidexStatusLabel:Record<string,string>={
  AGUARDANDO_LIBERACAO:'Aguardando liberação',PENDENTE:'Aguardando motoboy',
  ACAMINHO:'Motoboy indo até o estabelecimento',
  CHEGOU_ESTABELECIMENTO:'Motoboy chegou ao estabelecimento',
  COLETADO:'Motoboy a caminho do cliente',
  CHEGOU_DESTINO:'Motoboy chegou ao destino',
  AGUARDANDO_CODIGO:'Aguardando código de entrega',FINALIZADO:'Entrega concluída',CANCELADO:'Entrega cancelada',
};
const rappidexAssignedStatuses=new Set(['ACAMINHO','CHEGOU_ESTABELECIMENTO','COLETADO','CHEGOU_DESTINO','AGUARDANDO_CODIGO']);
const rappidexVisibleStatuses=new Set([...rappidexAssignedStatuses,'FINALIZADO','CANCELADO']);
const groups = {
  pending:{label:'Para aceitar',api:'pending',statuses:['PENDING'],empty:'Nenhum pedido aguardando aceitação.'},
  'in-progress':{label:'Em andamento',api:'in_progress',statuses:['ACCEPTED','PREPARING','READY','DELIVERED_TO_TABLE','OUT_FOR_DELIVERY'],empty:'Nenhum pedido em andamento.'},
  completed:{label:'Finalizados',api:'completed',statuses:['COMPLETED'],empty:'Nenhum pedido finalizado neste período.'},
  cancelled:{label:'Cancelados',api:'cancelled',statuses:['REJECTED','CANCELLED'],empty:'Nenhum pedido cancelado neste período.'},
} as const;
type Group = keyof typeof groups;
type Counts = OrderCounts;
type PageResponse = {items:Order[];page:number;limit:number;total:number;hasMore:boolean;counts:Counts};
type TabState = {items:Order[];page:number;hasMore:boolean;loaded:boolean};
const blankTab=():TabState=>({items:[],page:0,hasMore:false,loaded:false});
const blankTabs=():Record<Group,TabState>=>({pending:blankTab(),'in-progress':blankTab(),completed:blankTab(),cancelled:blankTab()});
const groupFor=(status:string):Group|undefined=>(Object.entries(groups).find(([,value])=>(value.statuses as readonly string[]).includes(status))?.[0] as Group|undefined);
const countFor=(counts:Counts,key:Group)=>key==='in-progress'?counts.inProgress:counts[key];
const dedupeSort=(orders:Order[])=>Array.from(new Map(orders.map(order=>[order._id,order])).values()).sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime());
const isHistoryGroup=(group:Group)=>group==='completed'||group==='cancelled';
function actionErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return 'Não foi possível atualizar o pedido. Tente novamente.';
  if(error.status===400)return error.message;
  if(error.status===401)return'Sua sessão expirou. Entre novamente.';
  if(error.status===403)return'Você não possui permissão para alterar este pedido.';
  if(error.status===404)return'Pedido não encontrado.';
  if(error.status===409)return'Este pedido já mudou de status. Atualizamos os dados.';
  return'Não foi possível atualizar o pedido. Tente novamente.';
}

export function OrdersList(props:{customer?:boolean;employee?:boolean;restaurantId?:string;admin?:boolean;ifoodMerchant?:string}) {
  if(props.admin)return <AdminOrders/>;
  if(props.restaurantId&&!props.customer&&!props.employee)return <MerchantOrders key={props.restaurantId} restaurantId={props.restaurantId} ifoodMerchant={props.ifoodMerchant}/>;
  if (!props.customer) return <EmployeeOrders/>;
  return <LegacyOrders {...props}/>;
}

function MerchantOrders({restaurantId, ifoodMerchant}:{restaurantId:string; ifoodMerchant?:string}) {
  const {request}=useDashboard();
  const {settings}=useEmpresa();
  const router=useRouter();
  const search=useSearchParams();
  const requested=search.get('status');
  const active:Group = requested && Object.hasOwn(groups, requested) ? requested as Group : 'pending';
  const [tabs,setTabs]=useState<Record<Group,TabState>>(()=>blankTabs());
  const [counts,setCounts]=useState<Counts>({pending:0,inProgress:0,completed:0,cancelled:0});
  const [range,setRange]=useState<DateRange>(()=>currentTuesdayMondayRange());
  const [draftRange,setDraftRange]=useState<DateRange>(()=>currentTuesdayMondayRange());
  const [periodError,setPeriodError]=useState('');
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [error,setError]=useState('');
  const [actionError,setActionError]=useState<{orderId:string;message:string}>();
  const [success,setSuccess]=useState('');
  const [reject,setReject]=useState<Order>();
  const [updatingOrderId,setUpdatingOrderId]=useState<string>();
  const [updatingStatus,setUpdatingStatus]=useState<string>();
  const refresh = useRef(new BackgroundRefresh());
  const [limit, setLimit] = useState(10);
  const ifood = useIfoodOrders(ifoodMerchant, groups[active].api, range, limit);
  const scope = [restaurantId, active, range.start, range.end, limit].join('/');
  const fetchCurrent = useCallback((afterCurrent = false) => refresh.current.run(scope, async ({ signal, isCurrent }) => {
    const items: Order[] = [];
    const size = Math.min(limit, 50);
    try {
      // Rebuild the visible window from authoritative pages. A cancelled or
      // moved order must disappear even if its socket event was missed.
      for (let page = 1; ; page++) {
        const params = new URLSearchParams({ group: groups[active].api, page: String(page), limit: String(size), ...range });
        const result = await request<PageResponse>(`/restaurants/${restaurantId}/orders?${params}`, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]), cache: 'no-store',
        });
        if (!isCurrent()) return;
        items.push(...result.items);
        if (page * size < limit && result.hasMore) continue;
        const rows = dedupeSort(items);
        setCounts(result.counts);
        setTabs(current => ({ ...current, [active]: {
          items: rows.slice(0, limit), page, hasMore: rows.length > limit || result.hasMore, loaded: true,
        }}));
        setError('');
        break;
      }
    } catch (e) {
      if (isCurrent()) setError(e instanceof Error ? e.message : 'Não foi possível carregar os pedidos.');
    } finally {
      if (isCurrent()) { setLoading(false); setLoadingMore(false); }
    }
  }, afterCurrent), [scope, limit, range, request, restaurantId, active]);

  useEffect(() => {
    const task = refresh.current;
    const changed = () => { if (!document.hidden) void fetchCurrent(true); };
    const tick = () => { if (!document.hidden) void fetchCurrent(); };
    setLoading(true);
    void fetchCurrent();
    const timer = window.setInterval(tick, 15000);
    window.addEventListener('menu-flow:orders-updated', changed);
    window.addEventListener('online', changed);
    window.addEventListener('focus', changed);
    document.addEventListener('visibilitychange', changed);
    return () => {
      task.cancel();
      window.clearInterval(timer);
      window.removeEventListener('menu-flow:orders-updated', changed);
      window.removeEventListener('online', changed);
      window.removeEventListener('focus', changed);
      document.removeEventListener('visibilitychange', changed);
    };
  }, [fetchCurrent]);

  const select = (group:Group) => {
    if (group === active) { void fetchCurrent(true); return; }
    setLimit(10);
    router.replace(`/empresa/pedidos?status=${group}`, { scroll:false });
  };

  function applyPeriod(){
    if(!draftRange.start||!draftRange.end){setPeriodError('Informe a data inicial e a data final.');return;}
    if(draftRange.start>draftRange.end){setPeriodError('A data inicial não pode ser maior que a data final.');return;}
    setPeriodError('');
    setLimit(10);
    setRange({ ...draftRange });
    setTabs(current=>({...current,completed:blankTab(),cancelled:blankTab()}));
  }

  async function change(order:Order,status:string,reason?:string){
    if(updatingOrderId)return;
    setUpdatingOrderId(order._id);setUpdatingStatus(status);setActionError(undefined);
    try{
      await request<Order>(`/restaurants/${restaurantId}/orders/${order._id}/status`,{method:'PATCH',body:JSON.stringify({status,...(reason?{reason}:{})})});
      setReject(undefined);
      setSuccess(status==='ACCEPTED'?'Pedido aceito.':status==='REJECTED'?'Pedido recusado.':'Status do pedido atualizado.');
      window.dispatchEvent(new CustomEvent('menu-flow:orders-updated'));
    }catch(e){if(e instanceof ApiError && e.status === 409) window.dispatchEvent(new Event('menu-flow:orders-updated'));setActionError({orderId:order._id,message:actionErrorMessage(e)});throw e;}
    finally{setUpdatingOrderId(undefined);setUpdatingStatus(undefined);}
  }

  const tab=tabs[active];
  const hasMore = tab.hasMore || ifood.inbox?.hasMore || tab.items.length + (ifood.inbox?.items.length ?? 0) > limit;
  return (
    <div className="space-y-5">
      <OrderTabs active={active} counts={combinedCounts(counts, ifood.inbox?.counts)} ready={Object.values(tabs).some(value=>value.loaded)} select={select} />
      {isHistoryGroup(active)&&<DateFilter draft={draftRange} setDraft={setDraftRange} apply={applyPeriod} error={periodError} />}
      {success&&<OrderSuccess>{success}</OrderSuccess>}
      {error&&<ErrorState description={error} retry={()=>void fetchCurrent(true)} />}
      {ifood.error && <ErrorState description={ifood.error} retry={ifood.retry} />}
      <OrderResults
        title={groups[active].label} orders={tab.items} external={ifood.inbox?.items} limit={limit}
        loading={(loading&&!tab.loaded) || (ifood.loading && !tab.items.length)} empty={groups[active].empty}
        loadingMore={loadingMore} loadMore={hasMore ?()=>{ setLoadingMore(true); setLimit(n=>n+10); }:undefined}
        render={(order, now)=><OrderCard key={order._id} order={order} now={now} showContactDetails canPrintReceipt preparationMinutes={settings?.preparationMinutes} updatingOrderId={updatingOrderId} updatingStatus={updatingStatus} actionError={actionError} onReject={setReject} onChange={change} />}
      />
      {reject&&<RejectModal close={()=>setReject(undefined)} error={actionError?.orderId===reject._id?actionError.message:undefined} submit={reason=>change(reject,'REJECTED',reason)} />}
    </div>
  );
}

function AdminOrders() {
  const {request}=useDashboard();
  const router=useRouter();
  const search=useSearchParams();
  const requested=search.get('status');
  const urlGroup=(requested&&requested in groups?requested:undefined) as Group|undefined;
  const [active,setActive]=useState<Group>(urlGroup||'pending');
  const [tabs,setTabs]=useState<Record<Group,TabState>>(()=>blankTabs());
  const [counts,setCounts]=useState<Counts>({pending:0,inProgress:0,completed:0,cancelled:0});
  const [range,setRange]=useState<DateRange>(()=>currentTuesdayMondayRange());
  const [draftRange,setDraftRange]=useState<DateRange>(()=>currentTuesdayMondayRange());
  const [periodError,setPeriodError]=useState('');
  const [cities,setCities]=useState<ActiveCity[]>([]);
  const [cityFilter,setCityFilter]=useState('');
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [actionError,setActionError]=useState<{orderId:string;message:string}>();
  const [reject,setReject]=useState<Order>();
  const [updatingOrderId,setUpdatingOrderId]=useState<string>();
  const [updatingStatus,setUpdatingStatus]=useState<string>();
  const tabsRef=useRef(tabs);
  useEffect(()=>{tabsRef.current=tabs},[tabs]);

  const cityOptions=Array.from(new Map<string,CityOption>(cities.map(item=>{
    const state=(item.state??'').toUpperCase();
    const city=item.city.trim();
    const key=`${state}::${city}`;
    return [key,{key,city,state,label:state?`${city} / ${state}`:city}] as [string,CityOption];
  })).values()).sort((a,b)=>a.label.localeCompare(b.label,'pt-BR'));

  const fetchPage=useCallback(async(group:Group,page:number,append=false,quiet=false,rangeOverride?:DateRange,cityOverride?:string)=>{
    quiet||page>1?setLoadingMore(page>1):setLoading(true);
    const selectedRange=rangeOverride??range;
    const selectedCity=cityOverride??cityFilter;
    const params=new URLSearchParams({group:groups[group].api,page:String(page),limit:'10',start:selectedRange.start,end:selectedRange.end});
    if(selectedCity){
      const separator=selectedCity.indexOf('::');
      const state=separator>=0?selectedCity.slice(0,separator):'';
      const city=separator>=0?selectedCity.slice(separator+2):selectedCity;
      params.set('city',city);
      if(state)params.set('state',state);
    }
    try{
      const result=await request<PageResponse>(`/admin/orders?${params.toString()}`);
      setCounts(result.counts);
      setTabs(current=>({...current,[group]:{
        items:dedupeSort(append||quiet?[...result.items,...current[group].items]:result.items),
        page:quiet?Math.max(current[group].page,result.page):result.page,
        hasMore:quiet?current[group].hasMore||result.hasMore:result.hasMore,
        loaded:true,
      }}));
      setError('');
      return result;
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar os pedidos.');}
    finally{setLoading(false);setLoadingMore(false);}
  },[request,range,cityFilter]);

  useEffect(()=>{
    void request<ActiveCity[]>('/public/cities',{cache:'no-store'}).then(setCities).catch(()=>setCities([]));
    void fetchPage(active,1);
    // Initial admin load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  useEffect(()=>{
    if(urlGroup&&urlGroup!==active){setActive(urlGroup);if(!tabsRef.current[urlGroup].loaded)void fetchPage(urlGroup,1);}
  },[urlGroup,active,fetchPage]);
  useEffect(()=>{const timer=setInterval(()=>void fetchPage(active,1),30000);return()=>clearInterval(timer)},[active,fetchPage]);

  const select=(group:Group)=>{
    setActive(group);
    router.replace(`/admin/pedidos?status=${group}`,{scroll:false});
    if(!tabsRef.current[group].loaded)void fetchPage(group,1);
  };

  function applyPeriod(){
    if(!draftRange.start||!draftRange.end){setPeriodError('Informe a data inicial e a data final.');return;}
    if(draftRange.start>draftRange.end){setPeriodError('A data inicial não pode ser maior que a data final.');return;}
    setPeriodError('');
    setRange(draftRange);
    setTabs(current=>({...current,completed:blankTab(),cancelled:blankTab()}));
    void fetchPage(active,1,false,false,draftRange);
  }

  function changeCity(value:string){
    setCityFilter(value);
    setTabs(blankTabs());
    void fetchPage(active,1,false,false,range,value);
  }

  async function change(order:Order,status:string,reason?:string){
    if(updatingOrderId)return;
    const restaurantId=typeof order.restaurantId==='object'?order.restaurantId._id:order.restaurantId;
    if(!restaurantId){setActionError({orderId:order._id,message:'Não foi possível identificar o estabelecimento deste pedido.'});return;}
    setUpdatingOrderId(order._id);setUpdatingStatus(status);setActionError(undefined);
    try{
      await request<Order>(`/restaurants/${restaurantId}/orders/${order._id}/status`,{method:'PATCH',body:JSON.stringify({status,...(reason?{reason}:{})})});
      setReject(undefined);
      setSuccess(status==='ACCEPTED'?'Pedido aceito.':status==='REJECTED'?'Pedido recusado.':'Status do pedido atualizado.');
      await fetchPage(active,1);
    }catch(e){setActionError({orderId:order._id,message:actionErrorMessage(e)});throw e;}
    finally{setUpdatingOrderId(undefined);setUpdatingStatus(undefined);}
  }

  const tab=tabs[active];
  return (
    <div className="space-y-5">
      <div className="mf-card flex flex-wrap items-end justify-between gap-3 p-4">
        <label className="block w-full max-w-72 text-sm font-semibold">Cidade
          <select className="field !mt-1.5" value={cityFilter} onChange={event=>changeCity(event.target.value)}>
            <option value="">Todas as cidades ativas</option>
            {cityOptions.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}
          </select>
        </label>
        <p className="text-sm text-text-secondary">Pedidos dos estabelecimentos ativos.</p>
      </div>
      <OrderTabs active={active} counts={counts} ready={Object.values(tabs).some(value=>value.loaded)} select={select} />
      {isHistoryGroup(active)&&<DateFilter draft={draftRange} setDraft={setDraftRange} apply={applyPeriod} error={periodError} />}
      {success&&<OrderSuccess>{success}</OrderSuccess>}
      {error&&<ErrorState description={error} retry={()=>void fetchPage(active,1)} />}
      <OrderResults
        title={groups[active].label} orders={tab.items} loading={loading&&!tab.loaded} empty={groups[active].empty}
        loadingMore={loadingMore} loadMore={tab.hasMore?()=>void fetchPage(active,tab.page+1,true):undefined}
        render={(order, now)=><OrderCard key={order._id} order={order} now={now} showRestaurant showContactDetails updatingOrderId={updatingOrderId} updatingStatus={updatingStatus} actionError={actionError} onReject={setReject} onChange={change} />}
      />
      {reject&&<RejectModal close={()=>setReject(undefined)} error={actionError?.orderId===reject._id?actionError.message:undefined} submit={reason=>change(reject,'REJECTED',reason)} />}
    </div>
  );
}

const groupIcons = { pending: Clock3, 'in-progress': Package, completed: CheckCircle2, cancelled: CircleSlash };
const orderDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function OrderTabs({ active, counts, ready, select }: { active: Group; counts: Counts; ready: boolean; select: (group: Group) => void }) {
  return (
    <div role="tablist" aria-label="Grupos de pedidos" className="grid gap-3 mf-metric-grid">
      {(Object.keys(groups) as Group[]).map((key) => {
        const selected = active === key;
        const count = countFor(counts, key);
        const Icon = groupIcons[key];
        return (
          <button type="button" role="tab" aria-selected={selected} key={key} onClick={() => select(key)} className={`mf-card relative grid min-w-0 content-between gap-3 overflow-hidden p-3 text-left transition-colors sm:p-4 ${selected ? 'ring-2 ring-primary' : 'hover:border-primary'}`}>
            {selected && <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-accent" />}
            <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold text-text-secondary"><span aria-hidden className="mf-icon-box"><Icon size={18} /></span>{groups[key].label}</span>
            <span className="font-heading text-2xl font-extrabold tabular-nums sm:text-[1.7rem]">{ready ? count.toLocaleString('pt-BR') : '—'}</span>
          </button>
        );
      })}
    </div>
  );
}

function DateFilter({ draft, setDraft, apply, error }: { draft: DateRange; setDraft: (value: DateRange) => void; apply: () => void; error: string }) {
  return (
    <section className="mf-card space-y-3 p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold"><CalendarRange aria-hidden size={17} /> Período do histórico</h2>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <label className="text-sm font-semibold">Data inicial<input type="date" className="field !mt-1.5" value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
        <label className="text-sm font-semibold">Data final<input type="date" className="field !mt-1.5" value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} /></label>
        <button type="button" onClick={apply} className="mf-button mf-button--primary">Filtrar</button>
      </div>
      <p className="text-xs text-text-secondary">O período padrão vai de terça-feira a segunda-feira.</p>
      {error && <ErrorState description={error} />}
    </section>
  );
}

function OrderSuccess({ children }: { children: string }) {
  return <p role="status" className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3 text-sm font-semibold text-success"><CheckCircle2 aria-hidden size={17} />{children}</p>;
}

function OrderResults({ title, orders, external = [], limit, empty, loading, loadingMore, loadMore, render }: {
  external?: IfoodSummary[];
  limit?: number;
  title: string;
  orders: Order[];
  empty: string;
  loading?: boolean;
  loadingMore?: boolean;
  loadMore?: () => void;
  render: (order: Order, now: number) => ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const term = normalize(search.trim());
  const rows = mergeOrders(orders, external).slice(0, limit);
  const shown = rows.filter(row => {
    if (!term) return true;
    const matches = (value?: string) => value && normalize(value).includes(term);
    if (row.kind === 'ifood') {
      return ['iFood', '#' + row.order.displayId, ...row.order.items.map(item => item.name)].some(matches);
    }
    const order = row.order;
    const restaurant = typeof order.restaurantId === 'object' ? order.restaurantId : undefined;
    return [orderOrigin(order), '#' + order.orderNumber, order.customerName, restaurant?.tradeName, restaurant?.name,
      ...(order.items ?? []).map(item => item.productName)].some(matches);
  });

  return (
    <section className="min-w-0 space-y-4" aria-label={title} aria-busy={loading}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-lg font-bold">{title}</h2>{!loading && <p className="mt-1 text-sm text-text-secondary">{shown.length} de {rows.length} pedidos carregados</p>}</div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Buscar nos pedidos carregados</span>
          <Search aria-hidden size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input type="search" className="field !mt-0 !pl-10" placeholder="Nº, cliente, item ou origem" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      </header>
      {loading ? <LoadingState label="Carregando pedidos" /> : shown.length ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">{shown.map(row =>
          row.kind === 'ifood' ? <IfoodOrderCard key={'ifood-' + row.order.orderId} order={row.order} /> : render(row.order, now))}</div>
      ) : (
        <div className="mf-card"><EmptyState title={term ? 'Nenhum pedido encontrado na busca' : empty} description={term ? 'A busca considera os pedidos carregados neste grupo.' : undefined} /></div>
      )}
      {loadMore && <div className="flex justify-center"><button type="button" className="mf-button" disabled={loadingMore} onClick={loadMore}><ArrowDown aria-hidden size={16} /> {loadingMore ? 'Carregando…' : 'Mostrar mais'}</button></div>}
    </section>
  );
}

type OrderCardProps = {
  order: Order;
  now: number;
  showRestaurant?: boolean;
  showContactDetails?: boolean;
  canPrintReceipt?: boolean;
  preparationMinutes?: number;
  updatingOrderId?: string;
  updatingStatus?: string;
  actionError?: { orderId: string; message: string };
  onReject?: (order: Order) => void;
  onChange?: (order: Order, status: string, reason?: string) => Promise<void>;
};

function statusTone(status: string): 'success' | 'danger' | 'warning' | 'info' | 'neutral' {
  if (['COMPLETED','READY','DELIVERED_TO_TABLE'].includes(status)) return 'success';
  if (['REJECTED','CANCELLED'].includes(status)) return 'danger';
  if (['PENDING','NEW','PREPARING'].includes(status)) return 'warning';
  return ['ACCEPTED','OUT_FOR_DELIVERY'].includes(status) ? 'info' : 'neutral';
}

function timestamp(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? orderDate.format(date) : 'Horário indisponível';
}

function elapsedLabel(milliseconds: number) {
  const minutes = Math.floor(Math.max(0, milliseconds) / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days) return `${days}d ${hours % 24}h`;
  if (hours) return `${hours}h ${minutes % 60}min`;
  return minutes ? `${minutes} min` : 'menos de 1 min';
}

function OrderCard({ order: o, now, showRestaurant, showContactDetails, canPrintReceipt, preparationMinutes, updatingOrderId, updatingStatus, actionError, onReject, onChange }: OrderCardProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const restaurant = typeof o.restaurantId === 'object' ? o.restaurantId : undefined;
  const rappidexManaged = Boolean(o.rappidexDeliveryId) || Boolean(o.rappidexSyncRequested) || ['SYNCED','PENDING','FAILED','RELEASE_PENDING','CANCEL_PENDING'].includes(o.rappidexSyncStatus || '');
  const rappidexAssigned = Boolean(o.rappidexStatus && rappidexAssignedStatuses.has(o.rappidexStatus));
  const motoboyHref = customerWhatsAppHref(o.rappidexMotoboyPhone);
  const showRappidexAsPrimary = Boolean(o.fulfillment === 'DELIVERY' && o.rappidexStatus && !['REJECTED','CANCELLED','COMPLETED'].includes(o.status) && (rappidexVisibleStatuses.has(o.rappidexStatus) || (o.rappidexStatus === 'PENDENTE' && o.status === 'READY')));
  const visibleStatus = showRappidexAsPrimary
    ? o.rappidexStatusLabel || rappidexStatusLabel[o.rappidexStatus || ''] || o.rappidexStatus
    : o.status === 'READY' && o.fulfillment === 'PICKUP' ? 'Pronto para retirada' : orderStatus[o.status] || o.status;
  const delivery = o.fulfillment === 'DELIVERY';
  const table = o.fulfillment === 'TABLE';
  const early = o.status === 'PENDING' || o.status === 'NEW';
  const finished = ['COMPLETED','REJECTED','CANCELLED'].includes(o.status);
  const fulfillment = delivery ? 'Entrega' : table ? 'Mesa / salão' : 'Retirada';
  const FulfillmentIcon = delivery ? Bike : table ? UsersRound : Store;
  const phoneHref = customerWhatsAppHref(o.phone);
  const timeline = (o.statusHistory ?? []).filter((event) => event.changedAt && Number.isFinite(Date.parse(event.changedAt)))
    .sort((first, second) => Date.parse(first.changedAt) - Date.parse(second.changedAt));
  const closeTime = o.completedAt || o.cancelledAt || o.rejectedAt || timeline.find((event) => event.status === o.status)?.changedAt;
  const end = finished ? Date.parse(closeTime || '') : now;
  const duration = end - Date.parse(o.createdAt);
  const acceptedAt = Date.parse(o.acceptedAt || timeline.find((event) => event.status === 'ACCEPTED')?.changedAt || '');
  const delayed = preparationMinutes && preparationMinutes > 0 && !table
    && ['ACCEPTED', 'PREPARING'].includes(o.status) && Number.isFinite(acceptedAt) && now - acceptedAt > preparationMinutes * 60000;
  const total = money(o.totalCents ?? Math.round(o.total * 100));
  const error = actionError?.orderId === o._id ? actionError.message : undefined;
  const orderActions = !onChange || finished ? [] : (actions[o.status] || []).filter(([status]) =>
    !(o.fulfillment === 'PICKUP' && ['OUT_FOR_DELIVERY','DELIVERED_TO_TABLE'].includes(status))
    && !(delivery && status === 'DELIVERED_TO_TABLE')
    && !(delivery && o.status === 'READY' && status === 'COMPLETED')
    && !(table && ['OUT_FOR_DELIVERY','COMPLETED','DELIVERED_TO_TABLE'].includes(status))
    && !(rappidexManaged && ['OUT_FOR_DELIVERY','COMPLETED','DELIVERED_TO_TABLE'].includes(status))
    && !(rappidexAssigned && status === 'CANCELLED'));

  return (
    <article className={`mf-card min-w-0 space-y-4 p-4 sm:p-5 ${early ? 'border-l-4 border-l-accent' : ''}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-heading text-lg font-extrabold">#{o.orderNumber || o._id.slice(-6)}</h3>
            <StatusBadge tone={o.checkoutSource === 'AI' ? 'success' : o.checkoutSource === 'WEB' ? 'info' : 'neutral'}>{orderOrigin(o)}</StatusBadge>
          </div>
          <p className="mt-1 break-words text-sm font-semibold">{o.customerName}</p>
          {showRestaurant && restaurant && <p className="mt-1 flex items-start gap-1.5 text-sm text-text-secondary"><Store aria-hidden size={15} className="mt-0.5 shrink-0" /><span>{restaurant.tradeName || restaurant.name || 'Estabelecimento'}{restaurant.city && ` · ${restaurant.city}${restaurant.state ? ` / ${restaurant.state}` : ''}`}</span></p>}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2"><StatusBadge tone={statusTone(o.status)}>{visibleStatus}</StatusBadge>{delayed ? <StatusBadge tone="warning">Preparo acima de {preparationMinutes} min</StatusBadge> : null}</div>
      </header>

      <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl bg-background p-3 text-sm text-text-secondary">
        <span className="inline-flex items-center gap-1.5"><Clock3 aria-hidden size={16} /><time dateTime={o.createdAt}>{timestamp(o.createdAt)}</time></span>
        {Number.isFinite(duration) && <span className="inline-flex items-center gap-1.5"><Timer aria-hidden size={16} />{finished ? 'Duração: ' : 'Decorrido: '}{elapsedLabel(duration)}</span>}
        <span className="inline-flex items-center gap-1.5"><FulfillmentIcon aria-hidden size={16} />{fulfillment}</span>
        {!table && <span className="inline-flex items-center gap-1.5"><CreditCard aria-hidden size={16} />{paymentMethodLabel(o.paymentMethod)}</span>}
      </div>

      {(showContactDetails || o.paymentMethod === 'CASH') && <div className="space-y-2 text-sm">
        {showContactDetails && !table && o.phone && (phoneHref
          ? <a href={phoneHref} target="_blank" rel="noopener noreferrer" aria-label={`Abrir WhatsApp de ${o.customerName}`} className="inline-flex items-center gap-1.5 font-semibold text-success underline underline-offset-2"><MessageCircle aria-hidden size={17} /> WhatsApp {o.phone}</a>
          : <p>Telefone: <b>{o.phone}</b></p>)}
        {showContactDetails && o.address && <div className="flex gap-2 text-text-secondary"><MapPin size={17} aria-hidden className="mt-0.5 shrink-0" /><div><p>{o.address.street}, {o.address.number}</p><p>{o.address.neighborhood} · {o.address.city} - {o.address.state}{o.address.zipCode ? ` · CEP ${o.address.zipCode}` : ''}</p>{o.address.complement && <p>Complemento: {o.address.complement}</p>}{o.address.reference && <p>Referência: {o.address.reference}</p>}{o.address.mapUrl?.startsWith('https://') && <a className="inline-flex min-h-11 items-center gap-1 font-semibold text-success underline underline-offset-4" href={o.address.mapUrl} target="_blank" rel="noopener noreferrer">Ver no mapa <MapPin size={15} aria-hidden /></a>}</div></div>}
        {o.paymentMethod === 'CASH' && <p>Troco: <b>{o.needsChange ? `para ${money(o.changeForCents || 0)} · estimado ${money(o.expectedChangeCents || 0)}` : 'não precisa'}</b></p>}
      </div>}

      <div className="space-y-3 border-t border-border pt-3">
        {o.items?.map((item, index) => (
          <div key={index} className="text-sm">
            <div className="flex items-start justify-between gap-3"><b className="min-w-0 break-words">{item.quantity} × {item.productName}</b><b className="shrink-0 tabular-nums">{money(itemTotalCents(item))}</b></div>
            {item.addons?.length > 0 && <p className="text-text-secondary">+ {item.addons.map((addon) => addon.name).join(', ')}</p>}
            {item.observation && <p className="break-words text-text-secondary">Obs.: {item.observation}</p>}
          </div>
        ))}
      </div>

      <div className="space-y-1 rounded-xl bg-background p-3 text-sm">
        <p className="flex justify-between gap-3"><span>Subtotal</span><b>{money(o.subtotalCents ?? 0)}</b></p>
        <p className="flex justify-between gap-3"><span>Taxa de entrega</span><b>{money(o.deliveryFeeCents ?? 0)}</b></p>
        {(o.customerServiceFeeCents ?? 0) > 0 && <p className="flex justify-between gap-3"><span>Taxa de serviço Menu Flow</span><b>{money(o.customerServiceFeeCents ?? 0)}</b></p>}
        <DevelopmentFeeRow amountCents={o.developmentFeeCents} />
        {(o.discountCents ?? 0) > 0 && <p className="flex justify-between gap-3"><span>Desconto</span><b>-{money(o.discountCents ?? 0)}</b></p>}
        <p className="mt-2 flex flex-wrap justify-between gap-2 border-t border-border pt-2 font-heading text-base font-extrabold"><span>Total do pedido</span><span className="tabular-nums">{total}</span></p>
      </div>

      {(o.rappidexDeliveryId || o.rappidexStatus || o.rappidexSyncStatus) && (
        <div className="space-y-1 rounded-xl border border-border p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="inline-flex items-center gap-1.5"><Bike aria-hidden size={17} /> Rappidex</strong>{o.rappidexStatus && <StatusBadge tone="info">{o.rappidexStatusLabel || rappidexStatusLabel[o.rappidexStatus] || o.rappidexStatus}</StatusBadge>}</div>
          {o.rappidexDeliveryId && <p className="break-all text-xs text-text-secondary">Entrega: {o.rappidexDeliveryId}</p>}
          {o.rappidexMotoboyName && <p>Motoboy: <b>{o.rappidexMotoboyName}</b></p>}
          {showContactDetails && o.rappidexMotoboyPhone && <p>Telefone: {motoboyHref ? <a href={motoboyHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-success underline">WhatsApp {o.rappidexMotoboyPhone}</a> : <b>{o.rappidexMotoboyPhone}</b>}</p>}
          {o.rappidexSyncStatus === 'FAILED' && o.rappidexSyncError && <p className="break-words text-danger">Sincronização pendente: {o.rappidexSyncError}</p>}
        </div>
      )}

      {timeline.length > 0 && (
        <details className="rounded-xl border border-border p-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><History aria-hidden size={17} /> Histórico do pedido</summary>
          <ol className="ms-2 mt-3 space-y-3 border-s border-border ps-4">
            {timeline.map((event, index) => <li key={`${event.status}-${event.changedAt}-${index}`} className="relative text-sm before:absolute before:-left-[22px] before:top-1.5 before:h-2.5 before:w-2.5 before:rounded-full before:bg-primary"><b>{orderStatus[event.status] || event.status}</b><time className="block text-xs text-text-secondary" dateTime={event.changedAt}>{timestamp(event.changedAt)}</time></li>)}
          </ol>
        </details>
      )}

      {canPrintReceipt && (delivery || o.fulfillment === 'PICKUP') && !['CANCELLED','REJECTED'].includes(o.status) && <OrderReceiptPrint order={o} />}
      {orderActions.length > 0 && (
        <footer className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          {orderActions.map(([status, label]) => (
            <button type="button" key={status} disabled={Boolean(updatingOrderId)} className={`mf-button ${['REJECTED','CANCELLED'].includes(status) ? 'mf-button--danger' : 'mf-button--primary'}`} onClick={() => {
              if (status === 'REJECTED') { onReject?.(o); return; }
              if (status === 'CANCELLED') { setConfirmCancel(true); return; }
              void onChange?.(o, status).catch(() => undefined);
            }}>{updatingOrderId === o._id && updatingStatus === status ? 'Atualizando…' : label}</button>
          ))}
        </footer>
      )}
      {error && !confirmCancel && <ErrorState description={error} />}
      {(o.rejectionReason || o.cancellationReason) && <p className="break-words rounded-xl bg-danger/10 p-3 text-sm text-danger">Motivo: {o.rejectionReason || o.cancellationReason}</p>}
      {confirmCancel && (
        <Dialog title="Cancelar pedido?" description={`Pedido #${o.orderNumber || o._id.slice(-6)}`} onClose={() => { if (!updatingOrderId) setConfirmCancel(false); }}>
          {error && <ErrorState description={error} />}
          <p className="mt-3 text-sm text-text-secondary">O pedido sairá da fila ativa após a confirmação.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="mf-button" disabled={Boolean(updatingOrderId)} onClick={() => setConfirmCancel(false)}>Voltar</button>
            <button type="button" className="mf-button mf-button--danger" disabled={Boolean(updatingOrderId)} onClick={() => void onChange?.(o, 'CANCELLED', 'Cancelado pelo estabelecimento.').then(() => setConfirmCancel(false)).catch(() => undefined)}>{updatingOrderId ? 'Cancelando…' : 'Confirmar cancelamento'}</button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

function orderReceiptLines(order: Order, restaurantName: string) {
  const lines = [
    restaurantName,
    'COMPROVANTE DO PEDIDO',
    `Pedido #${order.orderNumber || order._id.slice(-6)}`,
    new Date(order.createdAt).toLocaleString('pt-BR'),
    `Cliente: ${order.customerName}`,
    order.fulfillment === 'DELIVERY' ? 'Entrega' : 'Retirada no local',
    `Pagamento: ${paymentMethodLabel(order.paymentMethod)}`,
    '------------------------------',
  ];
  for (const item of order.items ?? []) {
    lines.push(`${item.quantity}x ${item.productName}  ${money(itemTotalCents(item))}`);
    if (item.addons?.length) lines.push(`+ ${item.addons.map(addon => addon.name).join(', ')}`);
    if (item.observation) lines.push(`Obs.: ${item.observation}`);
  }
  const serviceFee = order.customerServiceFeeCents ?? 0;
  const developmentFee = order.developmentFeeCents ?? 0;
  const discount = order.discountCents ?? 0;
  lines.push('------------------------------', `Subtotal: ${money(order.subtotalCents ?? 0)}`, `Taxa de entrega: ${money(order.deliveryFeeCents ?? 0)}`);
  if (serviceFee > 0) lines.push(`Taxa de serviço Menu Flow: ${money(serviceFee)}`);
  if (Number.isSafeInteger(developmentFee) && developmentFee > 0) lines.push(`Taxa de desenvolvimento: ${formatDevelopmentFee(developmentFee)}`);
  if (discount > 0) lines.push(`Desconto: -${money(discount)}`);
  lines.push(`Total do pedido: ${money(order.totalCents ?? Math.round(order.total * 100))}`);
  return lines;
}

type ReceiptPrintState =
  | { phase: 'idle' | 'sending' | 'queued' }
  | { phase: 'browser'; paper: 58 | 80; blocked?: boolean }
  | { phase: 'error'; message: string };

function OrderReceiptPrint({ order }: { order: Order }) {
  const { establishment, request } = useEmpresa();
  const [state, setState] = useState<ReceiptPrintState>({ phase: 'idle' });

  async function printReceipt() {
    if (state.phase === 'browser') {
      const name = establishment?.tradeName || establishment?.name || 'Menu Flow';
      const opened = browserPrint('Comprovante do pedido', orderReceiptLines(order, name), state.paper);
      setState(opened ? { phase: 'idle' } : { ...state, blocked: true });
      return;
    }

    setState({ phase: 'sending' });
    try {
      const printer = await request<{ printerEnabled: boolean; connected: boolean; printerPaperWidth: 58 | 80 }>('/printer/settings');
      if (printer.printerEnabled && printer.connected) {
        const result = await request<{ queued: boolean }>(`/printer/jobs/receipt/${order._id}`, { method: 'POST' });
        if (result.queued) {
          setState({ phase: 'queued' });
          return;
        }
      }
      setState({ phase: 'browser', paper: printer.printerPaperWidth });
    } catch (error) {
      setState({ phase: 'error', message: error instanceof Error ? error.message : 'Não foi possível preparar a impressão.' });
    }
  }

  return (
    <div>
      <button type="button" disabled={state.phase === 'sending'} onClick={() => void printReceipt()} className="mf-button">
        <Printer size={16} aria-hidden /> {state.phase === 'sending' ? 'Preparando impressão…' : state.phase === 'browser' ? 'Imprimir pelo navegador' : 'Imprimir comprovante'}
      </button>
      {state.phase === 'queued' && <p role="status" className="mt-2 text-sm text-success">Comprovante enviado à fila de impressão do caixa.</p>}
      {state.phase === 'browser' && (
        <p role="status" className="mt-2 text-sm text-text-secondary">
          {state.blocked ? 'Permita janelas pop-up para abrir a impressão.' : 'Impressora indisponível. Use a impressão pelo navegador.'}
        </p>
      )}
      {state.phase === 'error' && <p role="alert" className="mt-2 text-sm text-danger">{state.message}</p>}
    </div>
  );
}

function EmployeeOrders() {
  const { request } = useDashboard();
  const [orders, setOrders] = useState<Order[]>([]);
  const [counts, setCounts] = useState<Counts>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [group, setGroup] = useState<Group | ''>('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const generation = useRef(0);
  const load = useCallback(async (quiet = false) => {
    const id = ++generation.current;
    if (!quiet) { setLoading(true); setError(''); }
    try {
      if (group) {
        const params = new URLSearchParams({ group: groups[group].api, page: String(page), limit: '25' });
        const result = await request<PageResponse>(`/employee/orders?${params}`);
        if (id !== generation.current) return;
        if (!result.items.length && page > 1) { setPage(page - 1); return; }
        setOrders(result.items);
        setCounts(result.counts);
        setHasMore(result.hasMore);
      } else {
        const result = await request<Order[]>('/employee/orders');
        if (id !== generation.current) return;
        setOrders(result);
        setCounts(undefined);
        setHasMore(false);
      }
      setError('');
    } catch (cause) {
      if (id === generation.current) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os pedidos.');
    } finally {
      if (id === generation.current) setLoading(false);
    }
  }, [group, page, request]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  useOrderSocket(useCallback(() => { void load(true); }, [load]), 'STAFF');
  const metrics = (Object.keys(groups) as Group[]).map(key => [key, counts ? countFor(counts, key) : orders.filter(order => groupFor(order.status) === key).length] as const);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 mf-metric-grid">
        {metrics.map(([key, count]) => {
          const Icon = groupIcons[key];
          return <MetricCard key={key} label={groups[key].label} value={loading || error ? '—' : count} icon={<Icon size={18} />} detail={counts ? 'Total do estabelecimento' : 'Nos pedidos carregados'} />;
        })}
      </div>
      {error && <ErrorState description={error} retry={() => void load()} />}
      <div className="mf-card p-4">
        <label className="block max-w-72 text-sm font-semibold">Situação
          <select value={group} onChange={event => { generation.current++; setGroup(event.target.value as Group | ''); setPage(1); setHasMore(false); setLoading(true); }} className="field !mt-1.5">
            <option value="">Todos os ativos e histórico recente</option>
            {(Object.keys(groups) as Group[]).map(key => <option value={key} key={key}>{groups[key].label}</option>)}
          </select>
        </label>
      </div>
      <OrderResults title={group ? groups[group].label : 'Pedidos do estabelecimento'} orders={orders} empty={group ? groups[group].empty : 'Nenhum pedido disponível'} loading={loading} render={(order, now) => <OrderCard key={order._id} order={order} now={now} />} />
      {group && <nav aria-label="Paginação dos pedidos" className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" className="mf-button" disabled={loading || page <= 1} onClick={() => { generation.current++; setLoading(true); setPage(value => Math.max(1, value - 1)); }}>Anterior</button>
        <span className="text-sm text-text-secondary">Página {page}</span>
        <button type="button" className="mf-button" disabled={loading || !hasMore} onClick={() => { generation.current++; setLoading(true); setPage(value => value + 1); }}>Próxima</button>
      </nav>}
    </div>
  );
}

function LegacyOrders({ customer = false }: { customer?: boolean }) {
  const { request } = useDashboard();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [group, setGroup] = useState<Group | ''>('');
  const path = customer ? '/customer/orders' : '/employee/orders';

  const load = useCallback(async () => {
    try {
      setOrders(await request<Order[]>(path));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os pedidos.');
    } finally {
      setLoading(false);
    }
  }, [path, request]);

  useEffect(() => { void load(); }, [load]);
  useOrderSocket(useCallback(() => { void load(); }, [load]), customer ? 'CUSTOMER' : 'STAFF');

  const counts = (Object.keys(groups) as Group[]).map((key) => [key, orders.filter(order => groupFor(order.status) === key).length] as const);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 mf-metric-grid">
        {counts.map(([key, count]) => {
          const Icon = groupIcons[key];
          return <MetricCard key={key} label={groups[key].label} value={loading || error ? '—' : count} icon={<Icon size={18} />} detail="Nos pedidos carregados" />;
        })}
      </div>
      {error && <ErrorState description={error} retry={() => void load()} />}
      <div className="mf-card p-4">
        <label className="block max-w-72 text-sm font-semibold">Situação
          <select value={group} onChange={(event) => setGroup(event.target.value as Group | '')} className="field !mt-1.5">
            <option value="">Todos os pedidos carregados</option>
            {(Object.keys(groups) as Group[]).map((key) => <option value={key} key={key}>{groups[key].label}</option>)}
          </select>
        </label>
      </div>
      <OrderResults
        title={group ? groups[group].label : 'Pedidos do estabelecimento'}
        orders={group ? orders.filter((order) => groupFor(order.status) === group) : orders}
        empty={group ? groups[group].empty : 'Nenhum pedido disponível'}
        loading={loading}
        render={(order, now) => (
          <div key={order._id} className="space-y-2">
            <OrderCard order={order} now={now} />
            {customer && <Link href={`/acompanhar/${order.orderNumber}?token=${encodeURIComponent(order.publicToken || '')}`} className="mf-button">Acompanhar pedido</Link>}
          </div>
        )}
      />
    </div>
  );
}

function RejectModal({ close, submit, error }: { close: () => void; submit: (reason: string) => Promise<void>; error?: string }) {
  const [quick, setQuick] = useState('');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const reason = quick === 'Outro' ? detail.trim() : [quick, detail.trim()].filter(Boolean).join(' — ');
  return (
    <Dialog title="Motivo da recusa" onClose={() => { if (!busy) close(); }}>
      <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        if (!reason || busy) return;
        setBusy(true);
        try { await submit(reason); }
        catch { /* Errors are reported by the order action. */ }
        finally { setBusy(false); }
      }}>
        <label className="block text-sm font-semibold">Motivo rápido
          <select required className="field" value={quick} onChange={(event) => setQuick(event.target.value)}>
            <option value="">Selecione…</option><option>Produto indisponível</option><option>Loja encerrando atendimento</option><option>Não conseguimos atender o pedido</option><option>Problema com endereço</option><option>Outro</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">{quick === 'Outro' ? 'Descreva o motivo' : 'Observação adicional (opcional)'}
          <textarea required={quick === 'Outro'} maxLength={500} className="field min-h-24" value={detail} onChange={(event) => setDetail(event.target.value)} />
        </label>
        {error && <ErrorState description={error} />}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <button type="button" className="mf-button" disabled={busy} onClick={close}>Voltar</button>
          <button type="submit" className="mf-button mf-button--danger" disabled={!reason || busy}>{busy ? 'Recusando…' : 'Recusar pedido'}</button>
        </div>
      </form>
    </Dialog>
  );
}
