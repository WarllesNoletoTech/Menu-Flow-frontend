'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadFinancePdf, money, financeDate } from '../../lib/finance-display';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { Dialog, EmptyState, Panel, StatusBadge } from '../ui/dashboard';

type Request = <T>(path:string, init?:RequestInit)=>Promise<T>;
type Store = {_id:string; name:string; tradeName?:string; whatsapp?:string; orderWhatsapp?:string};
type Entry = {orderId:string;orderNumber:string;kind:string;amountCents:number;recordedAt:string;completedAt?:string;note:string};
type Row = {_id:string;restaurantId:Store|null;week:string;start:string;end:string;due:string;status:string;paidAt?:string;amountCents:number;orderCount:number;entries?:Entry[]};
type Data = {rows:Row[];count:number;current:{amountCents:number;orderCount:number};pendingCount:number;amountCents:number;payment?:{pixKey?:string;pixReceiverName?:string};summary:{_id:string;amountCents:number}[]};
const base='/billing/development-fee/weeks';
const labels:Record<string,string>={OPEN:'Em apuração',PENDING:'Pendente',OVERDUE:'Vencido',PAID:'Pago/compensado',open:'Em apuração',pending:'Pendente',overdue:'Vencido',paid:'Pago/compensado'};
const name=(s:Store|null)=>s?.tradeName||s?.name||'Estabelecimento';
const period=(r:Row)=>`${financeDate(r.start)} a ${financeDate(new Date(new Date(r.end).getTime()-1).toISOString())}`;
function lastWeek(now=new Date()) { const local=new Date(now.getTime()-3*3600000); const midnight=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()); return new Date(midnight-(((local.getUTCDay()+5)%7)+7)*86400000).toISOString().slice(0,10); }
function tone(status:string){ return status==='PAID'?'success':status==='OVERDUE'?'danger':status==='PENDING'?'warning':'neutral'; }

function PaymentSnapshot({ pixKey, pixReceiverName }: { pixKey?: string; pixReceiverName?: string }) {
 return <dl className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-border bg-background p-3"><dt className="text-xs text-text-secondary">Favorecido</dt><dd className="mt-1 break-words font-semibold">{pixReceiverName||'Não informado'}</dd></div><div className="rounded-xl border border-border bg-background p-3"><dt className="text-xs text-text-secondary">Chave PIX</dt><dd className="mt-1 break-all font-semibold">{pixKey||'Não informada'}</dd></div></dl>;
}

