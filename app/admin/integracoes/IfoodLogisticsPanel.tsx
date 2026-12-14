'use client';
import {useEffect,useState} from 'react';
import {useDashboard} from '../../../components/dashboard/DashboardContext';
import {Panel,StatusBadge,LoadingState} from '../../../components/ui/dashboard';
import {IfoodLogisticsSessionPanel} from './IfoodLogisticsSessionPanel';
type Mode='OFF'|'TEST'|'LIVE';
type Store={id:string;name:string;merchantId:string;storeName:string;pdvEnabled:boolean;mode:Mode};
type Config={configured:boolean;pdvConfigured:boolean;rappidexAvailable:boolean;stores:Store[]};
type Diagnostic={oauth:boolean;details:string;httpStatus?:number;lastEvent?:string;lastEventAt?:string;mode:Mode;pendingIntake?:number;lastIntakeAt?:string;lastIntakeError?:string};
const base='/admin/ifood-logistics';
const labels={OFF:'Desativado',TEST:'Ativo · Aplicativo de teste',LIVE:'Ativo · Produção'};
const message=(e:unknown)=>e instanceof Error?e.message:'Não foi possível consultar Logistics.';
export function IfoodLogisticsPanel(){
  const {request}=useDashboard();
  const [config,setConfig]=useState<Config>(),[legacy,setLegacy]=useState(false);
  const [selected,select]=useState(''),[mode,setMode]=useState<Mode>('TEST'),[approved,approve]=useState(false);
  const [merchant,setMerchant]=useState(''),[storeName,setStoreName]=useState('');
  const [busy,wait]=useState(false),[error,fail]=useState(''),[notice,ok]=useState(''),[diagnostic,diagnose]=useState<Diagnostic>();
  async function load(){
    try{
      const [c,l]=await Promise.all([request<Config>(base+'/operational',{cache:'no-store'}),
        request<{active:unknown}>(base,{cache:'no-store'})]);
      setConfig(c);setLegacy(!!l.active);fail('');
    }catch(e){fail(message(e));}
  }
  useEffect(()=>{void load();},[request]);
  const store=config?.stores.find(s=>s.id===selected);
  async function save(){
    if(!store||busy||mode==='LIVE'&&!approved||mode!=='OFF'&&!merchant.trim())return;
    wait(true);ok('');fail('');diagnose(undefined);
    try{
      await request(base+'/operational/'+store.id,{method:'PATCH',body:JSON.stringify({mode,productionApproved:approved,...(merchant.trim()&&{merchantId:merchant.trim()}),...(storeName.trim()&&{storeName:storeName.trim()})})});
      ok('Integração Logistics atualizada. Os novos pedidos elegíveis seguem o fluxo normal de entregas.');
      await load();
    }catch(e){fail(message(e));}finally{wait(false);}
  }
  return <div className="space-y-4">
    <Panel title="iFood Logistics" description="Configuração permanente por estabelecimento. Atribua e acompanhe os motoboys diretamente em Entregadores, sem iniciar sessões de homologação.">
      {!config&&!error?<LoadingState/>:<div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={config?.configured?'success':'warning'}>{config?.configured?'Credenciais Logistics configuradas':'Credenciais Logistics pendentes'}</StatusBadge>
          <StatusBadge tone="neutral">{config?.pdvConfigured?'PDV também configurado':'Logistics independente do PDV'}</StatusBadge>
          <StatusBadge tone={config?.rappidexAvailable?'success':'warning'}>{config?.rappidexAvailable?'Conexão Rappidex configurada':'Conexão Rappidex pendente'}</StatusBadge>
          <button type="button" className="mf-button" onClick={()=>void load()} disabled={busy}>Atualizar</button>
        </div>
        {!config?.rappidexAvailable&&<p className="text-warning">A entrada de pedidos não depende do PDV. A atribuição local permanece bloqueada até confirmar a responsabilidade da entrega com o Rappidex.</p>}
        <p>Cadastre o Merchant ID autorizado no aplicativo Logistics. A confirmação do pedido no Gestor iFood ou no PDV cria a entrada em Entregadores; a liberação manual e o preparo permanecem etapas distintas.</p>
        <p>Os pedidos oficiais de teste percorrem as mesmas etapas das entregas normais, mas não geram cobranças, repasses ou notificações reais. Só selecione produção depois de homologar e autorizar o aplicativo de produção.</p>
        {legacy&&<p className="text-danger">Há uma sessão anterior ativa. Encerre-a abaixo antes de ativar o novo fluxo.</p>}
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save();}}>
          <label className="block font-semibold">Estabelecimento do Menu Flow
            <select className="field font-normal" required value={selected} disabled={busy} onChange={e=>{
              select(e.target.value);const row=config?.stores.find(s=>s.id===e.target.value);setMode(row?.mode==='LIVE'?'LIVE':'TEST');setMerchant(row?.merchantId||'');setStoreName(row?.storeName||'');approve(false);diagnose(undefined);ok('');
            }}>
              <option value="">Selecione a loja</option>
              {config?.stores.map(s=><option key={s.id} value={s.id}>{s.name} · {labels[s.mode]}</option>)}
            </select>
          </label>
          {store&&<>
            <label className="block font-semibold">Merchant ID do iFood
              <input className="field font-normal" value={merchant} onChange={e=>setMerchant(e.target.value)} required={mode!=='OFF'} disabled={busy||!!store.merchantId} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/>
            </label>
            <label className="block font-semibold">Nome da loja no iFood
              <input className="field font-normal" maxLength={120} value={storeName} onChange={e=>setStoreName(e.target.value)} disabled={busy}/>
            </label>
            <p className="break-all text-xs">{labels[store.mode]} · {store.pdvEnabled?'PDV vinculado':'Sem vínculo PDV ativo'}</p>
            <p className="text-xs text-text-secondary">Webhook: configure /integrations/ifood/logistics/webhook no aplicativo Logistics. A autorização do Merchant ID deve ser feita no portal iFood. Se já houver um Merchant vinculado, desative e desvincule as integrações antes de substituí-lo.</p>
            <label className="block font-semibold">Aplicativo Logistics
              <select className="field font-normal" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as Mode);approve(false);}}>
                <option value="TEST">Ativar · Aplicativo de teste</option>
                <option value="LIVE">Ativar · Aplicativo de produção</option>
                <option value="OFF">Desativar integração</option>
              </select>
            </label>
            {mode==='LIVE'&&<label className="flex items-start gap-2"><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>Confirmo que as credenciais cadastradas pertencem ao aplicativo de produção homologado e autorizado para esta loja.</label>}
            <div className="flex flex-wrap gap-2">
              <button className="mf-button mf-button--primary" disabled={busy||legacy||mode==='LIVE'&&!approved||mode!=='OFF'&&(!config?.configured||!merchant.trim())}>Salvar integração Logistics</button>
              <button type="button" className="mf-button" disabled={busy||store.mode==='OFF'} onClick={async()=>{
                wait(true);fail('');diagnose(undefined);
                try{diagnose(await request<Diagnostic>(base+'/operational/'+store.id+'/diagnostic'));}catch(e){fail(message(e));}finally{wait(false);}
              }}>Testar conexão Logistics</button>
            </div>
          </>}
        </form>
        {diagnostic&&<div className="rounded-xl bg-background p-3 space-y-1">
          <p>OAuth: {diagnostic.oauth?'Token obtido':'Falha'}</p>
          <p>Detalhes do pedido Logistics: {diagnostic.details==='VERIFIED'?'Acesso confirmado':diagnostic.details==='NOT_CHECKED'?'Aguardando primeiro pedido':diagnostic.details==='DENIED'?'Acesso negado':'Falha na consulta'}{diagnostic.httpStatus?' · HTTP '+diagnostic.httpStatus:''}</p>
          <p>Último evento: {diagnostic.lastEvent||'Nenhum evento registrado'} {diagnostic.lastEventAt&&' · '+new Date(diagnostic.lastEventAt).toLocaleString('pt-BR')}</p>
          <p>Eventos aguardando importação: {diagnostic.pendingIntake??0}</p>
          {diagnostic.lastIntakeAt&&<p>Último processamento: {new Date(diagnostic.lastIntakeAt).toLocaleString('pt-BR')}</p>}
          {diagnostic.lastIntakeError&&<p role="status" className="text-warning">{diagnostic.lastIntakeError}</p>}
          <p className="text-xs text-text-secondary">O módulo Merchant não é exigido para este diagnóstico. A autorização real de cada operação é validada pelo iFood.</p>
        </div>}
        {notice&&<p role="status" className="text-success">{notice}</p>}
        {error&&<p role="alert" className="text-danger">{error}</p>}
      </div>}
    </Panel>
    <Panel title="Estabelecimentos com Logistics">
      <div className="divide-y divide-border">{config?.stores.filter(s=>s.merchantId||s.mode!=='OFF').map(s=><div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm" key={s.id}><div><strong>{s.name}</strong><p className="break-all text-xs text-text-secondary">{s.merchantId}</p></div><StatusBadge tone={s.mode==='OFF'?'neutral':'success'}>{labels[s.mode]}</StatusBadge></div>)}</div>
      {!config?.stores.some(s=>s.merchantId)&&<p className="text-sm">Cadastre o primeiro Merchant ID no formulário acima.</p>}
    </Panel>
    {legacy&&<IfoodLogisticsSessionPanel/>}
  </div>;
}
