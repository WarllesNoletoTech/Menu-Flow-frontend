'use client';
import {useState} from 'react';
import {brasiliaDate} from '../../../lib/ifood-brasilia';
import {useDashboard} from '../../../components/dashboard/DashboardContext';
import {Panel,StatusBadge} from '../../../components/ui/dashboard';

type Trace={id?:string;at:string;requestId:string;origin:string;method:string;endpoint:string;orderRef?:string;httpStatus?:number;durationMs:number;decision:string;retryMs?:number;applicationMode?:string};
type Evidence={clientId?:string;consultedAt?:string;available:boolean;records:Trace[];droppedOnInstance:number;retentionDays:number;limit:number};
type Lab={origin:'SIMULACAO_ISOLADA';generatedAt:string;scenarios:{scenario:string;passed:boolean;description:string;records:Trace[]}[]};
const base='/admin/ifood-logistics/evidence';
const decisions:Record<string,string>={RESPONSE:'Resposta HTTP',NETWORK_ERROR:'Falha de transporte',TOKEN_REFRESH:'Renovação de token iniciada',RATE_LIMIT:'Limite recebido',RATE_LIMIT_WAIT:'Bloqueio local durante espera',INVALID_CODE:'Código inválido identificado',ALREADY_VERIFIED:'Código já validado',WEBHOOK_ACCEPTED:'Webhook aceito pelo servidor',DUPLICATE_BLOCKED:'Duplicidade bloqueada localmente'};
const origins:Record<string,string>={HTTP_IFOOD:'API iFood',WEBHOOK_MENU_FLOW:'Webhook Menu Flow',CONTROLE_LOCAL:'Controle local'};
const scenarios=[{code:'200',title:'Recebimento de webhook',check:(r:Trace)=>r.origin==='WEBHOOK_MENU_FLOW'&&r.httpStatus===200},
  {code:'401',title:'Renovação do token',check:(r:Trace)=>r.origin==='HTTP_IFOOD'&&r.httpStatus===401&&r.decision==='TOKEN_REFRESH'},
  {code:'409',title:'Conflito na atribuição',check:(r:Trace)=>r.origin==='HTTP_IFOOD'&&r.httpStatus===409&&r.endpoint.endsWith('/assignDriver')},
  {code:'422',title:'Código de entrega inválido',check:(r:Trace)=>r.origin==='HTTP_IFOOD'&&r.httpStatus===422&&r.decision==='INVALID_CODE'},
  {code:'429',title:'Limite de requisições',check:(r:Trace)=>r.origin==='HTTP_IFOOD'&&r.httpStatus===429}];
