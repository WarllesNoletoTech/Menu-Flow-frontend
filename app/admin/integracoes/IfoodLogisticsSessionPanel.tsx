'use client';

import { useCallback,useEffect,useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Panel,StatusBadge } from '../../../components/ui/dashboard';

const path='/admin/ifood-logistics';
type Session={id:string;restaurantId:string;merchantId:string;driverId:string;since:string};
type Config={configured:boolean;rappidexAvailable:boolean;active:Session|null;stores:{id:string;name:string;merchantId:string}[]};
type Driver={id:string;name:string;available:boolean;reason?:string};
const message=(e:unknown)=>e instanceof Error?e.message:'Não foi possível atualizar a homologação.';
export function IfoodLogisticsSessionPanel(){
  const {request}=useDashboard();
  const [data,setData]=useState<Config>(),[store,setStore]=useState(''),[driver,setDriver]=useState(''),
    [drivers,setDrivers]=useState<Driver[]>([]),[exclusive,setExclusive]=useState(false),[busy,setBusy]=useState(false),
    [loadingDrivers,setLoadingDrivers]=useState(false),[driverError,setDriverError]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const load=useCallback(async()=>{
    try{setData(await request<Config>(path,{cache:'no-store'}));setError('');}
    catch(e){setError(message(e));}
  },[request]);
  useEffect(()=>{void load();},[load]);
  const active=data?.active, selected=active?.restaurantId||store;
  const selectedStore=data?.stores.find(s=>s.id===selected);
  useEffect(()=>{
    const ctrl=new AbortController();
    setDrivers([]);setLoadingDrivers(false);setDriverError('');
    if(!selected||!selectedStore)return;
    setLoadingDrivers(true);
    request<Driver[]>(path+'/drivers/'+selected,{signal:ctrl.signal,cache:'no-store'})
      .then(rows=>{if(!ctrl.signal.aborted)setDrivers(rows);})
      .catch(e=>{if(!ctrl.signal.aborted)setDriverError(message(e));})
      .finally(()=>{if(!ctrl.signal.aborted)setLoadingDrivers(false);});
    return()=>ctrl.abort();
  },[request,selected,selectedStore]);
  const start=async()=>{
    if(busy||active||!store||!driver||!exclusive||!drivers.some(d=>d.id===driver&&d.available))return;
    setBusy(true);setNotice('');setError('');
    try{
      await request(path+'/session',{method:'POST',body:JSON.stringify({restaurantId:store,driverId:driver,exclusiveTest:true})});
      setNotice('Sessão de homologação iniciada. A data foi registrada automaticamente.');
      setExclusive(false);await load();
    }catch(e){setError(message(e));}
    finally{setBusy(false);}
  };
  const end=async()=>{
    if(busy||!active||!window.confirm('Encerrar a sessão de teste? Os pedidos já reservados continuarão protegidos contra despacho pelo PDV.'))return;
    setBusy(true);setNotice('');setError('');
    try{
      await request(path+'/session/'+active.id+'/end',{method:'POST'});
      setNotice('Sessão encerrada. Nenhum pedido foi cancelado ou finalizado automaticamente.');
      setStore('');setDriver('');setExclusive(false);await load();
    }catch(e){setError(message(e));}
    finally{setBusy(false);}
  };
  return <Panel title="iFood Logistics · Configuração da homologação" actions={<StatusBadge tone={active?'success':'neutral'}>{active?'Sessão ativa':'Sem sessão ativa'}</StatusBadge>}>
    <div className="space-y-4 text-sm">
      <p>Selecione uma loja exclusivamente de teste com PDV vinculado e entregadores próprios, e um motoboy de teste. O início da sessão é salvo automaticamente, sem editar as variáveis do Heroku.</p>
      <div className="flex flex-wrap gap-2">
        <StatusBadge tone={data?.configured?'success':'warning'}>{data?.configured?'Aplicativo Logistics configurado':'Credenciais ou ativação pendentes'}</StatusBadge>
        <StatusBadge tone={data?.rappidexAvailable?'success':'warning'}>{data?.rappidexAvailable?'Conexão Rappidex configurada':'Conexão Rappidex pendente'}</StatusBadge>
        <button type="button" className="mf-button" disabled={busy} onClick={()=>void load()}>Atualizar</button>
      </div>
      {active?<div className="space-y-3 rounded-xl bg-background p-4">
        <p><strong>Loja:</strong> {selectedStore?.name||active.restaurantId}</p>
        <p className="break-all"><strong>Merchant ID:</strong> {active.merchantId}</p>
        <p><strong>Motoboy:</strong> {drivers.find(d=>d.id===active.driverId)?.name||active.driverId}</p>
        <p><strong>Início:</strong> {new Date(active.since).toLocaleString('pt-BR')}</p>
        <p>Abra Integrações → iFood Logistics no painel da loja e entre no painel do motoboy selecionado. Conclua ou cancele oficialmente os pedidos iniciados antes de encerrar.</p>
        <button type="button" className="mf-button" disabled={busy} onClick={()=>void end()}>Encerrar sessão</button>
      </div>:<form className="space-y-3" onSubmit={e=>{e.preventDefault();void start();}}>
        <label className="block font-semibold">Estabelecimento de teste
          <select className="field font-normal" required disabled={busy||!data} value={store} onChange={e=>{setStore(e.target.value);setDriver('');setExclusive(false);}}>
            <option value="">Selecione uma loja</option>
            {data?.stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {selectedStore&&<p className="break-all text-xs text-text-secondary">Merchant ID: {selectedStore.merchantId}</p>}
        <label className="block font-semibold">Motoboy de teste
          <select className="field font-normal" required disabled={busy||loadingDrivers||!selectedStore} value={driver} onChange={e=>{setDriver(e.target.value);setExclusive(false);}}>
            <option value="">{loadingDrivers?'Consultando…':'Selecione o motoboy'}</option>
            {drivers.map(d=><option key={d.id} value={d.id} disabled={!d.available}>{d.name}{d.available?'':' · '+(d.reason||'Indisponível')}</option>)}
          </select>
        </label>
        {driverError&&<p role="alert" className="text-danger">Não foi possível consultar motoboys: {driverError}. Clique em Atualizar.</p>}
        {selectedStore&&!loadingDrivers&&!driverError&&!drivers.length&&<p className="text-text-secondary">Nenhum funcionário com função Motoboy / Entregador foi encontrado nesta loja. Confira o cadastro em Funcionários e clique em Atualizar.</p>}
        {drivers.some(d=>!d.available)&&<div className="space-y-1 text-xs text-text-secondary">
          {drivers.filter(d=>!d.available).map(d=><p key={d.id}>{d.name}: {d.reason||'Indisponível'}</p>)}
        </div>}
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={exclusive} onChange={e=>setExclusive(e.target.checked)}/>
          Confirmo que a loja e o motoboy selecionados são exclusivos de teste e que nenhuma entrega física será realizada.
        </label>
        <button className="mf-button mf-button--primary" disabled={busy||!data?.configured||!data.rappidexAvailable||!store||!driver||!exclusive||!drivers.some(d=>d.id===driver&&d.available)}>
          {busy?'Salvando…':'Iniciar homologação Logistics'}
        </button>
      </form>}
      {notice&&<p role="status" className="text-success">{notice}</p>}
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <p className="text-xs text-text-secondary">A sessão é exclusiva do aplicativo de homologação. A API ainda deve identificar o pedido como teste oficial. O despacho pelo PDV fica reservado ao fluxo Logistics para pedidos de entrega própria criados na loja selecionada durante a sessão.</p>
    </div>
  </Panel>;
}
