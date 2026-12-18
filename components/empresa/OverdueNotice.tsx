'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, Copy, RefreshCw } from 'lucide-react';
import { Dialog } from '../ui/dashboard';
import { pixPayload } from '../../lib/billing-pix';
import { useEmpresa } from './EmpresaContext';

type Charge = { id:string; kind:'monthly'|'weekly'; period:string; due:string; amountCents:number };
type Summary = { restaurantId:string; charges:Charge[]; payment?:{ pixKey?:string; pixReceiverName?:string } | null };
const money = (cents:number) => (cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date = (iso:string) => new Date(iso).toLocaleDateString('pt-BR',{timeZone:'America/Belem'});
const title = (c:Charge) => c.kind === 'monthly'
  ? 'Mensalidade · ' + c.period.split('-').reverse().join('/')
  : 'Taxa de desenvolvimento · Semana de ' + c.period.split('-').reverse().join('/');

function Pix({charge,payment}:{charge:Charge;payment:Summary['payment']}) {
  const key = payment?.pixKey?.trim() || '';
  const receiver = payment?.pixReceiverName?.trim() || '';
  const code = pixPayload(key,receiver,charge.amountCents,charge.id);
  const [image,setImage] = useState('');
  const [feedback,setFeedback] = useState('');
  const [manual,setManual] = useState('');
  useEffect(()=>{
    if (!code) return;
    let live = true;
    import('qrcode').then(qr=>qr.toDataURL(code,{width:320,margin:4,errorCorrectionLevel:'M'}))
      .then(url=>{if(live)setImage(url)}).catch(()=>{if(live)setImage('')});
    return ()=>{live=false};
  },[code]);
  async function copy(value:string) {
    setManual('');
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(value===key?'Chave Pix copiada.':'Pix Copia e Cola copiado.');
    } catch {
      setManual(value);
      setFeedback('Selecione e copie o texto abaixo.');
    }
  }
  if (!key || !receiver) return <p className="rounded-xl bg-background p-4 text-sm">Dados Pix incompletos. Solicite os dados de pagamento à administração do Menu Flow.</p>;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-3">
      {image && <img className="mx-auto size-40 rounded-xl border border-border bg-white" src={image} width={160} height={160} alt={'QR Code Pix de '+money(charge.amountCents)}/>}
      <div className="min-w-0 flex-[1_1_12rem] space-y-2 break-words text-sm">
        <div><p className="text-xs text-text-secondary">Favorecido</p><strong>{receiver}</strong></div>
        <div><p className="text-xs text-text-secondary">Chave Pix</p><p className="break-all">{key}</p></div>
        <button type="button" className="mf-button" onClick={()=>void copy(key)}><Copy size={15}/> Copiar chave</button>
      </div>
    </div>
    {code && <button type="button" className="mf-button mf-button--primary min-h-12 w-full" onClick={()=>void copy(code)}><Copy size={17}/> Pix Copia e Cola · {money(charge.amountCents)}</button>}
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
    {manual && <textarea aria-label="Código para copiar" readOnly className="field" value={manual} onFocus={e=>e.target.select()}/>}
    <p className="text-xs leading-relaxed text-text-secondary">Confira o favorecido e o valor no banco. Se já pagou, aguarde a confirmação da administração antes de pagar novamente.</p>
  </div>;
}

export function OverdueNotice({restaurantId}:{restaurantId:string}) {
  const {request} = useEmpresa();
  const [summary,setSummary] = useState<Summary>();
  const [selected,select] = useState('');
  const [open,show] = useState(false);
  const [attempt,retry] = useState(0);
  const [error,fail] = useState(false);
  const [busy,wait] = useState(false);
  const shown = useRef(false);
  useEffect(()=>{
    let controller:AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      wait(true);
      try {
        const result = await request<Summary>('/billing/me/overdue',{cache:'no-store',signal:current.signal});
        if(current.signal.aborted || result.restaurantId!==restaurantId) return;
        fail(false);
        setSummary(result);
        if (!result.charges.length) { show(false); select(''); return; }
        if (!shown.current) { shown.current=true; select(result.charges[0].id); show(true); }
      } catch {
        if (!current.signal.aborted) fail(true);
      } finally { if (!current.signal.aborted) wait(false); }
    }
    void refresh();
    const interval = window.setInterval(refresh, 300000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{controller?.abort();clearInterval(interval);document.removeEventListener('visibilitychange',refresh)};
  },[restaurantId,request,attempt]);
  if (!summary?.charges.length) return error ? <button className="mf-button mb-3" onClick={()=>retry(n=>n+1)}>Consultar cobranças novamente</button> : null;
  const rows=summary.charges;
  const total=money(rows.reduce((sum,c)=>sum+c.amountCents,0));
  const charge=selected ? rows.find(c=>c.id===selected) : rows[0];
  const label=rows.length===1?'1 cobrança vencida':rows.length+' cobranças vencidas';
  const close=()=>show(false);
  return <>
    <button type="button" onClick={()=>{wait(true);show(true);retry(n=>n+1)}} className="mb-4 flex w-full flex-wrap items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-left text-sm">
      <CalendarClock size={19}/><strong>{label} · {total}</strong><span className="ml-auto font-semibold">Ver Pix</span>
    </button>
    {open && <Dialog title={label} onClose={close}>
      <div className="space-y-4">
        <div className="rounded-2xl bg-sidebar p-4 text-white">
          <p className="text-xs text-slate-300">Total em atraso</p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums">{total}</p>
          {rows.length>1 && <p className="mt-2 text-sm">Selecione uma cobrança por vez para pagar.</p>}
        </div>
        <div className="max-h-44 space-y-2 overflow-y-auto">
          {rows.map(c=><button key={c.id} type="button" aria-pressed={charge?.id===c.id} onClick={()=>select(c.id)}
            className={'flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-left text-sm '+(charge?.id===c.id?'border-primary bg-primary/5':'border-border')}>
            <span className="min-w-0 flex-1"><strong>{title(c)}</strong><span className="mt-1 block text-xs text-text-secondary">Venceu em {date(c.due)}</span></span>
            <strong className="tabular-nums">{money(c.amountCents)}</strong>
          </button>)}
        </div>
        {busy ? <p role="status">Conferindo cobranças…</p> : error ? <p role="alert">Não foi possível conferir o pagamento. Atualize antes de pagar.</p> :
          !charge ? <p role="status">A cobrança selecionada saiu da lista. Selecione outra para continuar.</p> :
          <Pix key={JSON.stringify([charge.id,charge.amountCents,summary.payment])} charge={charge} payment={summary.payment}/>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
          <button type="button" disabled={busy} className="mf-button" onClick={()=>retry(n=>n+1)}><RefreshCw size={15}/> {busy?'Conferindo…':'Atualizar situação'}</button>
          <Link className="font-bold underline" href={charge?.kind==='weekly'?'/empresa/assinatura?aba=taxa-desenvolvimento':'/empresa/assinatura'} onClick={close}>Ver histórico</Link>
          <button type="button" className="mf-button w-full" onClick={close}>Continuar no painel</button>
        </div>
      </div>
    </Dialog>}
  </>;
}