function TraceTable({rows,simulated=false}:{rows:Trace[];simulated?:boolean}){
  if(!rows.length)return <p className="text-sm text-text-secondary">Nenhum registro encontrado.</p>;
  return <div className="overflow-x-auto"><table className="w-full text-left text-xs">
    <thead><tr className="border-b border-border"><th className="p-2">Brasília / origem</th><th className="p-2">Operação / referência</th><th className="p-2">HTTP</th><th className="p-2">Tratamento</th></tr></thead>
    <tbody>{rows.map((r,i)=><tr className="border-b border-border align-top" key={r.id||r.requestId+'-'+i}>
      <td className="p-2 whitespace-nowrap">{brasiliaDate(r.at)}<p>{simulated?'SIMULAÇÃO · ':''}{origins[r.origin]||r.origin}</p>{r.applicationMode&&<p>{r.applicationMode==='shared'?'App compartilhado':r.applicationMode==='independent'?'App independente':'Conflito'}</p>}</td>
      <td className="p-2 break-all">{r.method} {r.endpoint}<p>{r.orderRef?'Pedido final '+r.orderRef+' · ':''}{r.durationMs} ms</p><p title={r.requestId}>Rastreio {r.requestId.slice(0,8)}</p></td>
      <td className="p-2">{r.httpStatus??'—'}</td><td className="p-2">{decisions[r.decision]||r.decision}{r.retryMs!==undefined&&<p>Espera: {Math.ceil(r.retryMs/1000)} s</p>}</td>
    </tr>)}</tbody>
  </table></div>;
}
function downloadJson(data:unknown,name:string){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function IfoodLogisticsEvidencePanel(){
  const {request}=useDashboard();
  const [data,setData]=useState<Evidence>(),[lab,setLab]=useState<Lab>();
  const [orderRef,setOrderRef]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[filter,setFilter]=useState('ALL');
  async function load(){
    setBusy(true);setError('');
    try{setData(await request<Evidence>(base));}catch(e){setError(e instanceof Error?e.message:'Não foi possível consultar os registros.');}finally{setBusy(false);}
  }
  async function simulate(){
    setBusy(true);setError('');setLab(undefined);
    try{setLab(await request<Lab>(base+'/lab',{method:'POST'}));}catch(e){setError(e instanceof Error?e.message:'Não foi possível executar o laboratório.');}finally{setBusy(false);}
  }
  const rows=data?.records??[];
  const ref=orderRef.trim().toLowerCase();
  const filtered=rows.filter(r=>(!ref||r.orderRef?.endsWith(ref))&&
    (filter==='ALL'||filter==='LOCAL'&&r.origin==='CONTROLE_LOCAL'||String(r.httpStatus)===filter));
  return <Panel title="Central de evidências técnicas · iFood Logistics" description="Registros observados na integração e laboratório isolado para o vídeo técnico de homologação.">
    <div className="space-y-4 text-sm">
      <p>Somente superadministradores. Os registros são de toda a aplicação Logistics configurada, não apenas da loja selecionada. O modo compartilhado identifica o aplicativo, não certifica que um pedido seja de teste. Nenhum token, código de entrega, telefone ou payload é armazenado aqui.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="mf-button mf-button--primary" disabled={busy} onClick={()=>void load()}>Atualizar evidências reais</button>
        <button type="button" className="mf-button" disabled={busy} onClick={()=>void simulate()}>Executar laboratório isolado</button>
        <button type="button" className="mf-button" disabled={busy||!data?.available||!filtered.length} onClick={()=>downloadJson({origin:'REGISTROS_OBSERVADOS',exportedAt:new Date().toISOString(),...data,records:filtered,filter,orderRef:ref},'menu-flow-logistics-evidencias.json')}>Exportar registros filtrados (JSON)</button>
      </div>
      {data && <div className="space-y-1 break-words rounded-xl bg-background p-3">
        <p className="break-all"><strong>Client ID configurado agora</strong> · {data.clientId || 'Indisponível'}</p>
        {data.consultedAt && <p>Consulta em {brasiliaDate(data.consultedAt)} (Brasília)</p>}
        <p>Para o chamado, baixe os logs oficiais em Developer Portal → Logs da API → HTTP Requests.
          Confira o aplicativo usado na gravação e o período de cada vídeo.</p>
      </div>}
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{scenarios.map(s=>{
        const seen=filtered.some(s.check);
        return <div className="rounded-xl border border-border p-3" key={s.code}><strong>HTTP {s.code} · {s.title}</strong><p className="mt-2"><StatusBadge tone={seen?'success':'neutral'}>{seen?'Retorno registrado':'Sem evidência neste recorte'}</StatusBadge></p></div>;
      })}</div>
      <p className="text-xs text-text-secondary">Um retorno registrado não comprova, por si só, todo o cenário nem aprovação do iFood. HTTP 200 do webhook indica resposta do Menu Flow após aceitar o envelope assinado. HTTP 401 indica início da renovação; confira as respostas seguintes com o mesmo rastreio. Código incorreto também pode retornar 400 ou 409. Um conflito local não é uma resposta HTTP do iFood.</p>
      {data&&<div className="space-y-2">
        {!data.available&&<p role="status" className="text-warning">Registro indisponível. Nenhuma evidência pode ser presumida.</p>}
        {!!data.droppedOnInstance&&<p role="status" className="text-warning">{data.droppedOnInstance} registro(s) não persistido(s) nesta instância. O histórico pode estar incompleto.</p>}
        <p className="text-xs text-text-secondary">Últimos {data.limit} registros; retenção de {data.retentionDays} dias. Novos eventos aparecem após a persistência. Esta lista não é uma auditoria financeira nem captura de todo o tráfego do PDV.</p>
        <label className="block font-semibold">Filtrar registros
          <select className="field font-normal" value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="ALL">Todos</option><option value="200">HTTP 200</option><option value="202">HTTP 202</option><option value="400">HTTP 400</option><option value="401">HTTP 401</option><option value="409">HTTP 409</option><option value="422">HTTP 422</option><option value="429">HTTP 429</option><option value="LOCAL">Controle local</option>
          </select>
        </label>
        <label className="block font-semibold">Final do ID do pedido
          <input className="field font-normal" placeholder="Até 8 caracteres do UUID" maxLength={8} value={orderRef}
            onChange={e=>setOrderRef(e.target.value)}/>
        </label>
        <p>{filtered.length} de {rows.length} registros. Os filtros também se aplicam aos indicadores e ao arquivo JSON.</p>
        <TraceTable rows={filtered}/>
      </div>}
      <section className="space-y-3 rounded-xl border border-border p-3">
        <h3 className="font-semibold">Laboratório controlado — simulação, não evidência oficial</h3>
        <p>Executa o cliente Logistics com credenciais fictícias e respostas locais em memória. Não chama o iFood, não altera pedidos, não modifica tokens reais e não gera entregas, repasses ou notificações. O webhook HTTP 200 deve ser demonstrado com um pedido oficial de teste; o laboratório não fabrica webhooks.</p>
        {lab&&<>
          <p role="status">{lab.scenarios.filter(s=>s.passed).length} de {lab.scenarios.length} cenários locais aprovados. Simulação executada em {new Date(lab.generatedAt).toLocaleString('pt-BR')}.</p>
          {lab.scenarios.map(s=><details className="rounded-lg border border-border p-2" key={s.scenario}>
            <summary className="cursor-pointer font-semibold">HTTP {s.scenario} · {s.passed?'Teste local aprovado':'Teste local falhou'}</summary>
            <p className="py-2">{s.description}</p><TraceTable rows={s.records} simulated/>
          </details>)}
          <button type="button" className="mf-button" onClick={()=>downloadJson(lab,'menu-flow-logistics-laboratorio-simulado.json')}>Exportar simulação JSON</button>
        </>}
      </section>
    </div>
  </Panel>;
}
