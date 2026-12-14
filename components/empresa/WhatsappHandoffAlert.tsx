'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useEmpresa } from './EmpresaContext';

type Handoff = { _id: string; handoffRequestedAt: string };
export function WhatsappHandoffAlert() {
  const { establishment, request } = useEmpresa();
  const rid = establishment?._id;
  const [pending, setPending] = useState(0);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const seen = useRef(new Set<string>());
  const play = useCallback(() => {
    const ctx = audio.current;
    if (!ctx || ctx.state !== 'running') return;
    try {
      [0, .26, .52].forEach((delay, index) => {
        const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
        const start = ctx.currentTime + delay;
        oscillator.type = 'sine'; oscillator.frequency.value = index === 1 ? 660 : 880;
        gain.gain.setValueAtTime(.001, start); gain.gain.exponentialRampToValueAtTime(.16, start + .025); gain.gain.exponentialRampToValueAtTime(.001, start + .21);
        oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(start); oscillator.stop(start + .22);
      });
    } catch { /* visual warning remains available */ }
  }, []);
  useEffect(()=>{
    if(!rid||!sound)return;
    window.addEventListener('menu-flow:new-order',play);
    return ()=>window.removeEventListener('menu-flow:new-order',play);
  },[rid,sound,play]);
  async function enableSound() {
    try { audio.current ??= new AudioContext(); await audio.current.resume(); setSound(audio.current.state === 'running'); play(); } catch { setSound(false); }
  }
  useEffect(() => () => { void audio.current?.close().catch(() => undefined); audio.current = null; }, []);
  useEffect(() => {
    seen.current.clear(); setPending(0);
    if (!rid) return;
    let disposed = false; let busy = false;
    const poll = async () => {
      if (disposed || busy) return;
      busy = true;
      try {
        const rows = await request<Handoff[]>('/whatsapp/handoffs/pending', { cache: 'no-store' });
        if (disposed) return;
        const keys = new Set(rows.map(row => `${row._id}:${row.handoffRequestedAt}`));
        const fresh = [...keys].some(key => !seen.current.has(key));
        seen.current = keys; setPending(rows.length);
        if (fresh) play();
      } catch { /* transient API errors should not clear the last known queue */ }
      finally { busy = false; }
    };
    void poll(); const timer = window.setInterval(() => void poll(), 15000);
    const refresh = () => void poll(); window.addEventListener('focus', refresh); window.addEventListener('menu-flow:whatsapp-handoff-updated', refresh);
    return () => { disposed = true; window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('menu-flow:whatsapp-handoff-updated', refresh); };
  }, [rid, request, play]);
  if (!rid) return null;
  return <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
    {pending > 0 ? <div role="alert" className="flex flex-1 flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm"><strong>🔔 {pending} {pending === 1 ? 'cliente aguarda' : 'clientes aguardam'} atendimento no WhatsApp.</strong><Link href="/empresa/whatsapp?filter=human" onClick={() => window.dispatchEvent(new Event('menu-flow:whatsapp-show-human'))} className="mf-button mf-button--primary">Abrir conversas</Link></div> : null}
    <button type="button" className="mf-button text-xs" onClick={() => void enableSound()}>{sound ? '🔔 Testar som de pedidos e WhatsApp' : '🔔 Ativar som de pedidos e WhatsApp'}</button>
  </div>;
}
