'use client';

import { Bot, Cable, CircleCheck, Download, Hand, Link as LinkIcon, MessageSquare, Search, Send, Unplug } from 'lucide-react';
import { FormEvent, useCallback, useDeferredValue, useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { ChartCard } from '../../../components/ui/charts';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { adminAnalyticsQuery, adminCount, chartDate, trailingDates } from '../../../lib/admin-analytics';
import { API_BASE_URL } from '../../../lib/api';

type Store = {
  restaurantId: string; name: string; connected: boolean; enabled: boolean;
  displayPhone: string; phoneNumberId: string; lastError: string; lastReceivedAt?: string;
};
type ServerState = { ready: boolean; missing: string[]; stores: Store[] };
type Activity = {
  partial: boolean; conversations: number; incoming: number; outgoing: number; manual: number; automatic: number;
  daily: Array<{ date: string; incoming: number; outgoing: number }>;
};
const lastReceived = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

export default function AdminWhatsapp() {
  const { request } = useDashboard();
  const [data, setData] = useState<ServerState>();
  const [id, setId] = useState('');
  const [phone, setPhone] = useState('');
  const [token, setToken] = useState('');
  const [search, setSearch] = useState('');
  const keyword = useDeferredValue(search.trim().toLocaleLowerCase('pt-BR'));
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activityError, setActivityError] = useState('');
  const [activity, setActivity] = useState<Activity>();
  const [days, setDays] = useState(14);

  const load = useCallback(async () => {
    try {
      setData(await request<ServerState>('/whatsapp/admin/stores', { cache: 'no-store' }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível consultar as conexões.');
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const controller = new AbortController();
    setActivity(undefined);
    setActivityError('');
    request<Activity>('/admin/analytics/whatsapp?' + adminAnalyticsQuery({ ...trailingDates(days), restaurantId: id }), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setActivity(value); })
      .catch(cause => { if (!controller.signal.aborted) setActivityError(cause instanceof Error ? cause.message : 'Não foi possível carregar a atividade.'); });
    return () => controller.abort();
  }, [days, id, request]);

  const store = data?.stores.find(item => item.restaurantId === id);
  const visible = data?.stores.filter(item => item.name.toLocaleLowerCase('pt-BR').includes(keyword)) ?? [];

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/whatsapp/admin/stores/${id}/connection`, { method: 'POST', body: JSON.stringify({ phoneNumberId: phone.trim(), accessToken: token.trim() }) });
      setToken('');
      setNotice('Credenciais validadas. Confirme a assinatura do webhook na Meta para que o lojista possa ativar o autoatendimento.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao conectar.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setDialog(false);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/whatsapp/admin/stores/${id}/connection`, { method: 'DELETE' });
      setToken('');
      setPhone('');
      await load();
      setNotice('Número desconectado do Menu Flow.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao desconectar.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-6">
    <PageHeader title="WhatsApp" description="Gerencie as conexões por estabelecimento e acompanhe a atividade registrada." actions={data && <StatusBadge tone={data.ready ? 'success' : 'warning'}>{data.ready ? 'Servidor configurado' : 'Configuração pendente'}</StatusBadge>} />
    {error && <ErrorState description={error} />}
    {notice && <p role="status" className="mf-panel px-4 py-3 text-sm text-success">{notice}</p>}
    {!data && !error && <LoadingState label="Carregando conexões do WhatsApp" />}
    {data && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <MetricCard label="Estabelecimentos conectados" value={adminCount(data.stores.filter(item => item.connected).length)} icon={<Cable size={19} />} />
      <MetricCard label="Com autoatendimento ativo" value={adminCount(data.stores.filter(item => item.connected && item.enabled).length)} icon={<Bot size={19} />} />
      <MetricCard label="Sem número conectado" value={adminCount(data.stores.filter(item => !item.connected).length)} icon={<Unplug size={19} />} />
    </div>}
    {data && !data.ready && <Panel title="Configuração do servidor pendente" description="Consulte o guia WHATSAPP-AUTOATENDIMENTO.md para preencher as variáveis obrigatórias."><ul className="grid gap-2 text-sm sm:grid-cols-2">{data.missing.map(item => <li key={item}><code className="break-all">{item}</code></li>)}</ul></Panel>}

    <div className="grid gap-4 xl:grid-cols-[.7fr_1.3fr]">
      <Panel title="Estabelecimentos" description="Selecione a loja para gerenciar o número conectado.">
        <label className="text-sm font-semibold"><span className="flex items-center gap-2"><Search size={15} /> Buscar estabelecimento</span><input className="field" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome da loja" /></label>
        {visible.length ? <ul className="mt-3 max-h-72 divide-y divide-border overflow-y-auto">{visible.map(item => (
          <li key={item.restaurantId} className="py-1.5"><button type="button" disabled={busy} aria-pressed={id === item.restaurantId}
            className={`flex min-h-12 w-full flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-sm ${id === item.restaurantId ? 'border-primary bg-success/10' : 'border-transparent hover:bg-background'}`}
            onClick={() => { setId(item.restaurantId); setPhone(item.phoneNumberId); setToken(''); setNotice(''); setError(''); }}
          ><span className="min-w-0 break-words font-semibold">{item.name}{item.displayPhone && <small className="block font-normal text-text-secondary">{item.displayPhone}</small>}</span><StatusBadge tone={item.connected ? 'success' : 'neutral'}>{item.connected ? 'Conectado' : 'Sem conexão'}</StatusBadge></button></li>
        ))}</ul> : data && <EmptyState title="Nenhuma loja corresponde à busca" />}
      </Panel>

      <Panel title={store?.name || 'Conexão do estabelecimento'} description={store ? 'Configure as credenciais autorizadas desse número na Meta.' : undefined}
        actions={store?.connected && <StatusBadge tone="success">Conectado</StatusBadge>}>
        {store ? <form onSubmit={connect} className="grid gap-4">
          <label className="text-sm font-semibold">ID do número de telefone<input required pattern="[0-9]{5,30}" readOnly={store.connected} inputMode="numeric" className="field" value={phone} onChange={event => setPhone(event.target.value)} /></label>
          <label className="text-sm font-semibold">Token de acesso da Meta<input required type="password" autoComplete="new-password" minLength={20} maxLength={4096} className="field" value={token} onChange={event => setToken(event.target.value)} /></label>
          <p className="text-sm text-text-secondary">Use um token de sistema com permissão sobre o número. Tokens temporários expiram.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !data?.ready} className="mf-button mf-button--primary"><CircleCheck size={16} /> {busy ? 'Processando…' : store.connected ? 'Validar e atualizar token' : 'Validar e conectar'}</button>
            {store.connected && <button type="button" className="mf-button mf-button--danger" disabled={busy} onClick={() => setDialog(true)}><Unplug size={16} /> Desconectar</button>}
          </div>
          {store.lastReceivedAt && <p className="text-sm text-text-secondary">Última mensagem recebida em {lastReceived.format(new Date(store.lastReceivedAt))}.</p>}
          {store.lastError && <ErrorState description={store.lastError} />}
        </form> : <EmptyState title="Selecione um estabelecimento" description="A conexão e o estado de atendimento aparecem aqui." />}
      </Panel>
    </div>

    <Panel title="Recebimento de mensagens" description="Assine o campo messages no aplicativo da Meta e inscreva a conta WhatsApp Business da loja nesse aplicativo.">
      <code className="flex flex-wrap items-center gap-2 break-all rounded-xl border border-border bg-background p-3 text-xs"><LinkIcon size={16} className="shrink-0" /> {API_BASE_URL}/whatsapp/webhook</code>
      <p className="mt-2 text-sm text-text-secondary">O token de verificação é definido no servidor. A validação das credenciais não substitui a assinatura do webhook.</p>
    </Panel>

    <Panel title={store ? 'Atividade de ' + store.name : 'Atividade dos estabelecimentos'} description="Mensagens registradas durante o período. A retenção das mensagens é de 30 dias." actions={
      <label className="text-sm font-semibold">Período<select className="field" value={days} onChange={event => setDays(Number(event.target.value))}><option value={7}>Últimos 7 dias</option><option value={14}>Últimos 14 dias</option><option value={28}>Últimos 28 dias</option></select></label>
    }>
      {activityError && <ErrorState description={activityError} />}
      {!activity && !activityError && <LoadingState label="Carregando registros de atividade" />}
      {activity && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Conversas com atividade" value={adminCount(activity.conversations)} icon={<MessageSquare size={19} />} />
          <MetricCard label="Mensagens recebidas" value={adminCount(activity.incoming)} icon={<Download size={19} />} />
          <MetricCard label="Mensagens enviadas" value={adminCount(activity.outgoing)} icon={<Send size={19} />} />
          <MetricCard label="Envios manuais pelo painel" value={adminCount(activity.manual)} icon={<Hand size={19} />} />
          <MetricCard label="Respostas automatizadas" value={adminCount(activity.automatic)} icon={<Bot size={19} />} />
        </div>
        <div className="mt-4 grid gap-3 xl:grid-cols-2">
          <ChartCard title="Mensagens recebidas por dia" data={activity.daily.map(point => ({ label: chartDate(point.date), value: point.incoming }))} />
          <ChartCard title="Mensagens enviadas por dia" data={activity.daily.map(point => ({ label: chartDate(point.date), value: point.outgoing }))} variant="line" />
        </div>
        {activity.partial && <p className="mt-3 text-sm text-text-secondary">O total cobre apenas as mensagens ainda disponíveis no histórico.</p>}
        <p className="mt-3 text-sm text-text-secondary">Consumo de IA, pedidos convertidos e taxa de conversão estão indisponíveis no histórico de atendimento.</p>
      </>}
    </Panel>

    {dialog && <Dialog title="Desconectar este número?" description="As mensagens que ainda estão na fila serão canceladas." onClose={() => setDialog(false)}>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="mf-button" onClick={() => setDialog(false)}>Manter conexão</button>
        <button type="button" className="mf-button mf-button--danger" onClick={() => void disconnect()}>Desconectar</button>
      </div>
    </Dialog>}
  </section>;
}