export function WeeklyDevelopmentFee({request,admin=false}:{request:Request;admin?:boolean}) {
 const [data,setData]=useState<Data>(); const [page,setPage]=useState(1); const [week,setWeek]=useState(()=>admin?lastWeek():''); const [status,setStatus]=useState(''); const [selected,setSelected]=useState<Row>(); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [notice,setNotice]=useState('');
 const refreshRef = useRef<() => Promise<void>>(async () => {});
 useEffect(() => {
  let disposed = false;
  let controller: AbortController | undefined;
  async function load() {
   if (disposed) return;
   controller?.abort();
   const current = new AbortController();
   controller = current;
   try {
    const result = await request<Data>(`${base}?page=${page}${week?'&week='+encodeURIComponent(week):''}${status?'&status='+encodeURIComponent(status):''}`, {cache:'no-store', signal:current.signal});
    if (!disposed && !current.signal.aborted) { setData(result); setError(''); }
   } catch (e) {
    if (!disposed && !current.signal.aborted) setError(e instanceof Error?e.message:'Falha ao consultar.');
   } finally { if (controller === current) controller = undefined; }
  }
  refreshRef.current = load;
  setError(''); setData(undefined);
  void load();
  const timer = window.setInterval(() => { if (!controller && document.visibilityState === 'visible') void load(); }, 60000);
  return () => { disposed = true; controller?.abort(); window.clearInterval(timer); };
 }, [request,page,week,status]);
 async function action(path:string,body:object,method='PATCH'){setBusy(true);setError('');setNotice('');try{const result=await request<{busy?:boolean;processed?:number}>(path,{method,body:JSON.stringify(body)});setSelected(undefined);await refreshRef.current();setNotice(method==='POST'?(result.busy?'Apuração já em andamento.':`${result.processed??0} pedidos verificados neste lote. Os demais serão processados automaticamente.`):'Operação registrada.');}catch(e){setError(e instanceof Error?e.message:'Falha na operação.');}finally{setBusy(false);}}
 async function detail(id:string){setBusy(true);setError('');try{setSelected(await request<Row>(`${base}/${id}`,{cache:'no-store'}));}catch(e){setError(e instanceof Error?e.message:'Falha ao consultar.');}finally{setBusy(false);}}
 function refresh(){void refreshRef.current();}

 const pendingAmount = useMemo(() => (data?.summary.find(s=>s._id==='pending')?.amountCents ?? 0) + (data?.summary.find(s=>s._id==='overdue')?.amountCents ?? 0), [data]);
 const paidAmount = useMemo(() => data?.summary.find(s=>s._id==='paid')?.amountCents ?? 0, [data]);
 const openAmount = useMemo(() => data?.summary.find(s=>s._id==='open')?.amountCents ?? 0, [data]);
 const pages = Math.max(1, Math.ceil((data?.count ?? 0) / 25));

 if (!admin) {
  return <Panel title="Taxa de desenvolvimento" description="Acompanhe as taxas semanais geradas pelos pedidos concluídos. O histórico preserva o valor apurado em cada semana." actions={<button type="button" className="mf-button" onClick={refresh}>Atualizar</button>}>
   {error&&<p role="alert" className="text-danger text-sm">{error}</p>}
   {notice&&<p role="status" className="text-success text-sm">{notice}</p>}
   {!data?<p role="status" className="text-sm text-text-secondary">Carregando taxas…</p>:<div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
     <div className="mf-card p-4"><p className="text-xs text-text-secondary">Prévia da semana atual</p><strong className="mt-1 block text-2xl">{money(data.current.amountCents)}</strong><p className="mt-1 text-xs text-text-secondary">Atualizada com os pedidos concluídos nesta semana.</p></div>
     <div className="mf-card p-4"><p className="text-xs text-text-secondary">Pedidos considerados</p><strong className="mt-1 block text-2xl">{data.current.orderCount}</strong><p className="mt-1 text-xs text-text-secondary">Pedidos concluídos na semana em andamento.</p></div>
     <div className="mf-card p-4"><p className="text-xs text-text-secondary">Taxas em aberto</p><strong className="mt-1 block text-2xl">{money(pendingAmount)}</strong><p className="mt-1 text-xs text-text-secondary">Soma das taxas pendentes ou vencidas.</p></div>
     <div className="mf-card p-4"><p className="text-xs text-text-secondary">Taxas pagas</p><strong className="mt-1 block text-2xl">{money(paidAmount)}</strong><p className="mt-1 text-xs text-text-secondary">Total já compensado no histórico.</p></div>
    </div>

    {(pendingAmount > 0 || data.payment?.pixKey || data.payment?.pixReceiverName) && <div className="space-y-3 rounded-xl border border-border p-4"><div><h3 className="font-bold">Dados para pagamento</h3><p className="text-sm text-text-secondary">Use os dados abaixo quando houver taxa pendente ou vencida.</p></div><PaymentSnapshot pixKey={data.payment?.pixKey} pixReceiverName={data.payment?.pixReceiverName} /></div>}

    <div className="divide-y divide-border">
     <h3 className="pb-3 font-bold">Histórico de taxas de desenvolvimento</h3>
     {data.rows.length ? data.rows.map(r=><article key={r._id} className="grid items-center gap-3 py-4 lg:grid-cols-[minmax(170px,1fr)_minmax(150px,1fr)_minmax(120px,.8fr)_minmax(180px,1fr)]"><div><StatusBadge tone={tone(r.status) as 'neutral'|'success'|'warning'|'danger'}>{labels[r.status]||r.status}</StatusBadge><h4 className="mt-2 font-bold">Taxa de desenvolvimento</h4><p className="text-xs text-text-secondary">{period(r)}</p><p className="text-xs text-text-secondary">Vencimento: {financeDate(r.due)}</p>{r.paidAt&&<p className="text-xs text-text-secondary">Pagamento em {financeDate(r.paidAt)}</p>}</div><div><p className="text-xs text-text-secondary">Pedidos considerados</p><strong>{r.orderCount}</strong></div><div><p className="text-xs text-text-secondary">Valor da taxa</p><strong className="tabular-nums">{money(r.amountCents)}</strong></div><div className="flex flex-wrap gap-2 lg:justify-end"><button type="button" className="mf-button" disabled={busy} onClick={()=>void detail(r._id)}>Ver cobrança</button><button type="button" className="mf-button" onClick={()=>void downloadFinancePdf(`${base}/${r._id}/pdf`,`menu-flow-taxa-desenvolvimento-${r.week}.pdf`).catch(e=>setError(e.message))}>PDF</button></div></article>) : <EmptyState title="Nenhuma taxa de desenvolvimento fechada ainda" description="As cobranças semanais aparecerão aqui assim que forem apuradas." />}
    </div>

    {pages > 1 && <div className="flex flex-wrap items-center gap-2"><button type="button" className="mf-button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Anterior</button><span className="text-sm">Página {page} de {pages}</span><button type="button" className="mf-button" disabled={page>=pages} onClick={()=>setPage(p=>p+1)}>Próxima</button></div>}

    {data.pendingCount>0&&<p role="status" className="text-sm text-text-secondary">{data.pendingCount} pedidos de semanas encerradas ainda aguardam a apuração automática. Os valores podem mudar até o fechamento.</p>}
    {openAmount>0&&<p role="status" className="text-sm text-text-secondary">Há {money(openAmount)} em apuração na semana atual. O valor final será consolidado no fechamento da semana.</p>}
   </div>}

   {selected&&<Dialog title="Taxa de desenvolvimento" description={period(selected)} onClose={()=>setSelected(undefined)}>
    <StatusBadge tone={tone(selected.status) as 'neutral'|'success'|'warning'|'danger'}>{labels[selected.status]||selected.status}</StatusBadge>
    <dl className="my-4 grid gap-3 sm:grid-cols-2"><div><dt className="text-sm text-text-secondary">Valor da taxa</dt><dd className="font-bold">{money(selected.amountCents)}</dd></div><div><dt className="text-sm text-text-secondary">Pedidos considerados</dt><dd className="font-bold">{selected.orderCount}</dd></div><div><dt className="text-sm text-text-secondary">Vencimento</dt><dd className="font-bold">{financeDate(selected.due)}</dd></div>{selected.paidAt&&<div><dt className="text-sm text-text-secondary">Pagamento</dt><dd className="font-bold">{financeDate(selected.paidAt)}</dd></div>}</dl>
    {selected.status!=='PAID'&&<div className="mb-4"><PaymentSnapshot pixKey={data?.payment?.pixKey} pixReceiverName={data?.payment?.pixReceiverName} /></div>}
    {!!selected.entries?.length&&<div className="space-y-2"><h4 className="font-semibold">Pedidos e registros</h4><div className="divide-y divide-border rounded-xl border border-border">{selected.entries.map((e,i)=><div key={`${e.orderId}-${e.kind}-${i}`} className="flex flex-wrap justify-between gap-2 px-3 py-3 text-sm"><span>{e.orderNumber} · {e.kind==='REFUND'?'Estorno':e.kind==='ACCRUAL'?'Taxa apurada':'Recebimento confirmado'}</span><strong>{money(e.amountCents)}</strong><span className="w-full text-xs text-text-secondary">{financeDate(e.completedAt||e.recordedAt)} {e.note}</span></div>)}</div></div>}
    <button type="button" className="mf-button mt-4" onClick={()=>void downloadFinancePdf(`${base}/${selected._id}/pdf`,`menu-flow-taxa-desenvolvimento-${selected.week}.pdf`).catch(e=>setError(e.message))}>Baixar PDF da cobrança</button>
   </Dialog>}
  </Panel>;
 }

 return <Panel title="Cobranças semanais — Taxa de desenvolvimento" description="Apuração automática dos pedidos concluídos de terça a segunda (horário de Belém). Repasse vence na terça seguinte, independentemente da mensalidade.">
 {error&&<p role="alert" className="text-danger text-sm">{error}</p>}{notice&&<p role="status" className="text-success text-sm">{notice}</p>}
 <div className="flex flex-wrap items-end gap-3 mb-4"><label className="text-sm font-semibold">Semana de referência (terça inicial)<input type="date" className="field" value={week} onChange={e=>{setPage(1);setWeek(e.target.value);}}/></label><label className="text-sm font-semibold">Situação<select className="field" value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}}><option value="">Todas</option><option value="PENDING">Pendentes</option><option value="OVERDUE">Vencidas</option><option value="PAID">Pagas</option><option value="OPEN">Em apuração</option></select></label><button className="mf-button" onClick={()=>{setWeek(lastWeek());setPage(1);}}>Última semana fechada</button><button className="mf-button" onClick={()=>{setWeek('');setPage(1);}}>Histórico completo</button><button className="mf-button" onClick={refresh}>Atualizar</button>{admin&&<button className="mf-button mf-button--primary" disabled={busy} onClick={()=>void action(`${base}/close`,{},'POST')}>Conferir fechamento</button>}</div>
 {!data?<p>Carregando cobranças…</p>:<div className="space-y-5">
 <div className="grid gap-3 sm:grid-cols-3"><div className="mf-card p-3">Taxa atual<br/><strong>{money(data.amountCents)}</strong></div><div className="mf-card p-3">Semana em andamento (prévia)<br/><strong>{money(data.current.amountCents)}</strong></div><div className="mf-card p-3">Pedidos na semana atual<br/><strong>{data.current.orderCount}</strong></div></div>
 <div className="grid gap-2 sm:grid-cols-4">{['pending','overdue','paid','open'].map(key=><div key={key} className="rounded-lg border border-border p-3 text-sm">{labels[key]}<br/><strong className="text-lg">{money(data.summary.find(s=>s._id===key)?.amountCents??0)}</strong></div>)}</div>
 {data.pendingCount>0&&<p role="status" className="text-sm text-text-secondary">{data.pendingCount} pedidos de semanas encerradas aguardam apuração automática. Os valores podem mudar até a conclusão do fechamento.</p>}
 <div className="divide-y divide-border"><h3 className="font-bold pb-3">Histórico de cobranças {week?'da semana selecionada':''}</h3>{data.rows.map(r=><article key={r._id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.65fr)_auto] lg:items-center"><div><h4 className="font-bold">{admin?name(r.restaurantId):'Taxa de desenvolvimento'}</h4><p className="text-sm text-text-secondary">{period(r)}</p><p className="text-sm text-text-secondary">Vencimento: {financeDate(r.due)}</p>{r.paidAt&&<p className="text-sm text-text-secondary">Pagamento: {financeDate(r.paidAt)}</p>}</div><div className="text-sm text-text-secondary">Pedidos considerados<br/><strong className="text-text-primary">{r.orderCount}</strong></div><div><StatusBadge tone={tone(r.status) as 'neutral'|'success'|'warning'|'danger'}>{labels[r.status]||r.status}</StatusBadge><p className="mt-1 font-bold">{money(r.amountCents)}</p></div><div className="flex flex-wrap gap-2 lg:justify-end"><button className="mf-button" disabled={busy} onClick={()=>void detail(r._id)}>Detalhes</button><button className="mf-button" onClick={()=>void downloadFinancePdf(`${base}/${r._id}/pdf`,`taxa-${r.week}-${r._id.slice(-6)}.pdf`).catch(e=>setError(e.message))}>PDF</button>{admin&&r.status!=='OPEN'&&r.status!=='PAID'&&<><button className="mf-button mf-button--primary" disabled={busy} onClick={()=>{const note=window.prompt(r.amountCents<0?'Confirme a compensação do crédito e informe a referência.':`Confirme o recebimento de ${money(r.amountCents)} de ${name(r.restaurantId)}. Referência (opcional):`);if(note!==null)void action(`${base}/${r._id}/settle`,{amountCents:r.amountCents,note});}}>Confirmar {r.amountCents<0?'crédito':'pagamento'}</button>{r.amountCents>0&&(r.restaurantId?.orderWhatsapp||r.restaurantId?.whatsapp)&&<a className="mf-button" target="_blank" rel="noreferrer" href={buildWhatsAppUrl(r.restaurantId.orderWhatsapp||r.restaurantId.whatsapp||'',`Menu Flow — Taxa de desenvolvimento\nEstabelecimento: ${name(r.restaurantId)}\nPeríodo: ${period(r)}\nPedidos: ${r.orderCount}\nValor: ${money(r.amountCents)}\nVencimento: ${financeDate(r.due)}\nPix: ${data.payment?.pixKey||'Consulte o painel'}`)}>WhatsApp</a>}</>}</div></article>)}{!data.rows.length&&<p className="py-4 text-sm text-text-secondary">Nenhuma cobrança para este período e situação.</p>}</div>
 <div className="flex flex-wrap items-center gap-2"><button className="mf-button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Anterior</button><span className="text-sm">Página {page} de {Math.max(1,Math.ceil(data.count/25))}</span><button className="mf-button" disabled={page*25>=data.count} onClick={()=>setPage(p=>p+1)}>Próxima</button></div>
 <div className="rounded-lg border border-border p-3 text-sm">Pix: {data.payment?.pixKey||'Não configurado'} · {data.payment?.pixReceiverName||'Favorecido não informado'}</div>
 {selected&&<div className="rounded-lg border border-border p-3"><div className="flex justify-between"><h3 className="font-semibold">Detalhes — {name(selected.restaurantId)} · {period(selected)}</h3><button className="mf-button" onClick={()=>setSelected(undefined)}>Fechar</button></div><div className="divide-y divide-border">{selected.entries?.map((e,i)=><div key={`${e.orderId}-${e.kind}-${i}`} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{e.orderNumber} · {e.kind==='REFUND'?'Estorno':e.kind==='ACCRUAL'?'Taxa apurada':'Recebimento confirmado'} · {money(e.amountCents)} · {financeDate(e.completedAt||e.recordedAt)} {e.note}</span>{admin&&e.kind!=='REFUND'&&<button className="mf-button" disabled={busy} onClick={()=>{const note=window.prompt('Confirme que a taxa deve ser estornada e informe o motivo. Isso registra um crédito, não envia dinheiro.');if(note?.trim())void action(`${base}/orders/${e.orderId}/refund`,{note});}}>Registrar estorno</button>}</div>)}</div></div>}
 </div>}
 </Panel>;
}
