'use client';
import {useEffect,useState} from 'react';
import {useDashboard} from '../../../components/dashboard/DashboardContext';
import {Panel,StatusBadge,LoadingState} from '../../../components/ui/dashboard';
import {IfoodLogisticsSessionPanel} from './IfoodLogisticsSessionPanel';
type Mode='OFF'|'TEST'|'LIVE';
type Store={id:string;name:string;merchantId:string;mode:Mode};
type Config={configured:boolean;pdvConfigured:boolean;rappidexAvailable:boolean;stores:Store[]};
type Diagnostic={oauth:boolean;details:string;httpStatus?:number;lastEvent?:string;lastEventAt?:string;mode:Mode};
const base='/admin/ifood-logistics';
const labels={OFF:'Desativado',TEST:'Ativo · Aplicativo de teste',LIVE:'Ativo · Produção'};
const message=(e:unknown)=>e instanceof Error?e.message:'Não foi possível consultar Logistics.';
export function IfoodLogisticsPanel(){
  const {request}=useDashboard();
  const [config,setConfig]=useState<Config>(),[legacy,setLegacy]=useState(false);
  const [selected,select]=useState(''),[mode,setMode]=useState<Mode>('TEST'),[approved,approve]=useState(false);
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
    if(!store||busy||mode==='LIVE'&&!approved)return;
    wait(true);ok('');fail('');diagnose(undefined);
    try{
      await request(base+'/operational/'+store.id,{method:'PATCH',body:JSON.stringify({mode,productionApproved:approved})});
      ok('Integração Logistics atualizada. Os novos pedidos elegíveis seguem o fluxo normal de entregas.');
      await load();
    }catch(e){fail(message(e));}finally{wait(false);}
  }
  return <div className="space-y-4">
    <Panel title="iFood Logistics" description="Configuração permanente por estabelecimento. Atribua e acompanhe os motoboys diretamente em Entregadores, sem iniciar sessões de homologação.">
      {!config&&!error?<LoadingState/>:<div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={config?.configured?'success':'warning'}>{config?.configured?'Credenciais Logistics configuradas':'Credenciais Logistics pendentes'}</StatusBadge>
          <StatusBadge tone={config?.pdvConfigured?'success':'warning'}>{config?.pdvConfigured?'PDV configurado':'PDV pendente'}</StatusBadge>
          <StatusBadge tone={config?.rappidexAvailable?'success':'warning'}>{config?.rappidexAvailable?'Conexão Rappidex configurada':'Conexão Rappidex pendente'}</StatusBadge>
          <button type="button" className="mf-button" onClick={()=>void load()} disabled={busy}>Atualizar</button>
        </div>
        <p>Os pedidos oficiais de teste percorrem as mesmas etapas das entregas normais, mas não geram cobranças, repasses ou notificações reais. Só selecione produção depois de homologar e autorizar o aplicativo de produção.</p>
        {legacy&&<p className="text-danger">Há uma sessão anterior ativa. Encerre-a abaixo antes de ativar o novo fluxo.</p>}
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save();}}>
          <label className="block font-semibold">Estabelecimento vinculado ao PDV
            <select className="field font-normal" required value={selected} disabled={busy} onChange={e=>{
              select(e.target.value);const row=config?.stores.find(s=>s.id===e.target.value);setMode(row?.mode==='LIVE'?'LIVE':'TEST');approve(false);diagnose(undefined);ok('');
            }}>
              <option value="">Selecione a loja</option>
              {config?.stores.map(s=><option key={s.id} value={s.id}>{s.name} · {labels[s.mode]}</option>)}
            </select>
          </label>
          {store&&<>
            <p className="break-all text-xs">Merchant ID: {store.merchantId} · {labels[store.mode]}</p>
            <label className="block font-semibold">Aplicativo Logistics
              <select className="field font-normal" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as Mode);approve(false);}}>
                <option value="TEST">Ativar · Aplicativo de teste</option>
                <option value="LIVE">Ativar · Aplicativo de produção</option>
                <option value="OFF">Desativar integração</option>
              </select>
            </label>
            {mode==='LIVE'&&<label className="flex items-start gap-2"><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>Confirmo que as credenciais cadastradas pertencem ao aplicativo de produção homologado e autorizado para esta loja.</label>}
            <div className="flex flex-wrap gap-2">
              <button className="mf-button mf-button--primary" disabled={busy||legacy||mode==='LIVE'&&!approved||mode!=='OFF'&&(!config?.configured||!config.pdvConfigured||!config.rappidexAvailable)}>Salvar integração Logistics</button>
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
          <p className="text-xs text-text-secondary">O módulo Merchant não é exigido para este diagnóstico. A autorização real de cada operação é validada pelo iFood.</p>
        </div>}
        {notice&&<p role="status" className="text-success">{notice}</p>}
        {error&&<p role="alert" className="text-danger">{error}</p>}
      </div>}
    </Panel>
    <Panel title="Estabelecimentos com Logistics">
      <div className="divide-y divide-border">{config?.stores.map(s=><div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm" key={s.id}><div><strong>{s.name}</strong><p className="break-all text-xs text-text-secondary">{s.merchantId}</p></div><StatusBadge tone={s.mode==='OFF'?'neutral':'success'}>{labels[s.mode]}</StatusBadge></div>)}</div>
      {!config?.stores.length&&<p className="text-sm">Vincule uma loja e habilite o PDV na aba iFood PDV.</p>}
    </Panel>
    {legacy&&<IfoodLogisticsSessionPanel/>}
  </div>;
}
