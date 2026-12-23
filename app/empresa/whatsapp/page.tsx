'use client';
import { ArrowLeft, Bot, Headset, MessagesSquare, Send, Settings2, UserRound } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isChatNearBottom } from '../../../lib/chat-scroll';
import { mergeWhatsAppHistory } from '../../../lib/whatsapp-history';
import { RequestSequencer } from '../../../lib/request-sequencer';
import WhatsappAiPreferences from '../../../components/empresa/WhatsappAiPreferences';
import { AiRecovery } from '../../../components/empresa/WhatsappAiCommercial';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { EmptyState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
type GreetingMenuFile = {type:'image'|'document';fileId?:string;name?:string;size?:number;url?:string};
type GreetingConfig = {greetingMenuLimit:number;greetingMenus:GreetingMenuFile[];greetingMenuBytes:number;greetingMenuTotalLimit:number};
type Settings = Partial<GreetingConfig> & { defaultMessages?:{greeting:string;deliveryText:string;handoffText:string}; aiEnabled?:boolean; aiReady?:boolean; aiOrderPilot?:boolean; connected: boolean; serverReady: boolean; enabled: boolean; displayPhone: string; greeting: string; greetingMenuType?:'none'|'image'|'document'; greetingMenuUrl?:string; deliveryText: string; handoffText: string; menuUrl: string; lastError: string; lastReceivedAt?: string };
type Conversation = { _id: string; customerPhone: string; customerName: string; human: boolean; handoffRequestedAt?: string; optedOut: boolean; lastText: string; lastIncomingAt?: string; sessionClosedAt?:string; sessionClosedReason?:string };
type Message = { _id: string; direction: string; text: string; status: string; error?: string; source?: string; createdAt: string; mediaKind?:string; transcriptionStatus?:string; audioSeconds?:number; aiQualityEvents?:string[] };
type History = { assignedElsewhere?: boolean; needsOperator?: boolean; conversation: Conversation; canReply: boolean; messages: Message[]; incremental?: boolean; cursor?: string };
const qualityLabels:Record<string,string>={CLARIFICATION:'Esclarecimento',CART_COMPLAINT:'Correção solicitada',CART_EDIT:'Alteração de carrinho',CONFIRMATION_REVIEW:'Revisão de confirmação',FALLBACK:'Contingência',ADDON_CLARIFICATION:'Dúvida de adicional'};
const sourceLabels: Record<string,string> = {AI:'IA',RULE:'Robô convencional / regra',FALLBACK:'Resposta de contingência',MANUAL:'Atendimento humano'};
const statusLabels: Record<string,string> = { pending:'Na fila', sending:'Enviando', sent:'Enviada à Meta', delivered:'Entregue', read:'Lida', failed:'Falhou', unknown:'Envio sem confirmação', cancelled:'Cancelada', received:'Recebida' };
export default function WhatsappPage() {
  const { request } = useEmpresa();
  const [settings,setSettings] = useState<Settings|null>(null); const [list,setList] = useState<Conversation[]>([]);
  const [inboxLoaded, setInboxLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'human' | 'auto' | 'paused' | 'closed'>('all');
  useEffect(() => { const showHuman = () => setFilter('human'); if (new URLSearchParams(window.location.search).get('filter') === 'human') showHuman(); window.addEventListener('menu-flow:whatsapp-show-human', showHuman); return () => window.removeEventListener('menu-flow:whatsapp-show-human', showHuman); }, []);
  const [selected,setSelected] = useState(''); const [history,setHistory] = useState<History|null>(null);
  const [reply,setReply] = useState(''); const [error,setError] = useState(''); const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false); const [tab,setTab] = useState<'inbox'|'settings'|'ai'|'recovery'>('inbox');
  const requestId = useRef(''); const active = useRef('');
  const listRequests = useRef(new RequestSequencer());
  const historyRequests = useRef(new RequestSequencer());
  const historyController = useRef<AbortController | null>(null);
  const listLoading = useRef<number|null>(null);
  const historyLoading = useRef<{cid:string;sequence:number}|null>(null);
  const historyCursor = useRef<{cid:string;cursor:string}|null>(null);
  const activeTab = useRef(tab);activeTab.current=tab;
  const attendanceMutation = useRef('');
  const messageViewport = useRef<HTMLDivElement|null>(null);
  const threadViewport = useRef<HTMLDivElement|null>(null);
  useEffect(() => {
    if (selected && tab === 'inbox' && window.matchMedia('(max-width: 1279px)').matches) threadViewport.current?.scrollIntoView({block: 'start', behavior: 'instant'});
  }, [selected, tab]);
  const scrollState = useRef<{element:HTMLDivElement|null;conversation:string;follow:boolean}>({element:null,conversation:'',follow:true});
  const [hasNewMessages,setHasNewMessages] = useState(false);
  const lastMessageId=useRef('');
  const jumpToLatest = useCallback(() => {
    const el=messageViewport.current;if(!el)return;
    scrollState.current.follow=true;el.scrollTop=el.scrollHeight;setHasNewMessages(false);
  },[]);
  useLayoutEffect(()=>{
    const el=messageViewport.current;
    if(!el||tab!=='inbox'||!history||history.conversation._id!==selected)return;
    const latest=history.messages.at(-1)?._id||'';
    const state=scrollState.current;
    if(state.element!==el||state.conversation!==selected){
      scrollState.current={element:el,conversation:selected,follow:true};lastMessageId.current=latest;jumpToLatest();return;
    }
    if(state.follow)jumpToLatest();
    else if(latest!==lastMessageId.current)setHasNewMessages(true);
    lastMessageId.current=latest;
  },[history,selected,tab,jumpToLatest]);
  const loadList = useCallback(async () => {
    const sequence=listRequests.current.begin();
    listLoading.current=sequence;
    try {
      const result=await request<Conversation[]>('/whatsapp/conversations',{cache:'no-store'});
      if(listRequests.current.isCurrent(sequence)){setList(result);setInboxLoaded(true);}
    } catch(e) { if(listRequests.current.isCurrent(sequence))setError(e instanceof Error?e.message:'Não foi possível carregar as conversas.'); }
    finally { if(listLoading.current===sequence)listLoading.current=null; }
  },[request]);
  const loadHistory = useCallback(async (cid:string) => {
    historyController.current?.abort();
    const controller = new AbortController();
    historyController.current = controller;
    const sequence=historyRequests.current.begin();
    historyLoading.current={cid,sequence};
    const since=historyCursor.current?.cid===cid?historyCursor.current.cursor:undefined;
    try {
      const path=`/whatsapp/conversations/${cid}`+(since?`?since=${encodeURIComponent(since)}`:'');
      const result=await request<History>(path,{cache:'no-store',signal:controller.signal});
      if(!controller.signal.aborted&&active.current===cid&&historyRequests.current.isCurrent(sequence)){
        setHistory(current=>{
          if(!result.incremental||!current||current.conversation._id!==cid)return result;
          const previous=current.conversation,updated=result.conversation;
          const unchanged=result.messages.length===0 &&
            previous.lastIncomingAt===updated.lastIncomingAt && previous.lastText===updated.lastText &&
            previous.customerName===updated.customerName && previous.human===updated.human &&
            previous.optedOut===updated.optedOut && previous.handoffRequestedAt===updated.handoffRequestedAt &&
            previous.sessionClosedAt===updated.sessionClosedAt &&
            current.canReply===result.canReply && current.assignedElsewhere===result.assignedElsewhere &&
            current.needsOperator===result.needsOperator;
          if(unchanged)return current;
          return {...result,messages:mergeWhatsAppHistory(current.messages,result.messages)};
        });
        historyCursor.current=result.cursor?{cid,cursor:result.cursor}:null;
      }
    } catch(e) { if(!controller.signal.aborted&&active.current===cid&&historyRequests.current.isCurrent(sequence))setError(e instanceof Error?e.message:'Não foi possível carregar a conversa.'); }
    finally {
      if (historyController.current === controller) historyController.current = null;
      if(historyLoading.current?.sequence===sequence)historyLoading.current=null;
    }
  },[request]);
  useEffect(() => { let cancelled=false; void request<Settings>('/whatsapp/settings',{cache:'no-store'}).then(v=>{if(!cancelled)setSettings(v)}).catch(e=>{if(!cancelled)setError(e.message)}); return()=>{cancelled=true}; },[request]);
  useEffect(() => {
    const refresh=()=>{if(document.visibilityState==='visible'&&activeTab.current==='inbox'&&!attendanceMutation.current&&listLoading.current===null)void loadList();};
    refresh();const timer=setInterval(refresh,10000);
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    return()=>{listRequests.current.invalidate();listLoading.current=null;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[loadList]);
  useEffect(() => {
    active.current=selected;historyRequests.current.invalidate();historyCursor.current=null;setHistory(null);setReply('');requestId.current='';if(!selected)return;
    const refresh=()=>{if(document.visibilityState==='visible'&&activeTab.current==='inbox'&&attendanceMutation.current!==selected&&historyLoading.current?.cid!==selected)void loadHistory(selected);};
    refresh();const timer=setInterval(refresh,2500);
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    return()=>{historyController.current?.abort();historyRequests.current.invalidate();historyLoading.current=null;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[loadHistory,selected]);
  async function save(e: FormEvent) {
    e.preventDefault(); if(!settings||busy)return;setBusy(true);setError('');setNotice('');
    try{setSettings(await request<Settings>('/whatsapp/settings',{method:'PATCH',body:JSON.stringify({enabled:settings.enabled,greeting:settings.greeting,deliveryText:settings.deliveryText,handoffText:settings.handoffText})}));setNotice('Configurações salvas.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar.')}finally{setBusy(false)}
  }
  async function uploadGreetingFiles(files:File[]) {
    if(!settings||busy)return;
    const available=(settings.greetingMenuLimit??3)-(settings.greetingMenus||[]).length;
    if(files.length>available){setError(`Você pode adicionar até ${Math.max(0,available)} arquivo(s).`);return;}
    if(files.some(file=>file.size>5*1048576||!file.size)||(settings.greetingMenuBytes||0)+files.reduce((sum,file)=>sum+file.size,0)>10*1048576){setError('Cada arquivo deve ter até 5 MB, com até 10 MB no total.');return;}
    setBusy(true);setError('');setNotice('');let completed=0;
    try{for(const file of files){const body=new FormData();body.append('file',file);const config=await request<GreetingConfig>('/whatsapp/greeting-menu/files',{method:'POST',body});setSettings(current=>current?{...current,...config}:current);completed++;}setNotice(`${completed} arquivo(s) salvo(s).`);}
    catch(e){setError(`${completed?`${completed} arquivo(s) salvo(s). `:''}${e instanceof Error?e.message:'Falha no upload.'}`);}finally{setBusy(false);}
  }
  async function removeGreetingFile(fileId:string){if(busy)return;setBusy(true);setError('');setNotice('');try{const config=await request<GreetingConfig>(`/whatsapp/greeting-menu/files/${encodeURIComponent(fileId)}`,{method:'DELETE'});setSettings(current=>current?{...current,...config}:current);setNotice('Arquivo removido.');}catch(e){setError(e instanceof Error?e.message:'Falha ao remover.');}finally{setBusy(false);}}
  async function send(e: FormEvent) {
    e.preventDefault();if(!reply.trim()||!selected||busy||attendanceMutation.current)return;const cid=selected;attendanceMutation.current=cid;historyRequests.current.invalidate();listRequests.current.invalidate();historyLoading.current=null;listLoading.current=null;setBusy(true);setError('');setNotice('');
    if(!requestId.current)requestId.current=crypto.randomUUID();
    try{await request(`/whatsapp/conversations/${cid}/messages`,{method:'POST',body:JSON.stringify({text:reply,requestId:requestId.current})});if(active.current===cid){setReply('');requestId.current='';scrollState.current.follow=true;await loadHistory(cid);}await loadList();window.dispatchEvent(new Event('menu-flow:whatsapp-handoff-updated'));}catch(e){setError(e instanceof Error?e.message:'Não foi possível enviar.')}finally{attendanceMutation.current='';setBusy(false)}
  }
  async function mode(human:boolean) {
    if(!selected||busy||attendanceMutation.current)return;
    const cid=selected;attendanceMutation.current=cid;historyRequests.current.invalidate();listRequests.current.invalidate();historyLoading.current=null;listLoading.current=null;setBusy(true);setError('');try{await request(`/whatsapp/conversations/${cid}`,{method:'PATCH',body:JSON.stringify({human})});if(active.current===cid)await loadHistory(cid);await loadList();window.dispatchEvent(new Event('menu-flow:whatsapp-handoff-updated'));}catch(e){setError(e instanceof Error?e.message:'Falha ao alterar atendimento.')}finally{attendanceMutation.current='';setBusy(false)}
  }
  const canAssume = !!history && (!history.conversation.human || !!history.conversation.handoffRequestedAt || !!history.needsOperator);
  const pending = list.filter(conversation => !conversation.sessionClosedAt && conversation.human && !conversation.optedOut && conversation.handoffRequestedAt).length;
  const automatic = list.filter(conversation => !conversation.sessionClosedAt && !conversation.human && !conversation.optedOut).length;
  const query = search.trim().toLocaleLowerCase('pt-BR');
  const visible = list.filter(conversation => {
    const mode = conversation.sessionClosedAt ? 'closed' : conversation.optedOut ? 'paused' : conversation.human ? 'human' : 'auto';
    return (filter === 'all' || mode === filter)
      && (!query || [conversation.customerName, conversation.customerPhone, conversation.lastText].some(value => value?.toLocaleLowerCase('pt-BR').includes(query)));
  });

  return <section className="space-y-5">
    <PageHeader title="WhatsApp" description="Acompanhe conversas da loja e personalize as respostas automáticas." actions={
      <StatusBadge tone={settings?.connected ? 'success' : 'neutral'}>{settings?.connected ? settings.displayPhone || 'Número conectado' : settings ? 'Aguardando conexão' : 'Consultando conexão…'}</StatusBadge>
    } />
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm text-danger">{error}<button type="button" onClick={() => setError('')} className="mf-button">Fechar</button></div>}
    {notice && <p role="status" className="rounded-xl border border-success/20 bg-success/10 p-3 text-sm text-success">{notice}</p>}
    {settings && !settings.connected && <p className="rounded-xl border border-warning/20 bg-warning/10 p-3 text-sm">Solicite ao administrador a conexão do número. Depois, ative as respostas automáticas nesta tela.</p>}
    {settings && !settings.serverReady && <p className="rounded-xl border border-warning/20 bg-warning/10 p-3 text-sm">A administração precisa concluir a configuração do WhatsApp no servidor.</p>}

    {settings && <p className="rounded-xl border border-border p-3 text-sm">Modo de atendimento: <strong>{settings.aiEnabled && settings.aiReady ? 'Inteligência artificial' : 'Automático convencional'}</strong>{settings.aiEnabled && !settings.aiReady ? ' — IA indisponível no servidor; utilizando regras convencionais.' : ''}{settings.aiEnabled && settings.aiReady && settings.aiOrderPilot ? ' · Pedidos pela IA em piloto.' : ''}</p>}
    <div className="grid gap-3 mf-metric-grid">
      <MetricCard label="Conversas recentes" value={inboxLoaded ? list.length : '—'} icon={<MessagesSquare size={18} />} detail="Até 100 conversas visíveis" />
      <MetricCard label="Atendimento humano" value={inboxLoaded ? pending : '—'} icon={<Headset size={18} />} detail="Solicitações aguardando a equipe" />
      <MetricCard label="Atendimento automático" value={inboxLoaded ? automatic : '—'} icon={<Bot size={18} />} detail={settings?.connected ? settings.enabled ? 'Respostas automáticas ativas' : 'Respostas automáticas pausadas' : undefined} />
    </div>

    <nav aria-label="Área do WhatsApp" className="mf-card flex flex-wrap gap-2 p-2">
      <button type="button" aria-pressed={tab === 'inbox'} onClick={() => setTab('inbox')} className={tab === 'inbox' ? 'mf-button mf-button--primary' : 'mf-button'}><MessagesSquare size={17} aria-hidden /> Conversas</button>
      <button type="button" aria-pressed={tab === 'settings'} onClick={() => setTab('settings')} className={tab === 'settings' ? 'mf-button mf-button--primary' : 'mf-button'}><Settings2 size={17} aria-hidden /> Respostas automáticas</button>
      {settings?.aiEnabled&&<button type="button" aria-pressed={tab==='ai'} onClick={()=>setTab('ai')} className={tab==='ai'?'mf-button mf-button--primary':'mf-button'}><Bot size={17}/> Inteligência artificial</button>}
      {settings?.aiEnabled&&<button type="button" aria-pressed={tab==='recovery'} onClick={()=>setTab('recovery')} className={tab==='recovery'?'mf-button mf-button--primary':'mf-button'}>Oportunidades</button>}
    </nav>
    {tab==='recovery'&&settings?.aiEnabled&&<AiRecovery request={request} onOpen={id=>{setSelected(id);setFilter('all');setSearch('');setTab('inbox');}}/>}
    {tab==='ai' &&settings?.aiEnabled&&<WhatsappAiPreferences request={request}/>}

    {tab === 'settings' && (!settings ? <LoadingState label="Carregando preferências" blocks={2} /> :
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,.7fr)]">
        <Panel title="Respostas da loja" description="Personalize as mensagens enviadas pelo fluxo automático.">
          <form onSubmit={save} className="space-y-4">
            <label className="flex items-center gap-3 rounded-xl border border-border px-3 py-3 text-sm font-semibold"><input type="checkbox" role="switch" checked={settings.enabled} disabled={!settings.connected || !settings.serverReady} onChange={event => setSettings({ ...settings, enabled: event.target.checked })} /> Ativar atendimento automático</label>
            <label className="block text-sm font-semibold">Saudação<textarea className="field" rows={3} maxLength={160} placeholder="Oi! 👋 Que bom ter você por aqui!" value={settings.greeting} onChange={event => setSettings({ ...settings, greeting: event.target.value })} /></label>
            <div className="space-y-3 rounded-xl border border-border p-3">
              <h3 className="font-semibold text-sm">Cardápios após a saudação</h3>
              <p className="text-xs text-text-secondary">Envie PDFs e imagens. O cliente receberá a saudação e depois os arquivos, na ordem de cadastro. Os arquivos são salvos imediatamente, sem precisar salvar as mensagens abaixo.</p>
              <p className="text-sm font-semibold">{(settings.greetingMenus||[]).length} cadastrados / {settings.greetingMenuLimit??3} autorizados</p>
              <p className="text-xs text-text-secondary">JPG, PNG ou PDF · até 5 MB por arquivo · até 10 MB no total. Usado: {((settings.greetingMenuBytes||0)/1048576).toFixed(1)} MB.</p>
              {(settings.greetingMenus||[]).length>(settings.greetingMenuLimit??3)&&<p className="text-xs text-warning">Limite reduzido pelo administrador. Só os primeiros arquivos dentro do limite serão enviados; os demais permanecem salvos.</p>}
              {(settings.greetingMenus||[]).map((file,index)=><div key={file.fileId||'legacy'} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2"><div className="min-w-0 flex-1 break-words text-sm"><strong>{index+1}. {file.name||(file.type==='document'?'PDF cadastrado por link':'Imagem cadastrada por link')}</strong><p className="text-xs text-text-secondary">{file.size?`${(file.size/1048576).toFixed(2)} MB`:file.url}{index>=(settings.greetingMenuLimit??3)?' · envio pausado':''}</p></div><button type="button" className="mf-button mf-button--danger" disabled={busy} onClick={()=>void removeGreetingFile(file.fileId||'legacy')}>Remover</button></div>)}
              <label className="block text-sm font-semibold">Adicionar arquivos<input className="field" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={busy||!settings.connected||(settings.greetingMenus||[]).length>=(settings.greetingMenuLimit??3)} onChange={event=>{const files=Array.from(event.currentTarget.files||[]);event.currentTarget.value='';if(files.length)void uploadGreetingFiles(files);}}/></label>
              {(settings.greetingMenuLimit??3)===0&&<p className="text-xs text-text-secondary">Envio de arquivos desativado pelo administrador.</p>}
            </div>
            <label className="block text-sm font-semibold">Informações adicionais sobre entrega<textarea className="field" rows={3} maxLength={160} placeholder="Ex.: entregamos nos bairros atendidos no cardápio." value={settings.deliveryText} onChange={event => setSettings({ ...settings, deliveryText: event.target.value })} /></label>
            <label className="block text-sm font-semibold">Mensagem ao chamar um atendente<textarea className="field" rows={3} maxLength={160} placeholder="Claro! Vou chamar alguém da nossa equipe. 😊" value={settings.handoffText} onChange={event => setSettings({ ...settings, handoffText: event.target.value })} /></label>
            <button type="button" className="mf-button" onClick={()=>setSettings({...settings,...(settings.defaultMessages||{greeting:'Oi! 👋 Que bom ter você por aqui!',deliveryText:'Você pode consultar a taxa para seu endereço no cardápio digital.',handoffText:'Claro! 😊 Já avisei a equipe. Assim que alguém estiver disponível, vai continuar por aqui.'})})}>Usar mensagens curtas padrão</button>
            <p className="text-xs text-text-secondary">As mensagens curtas já vêm preenchidas para todas as lojas. Você pode personalizar os textos. O nome da loja, a identificação do assistente e o link correto do cardápio são inseridos automaticamente.</p>
            <button disabled={busy || !settings.connected} className="mf-button mf-button--primary">{busy ? 'Salvando…' : 'Salvar configurações'}</button>
          </form>
        </Panel>
        <Panel title="Opções da conversa">
          <ol className="divide-y divide-border text-sm">
            <li className="py-2"><strong>Cardápio</strong><p className="text-text-secondary">Envia o link da loja.</p></li>
            <li className="py-2"><strong>Horários e endereço</strong><p className="text-text-secondary">Usa os dados do estabelecimento.</p></li>
            <li className="py-2"><strong>Entrega e retirada</strong><p className="text-text-secondary">Mostra as opções habilitadas na loja.</p></li>
            <li className="py-2"><strong>Acompanhar pedido</strong><p className="text-text-secondary">Consulta o pedido associado ao número do cliente.</p></li><li className="py-2"><strong>Falar com a loja</strong><p className="text-text-secondary">Encaminha para um atendente.</p></li>
          </ol>
          <p className="mt-4 break-all rounded-lg bg-background p-3 text-sm">{settings.menuUrl || 'Link disponível após configuração do servidor.'}</p>
          <p className="mt-4 text-sm text-text-secondary">O cliente pode escrever <b>MENU</b> para retomar o automático ou <b>SAIR</b> para pausar as mensagens.</p>
          <p className="mt-3 text-sm text-text-secondary">Com a transcrição habilitada pelo administrador, a IA entende áudios e responde por texto. O cliente confirma o pedido por escrito. Se dois áudios seguidos não puderem ser interpretados, a equipe assume. Imagens também seguem para a equipe. Conversas sem pedido em andamento encerram após 1 hora sem mensagem.</p>
        </Panel>
      </div>
    )}

    {tab === 'inbox' && <section className="mf-chat mf-panel grid min-w-0 xl:grid-cols-[minmax(15rem,.7fr)_minmax(0,1.3fr)]">
      <aside className={(selected ? 'hidden xl:block ' : '') + 'min-w-0 border-b border-border xl:border-b-0 xl:border-r'}>
        <div className="space-y-3 border-b border-border p-4">
          <h2 className="font-extrabold">Caixa de entrada</h2>
          <input aria-label="Buscar conversa" className="field !mt-0" placeholder="Buscar conversa…" value={search} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Filtrar conversas" className="field !mt-0" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
            <option value="all">Todas as conversas</option><option value="human">Atendimento humano</option><option value="auto">Automáticas</option><option value="paused">Pausadas</option><option value="closed">Encerradas</option>
          </select>
        </div>
        <div className="max-h-[32rem] divide-y divide-border overflow-y-auto">
          {!inboxLoaded ? <p role="status" className="p-4 text-sm text-text-secondary">Carregando conversas…</p> : visible.length === 0 ? <EmptyState title={list.length ? 'Nenhuma conversa corresponde aos filtros.' : 'Nenhuma conversa recebida'} description={list.length ? undefined : 'As mensagens aparecerão aqui após a conexão do número.'}/> :
            visible.map(conversation => <button key={conversation._id} type="button" aria-pressed={selected === conversation._id} onClick={() => setSelected(conversation._id)} className={(selected === conversation._id ? 'bg-primary/10 ' : 'hover:bg-background ') + 'block w-full min-w-0 p-4 text-left'}>
              <span className="flex items-center gap-3"><span className="mf-icon-box shrink-0" aria-hidden><UserRound size={18} /></span><span className="min-w-0"><strong className="block truncate">{conversation.customerName || conversation.customerPhone}</strong><small className="block truncate text-text-secondary">{conversation.customerPhone}</small></span></span>
              <span className="mt-2 block truncate text-sm text-text-secondary">{conversation.lastText}</span>
              <span className="mt-2 block"><StatusBadge tone={conversation.sessionClosedAt || conversation.optedOut ? 'neutral' : conversation.human ? 'info' : 'success'}>{conversation.sessionClosedAt ? 'Encerrado' : conversation.optedOut ? 'Cliente pausou' : conversation.human ? conversation.handoffRequestedAt ? 'Aguardando atendente' : 'Humano' : 'Automático'}</StatusBadge></span>
            </button>)
          }
        </div>
      </aside>
      <div ref={threadViewport} className={(selected ? 'flex ' : 'hidden xl:flex ') + 'mf-chat-thread min-w-0 flex-col xl:min-h-[34rem]'}>
        {selected && <div className="border-b border-border p-3 xl:hidden"><button type="button" className="mf-button" onClick={() => setSelected('')}><ArrowLeft size={17} aria-hidden /> Conversas</button></div>}
        {!selected ? <div className="m-auto"><EmptyState title="Selecione uma conversa" description="Escolha uma conversa para consultar mensagens ou responder." /></div> : !history || history.conversation._id!==selected ? <p role="status" className="p-5 text-sm text-text-secondary">Carregando conversa…</p> : <>
          <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="min-w-0"><h2 className="break-words font-extrabold">{history.conversation.customerName || history.conversation.customerPhone}</h2><p className="text-sm text-text-secondary">{history.conversation.customerPhone}</p></div>
            <button type="button" disabled={busy || history.assignedElsewhere || history.conversation.optedOut || !!history.conversation.sessionClosedAt} onClick={() => void mode(canAssume)} className="mf-button">{history.assignedElsewhere ? 'Em atendimento' : history.conversation.sessionClosedAt ? 'Encerrado' : canAssume ? 'Assumir atendimento' : 'Devolver ao automático'}</button>
          </header>
          <div ref={messageViewport} aria-live="polite" aria-label="Mensagens da conversa" onScroll={event=>{
            const el=event.currentTarget;
            if(scrollState.current.element!==el)return;
            const follow=isChatNearBottom(el);scrollState.current.follow=follow;if(follow)setHasNewMessages(false);
          }} className="mf-chat-messages flex min-h-36 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain bg-background p-3 sm:p-4">
            {history.messages.map(message => <article key={message._id} className={(message.direction === 'OUT' ? 'self-end bg-primary/10' : 'border border-border bg-surface') + ' shrink-0 max-w-[90%] rounded-xl p-3 text-sm sm:max-w-[82%]'}>
              {message.mediaKind==='audio'&&<p className="mb-1 text-xs font-semibold text-text-secondary">🎙️ {message.transcriptionStatus==='TRANSCRIBED'?'Áudio transcrito':message.transcriptionStatus==='UNAVAILABLE'?'Áudio recebido — atendimento por texto ou equipe':'Áudio recebido'}{message.audioSeconds?` · ${Math.ceil(message.audioSeconds)}s`:''}</p>}
              <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.text}</p>
              <p className="mt-2 text-xs text-text-secondary">{new Date(message.createdAt).toLocaleString('pt-BR')} · {statusLabels[message.status] || message.status}</p>
              {!!message.aiQualityEvents?.length&&<p className="mt-1 text-xs text-text-secondary">Qualidade: {message.aiQualityEvents.map(code=>qualityLabels[code]).filter(Boolean).join(' · ')}</p>}
              {message.source && sourceLabels[message.source] && <p className="mt-1 text-xs text-text-secondary">{sourceLabels[message.source]}</p>}
              {message.error && message.transcriptionStatus!=='UNAVAILABLE' && <p className="mt-1 text-xs text-danger">{message.error}</p>}
            </article>)}
          </div>
          {hasNewMessages&&<div className="flex justify-center border-t border-border p-2"><button type="button" className="mf-button" onClick={jumpToLatest}>↓ Novas mensagens</button></div>}
          <form onSubmit={send} className="mf-chat-compose border-t border-border p-3 sm:p-4">
            {!history.canReply && <p className="mb-2 text-sm text-warning">{history.assignedElsewhere ? 'Outro atendente está com esta conversa. Você pode acompanhar o histórico.' : history.conversation.sessionClosedAt ? `Atendimento encerrado ${history.conversation.sessionClosedReason==='ORDER_COMPLETED'?'após a conclusão do pedido':history.conversation.sessionClosedReason==='ORDER_ENDED'?'após o encerramento do pedido':'por inatividade'}. Aguarde nova mensagem do cliente.` : history.conversation.optedOut ? 'O cliente pausou as mensagens. Aguarde ele enviar MENU.' : 'A janela de 24 horas encerrou. Aguarde uma nova mensagem do cliente.'}</p>}
            <label className="sr-only" htmlFor="whatsapp-reply">Sua resposta</label>
            <textarea id="whatsapp-reply" rows={2} maxLength={4000} className="field" value={reply} disabled={busy || !history.canReply || !settings?.connected} onChange={event => { setReply(event.target.value); requestId.current = ''; }} placeholder="Digite sua resposta…"/>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-text-secondary">Responder pausa o robô nesta conversa. Histórico disponível por 30 dias.</p><button className="mf-button mf-button--primary" disabled={busy || !history.canReply || !reply.trim() || !settings?.connected}><Send size={17} aria-hidden />{busy ? 'Enviando…' : 'Enviar'}</button></div>
          </form>
        </>}
      </div>
    </section>}
  </section>;
}
