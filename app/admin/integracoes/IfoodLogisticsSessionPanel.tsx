'use client';

import { useCallback,useEffect,useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Panel } from '../../../components/ui/dashboard';

const path='/admin/ifood-logistics';
type Session={id:string;restaurantId:string;merchantId:string;driverId:string;since:string};
type Config={configured:boolean;rappidexAvailable:boolean;active:Session|null;stores:{id:string;name:string;merchantId:string}[]};
const message=(e:unknown)=>e instanceof Error?e.message:'Não foi possível consultar a sessão anterior.';
export function IfoodLogisticsSessionPanel(){
  const {request}=useDashboard();
  const [data,setData]=useState<Config>(),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const load=useCallback(async()=>{
    try{setData(await request<Config>(path,{cache:'no-store'}));setError('');}
    catch(e){setError(message(e));}
  },[request]);
  useEffect(()=>{void load();},[load]);
  const active=data?.active;
  const selectedStore=data?.stores.find(s=>s.id===active?.restaurantId);
  const end=async()=>{
    if(busy||!active||!window.confirm('Encerrar a sessão de teste? Os pedidos já reservados continuarão protegidos contra despacho pelo PDV.'))return;
    setBusy(true);setNotice('');setError('');
    try{
      await request(path+'/session/'+active.id+'/end',{method:'POST'});
      setNotice('Sessão encerrada. Nenhum pedido foi cancelado ou finalizado automaticamente.');
      await load();
    }catch(e){setError(message(e));}
    finally{setBusy(false);}
  };
  if(!active)return error?<p role="alert">{error} <button className="mf-button" onClick={()=>void load()}>Tentar novamente</button></p>:
    <p role="status" className="mt-2 text-sm">{notice||(data?'Nenhuma sessão anterior ativa.':'Consultando histórico…')}</p>;
  return <Panel title="Sessão anterior">
    <div className="space-y-3 rounded-xl bg-background p-4 text-sm">
      <p>{selectedStore?.name||active.restaurantId}</p>
      <p className="break-all">Merchant ID · {active.merchantId}</p>
      <p className="break-all">Entregador · {active.driverId}</p>
      <p>Início · {new Date(active.since).toLocaleString('pt-BR')}</p>
      <p>Conclua ou cancele oficialmente os pedidos iniciados antes de encerrar.</p>
      <button type="button" className="mf-button" disabled={busy} onClick={()=>void end()}>Encerrar sessão</button>
      {error&&<p role="alert">{error}</p>}
    </div>
  </Panel>;
}
