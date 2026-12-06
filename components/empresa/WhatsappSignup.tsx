'use client';
import { useEffect, useRef, useState } from 'react';
import { parseSignupEvent, signupOptions, type SignupSession } from '../../lib/whatsapp-signup';
export type SignupConfig = { appId: string; configId: string; graphVersion: string };
type FBSDK = { init: (config: {appId: string; version: string; xfbml: boolean; cookie: boolean}) => void; login: (callback: (response: {authResponse?: {code?: string}}) => void, config: ReturnType<typeof signupOptions>) => void };
const sdk = () => (window as Window & { FB?: FBSDK }).FB;
let sdkPromise: Promise<FBSDK> | undefined;
function loadSDK(): Promise<FBSDK> {
  if (sdk()) return Promise.resolve(sdk()!);
  if (!sdkPromise) sdkPromise = new Promise<FBSDK>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://connect.facebook.net/pt_BR/sdk.js'; script.async = true; script.defer = true; script.crossOrigin = 'anonymous';
    const fail = () => { clearTimeout(timer); script.remove(); sdkPromise = undefined; reject(new Error('Não foi possível carregar a Meta. Confira sua conexão e bloqueadores.')); };
    const timer = window.setTimeout(fail, 15000);
    script.onload = () => { if (!sdk()) { fail(); return; } clearTimeout(timer); resolve(sdk()!); };
    script.onerror = fail; document.head.appendChild(script);
  });
  return sdkPromise;
}
type Pending = { code?: string; session?: SignupSession; pin?: string; sent: boolean; timeout?: number };
export default function WhatsappSignup({ config, connected, coexistence, onComplete }: { config: SignupConfig; connected: boolean; coexistence: boolean; onComplete: (body: {code: string; wabaId: string; phoneNumberId: string; pin?: string}) => Promise<void> }) {
  const [ready,setReady] = useState(false); const [busy,setBusy] = useState(false); const [error,setError] = useState(''); const [pin,setPin] = useState(''); const [newNumber,setNewNumber] = useState(false);
  const pending = useRef<Pending|null>(null); const complete = useRef(onComplete); const alive = useRef(true);
  useEffect(()=>{complete.current=onComplete},[onComplete]);
  useEffect(()=>{
    alive.current=true; let cancelled=false;
    setReady(false);
    void loadSDK().then(fb=>{if(cancelled)return;fb.init({appId:config.appId,version:config.graphVersion,xfbml:false,cookie:false});setReady(true)}).catch(e=>{if(!cancelled)setError(e.message)});
    const stop = (message: string) => { const p=pending.current; if(p?.timeout)window.clearTimeout(p.timeout); pending.current=null;setBusy(false);setError(message);setPin(''); };
    const listener=(event: MessageEvent)=>{
      if(!pending.current||pending.current.sent)return;
      const result=parseSignupEvent(event.origin,event.data);if(!result)return;
      if(result.kind==='cancel'){stop('Conexão cancelada. Nenhuma configuração foi salva no Menu Flow.');return;}
      if(result.kind==='error'){stop('A Meta não retornou um número e uma conta válidos. Tente novamente com apenas um número.');return;}
      pending.current.session=result.session; void finish();
    };
    window.addEventListener('message',listener);
    return()=>{cancelled=true;alive.current=false;window.removeEventListener('message',listener);if(pending.current?.timeout)window.clearTimeout(pending.current.timeout);pending.current=null;};
  },[config.appId,config.configId,config.graphVersion]);
  async function finish(){
    const p=pending.current;if(!p?.code||!p.session||p.sent)return;p.sent=true;
    if(p.timeout)window.clearTimeout(p.timeout);
    try { await complete.current({code:p.code,wabaId:p.session.wabaId,phoneNumberId:p.session.phoneNumberId,...(p.pin?{pin:p.pin}:{})}); }
    catch(e){if(alive.current)setError(e instanceof Error?e.message:'Não foi possível concluir a conexão.');}
    finally{if(pending.current===p){pending.current=null;if(alive.current){setBusy(false);setPin('')}}}
  }
  function launch(){
    if(!ready||!sdk()||pending.current)return;
    if(newNumber&&!/^\d{6}$/.test(pin)){setError('Informe um PIN de seis dígitos para registrar o número novo.');return;}
    setBusy(true);setError(''); const p:Pending={sent:false,...(newNumber?{pin}:{})};pending.current=p;
    function abort(message:string){if(pending.current!==p||p.sent)return;if(p.timeout)window.clearTimeout(p.timeout);pending.current=null;setBusy(false);setError(message);setPin('');}
    // The code and session event can arrive in either order. Never submit twice.
    p.timeout=window.setTimeout(()=>abort('Tempo de conexão encerrado. Abra novamente a janela da Meta.'),15*60*1000);
    try{sdk()!.login(response=>{
      if(pending.current!==p||p.sent)return;
      if(!response?.authResponse?.code){abort('A Meta não retornou autorização. Verifique se o cadastro foi concluído.');return;}
      p.code=response.authResponse.code;
      if(p.timeout)window.clearTimeout(p.timeout);
      p.timeout=window.setTimeout(()=>abort('A Meta não retornou os dados do número. Inicie a conexão novamente.'),20000);
      void finish();
    },signupOptions(config.configId));}catch{abort('Não foi possível abrir a janela da Meta. Permita pop-ups e tente novamente.');}
  }
  return <section className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-3">
    <h2 className="font-black text-emerald-950">Conexão oficial com a Meta</h2>
    <p className="text-sm text-stone-600">{connected?`Número conectado${coexistence?' · WhatsApp Business no celular e API':''}. Você pode renovar a autorização do mesmo número.`:'Conecte o WhatsApp da sua loja sem enviar tokens ou identificadores ao administrador.'}</p>
    <p className="text-xs text-stone-600">Se já utiliza o WhatsApp Business no celular, selecione a opção de continuar usando o aplicativo durante o cadastro, quando disponível. O consumo da Meta é de responsabilidade da loja. No modo de coexistência, alguns recursos do aplicativo podem mudar e dispositivos vinculados podem precisar ser conectados novamente. Conversas e contatos antigos não são importados pelo Menu Flow nesta versão.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={newNumber} disabled={busy} onChange={e=>{setNewNumber(e.target.checked);setPin('')}}/>Vou registrar um número novo na API (não é um número do app WhatsApp Business)</label>
    {newNumber&&<label className="block text-sm font-bold">PIN de verificação em duas etapas<input className="mt-1 block rounded-xl border p-2" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} disabled={busy} onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/><span className="block text-xs font-normal text-stone-600">Escolha seis dígitos e guarde o PIN em segurança. Ele não será exibido nem armazenado pelo Menu Flow.</span></label>}
    {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <button type="button" disabled={!ready||busy} onClick={launch} className="rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50">{busy?'Concluindo conexão…':!ready?'Carregando Meta…':connected?'Reconectar pela Meta':'Conectar meu WhatsApp'}</button>
    {busy&&<p className="text-xs text-stone-600">Conclua a janela oficial da Meta. Não feche esta página.</p>}
    <p className="text-xs text-stone-500">Após conectar, ative as respostas automáticas. Para trocar um número, desconecte o atual primeiro. Números vinculados manualmente ainda dependem do administrador.</p>
  </section>;
}
