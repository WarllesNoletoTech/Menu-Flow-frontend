'use client';

import { Management } from '../../../components/ifood/Management';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Store, BookOpen, ArrowRight, ArrowUpRight, LayoutGrid, MessagesSquare, MessageCircle, ReceiptText, Truck } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { ErrorState, LoadingState, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { validUuid } from '../../../lib/ifood-widget';
import { IfoodPanel,IfoodWidgetPanel } from './IfoodPanel';
import { IfoodLogisticsPanel } from './IfoodLogisticsPanel';
import { RappidexPanel } from './RappidexPanel';
import { timeLabel,useIntegrationData, type Integrations } from './useIntegrationData';

const tabs = [
  { id: 'geral', label: 'Visão geral', icon: LayoutGrid },
  { id: 'ifood', label: 'iFood', icon: ReceiptText },
  { id: 'logistics', label: 'iFood Logistics', icon: Truck },
  { id: 'merchant', label: 'iFood Merchant', icon: Store },
  { id: 'catalog', label: 'iFood Catalog', icon: BookOpen },
  { id: 'widget', label: 'Widget iFood', icon: MessagesSquare },
  { id: 'rappidex', label: 'Rappidex', icon: Truck },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
] as const;
type Tab = typeof tabs[number]['id'];
const ifoodSections: Tab[] = ['ifood', 'logistics', 'merchant', 'catalog', 'widget'];
const primaryTabs = tabs.filter(t => !ifoodSections.includes(t.id) || t.id === 'ifood');

export default function AdminIntegracoesPage() {
  return <Suspense fallback={<LoadingState label="Carregando integrações" />}><IntegrationCenter /></Suspense>;
}

function IntegrationCenter() {
  const query = useSearchParams();
  const current = tabs.find(tab => tab.id === query.get('aba'))?.id ?? 'geral';
  const data = useIntegrationData();
  const { request } = useDashboard();
  const { rappidex } = data;
  const [restaurantId, selectRestaurant] = useState('');
  const scroll = useRef<Partial<Record<Tab, number>>>({});
  const previous = useRef(current);
  useLayoutEffect(() => {
    if (previous.current === current) return;
    previous.current = current;
    window.scrollTo({ top: scroll.current[current] ?? 0, behavior: 'instant' });
  }, [current]);

  function navigate(tab: Tab) {
    if (current === tab) return;
    scroll.current[current] = window.scrollY;
    const url = new URL(window.location.href);
    if (tab === 'geral') url.searchParams.delete('aba');
    else url.searchParams.set('aba', tab);
    window.history.replaceState(null, '', url);
  }

  return <section className="space-y-5">
    <PageHeader title="Integrações" description="Gerencie o atendimento, os vínculos das lojas e a logística de entregas." />
    <nav aria-label="Integrações" className="mf-card mf-tab-strip grid grid-cols-2 gap-1 p-1.5 sm:grid-cols-4 [@media(min-height:600px)]:sticky [@media(min-height:600px)]:top-[calc(76px+env(safe-area-inset-top,0px))] z-20">
      {primaryTabs.map(({ id, label, icon: Icon }) => <button type="button" key={id} onClick={() => navigate(id)}
        aria-current={(id === current || id === 'ifood' && ifoodSections.includes(current)) ? 'page' : undefined} aria-controls={id === 'ifood' ? 'integracao-ifood-central' : 'integracao-' + id}
        className={'flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-1 text-sm font-bold ' +
          (current === id || id === 'ifood' && ifoodSections.includes(current) ? 'bg-primary text-white' : 'text-text-secondary hover:bg-background')}>
        <Icon size={17} aria-hidden />{label}
      </button>)}
    </nav>
    <div id="integracao-geral" hidden={current !== 'geral'}><Overview data={data} navigate={navigate} /></div>
    {ifoodSections.includes(current) && <section id="integracao-ifood-central" className="space-y-4">
      <Panel title="Central iFood" description="Pedidos, entregas, loja e cardápio em uma só integração.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-2"><strong>PDV · Pedidos e loja</strong><StatusBadge tone={data.activity.data?.pdvConfigured ? 'success' : 'warning'}>{data.activity.data?.pdvConfigured ? 'Configurado' : 'Pendente'}</StatusBadge></div>
            <p className="mt-2 text-sm text-text-secondary">Recebimento de pedidos, disponibilidade, horários e catálogo.</p>
          </div>
          <div className="rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-2"><strong>Logistics · Entregas</strong><StatusBadge tone={data.activity.data?.configured ? 'success' : 'warning'}>{data.activity.data?.configured ? 'Configurado' : 'Pendente'}</StatusBadge></div>
            <p className="mt-2 text-sm text-text-secondary">Entregadores, liberação e acompanhamento das entregas próprias.</p>
          </div>
        </div>
        {data.activity.data?.applicationMode && <p className="mt-3 text-sm font-semibold" role="status">{data.activity.data.applicationMode === 'independent' ? (data.activity.data.pdvConfigured && data.activity.data.configured ? 'Aplicativos independentes · credenciais separadas' : 'Credenciais ou ativação pendentes em um dos aplicativos') : data.activity.data.applicationMode === 'shared' ? 'Aplicativo compartilhado · ambiente de teste' : 'Atenção: credenciais incompatíveis'}</p>}
        <label className="mt-4 block text-sm font-semibold">Estabelecimento em foco
          <select className="field font-normal" value={restaurantId} onChange={event => selectRestaurant(event.target.value)}>
            <option value="">Todas as lojas / selecionar no módulo</option>
            {(data.activity.data?.stores ?? []).map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        {!!restaurantId && <p className="mt-2 text-xs text-text-secondary">A mesma loja será selecionada nos painéis de pedidos e entregas.</p>}
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Recursos do iFood">
          {([['ifood', 'Vínculos e pedidos'], ['logistics', 'Entregas'], ['merchant', 'Lojas e horários'], ['catalog', 'Cardápio'], ['widget', 'Widget']] as const).map(([id, label]) => <button key={id} type="button" aria-current={current === id ? 'page' : undefined} className={'mf-button ' + (current === id ? 'mf-button--primary' : '')} onClick={() => navigate(id)}>{label}</button>)}
        </div>
      </Panel>
      <div id="integracao-ifood" hidden={current !== 'ifood'}><IfoodPanel data={data} restaurantId={restaurantId || undefined}/></div>
      {current === 'logistics' && <IfoodLogisticsPanel key={restaurantId} data={data} restaurantId={restaurantId || undefined}/>}
      {(current === 'merchant' || current === 'catalog') && <Management key={current + restaurantId} request={request} module={current} restaurantId={restaurantId || undefined}/>}
      {current === 'widget' && <IfoodWidgetPanel data={data} showBindings={false}/>}
    </section>}
    <div id="integracao-rappidex" hidden={current !== 'rappidex'}>
      <RappidexPanel stores={rappidex.data} storeError={rappidex.error} retry={rappidex.retry} />
    </div>
    <div id="integracao-whatsapp" hidden={current !== 'whatsapp'}>
      <Panel title="WhatsApp" description="Consulte as conexões, os números de telefone e a atividade de cada estabelecimento no módulo de atendimento.">
        <WhatsappSummary resource={data.whatsapp} />
        <Link className="mf-button mf-button--primary mt-5" href="/admin/whatsapp">Abrir módulo WhatsApp <ArrowUpRight size={17} /></Link>
      </Panel>
    </div>
  </section>;
}

function Overview({ data: { stores, global, rappidex, whatsapp,activity }, navigate }: { data: Integrations; navigate: (tab: Tab) => void }) {
  const linked = stores.data?.filter(store => validUuid(store.merchantId)) ?? [];
  const active=activity.data?.stores.filter(s=>s.merchantId);
  const totals=active?.reduce((acc,s)=>({received:acc.received+s.received,pending:acc.pending+s.pending,
    errors:acc.errors+s.errors,unresolved:acc.unresolved+s.unresolved}),{received:0,pending:0,errors:0,unresolved:0});
  const latest=active?.map(s=>s.lastImport).filter((v):v is string=>!!v).sort().pop();
  return <div className="space-y-5">
    {activity.error&&<ErrorState description={activity.error} retry={activity.retry}/>}
    {totals&&<Panel title="Operação iFood" description={'Último pedido importado · '+timeLabel(latest)}>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.entries({'Pedidos importados':totals.received,'Eventos pendentes':totals.pending,'Erros de entrada':totals.errors,'Responsável pendente':totals.unresolved}).map(([label,value])=>
          <div className="rounded-xl bg-background p-3" key={label}><dt className="text-xs text-text-secondary">{label}</dt>
            <dd className="font-heading text-2xl font-bold tabular-nums">{value}</dd></div>)}
      </dl>
      <p className="mt-3 text-sm">{active?.filter(s=>s.logisticsMode==='OWN').length} com frota própria · {active?.filter(s=>s.logisticsMode==='RAPPIDEX').length} com Rappidex · {active?.filter(s=>s.logisticsMode==='MANUAL').length} com entrega manual</p>
    </Panel>}
    <div className="grid gap-4 lg:grid-cols-3">
      {primaryTabs.slice(1).map(({ id, label, icon: Icon }) => <article key={id} className="mf-card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3"><span className="mf-icon-box"><Icon size={21} /></span>
          <h2 className="text-lg font-extrabold">{label}</h2>
        </div>
        {id === 'ifood' && <>
          {global.error && <ErrorState description={global.error} retry={global.retry} />}
          {stores.error ? <ErrorState description={stores.error} retry={stores.retry} /> : stores.data
            ? <Summary count={linked.filter(s=>s.pdvEnabled).length} label="Lojas com recebimento PDV habilitado">
              {stores.data.length - linked.length} sem vínculo · {linked.filter(s => s.enabled).length} com widget habilitado na loja
            </Summary> : <LoadingState blocks={1} />}
        </>}
        {id==='ifood'&&<p className="text-sm text-text-secondary">{active?.filter(s=>s.mode!=='OFF').length??'—'} lojas configuradas · {activity.data?.polling?'Webhook e conciliação':'Webhook'}</p>}
        {id === 'rappidex' && (rappidex.error ? <ErrorState description={rappidex.error} retry={rappidex.retry} /> : rappidex.data
          ? <Summary count={rappidex.data.filter(s => s.rappidexState==='ENABLED').length} label="Lojas habilitadas na Rappidex">
            O vínculo com a empresa é confirmado na Rappidex.
          </Summary> : <LoadingState blocks={1} />)}
        {id === 'whatsapp' && <WhatsappSummary resource={whatsapp} />}
        <button type="button" onClick={() => navigate(id)} className="mt-auto flex min-h-11 items-center justify-between gap-2 border-t border-border pt-3 text-left text-sm font-bold text-success hover:underline">
          {id === 'ifood' ? 'Abrir central iFood' : id === 'rappidex' ? 'Acompanhar entregas' : 'Ver conexões'}<ArrowRight size={17} />
        </button>
      </article>)}
    </div>
    <Panel title="Pedidos do iFood" actions={<StatusBadge tone={stores.data?.some(s=>s.pdvEnabled&&s.pdvConfigured)?'success':'neutral'}>{stores.data?.some(s=>s.pdvEnabled&&s.pdvConfigured)?'PDV configurado':'PDV não configurado'}</StatusBadge>}>
      <div className="flex items-start gap-3 text-sm leading-relaxed text-text-secondary">
        <ReceiptText size={20} className="shrink-0" />
        <p>O widget permite conversar com clientes e acompanhar pedidos na interface do iFood. O PDV permite receber e gerenciar pedidos conforme a permissão de cada loja. A responsabilidade de cada entrega é definida pelo transportador iFood e pelo vínculo logístico confirmado.</p>
      </div>
    </Panel>
  </div>;
}

function Summary({ count, label, children }: { count: number; label: string; children: React.ReactNode }) {
  return <div>
    <p className="font-heading text-3xl font-extrabold tabular-nums">{count}</p>
    <p className="mt-1 text-sm font-semibold">{label}</p>
    <p className="mt-2 text-sm leading-relaxed text-text-secondary">{children}</p>
  </div>;
}

function WhatsappSummary({ resource: { data, error, retry } }: { resource: Integrations['whatsapp'] }) {
  if (error) return <ErrorState description={error} retry={retry} />;
  if (!data) return <LoadingState blocks={1} />;
  return <Summary count={data.stores.filter(s => s.connected).length} label="Lojas com conexão cadastrada">
    {data.ready ? data.stores.filter(s => s.enabled).length + ' com atendimento habilitado.' : 'Configuração do servidor pendente.'}
  </Summary>;
}
