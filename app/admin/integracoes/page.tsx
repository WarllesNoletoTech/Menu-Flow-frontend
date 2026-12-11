'use client';

import Link from 'next/link';
import { Activity, ArrowUpRight, CircleCheck, CircleX, Clipboard, Clock3, Send, Store, Truck } from 'lucide-react';
import { FormEvent, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { ChartCard } from '../../../components/ui/charts';
import { EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Pagination, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { adminAnalyticsQuery, adminCount, trailingDates } from '../../../lib/admin-analytics';

type RappidexStore = {
  restaurantId: string; name: string; legalName: string; city: string; state: string;
  open: boolean; blocked: boolean; deliveryEnabled: boolean; rappidexEnabled: boolean;
};
type Report = {
  enabledStores: number; sent: number; waitingRelease: number; inProgress: number; delivered: number; cancelled: number;
  averageFromSyncMinutes: number | null;
  latest: Array<{ restaurantId: string; restaurantName?: string; orderNumber: string; rappidexDeliveryId: string; rappidexStatus?: string; rappidexStatusLabel?: string; rappidexSyncedAt: string }>;
};

const cityLabel = (store: RappidexStore) => [store.city, store.state].filter(Boolean).join(' / ');
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

export default function AdminIntegracoesPage() {
  const { request } = useDashboard();
  const [stores, setStores] = useState<RappidexStore[]>();
  const [search, setSearch] = useState('');
  const keyword = useDeferredValue(search.trim().toLocaleLowerCase('pt-BR'));
  const [city, setCity] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [storeError, setStoreError] = useState('');
  const [reportError, setReportError] = useState('');
  const [report, setReport] = useState<Report>();
  const [draft, setDraft] = useState(() => trailingDates(14));
  const [range, setRange] = useState(draft);

  useEffect(() => {
    const controller = new AbortController();
    request<RappidexStore[]>('/restaurants/integrations/rappidex', { signal: controller.signal }).then(setStores).catch(error => {
      if (!controller.signal.aborted) setStoreError(error instanceof Error ? error.message : 'Não foi possível carregar as lojas.');
    });
    return () => controller.abort();
  }, [request]);

  const location = stores?.find(store => city && cityLabel(store) === city);
  const filterCity = location?.city;
  const filterState = location?.state;

  useEffect(() => {
    const controller = new AbortController();
    setReport(undefined);
    setReportError('');
    request<Report>('/admin/analytics/rappidex?' + adminAnalyticsQuery({ ...range, city: filterCity, state: filterState }), { signal: controller.signal, cache: 'no-store' })
      .then(value => { if (!controller.signal.aborted) setReport(value); })
      .catch(error => { if (!controller.signal.aborted) setReportError(error instanceof Error ? error.message : 'Não foi possível carregar o histórico.'); });
    return () => controller.abort();
  }, [filterCity, filterState, range, request]);

  const cities = [...new Set(stores?.map(cityLabel).filter(Boolean))].sort((left, right) => left.localeCompare(right, 'pt-BR'));
  const filtered = useMemo(() => stores?.filter(store =>
    (!city || cityLabel(store) === city) &&
    (!keyword || [store.name, store.legalName, store.city, store.state, store.restaurantId].some(value => value?.toLocaleLowerCase('pt-BR').includes(keyword))),
  ) ?? [], [city, keyword, stores]);
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  const currentPage = Math.min(page, pages);
  const entries = filtered.slice((currentPage - 1) * 12, currentPage * 12);

  async function copyId(store: RappidexStore) {
    try {
      await navigator.clipboard.writeText(store.restaurantId);
      setNotice('ID copiado para vincular ' + store.name + '.');
    } catch {
      setNotice('Não foi possível copiar automaticamente. Você pode selecionar o ID na lista.');
    }
  }

  function applyRange(event: FormEvent) {
    event.preventDefault();
    setRange({ ...draft });
  }

  return <section className="space-y-6">
    <PageHeader title="Integrações de entrega" description="Acompanhe a sincronização com a Rappidex e localize o identificador de cada loja." />
    <div className="mf-card flex flex-wrap items-center justify-between gap-3 p-4">
      <span><strong className="block">iFood · Chat oficial</strong><small className="text-text-secondary">Configure o widget de atendimento por estabelecimento, sem alterar o Logistics do Rappidex.</small></span>
      <Link href="/admin/integracoes/ifood" className="mf-button mf-button--primary">Configurar iFood</Link>
    </div>
    <Panel title="Rappidex" description="Cadastre o ID do Menu Flow na empresa correspondente na Rappidex para vincular pedidos elegíveis de entrega.">
      <form className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={applyRange}>
        <label className="text-sm font-semibold">Cidade<select className="field" value={city} onChange={event => { setCity(event.target.value); setPage(1); }}>
          <option value="">Todas as cidades</option>{cities.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <label className="text-sm font-semibold">Envios a partir de<input className="field" required type="date" value={draft.start} max={draft.end} onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
        <label className="text-sm font-semibold">Envios até<input className="field" required type="date" value={draft.end} min={draft.start} onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
        <button type="submit" className="mf-button mf-button--primary">Atualizar período</button>
      </form>
      <p className="mt-3 text-sm text-text-secondary">Na Rappidex, abra Empresas cadastradas → Integração Menu Flow. A ativação do vínculo é feita na Rappidex. Somente pedidos de entrega são enviados.</p>
    </Panel>
    {reportError && <ErrorState description={reportError} retry={() => setRange({ ...range })} />}
    {!reportError && !report && <LoadingState label="Carregando entregas sincronizadas" />}
    {report && <>
      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Lojas habilitadas no Menu Flow" value={adminCount(report.enabledStores)} icon={<Store size={19} />} detail="Configuração local" />
        <MetricCard label="Pedidos enviados" value={adminCount(report.sent)} icon={<Send size={19} />} detail="Envios confirmados no período" />
        <MetricCard label="Aguardando liberação" value={adminCount(report.waitingRelease)} icon={<Clock3 size={19} />} />
        <MetricCard label="Entregas em andamento" value={adminCount(report.inProgress)} icon={<Truck size={19} />} />
        <MetricCard label="Entregas concluídas" value={adminCount(report.delivered)} icon={<CircleCheck size={19} />} />
        <MetricCard label="Entregas canceladas" value={adminCount(report.cancelled)} icon={<CircleX size={19} />} />
        <MetricCard label="Tempo médio até a conclusão" value={report.averageFromSyncMinutes === null ? 'Indisponível' : adminCount(report.averageFromSyncMinutes) + ' min'} icon={<Activity size={19} />} detail="Da primeira sincronização à conclusão registrada" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,.75fr)_minmax(0,1.25fr)]">
        <ChartCard title="Situação das entregas" description="Status atual dos envios no período." data={report.sent ? [
          { label: 'Aguardando liberação', value: report.waitingRelease },
          { label: 'Em andamento', value: report.inProgress },
          { label: 'Concluídas', value: report.delivered },
          { label: 'Canceladas', value: report.cancelled },
        ] : []} />
        <Panel title="Entregas recentes" description="Até 20 envios mais recentes do período.">
          {report.latest.length ? <ul className="divide-y divide-border">{report.latest.map(row => (
            <li key={row.rappidexDeliveryId} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
              <span className="min-w-0"><strong className="block break-words text-sm">{row.orderNumber || 'Pedido'} · {row.restaurantName ?? 'Estabelecimento'}</strong><small className="break-words text-text-secondary">{dateTime.format(new Date(row.rappidexSyncedAt))} · {row.rappidexDeliveryId}</small></span>
              <StatusBadge tone={row.rappidexStatus === 'FINALIZADO' ? 'success' : row.rappidexStatus === 'CANCELADO' ? 'danger' : 'info'}>{row.rappidexStatusLabel || row.rappidexStatus || 'Sincronizado'}</StatusBadge>
            </li>
          ))}</ul> : <EmptyState title="Nenhuma entrega sincronizada" />}
        </Panel>
      </div>
    </>}

    <Panel title="Vincular empresas" description="Copie apenas o identificador da empresa correspondente na Rappidex.">
      <label className="block max-w-md text-sm font-semibold">Pesquisar estabelecimento<input className="field" placeholder="Nome, cidade ou ID" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
      {notice && <p role="status" className="my-3 rounded-xl bg-background p-3 text-sm">{notice}</p>}
      {storeError && <ErrorState description={storeError} />}
      {!stores && !storeError && <div className="mt-4"><LoadingState label="Carregando empresas" /></div>}
      {stores && !entries.length && <EmptyState title="Nenhuma empresa encontrada" description="Ajuste a pesquisa ou a cidade selecionada." />}
      {entries.length > 0 && <ul className="mt-3 divide-y divide-border">{entries.map(store => (
        <li key={store.restaurantId} className="grid min-w-0 gap-2 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
          <div className="min-w-0"><Link href={`/admin/restaurantes/${store.restaurantId}`} className="inline-flex flex-wrap items-center gap-1 break-words text-sm font-bold hover:text-primary">{store.name} <ArrowUpRight size={14} /></Link><p className="text-xs text-text-secondary">{cityLabel(store) || 'Cidade não cadastrada'} · {store.deliveryEnabled ? 'Entrega ativa' : 'Entrega desativada'}</p></div>
          <div className="min-w-0"><StatusBadge tone={store.blocked ? 'danger' : store.rappidexEnabled ? 'success' : 'neutral'}>{store.blocked ? 'Loja bloqueada' : store.rappidexEnabled ? 'Habilitada no Menu Flow' : 'Sem habilitação local'}</StatusBadge><code className="mt-1 block break-all text-xs text-text-secondary">{store.restaurantId}</code></div>
          <button type="button" className="mf-button justify-self-start" onClick={() => void copyId(store)}><Clipboard size={16} /> Copiar ID</button>
        </li>
      ))}</ul>}
      <Pagination page={currentPage} pages={pages} onPageChange={setPage} />
    </Panel>
  </section>;
}
