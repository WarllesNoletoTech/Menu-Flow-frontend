'use client';

import { Bot, Cable, CircleCheck, Download, Hand, Link as LinkIcon, MessageSquare, Search, Send, Unplug } from 'lucide-react';
import { FormEvent, useCallback, useDeferredValue, useEffect, useState } from 'react';
import { AiFeatureAdmin } from '../../../components/empresa/WhatsappAiPreferences';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { ChartCard } from '../../../components/ui/charts';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { adminAnalyticsQuery, adminCount, chartDate, trailingDates } from '../../../lib/admin-analytics';
import { API_BASE_URL } from '../../../lib/api';

type Store = { greetingMenuLimit?:number; greetingMenus?:unknown[];
  restaurantId: string; name: string; connected: boolean; enabled: boolean;
  displayPhone: string; phoneNumberId: string; lastError: string; lastReceivedAt?: string;
};
type ServerState = { ready: boolean; missing: string[]; stores: Store[] };
type AiUsage = {model:string|null;ready:boolean;orderPilot:boolean;rows:{_id:string;restaurantName?:string;requests:number;audioRequests?:number;audioSeconds?:number;conversations:number;orders:number;completed:number;receivedFeeCents:number;averageCostBrl:number|null;estimatedMarginBrl:number|null;inputTokens:number;outputTokens:number;estimatedCostBrl:number;unconfirmed:number;unpriced:number}[]};
type AiDiagnostic = {ok:boolean;structuredResponse?:boolean;expectedIntent?:string;productMatched?:boolean;model:string;elapsedMs:number;intent?:string;inputTokens?:number;outputTokens?:number;code?:string;http?:number;param?:string;requestId?:string};
type AudioDiagnostic = {ok:boolean;apiConnected:boolean;configurationOnly:boolean;model:string;elapsedMs:number;maxSeconds:number;sampleRecognized?:boolean;code?:string;providerCode?:string;param?:string;requestId?:string;reason?:string};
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
  const [menuLimit,setMenuLimit]=useState('3');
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
  const [usage,setUsage]=useState<AiUsage>(); const [usageError,setUsageError]=useState('');
  const [diagnostic,setDiagnostic]=useState<AiDiagnostic>(); const [testing,setTesting]=useState(false); const [diagnosticError,setDiagnosticError]=useState('');
  async function testAi(){ if(testing)return;setTesting(true);setDiagnostic(undefined);setDiagnosticError('');try{setDiagnostic(await request<AiDiagnostic>('/whatsapp/admin/ai-diagnose',{method:'POST'}));}catch(e){setDiagnosticError(e instanceof Error?e.message:'Não foi possível executar o diagnóstico.');}finally{setTesting(false);} }
  const [audioDiagnostic,setAudioDiagnostic]=useState<AudioDiagnostic>();const [testingAudio,setTestingAudio]=useState(false);const [audioDiagnosticError,setAudioDiagnosticError]=useState('');
  async function testAudio(){if(testingAudio)return;setTestingAudio(true);setAudioDiagnostic(undefined);setAudioDiagnosticError('');try{setAudioDiagnostic(await request<AudioDiagnostic>('/whatsapp/admin/ai-audio-diagnose',{method:'POST'}));}catch(e){setAudioDiagnosticError(e instanceof Error?e.message:'Não foi possível testar a transcrição.');}finally{setTestingAudio(false);}}
  const loadUsage=useCallback(()=>request<AiUsage>('/whatsapp/admin/ai-usage',{cache:'no-store'}).then(setUsage).catch(e=>setUsageError(e.message)),[request]);
  useEffect(()=>{void loadUsage()},[loadUsage]);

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

  async function saveMenuLimit(event:FormEvent){event.preventDefault();if(!id||busy)return;const limit=Number(menuLimit);if(!menuLimit.trim()||!Number.isInteger(limit)||limit<0||limit>10){setError('Informe um limite inteiro entre 0 e 10.');return;}setBusy(true);setError('');setNotice('');try{await request(`/whatsapp/admin/stores/${id}/greeting-menu-limit`,{method:'PATCH',body:JSON.stringify({limit})});await load();setNotice('Limite de arquivos atualizado.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível atualizar o limite.');}finally{setBusy(false);}}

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
    {data && <div className="grid gap-3 mf-metric-grid">
      <MetricCard label="Estabelecimentos conectados" value={adminCount(data.stores.filter(item => item.connected).length)} icon={<Cable size={19} />} />
      <MetricCard label="Com autoatendimento ativo" value={adminCount(data.stores.filter(item => item.connected && item.enabled).length)} icon={<Bot size={19} />} />
      <MetricCard label="Sem número conectado" value={adminCount(data.stores.filter(item => !item.connected).length)} icon={<Unplug size={19} />} />
    </div>}
    {data && !data.ready && <Panel title="Configuração do servidor pendente" description="Consulte o guia WHATSAPP-AUTOATENDIMENTO.md para preencher as variáveis obrigatórias."><ul className="grid gap-2 text-sm sm:grid-cols-2">{data.missing.map(item => <li key={item}><code className="break-all">{item}</code></li>)}</ul></Panel>}

    <div className="grid gap-4 xl:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)]">
      <Panel title="Estabelecimentos" description="Selecione a loja para gerenciar o número conectado.">
        <label className="text-sm font-semibold"><span className="flex items-center gap-2"><Search size={15} /> Buscar estabelecimento</span><input className="field" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome da loja" /></label>
        {visible.length ? <ul className="mt-3 max-h-72 divide-y divide-border overflow-y-auto">{visible.map(item => (
          <li key={item.restaurantId} className="py-1.5"><button type="button" disabled={busy} aria-pressed={id === item.restaurantId}
            className={`flex min-h-12 w-full flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-sm ${id === item.restaurantId ? 'border-primary bg-success/10' : 'border-transparent hover:bg-background'}`}
            onClick={() => { setId(item.restaurantId); setMenuLimit(String(item.greetingMenuLimit??3)); setPhone(item.phoneNumberId); setToken(''); setNotice(''); setError(''); }}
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

    {store&&<Panel title="Limite de cardápios na saudação" description="Controle a quantidade de arquivos permitida para este estabelecimento."><form onSubmit={saveMenuLimit} className="space-y-3"><label className="block text-sm font-semibold">Quantidade de arquivos (0 a 10)<input className="field" type="number" min={0} max={10} step={1} required value={menuLimit} onChange={event=>setMenuLimit(event.target.value)}/></label><p className="text-xs text-text-secondary">Atualmente: {store.greetingMenuLimit??3} autorizado(s), {store.greetingMenus?.length??0} cadastrado(s). Zero desativa o envio. Reduzir o limite não exclui arquivos; somente os primeiros dentro do limite serão enviados.</p><button type="submit" className="mf-button mf-button--primary" disabled={busy}>Salvar limite</button></form></Panel>}
    {store&&<AiFeatureAdmin key={store.restaurantId} request={request} id={store.restaurantId}/>}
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
        <div className="grid gap-3 mf-metric-grid">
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
        <p className="mt-3 text-sm text-text-secondary">O histórico de atendimento não calcula conversão ou margem financeira. Consulte o consumo de IA abaixo.</p>
      </>}
    </Panel>

    <Panel title="Diagnóstico da OpenAI" description="Teste real do mesmo formato JSON utilizado no atendimento. Usa dados fictícios, pode consumir créditos e não cria pedidos." actions={<button type="button" className="mf-button mf-button--primary" disabled={testing} onClick={()=>void testAi()}>{testing?'Testando…':'Testar conexão com a IA'}</button>}>
      {diagnosticError&&<ErrorState description={diagnosticError}/>}
      {diagnostic&&<div role="status" className="space-y-2 text-sm"><StatusBadge tone={diagnostic.ok?'success':'warning'}>{diagnostic.ok?'Conexão e interpretação aprovadas':diagnostic.structuredResponse?'API conectada · interpretação divergente':'Falha no diagnóstico'}</StatusBadge><p>Modelo: {diagnostic.model||'não configurado'} · {diagnostic.elapsedMs} ms</p>{(diagnostic.structuredResponse||diagnostic.ok)&&<><p>Intenção retornada: {diagnostic.intent} · Esperada: {diagnostic.expectedIntent||'SEARCH'}</p>{typeof diagnostic.productMatched==='boolean'&&<p>Produto identificado corretamente: {diagnostic.productMatched?'Sim':'Não'}</p>}<p>Tokens: {diagnostic.inputTokens} entrada / {diagnostic.outputTokens} saída</p></>}{!diagnostic.ok&&<p>Código: {diagnostic.code}{diagnostic.http?` · HTTP ${diagnostic.http}`:''}{diagnostic.param?` · Parâmetro: ${diagnostic.param}`:''}{diagnostic.requestId?` · ID: ${diagnostic.requestId}`:''}</p>}{diagnostic.structuredResponse&&!diagnostic.ok&&<p>A OpenAI respondeu em JSON válido, mas não interpretou o produto como esperado. Mantenha o piloto de pedidos desativado até validar o atendimento.</p>}</div>}
    </Panel>
    <Panel title="Diagnóstico da transcrição de áudio" description="Teste real da OpenAI usando uma gravação sintética, sem dados de clientes. Consome uma transcrição e não verifica o download da Meta." actions={<button type="button" className="mf-button mf-button--primary" disabled={testingAudio} onClick={()=>void testAudio()}>{testingAudio?'Testando áudio…':'Testar transcrição de áudio'}</button>}>
      {audioDiagnosticError&&<ErrorState description={audioDiagnosticError}/>}
      {audioDiagnostic&&<div role="status" className="space-y-2 text-sm">
        <StatusBadge tone={audioDiagnostic.ok?'success':'warning'}>{audioDiagnostic.ok?'Transcrição de teste aprovada':audioDiagnostic.apiConnected?'OpenAI respondeu, mas não reconheceu a amostra':'Transcrição indisponível'}</StatusBadge>
        <p>Modelo: {audioDiagnostic.model} · {audioDiagnostic.elapsedMs} ms · limite: {audioDiagnostic.maxSeconds} s</p>
        {audioDiagnostic.configurationOnly&&<p>Configuração incompleta no Heroku; nenhuma chamada paga foi realizada.</p>}
        {audioDiagnostic.code&&<p>Código: {audioDiagnostic.code}{audioDiagnostic.providerCode?' · Provedor: '+audioDiagnostic.providerCode:''}{audioDiagnostic.reason?' · Motivo: '+audioDiagnostic.reason:''}{audioDiagnostic.requestId?' · ID: '+audioDiagnostic.requestId:''}</p>}
        {audioDiagnostic.ok&&<p>A OpenAI transcreveu o teste. Para validar a mídia do WhatsApp, envie um áudio real pelo número autorizado da loja.</p>}
      </div>}
    </Panel>
    <Panel title="Consumo da inteligência artificial" description="Mês atual, por estabelecimento, sem o consumo do simulador (exibido separadamente por loja). Custos estimados conforme tarifas configuradas no servidor; requisições sem confirmação podem ter sido cobradas. Saldo = taxas recebidas de pedidos IA criados no mês menos custo estimado da IA; não inclui Meta, impostos ou infraestrutura." actions={<button className="mf-button" onClick={()=>void loadUsage()}>Atualizar</button>}>
      {usageError&&<ErrorState description={usageError}/>}{usage&&<><p className="mb-3 text-sm">Modelo: {usage.model||'não configurado'} · {usage.ready?'API configurada':'IA indisponível'} · Pedidos por IA: {usage.orderPilot?'piloto habilitado':'piloto desativado'}</p><div className="mf-table-scroll min-w-0 max-w-full overflow-x-auto" role="region" aria-label="Consumo de IA por estabelecimento" tabIndex={0}><table className="w-full text-sm"><thead><tr><th className="text-left">Loja</th><th>Chamadas</th><th>Áudios</th><th>Minutos de áudio</th><th>Tokens entrada</th><th>Tokens saída</th><th>Custo estimado</th><th>Sem confirmação</th><th>Conversas</th><th>Pedidos concluídos</th><th>Custo/pedido</th><th>Taxas recebidas</th><th>Saldo estimado</th></tr></thead><tbody>{usage.rows.map(r=><tr key={r._id} className="border-t border-border"><td className="py-2">{r.restaurantName||r._id}</td><td className="text-center">{r.requests}</td><td className="text-center">{r.audioRequests||0}</td><td className="text-center">{((r.audioSeconds||0)/60).toFixed(2)}</td><td className="text-center">{r.inputTokens}</td><td className="text-center">{r.outputTokens}</td><td className="text-center">{r.estimatedCostBrl.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}{r.unpriced>0?' (parcial)':''}</td><td className="text-center">{r.unconfirmed}</td><td className="text-center">{r.conversations}</td><td className="text-center">{r.completed}/{r.orders}</td><td className="text-center">{r.averageCostBrl===null?'—':r.averageCostBrl.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</td><td className="text-center">{(r.receivedFeeCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</td><td className="text-center">{r.estimatedMarginBrl===null?'—':r.estimatedMarginBrl.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</td></tr>)}</tbody></table>{!usage.rows.length&&<p>Nenhum consumo registrado neste mês.</p>}</div></>}
    </Panel>
    {dialog && <Dialog title="Desconectar este número?" description="As mensagens que ainda estão na fila serão canceladas." onClose={() => setDialog(false)}>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="mf-button" onClick={() => setDialog(false)}>Manter conexão</button>
        <button type="button" className="mf-button mf-button--danger" onClick={() => void disconnect()}>Desconectar</button>
      </div>
    </Dialog>}
  </section>;
}
