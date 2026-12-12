'use client';
import { useEffect, useState } from 'react';
import { Panel, EmptyState } from '../ui/dashboard';
type Requester=<T>(path:string,init?:RequestInit)=>Promise<T>;
type Key='daily'|'monthly'|'conversation';
type Budget=Record<Key,number|null>;
type ModelMode='CONFIGURED'|'HYBRID'|'ECONOMY'|'ADVANCED'|'PREMIUM';
type ModelUsage={model:string;requests:number;inputTokens:number;outputTokens:number;audioSeconds:number;estimatedCostBrl:number|null;unknown:number};
type Report={audio?:AudioConfig;modelMode?:ModelMode;configuredModel?:string|null;modelUsage?:ModelUsage[];day:string;month:string;global:Record<Key,number>;saved:Budget;limits:Record<Key,number>;daily:number;monthly:number;usage:{kind:string;requests:number;inputTokens:number;outputTokens:number;audioSeconds:number;estimatedCostBrl:number|null;unknown:number}[]};
const fields:[Key,string][]=[['daily','Chamadas por dia'],['monthly','Chamadas por mês'],['conversation','Chamadas por conversa']];
const money=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:4});
type AudioConfig = {
 enabled:boolean; aiEnabled:boolean; monthlyCents:number; reservedBrl:number;
 ready:boolean; code?:string; model:string; maxSeconds:number; minuteBrl:number|null;
};
const audioIssues:Record<string,string>={
 audio_text_only:'A transcrição está desligada no servidor.',
 missing_ai:'Falta configurar a chave ou o modelo da IA no servidor.',
 missing_exchange:'Falta configurar a cotação do dólar no servidor.',
 invalid_model:'Confira o modelo de transcrição no servidor.',
 invalid_duration:'A duração máxima precisa estar entre 1 e 120 segundos.',
};
function AudioBudgetFields({config,enabled,limit,busy,onToggle,onLimit}:{
 config:AudioConfig;enabled:boolean;limit:string;busy:boolean;onToggle:(v:boolean)=>void;onLimit:(v:string)=>void;
}){
 const maximum=config.monthlyCents/100;
 const remaining=Math.max(0,maximum-config.reservedBrl);
 const status=!config.ready?(audioIssues[config.code||'']||'Confira as variáveis de áudio no servidor.'):
  !config.aiEnabled?'Habilite a IA no cadastro do estabelecimento.':
  !config.enabled?'Desativada para esta loja.':
  !maximum?'Áudio pausado pelo limite de R$ 0.':!remaining?'Limite mensal de áudio atingido.':
  'Habilitada para esta loja, sujeita aos limites gerais de chamadas.';
 return <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-xl border border-border p-4">
  <legend className="px-1 font-bold">Áudios do WhatsApp</legend>
  <div className="grid items-center gap-4 md:grid-cols-2">
   <label className="flex items-start gap-3 text-sm font-semibold">
    <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-primary" checked={enabled} onChange={e=>onToggle(e.target.checked)}/>
    Transcrever áudios desta loja e responder por texto
   </label>
   <label className="block text-sm font-semibold">Limite mensal de transcrição (R$)
    <input type="number" min="0" max="100000" step="0.01" required inputMode="decimal" className="field w-full"
     value={limit} onChange={e=>onLimit(e.target.value)}/>
   </label>
  </div>
  <p className="text-sm text-text-secondary" role="status">{status}</p>
  <div className="space-y-2 rounded-lg bg-background p-3">
   <div className="flex flex-wrap justify-between gap-2 text-sm tabular-nums">
    <span>Reservado no mês <strong>{money(config.reservedBrl)}</strong> de {money(maximum)}</span>
    <span>Disponível <strong>{money(remaining)}</strong></span>
   </div>
   <div className="h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
    <div className="h-full bg-emerald-500" style={{width:(maximum?Math.min(100,100*config.reservedBrl/maximum):0)+'%'}}/>
   </div>
   {config.ready&&config.minuteBrl!==null&&<p className="break-words text-xs text-text-secondary">{config.model} · {money(config.minuteBrl)}/min estimados · até {config.maxSeconds} s por áudio</p>}
  </div>
  <p className="text-xs text-text-secondary">Zero pausa as transcrições. Cada áudio enviado à OpenAI conta como uma chamada. A interpretação do texto pode consumir outras chamadas. O valor reservado inclui tentativas sem resposta confirmada.</p>
  <p className="text-xs text-text-secondary">O áudio é processado pela OpenAI. A transcrição fica no histórico da conversa. A confirmação final do pedido deve ser escrita.</p>
 </fieldset>;
}
export function AiBudgetAdmin({request,id}:{request:Requester;id:string}){
 const path=`/whatsapp/admin/stores/${id}/ai-budget`;
 const [audioEnabled,setAudioEnabled]=useState(false);
 const [audioLimit,setAudioLimit]=useState('0');
 function applyReport(r:Report){
  setReport(r);setDraft(r.saved);setModelMode(r.modelMode??'CONFIGURED');
  setAudioEnabled(r.audio?.enabled??false);
  setAudioLimit(String((r.audio?.monthlyCents??0)/100));
 }
 const [report,setReport]=useState<Report>();const [modelMode,setModelMode]=useState<ModelMode>('CONFIGURED');const [draft,setDraft]=useState<Budget>({daily:null,monthly:null,conversation:null});const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [revision,refresh]=useState(0);
 useEffect(()=>{const ctrl=new AbortController();setError('');request<Report>(path,{cache:'no-store',signal:ctrl.signal}).then(r=>{if(!ctrl.signal.aborted){applyReport(r);}}).catch(e=>{if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'Falha ao consultar consumo.');});return()=>ctrl.abort();},[path,request,revision]);
 async function save(){if(busy)return;setBusy(true);setError('');setNotice('');try{const r=await request<Report>(path,{method:'PATCH',body:JSON.stringify({config:{...draft,modelMode,...(report?.audio?{audio:{enabled:audioEnabled,monthlyCents:Math.round(Number(audioLimit)*100)}}:{})}})});applyReport(r);setNotice('Configurações de consumo salvas.');}catch(e){setError(e instanceof Error?e.message:'Falha ao salvar limites.');}finally{setBusy(false);}}
 return <Panel title="Controle de consumo da IA" description="Limites por estabelecimento. Os campos de chamadas em branco usam o padrão do servidor. Zero suspende chamadas pagas. Inclui áudio e simulador. Não altera a mensalidade." actions={<button type="button" className="mf-button" disabled={busy} onClick={()=>refresh(n=>n+1)}>Atualizar</button>}>
 {error&&<p role="alert" className="text-danger text-sm">{error}</p>}{notice&&<p role="status" className="text-success text-sm">{notice}</p>}
 {!report?<p role="status">Carregando consumo…</p>:<div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2">{([['Hoje',report.daily,report.limits.daily],['Mês atual',report.monthly,report.limits.monthly]] as const).map(([label,used,limit])=><div key={label} className="rounded-xl border border-border p-3"><p className="text-sm text-text-secondary">{label} · horário de Belém</p><strong className="text-xl tabular-nums">{used} / {limit}</strong><div className="mt-2 h-2 rounded-full bg-background overflow-hidden"><div className="h-full bg-emerald-500" style={{width:`${limit===0?100:Math.min(100,used/limit*100)}%`}}/></div></div>)}</div>
 <form onSubmit={e=>{e.preventDefault();void save();}} className="space-y-3"><label className="block text-sm font-semibold">Modo de inteligência<select className="field w-full" value={modelMode} disabled={busy} onChange={e=>setModelMode(e.target.value as ModelMode)}><option value="CONFIGURED">Manter modelo do servidor</option><option value="HYBRID">Híbrido — Luna + Sol + Astra</option><option value="ECONOMY">Econômico — Luna</option><option value="ADVANCED">Avançado — Sol</option><option value="PREMIUM">Premium — Astra</option></select></label><p className="text-xs text-text-secondary">Modelo do servidor: {report.configuredModel||'Não configurado'}. No híbrido, Sol ocupa até 18% e Astra até 2% das reservas de texto e simulador no mês, conforme complexidade. Os modos fixos avançado e premium não têm esses tetos percentuais.</p>{(modelMode==='ADVANCED'||modelMode==='PREMIUM')&&<p role="status" className="text-sm text-warning">Atenção: todas as chamadas de interpretação usarão o modelo selecionado. O custo pode aumentar significativamente. Confira os limites antes de salvar.</p>}<div className="grid gap-3 sm:grid-cols-3">{fields.map(([k,label])=><label key={k} className="text-sm font-semibold">{label}<input className="field" type="number" step={1} min={0} max={{daily:10000,monthly:200000,conversation:100}[k]} disabled={busy} value={draft[k]??''} placeholder={String(report.global[k])} onChange={e=>setDraft(prev=>({...prev,[k]:e.target.value===''?null:Number(e.target.value)}))}/><span className="text-xs text-text-secondary">Limite efetivo: {report.limits[k]} · teto servidor: {report.global[k]}</span></label>)}</div>
 {report.audio&&<AudioBudgetFields config={report.audio} enabled={audioEnabled} limit={audioLimit} busy={busy} onToggle={setAudioEnabled} onLimit={setAudioLimit}/>}
 <button className="mf-button mf-button--primary" disabled={busy} type="submit">{busy?'Salvando…':'Salvar limites e modelo'}</button></form>
 <div className="space-y-2"><h3 className="font-semibold">Consumo por tipo · {report.month}</h3>{report.usage.length?report.usage.map(r=><div key={r.kind} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-3 text-sm"><div><strong>{{TEXT:'Texto',AUDIO:'Áudio',SIMULATION:'Simulador'}[r.kind as 'TEXT'|'AUDIO'|'SIMULATION']||r.kind}</strong><p>{r.requests} chamadas</p></div><div>{(r.inputTokens+r.outputTokens).toLocaleString('pt-BR')} tokens{r.audioSeconds>0&&<p>{Math.round(r.audioSeconds)} s de áudio</p>}</div><div><strong>{r.estimatedCostBrl===null?'Custo indeterminado':money(r.estimatedCostBrl)}</strong>{r.unknown>0&&<p>{r.unknown} sem custo confirmado</p>}</div></div>):<p className="text-sm text-text-secondary">Nenhuma chamada registrada neste mês.</p>}</div>{report.modelUsage&&<div className="space-y-2"><h3 className="font-semibold">Consumo por modelo · {report.month}</h3>{report.modelUsage.length?report.modelUsage.map(r=><div key={r.model} className="grid gap-2 rounded-xl border border-border p-3 text-sm sm:grid-cols-3"><div className="min-w-0 break-words"><strong>{r.model}</strong><p>{r.requests} chamadas</p></div><div>{r.inputTokens.toLocaleString('pt-BR')} entrada · {r.outputTokens.toLocaleString('pt-BR')} saída</div><div><strong>{r.estimatedCostBrl===null?'Custo indeterminado':money(r.estimatedCostBrl)}</strong>{r.unknown>0&&<p>{r.unknown} sem custo confirmado</p>}</div></div>):<p className="text-sm text-text-secondary">Nenhum consumo registrado.</p>}</div>}<p className="text-xs text-text-secondary">Valores estimados, não são faturas da OpenAI. Chamadas reservadas ou sem confirmação contam para o limite. Diagnósticos gerais do administrador ficam fora do consumo desta loja.</p></div>}
 </Panel>;
}
type Candidate={_id:string;customerName:string;customerPhone:string;sessionClosedAt:string};
export function AiRecovery({request,onOpen}:{request:Requester;onOpen:(id:string)=>void}){
 const [rows,setRows]=useState<Candidate[]>();const [error,setError]=useState('');const [revision,refresh]=useState(0);
 useEffect(()=>{const ctrl=new AbortController();setError('');request<Candidate[]>('/whatsapp/ai-recovery',{cache:'no-store',signal:ctrl.signal}).then(r=>{if(!ctrl.signal.aborted)setRows(r);}).catch(e=>{if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'Falha ao consultar.');});return()=>ctrl.abort();},[request,revision]);
 return <Panel title="Oportunidades de recuperação" description="Até 50 conversas encerradas por inatividade nos últimos 7 dias, com carrinho abandonado registrado e sem confirmação na sessão. Somente consulta; nenhuma mensagem é enviada." actions={<button type="button" className="mf-button" onClick={()=>refresh(n=>n+1)}>Atualizar</button>}>
 {error?<p role="alert" className="text-danger">{error}</p>:!rows?<p role="status">Carregando oportunidades…</p>:rows.length?<div className="divide-y divide-border">{rows.map(r=><div key={r._id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><strong>{r.customerName||r.customerPhone}</strong><p className="text-xs text-text-secondary">{r.customerPhone} · {new Date(r.sessionClosedAt).toLocaleString('pt-BR',{timeZone:'America/Belem'})}</p></div><button type="button" className="mf-button" onClick={()=>onOpen(r._id)}>Ver conversa</button></div>)}</div>:<EmptyState title="Nenhuma oportunidade registrada" description="A lista usa apenas abandonos registrados pelo sistema e respeita a liberação da IA vendedora."/>}
 <p className="mt-3 text-xs text-text-secondary">Conversas encerradas continuam encerradas. Aguarde uma nova mensagem do cliente; o histórico não é autorização para marketing.</p>
 </Panel>;
}
