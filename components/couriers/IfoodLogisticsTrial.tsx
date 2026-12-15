'use client';
import {useCallback,useEffect,useState} from 'react';
import {Panel} from '../ui/dashboard';
type Request=<T>(path:string,init?:RequestInit)=>Promise<T>;
type Event={id:string;code:string;at:string};
type Order={id:string;step:number;revision:number;next?:string;pending?:string;pendingAt?:string;
  terminal?:string;error?:string;lastHttp?:number;retryAt?:string;verifiedAt?:string;detailsCheckedAt?:string;events:Event[];
  operations:{action:string;at:string;http?:number;confirmedAt?:string}[]};
type Result={enabled:boolean;merchantId?:string;orders:Order[]};
const path='/couriers/ifood-logistics';
const actions:Record<string,string>={assignDriver:'Atribuir / aceitar entrega de teste',goingToOrigin:'Indo ao estabelecimento',
  arrivedAtOrigin:'Cheguei ao estabelecimento',dispatch:'Retirei o pedido / saí para entrega',
  arrivedAtDestination:'Cheguei ao destino',verifyDeliveryCode:'Validar código oficial'};
const labels=['Atribuição pendente','Motoboy atribuído','Indo ao estabelecimento','Chegou ao estabelecimento','Despachado','Chegou ao destino','Código validado'];
const when=(s:string)=>new Date(s).toLocaleString('pt-BR');
function TrialCard({order,request,driver,load}:{order:Order;request:Request;driver:boolean;load:()=>Promise<void>}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[code,setCode]=useState('');
  const [details,setDetails]=useState<{displayId:string;customer?:string;address?:string;orderTiming?:string;
    items:{name?:string;quantity:number}[];payments:{prepaid?:number;pending?:number;methods:{method:string;value:number;prepaid?:boolean}[]}}>();
  const run=async()=>{
    if(!order.next||busy)return;
    setBusy(true);setError('');
    try{
      await request(path+'/orders/'+order.id,{method:'POST',body:JSON.stringify({action:order.next,revision:order.revision,
        ...(order.next==='verifyDeliveryCode'?{code}:{})})});setCode('');
    }catch(e){setError(e instanceof Error?e.message:'Falha na operação.');}
    finally{await load();setBusy(false);}
  };
  const inspect=async()=>{
    setBusy(true);setError('');
    try{setDetails(await request<NonNullable<typeof details>>(path+'/orders/'+order.id));}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível consultar detalhes.');}
    finally{setBusy(false);}
  };
  const next=order.next;
  return <article className="mf-card min-w-0 space-y-3 break-words p-4 text-sm">
    <strong>{order.detailsCheckedAt?'Pedido de teste':'Pedido para validação'} {details?.displayId?'#'+details.displayId:order.id}</strong>
    <p>{labels[order.step]||'Estado desconhecido'}{order.terminal?' · '+order.terminal:''}</p>
    <p className="text-xs">Responsável: Menu Flow Logistics (homologação, sem entrega real)</p>
    {order.pending&&<p role="status">Aguardando confirmação oficial: {actions[order.pending]}{order.pendingAt?' · '+when(order.pendingAt):''}</p>}
    {!driver&&order.lastHttp!=null&&<p>Última resposta HTTP: {order.lastHttp}</p>}
    {order.verifiedAt&&<p className="text-success">Código verificado pelo iFood em {when(order.verifiedAt)}</p>}
    {order.error&&<p role="alert" className="text-danger">{order.error}</p>}
    {error&&<p role="alert" className="text-danger">{error}</p>}
    <button type="button" className="mf-button" disabled={busy||!!order.terminal} onClick={()=>void inspect()}>Conferir pedido</button>
    {details&&<div className="space-y-1 rounded-xl bg-background p-3">
      <p>Cliente: {details.customer} · {details.orderTiming}</p><p>{details.address}</p>
      {details.items.map((i,n)=><p key={n}>{i.quantity}× {i.name||'Item de teste'}</p>)}
      <p>Pagamento antecipado: {details.payments.prepaid??'—'} · Pendente: {details.payments.pending??'—'}</p>
      {details.payments.methods.map((m,n)=><p key={n}>{m.method} · {m.value} · {m.prepaid?'Pago':'A cobrar'}</p>)}
    </div>}
    {next&&(driver||next==='assignDriver')&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void run();}}>
      {next==='verifyDeliveryCode'&&<label>Código informado pelo cliente<input className="field" required
        inputMode="numeric" pattern="[0-9]{1,10}" maxLength={10} autoComplete="off" value={code} onChange={e=>setCode(e.target.value)}/></label>}
      <button className="mf-button mf-button--primary w-full" disabled={busy||!!order.pending||
        !!(order.retryAt&&Date.parse(order.retryAt)>Date.now())}>{actions[next]}</button>
    </form>}
    {!driver&&next&&next!=='assignDriver'&&<p>A próxima etapa deve ser executada pelo motoboy de teste.</p>}
    {order.step===5&&!next&&!order.pending&&!order.terminal&&<p>Aguardando solicitação de código ou conclusão pelo iFood.</p>}
    {!driver&&<details><summary className="cursor-pointer font-semibold">Eventos e operações</summary>
      {order.operations.map((op,i)=><p key={i}>{when(op.at)} · {op.action} · HTTP {op.http??'—'} · {op.confirmedAt?'Confirmado em '+when(op.confirmedAt):'Sem confirmação'}</p>)}
      {order.events.map(e=><p key={e.id}>{when(e.at)} · {e.code}</p>)}
    </details>}
  </article>;
}
export function IfoodLogisticsTrial({request,driver=false}:{request:Request;driver?:boolean}){
  const [data,setData]=useState<Result>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [diagnostic,setDiagnostic]=useState<{oauth:boolean;merchantAccess:boolean;httpStatus?:number;permissions:string}>();
  const load=useCallback(async()=>{try{setData(await request<Result>(path));setError('');}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível consultar Logistics.');}},[request]);
  useEffect(()=>{void load()},[load]);
  useEffect(()=>{
    const timer=setInterval(()=>{if(!document.hidden&&navigator.onLine)void load()},data?.enabled?10000:120000);
    return()=>clearInterval(timer);
  },[load,data?.enabled]);
  if(!data?.enabled)return null; // legacy sessions only; normal orders use JobCard
  return <Panel title="iFood Logistics · Homologação">
    {!data?.enabled?<p className="text-sm">{error||'Nenhuma sessão ativa para esta loja. Solicite ao administrador geral a ativação em Integrações → iFood Logistics.'}</p>:<>
      <p className="text-sm">Ambiente exclusivo de homologação. Não faça entregas físicas. Não há repasses ou notificações reais.</p>
      {!driver&&<p className="break-all text-xs">Merchant ID: {data.merchantId} · Webhook independente</p>}
      <div className="flex flex-wrap gap-2">
        <button className="mf-button" type="button" onClick={()=>void load()}>Atualizar eventos</button>
        {!driver&&<button className="mf-button" type="button" disabled={busy} onClick={async()=>{
          setBusy(true);try{setDiagnostic(await request<NonNullable<typeof diagnostic>>(path+'/diagnostic'));setError('');}
          catch(e){setError(e instanceof Error?e.message:'Falha no diagnóstico.');}finally{setBusy(false);}
        }}>Testar conexão Logistics</button>}
      </div>
      {diagnostic&&<p>OAuth: {diagnostic.oauth?'Token obtido':'Falha'} · Merchant: {diagnostic.merchantAccess?'Verificado':'Não verificado'} · HTTP {diagnostic.httpStatus??'—'}. {diagnostic.permissions}</p>}
      {error&&<p role="alert">{error}</p>}
      {!data.orders.length&&<p>Nenhum evento de pedido recebido nesta sessão de teste.</p>}
      <div className="grid gap-3 lg:grid-cols-2">{data.orders.map(order=><TrialCard key={order.id} order={order} request={request} driver={driver} load={load}/>)}</div>
    </>}
  </Panel>;
}
