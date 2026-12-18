'use client';
import {useEffect,useRef,useState} from 'react';
import {useDashboard} from '../../../components/dashboard/DashboardContext';
import {Panel,StatusBadge,LoadingState} from '../../../components/ui/dashboard';
import {AdminLogistics} from '../../../components/couriers/Logistics';
import {IfoodLogisticsSessionPanel} from './IfoodLogisticsSessionPanel';
import {IfoodLogisticsEvidencePanel} from './IfoodLogisticsEvidencePanel';
type Mode='OFF'|'TEST'|'LIVE';
import {timeLabel,type Integrations} from './useIntegrationData';
type Diagnostic={oauth:boolean;details:string;httpStatus?:number;lastEvent?:string;lastEventAt?:string;mode:Mode;pendingIntake?:number;lastIntakeAt?:string;lastIntakeError?:string};
const base='/admin/ifood-logistics';
const labels={OFF:'Desativado',TEST:'Ativo · Ambiente isolado',LIVE:'Ativo · Produção'};
const message=(e:unknown)=>e instanceof Error?e.message:'Não foi possível consultar Logistics.';
export function IfoodLogisticsPanel({data,restaurantId}:{data:Integrations;restaurantId?:string}){
  const {request}=useDashboard();
  const config=data.activity.data;
  const initial=config?.stores.find(s=>s.id===restaurantId);
  const [selected,select]=useState(restaurantId??''),[mode,setMode]=useState<Mode>(initial?.mode??'TEST'),[approved,approve]=useState(false);
  const [merchant,setMerchant]=useState(initial?.merchantId??''),[storeName,setStoreName]=useState(initial?.storeName??'');
  const [busy,wait]=useState(false),[error,fail]=useState(''),[notice,ok]=useState(''),[diagnostic,diagnose]=useState<Diagnostic>();
  async function load(){await data.activity.refresh();data.stores.retry();}
  const store=config?.stores.find(s=>s.id===selected);
  const initialized=useRef(!restaurantId||!!initial);
  useEffect(()=>{
    if(initialized.current||!store)return;
    initialized.current=true;setMode(store.mode);setMerchant(store.merchantId||'');setStoreName(store.storeName||'');
  },[store]);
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
    <Panel title="iFood Logistics" description="Selecione a loja para revisar o vínculo e definir como a entrega será liberada pelo PDV.">
      {data.activity.error?<div role="alert">{data.activity.error} <button type="button" className="mf-button" onClick={()=>void load()}>Tentar novamente</button></div>:!config&&!error?<LoadingState/>:<div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={config?.configured?'success':'warning'}>{config?.configured?'Credenciais Logistics configuradas':'Credenciais Logistics pendentes'}</StatusBadge>
          <StatusBadge tone={config?.applicationMode==='conflict'?'warning':'neutral'}>{config?.applicationMode==='conflict'?'Credenciais incompatíveis':config?.sharedApplication?'Aplicativo compartilhado com PDV':config?.pdvConfigured&&config?.configured?'Aplicativos independentes':'Configuração de aplicativos pendente'}</StatusBadge>
          <StatusBadge tone={config?.rappidexAvailable?'success':'warning'}>{config?.rappidexAvailable?'Conexão Rappidex configurada':'Conexão Rappidex pendente'}</StatusBadge>
          <button type="button" className="mf-button" onClick={()=>void load()} disabled={busy}>Atualizar</button>
        </div>
        {config?.sharedApplication&&<p>PDV e Logistics compartilham uma única entrada de eventos. Para produção, configure os dois aplicativos homologados separadamente.</p>}
        {config?.applicationMode==='conflict'&&<p role="alert" className="text-danger">Confira os pares de Client ID e Client Secret no servidor. Eles devem ser integralmente iguais no ambiente compartilhado ou diferentes nos aplicativos independentes.</p>}
        {!config?.rappidexAvailable&&<p className="text-warning">Para entregas próprias sem Rappidex, confirme a exclusividade do Merchant ID.</p>}
        <p>Cadastre o Merchant ID autorizado no aplicativo Logistics. Após a confirmação, a entrega aguarda o pedido ficar pronto. O PDV libera a corrida conforme a modalidade da loja.</p>
        <p>O ambiente isolado não gera cobranças, repasses ou notificações reais. Só selecione produção depois de homologar e autorizar o aplicativo de produção.</p>

        <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save();}}>
          {!restaurantId&&<label className="block font-semibold">Estabelecimento do Menu Flow
            <select className="field font-normal" required value={selected} disabled={busy} onChange={e=>{
              select(e.target.value);const row=config?.stores.find(s=>s.id===e.target.value);setMode(row?.mode??'OFF');setMerchant(row?.merchantId||'');setStoreName(row?.storeName||'');approve(false);diagnose(undefined);ok('');
            }}>
              <option value="">Selecione a loja</option>
              {config?.stores.map(s=><option key={s.id} value={s.id}>{s.name} · {labels[s.mode]}</option>)}
            </select>
          </label>}
          {restaurantId&&!store&&<p role="status">A loja selecionada não está disponível para configuração de entregas.</p>}
          {store&&<>
            <div className="grid gap-2 rounded-xl bg-background p-3 sm:grid-cols-2">
              <p>Entregadores cadastrados · {store.drivers}</p>
              <p>Eventos pendentes · {store.pending} · Erros · {store.errors}</p>
              <p>Último evento · {timeLabel(store.lastEvent)}</p>
              <p>Última importação · {timeLabel(store.lastLogistics)}</p>
              <p>Última sincronização Rappidex · {timeLabel(store.lastRemote)}</p>
              <p>Exclusividade assinada · {timeLabel(store.exclusiveUntil)}</p>
            </div>
            {!!store.unresolved&&<p role="status" className="text-warning">{store.unresolved} pedido(s) sem responsável confirmado. A atribuição depende de exclusividade comprovada ou de reserva por pedido.</p>}
            <label className="block font-semibold">Merchant ID do iFood
              <input className="field font-normal" value={merchant} onChange={e=>setMerchant(e.target.value)} required={mode!=='OFF'} disabled={busy||!!store.merchantId} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/>
            </label>
            <label className="block font-semibold">Nome da loja no iFood
              <input className="field font-normal" maxLength={120} value={storeName} onChange={e=>setStoreName(e.target.value)} disabled={busy}/>
            </label>
            <p className="break-all text-xs">{labels[store.mode]} · {store.pdvEnabled?'PDV vinculado':'Sem vínculo PDV ativo'}</p>
            <p className="text-xs text-text-secondary">Webhook: configure {config?.sharedApplication?'/integrations/ifood/webhook':'/integrations/ifood/logistics/webhook'} no portal iFood. A autorização do Merchant ID deve ser feita no portal iFood. Se já houver um Merchant vinculado, desative e desvincule as integrações antes de substituí-lo.</p>
            <label className="block font-semibold">Aplicativo Logistics
              <select className="field font-normal" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as Mode);approve(false);}}>
                <option value="TEST">Ativar · Ambiente isolado</option>
                <option value="LIVE" disabled={config?.applicationMode==='shared'||config?.applicationMode==='conflict'}>Ativar · Aplicativo de produção</option>
                <option value="OFF">Desativar integração</option>
              </select>
            </label>
            {mode==='LIVE'&&<label className="flex items-start gap-2"><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>Confirmo que as credenciais cadastradas pertencem ao aplicativo de produção homologado e autorizado para esta loja.</label>}
            <div className="flex flex-wrap gap-2">
              <button className="mf-button mf-button--primary" disabled={busy||mode==='LIVE'&&(!approved||config?.applicationMode==='shared'||config?.applicationMode==='conflict')||mode!=='OFF'&&(!config?.configured||!merchant.trim())}>Salvar integração Logistics</button>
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
    {store&&<Panel title={'Entregas · '+store.name}><AdminLogistics key={store.id} restaurantId={store.id} onSaved={()=>void load()}/></Panel>}
    <Panel title="Estabelecimentos com Logistics">
      <div className="divide-y divide-border">{config?.stores.filter(s=>s.merchantId||s.mode!=='OFF').map(s=><div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm" key={s.id}><div><strong>{s.name}</strong><p className="break-all text-xs text-text-secondary">{s.merchantId}</p></div><StatusBadge tone={s.mode==='OFF'?'neutral':'success'}>{labels[s.mode]}</StatusBadge></div>)}</div>
      {!config?.stores.some(s=>s.merchantId)&&<p className="text-sm">Cadastre o primeiro Merchant ID no formulário acima.</p>}
    </Panel>
    <details className="mf-card space-y-3 p-4"><summary className="cursor-pointer font-semibold">Evidências e homologação (avançado)</summary><IfoodLogisticsEvidencePanel/></details>
    <details><summary className="cursor-pointer text-sm font-semibold">Histórico técnico de sessões</summary><IfoodLogisticsSessionPanel/></details>
  </div>;
}
