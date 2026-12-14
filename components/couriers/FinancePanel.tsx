'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {CheckCheck,Download,Wallet,RefreshCw} from 'lucide-react';
import {useDashboard} from '../dashboard/DashboardContext';
import {Dialog,EmptyState,ErrorState,LoadingState,MetricCard,Panel,StatusBadge} from '../ui/dashboard';
import {apiUrl} from '../../lib/api';
import {getSession} from '../../lib/auth';
import {useOrderSocket} from '../../lib/order-socket';
import {money,when,errorText} from './model';

type Period={start:string;end:string};
type Group={driver:string;name:string;count:number;rideCount:number;dailyCount:number;completed:number;fees:number;
  amount:number;paid:number;pending:number;pendingCount:number};
type Totals=Omit<Group,'driver'|'name'>;
type Summary=Period&{groups:Group[];totals:Totals};
type Batch=Period&{id:string;driver:string;name:string;amount:number;count:number;paidAt:string};
type Preview=Period&{driver:string;name:string;amount:number;count:number;fingerprint:string};
type Entry={id:string;number:string;type:string;amount:number;at:string;paidAt?:string;batchId?:string};
type Detail={entries:Entry[];hasMore:boolean;batches:Batch[];hasMoreBatches:boolean};
const base='/couriers/finance';
const query=(period:Period,driver?:string)=>{const q=new URLSearchParams({start:period.start,end:period.end});if(driver)q.set('driver',driver);return q.toString();};
const shortDate=(v:string)=>v.split('-').reverse().join('/');
const periodLabel=(p:Period)=>shortDate(p.start)+' a '+shortDate(p.end);
async function downloadPdf(path:string,filename:string){
  const res=await fetch(apiUrl(path),{cache:'no-store',headers:{Authorization:'Bearer '+getSession()?.accessToken}});
  if(!res.ok){
    const data=await res.json().catch(()=>null);
    throw new Error(typeof data?.message==='string'?data.message:'Não foi possível emitir o relatório. Confira a sessão e o período.');
  }
  const blob=await res.blob(),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export function FinancePanel({initial,reportOnly=false}:{initial:Period;reportOnly?:boolean}){
  const {request}=useDashboard();
  const [draft,setDraft]=useState<Period>(initial),[period,setPeriod]=useState<Period>(initial);
  const [data,setData]=useState<{key:string;summary:Summary}>();
  const [error,fail]=useState(''),[notice,notify]=useState<Batch>(),[busy,setBusy]=useState(false);
  const [keyword,search]=useState(''),[status,filter]=useState<'ALL'|'PENDING'|'PAID'>('ALL');
  const [detail,openDetail]=useState<Group>(),[preview,setPreview]=useState<Preview>(),[confirmed,confirm]=useState(false);
  const [modalError,modalFail]=useState('');
  const key=query(period),seq=useRef(0),lock=useRef(false);
  const load=useCallback(async()=>{
    const token=++seq.current;
    try{
      const result=await request<Summary>(base+'/summary?'+key,{cache:'no-store'});
      if(token===seq.current){setData({key,summary:result});fail('');}
    }catch(e){if(token===seq.current)fail(errorText(e));}
  },[key,request]);
  useEffect(()=>{
    void load();
    const timer=setInterval(()=>{if(!document.hidden)void load();},25000);
    return ()=>{seq.current++;clearInterval(timer);};
  },[load]);
  useOrderSocket(load,'STAFF',load);
  const current=data?.key===key?data.summary:undefined;
  const rows=(current?.groups??[]).filter(r=>{
    const term=keyword.trim().toLowerCase();
    return (!term||r.name.toLowerCase().includes(term)||r.driver.toLowerCase().includes(term))&&
      (status==='ALL'||(status==='PENDING'?r.pendingCount>0:r.pendingCount===0&&r.count>0));
  });
  const totals=current?.totals;
  async function begin(g:Group){
    if(lock.current||reportOnly||!current)return;
    lock.current=true;setBusy(true);fail('');modalFail('');notify(undefined);confirm(false);
    try{
      const result=await request<Preview>(base+'/preview?'+query(period,g.driver),{cache:'no-store'});
      if(!result.count){await load();throw new Error('Este entregador não possui lançamentos pendentes no período.');}
      openDetail(undefined);setPreview(result);
    }catch(e){fail(errorText(e));}finally{lock.current=false;setBusy(false);}
  }
  async function settle(){
    if(!preview||!confirmed||lock.current||reportOnly)return;
    lock.current=true;setBusy(true);modalFail('');
    const {driver,start,end,count,amount,fingerprint}=preview;
    try{
      const receipt=await request<Batch>(base+'/settle',{method:'POST',body:JSON.stringify({driver,start,end,count,amount,fingerprint})});
      setPreview(undefined);confirm(false);notify(receipt);await load();
    }catch(e){modalFail(errorText(e));await load();}
    finally{lock.current=false;setBusy(false);}
  }
  async function pdf(driver?:string,batch?:Batch){
    if(lock.current)return;
    lock.current=true;setBusy(true);fail('');
    try{await downloadPdf(batch?base+'/batches/'+batch.id+'/report':base+'/report?'+query(period,driver),
      batch?'repasse-'+batch.id+'.pdf':'repasses-'+(driver?driver.slice(-8)+'-':'')+period.start+'-'+period.end+'.pdf');}
    catch(e){fail(errorText(e));}finally{lock.current=false;setBusy(false);}
  }
  return <section className="space-y-4">
    <Panel title={reportOnly?'Relatórios de entregas e repasses':'Fechamento de repasses'} description="Consulte o período completo, agrupado por entregador. Diárias e valores por entrega mantêm o lançamento original.">
      <form className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={e=>{
        e.preventDefault();if(busy)return;setPeriod({...draft});openDetail(undefined);setPreview(undefined);notify(undefined);fail('');void (query(draft)===key?load():Promise.resolve());
      }}>
        <label className="text-sm font-semibold">De<input className="field" type="date" required value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/></label>
        <label className="text-sm font-semibold">Até<input className="field" type="date" required value={draft.end} min={draft.start} onChange={e=>setDraft({...draft,end:e.target.value})}/></label>
        <button className="mf-button mf-button--primary" disabled={busy}>Aplicar período</button>
        <button type="button" className="mf-button" disabled={busy||!current} onClick={()=>void pdf()}><Download size={16}/> PDF consolidado</button>
      </form>
      <p className="mt-3 text-xs text-text-secondary">Período aplicado: {periodLabel(period)} · {reportOnly?'Relatório por data de conclusão/lançamento.':'O pagamento é realizado fora do sistema; aqui você registra a confirmação.'}</p>
    </Panel>
    {error&&<ErrorState description={error} retry={()=>void load()}/>}
    {notice&&<div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
      <div><strong className="text-success">Repasse registrado — {notice.name}</strong><p>{notice.count} lançamentos · {money(notice.amount)} · {when(notice.paidAt)}</p></div>
      <button type="button" className="mf-button" disabled={busy} onClick={()=>void pdf(undefined,notice)}><Download size={16}/> Registro em PDF</button>
    </div>}
    {!current&&!error&&<LoadingState label="Calculando repasses do período"/>}
    {totals&&<>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <MetricCard label="Entregas concluídas" value={totals.completed}/>
        <MetricCard label="Total de repasses" value={money(totals.amount)} icon={<Wallet size={17}/>}/>
        <MetricCard label="A pagar" value={money(totals.pending)} detail={totals.pendingCount+' lançamentos pendentes'}/>
        <MetricCard label="Já pago" value={money(totals.paid)} icon={<CheckCheck size={17}/>}/>
        <MetricCard label="Taxas de entrega" value={money(totals.fees)}/>
        <MetricCard label="Taxas menos repasses" value={money(totals.fees-totals.amount)} detail="Antes das demais despesas"/>
      </div>
      <Panel title="Repasses por entregador" actions={<button type="button" className="mf-button" disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/> Atualizar</button>}>
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <input className="field" aria-label="Pesquisar entregador" placeholder="Nome ou ID do motoboy" value={keyword} onChange={e=>search(e.target.value)}/>
          <select className="field" aria-label="Situação dos repasses" value={status} onChange={e=>filter(e.target.value as typeof status)}>
            <option value="ALL">Todos os entregadores</option><option value="PENDING">Com pagamentos pendentes</option><option value="PAID">Repasses quitados no período</option>
          </select>
        </div>
        {!rows.length&&<EmptyState title="Nenhum repasse encontrado" description="Altere o período ou os filtros."/>}
        <div className="grid gap-3 xl:grid-cols-2">
          {rows.map(g=><article className="rounded-xl border border-border p-4 space-y-3 min-w-0" key={g.driver}>
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><h3 className="font-extrabold break-words">{g.name}</h3><p className="text-xs text-text-secondary">ID final {g.driver.slice(-8)} · {g.completed} entregas concluídas · {g.dailyCount} diária(s)</p></div>
              <StatusBadge tone={g.pendingCount?'warning':g.count?'success':'neutral'}>{g.pendingCount?'Pendente':g.count?'Quitado':'Sem repasse'}</StatusBadge>
            </header>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div><p className="text-xs text-text-secondary">Total</p><strong>{money(g.amount)}</strong></div>
              <div><p className="text-xs text-text-secondary">Pago</p><strong className="text-success">{money(g.paid)}</strong></div>
              <div><p className="text-xs text-text-secondary">A pagar</p><strong>{money(g.pending)}</strong></div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!reportOnly&&g.pendingCount>0&&<button type="button" className="mf-button mf-button--primary" disabled={busy} onClick={()=>void begin(g)}>Confirmar repasse · {money(g.pending)}</button>}
              <button type="button" className="mf-button" disabled={busy} onClick={()=>openDetail(g)}>Ver extrato</button>
              <button type="button" className="mf-button" disabled={busy} onClick={()=>void pdf(g.driver)}><Download size={15}/> PDF individual</button>
            </div>
            {g.pendingCount>0&&<p className="text-xs text-text-secondary">{g.pendingCount} lançamentos pendentes neste período.</p>}
          </article>)}
        </div>
      </Panel>
    </>}
    {detail&&<DetailDialog key={detail.driver+'/'+key} group={detail} period={period} close={()=>openDetail(undefined)}
      download={b=>void pdf(undefined,b)} busy={busy}/>}
    {preview&&<Dialog title="Confirmar repasse" description="Confira o saldo antes de registrar o pagamento." onClose={()=>{if(!busy){setPreview(undefined);confirm(false);}}}>
      <div className="space-y-4 text-sm">
        <div className="rounded-xl border border-border p-4 space-y-1">
          <strong>{preview.name}</strong><p>{periodLabel(preview)}</p><p>{preview.count} lançamento(s) pendente(s)</p>
          <p className="text-2xl font-extrabold tabular-nums">{money(preview.amount)}</p>
        </div>
        <p>Confirme somente após realizar o pagamento ao entregador. Todos os lançamentos pendentes conferidos neste período serão marcados como pagos em um único registro.</p>
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>confirm(e.target.checked)}/>Confirmo que já realizei o pagamento de {money(preview.amount)}.</label>
        {modalError&&<ErrorState description={modalError}/>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="mf-button" disabled={busy} onClick={()=>{setPreview(undefined);confirm(false);}}>Cancelar</button>
          <button type="button" className="mf-button mf-button--primary" disabled={busy||!confirmed} onClick={()=>void settle()}>{busy?'Registrando…':'Confirmar pagamento'}</button>
        </div>
      </div>
    </Dialog>}
  </section>;
}
function DetailDialog({group,period,close,download,busy}:{group:Group;period:Period;close:()=>void;download:(b:Batch)=>void;busy:boolean}){
  const {request}=useDashboard();
  const [page,go]=useState(1),[batchPage,goBatch]=useState(1),[status,filter]=useState<'ALL'|'PAID'|'PENDING'>('ALL');
  const [data,setData]=useState<Detail>(),[error,fail]=useState(''),[revision,refresh]=useState(0);
  const q=query(period,group.driver)+'&page='+page+'&status='+status+'&batchPage='+batchPage;
  useEffect(()=>{
    const ctrl=new AbortController();setData(undefined);fail('');
    request<Detail>(base+'/detail?'+q,{signal:ctrl.signal,cache:'no-store'}).then(d=>{if(!ctrl.signal.aborted)setData(d);})
      .catch(e=>{if(!ctrl.signal.aborted)fail(errorText(e));});
    return ()=>ctrl.abort();
  },[request,q,revision]);
  return <Dialog title={'Extrato · '+group.name} description={periodLabel(period)} wide onClose={close}>
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select className="field max-w-xs" aria-label="Filtrar extrato" value={status} onChange={e=>{filter(e.target.value as typeof status);go(1);}}>
          <option value="ALL">Todos os lançamentos</option><option value="PENDING">Pendentes</option><option value="PAID">Pagos</option>
        </select><button className="mf-button" onClick={()=>refresh(v=>v+1)}>Atualizar</button>
      </div>
      {error&&<ErrorState description={error} retry={()=>refresh(v=>v+1)}/>}
      {!data&&!error&&<LoadingState blocks={1}/>}
      {data&&<>
        <div className="divide-y divide-border">{data.entries.map(e=><div key={e.id} className="flex flex-wrap justify-between gap-2 py-3">
          <div><strong>{e.type==='DAILY'?'Diária':'#'+e.number} · {money(e.amount)}</strong><p className="text-xs text-text-secondary">{when(e.at)}{e.batchId?' · Repasse '+e.batchId.slice(-8):''}</p></div>
          <StatusBadge tone={e.paidAt?'success':'warning'}>{e.paidAt?'Pago em '+when(e.paidAt):'Pendente'}</StatusBadge>
        </div>)}</div>
        {!data.entries.length&&<EmptyState title="Sem lançamentos para este filtro"/>}
        {(page>1||data.hasMore)&&<div className="flex items-center gap-2 justify-end"><button className="mf-button" disabled={page===1} onClick={()=>go(page-1)}>Anterior</button> Pág. {page}<button className="mf-button" disabled={!data.hasMore} onClick={()=>go(page+1)}>Próxima</button></div>}
        <h3 className="font-extrabold border-t border-border pt-4">Histórico de pagamentos em lote</h3>
        <p className="text-xs text-text-secondary">Pagamentos registrados, independentemente do período acima.</p>
        {!data.batches.length&&<p className="text-text-secondary">Nenhum pagamento em lote registrado.</p>}
        <div className="divide-y divide-border">{data.batches.map(b=><div className="flex flex-wrap justify-between items-center gap-2 py-3" key={b.id}>
          <div><strong>{money(b.amount)} · {b.count} lançamentos</strong><p>{periodLabel(b)} · {when(b.paidAt)}</p><small>ID final {b.id.slice(-8)}</small></div>
          <button type="button" className="mf-button" disabled={busy} onClick={()=>download(b)}><Download size={15}/> PDF do repasse</button>
        </div>)}</div>
        {(batchPage>1||data.hasMoreBatches)&&<div className="flex flex-wrap items-center gap-2 justify-end"><button className="mf-button" disabled={batchPage===1} onClick={()=>goBatch(batchPage-1)}>Anterior</button> Pág. {batchPage}<button className="mf-button" disabled={!data.hasMoreBatches} onClick={()=>goBatch(batchPage+1)}>Próxima</button></div>}
      </>}
    </div>
  </Dialog>;
}
