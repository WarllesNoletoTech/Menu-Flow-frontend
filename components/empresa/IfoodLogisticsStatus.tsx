'use client';
import Link from 'next/link';
import {useLiveResource} from '../dashboard/useLiveResource';
import {Panel,StatusBadge} from '../ui/dashboard';
export function IfoodLogisticsStatus(){
  const {data,error,retry}=useLiveResource<{configured:boolean;mode:'OFF'|'TEST'|'LIVE';lastEvent?:string;lastEventAt?:string}>('/couriers/ifood-logistics/operational');
  const active=!!data?.configured&&data.mode!=='OFF';
  return <Panel title="iFood Logistics" actions={<StatusBadge tone={active?'success':'neutral'}>{active?(data?.mode==='TEST'?'Ativo · Aplicativo de teste':'Ativo · Produção'):'Desativado ou indisponível'}</StatusBadge>}>
    <div className="space-y-3 text-sm">
      <p>As configurações são administradas pelo Menu Flow. Os pedidos de entrega própria elegíveis aparecem em Entregadores e seguem as etapas oficiais do iFood. Se o responsável for a Rappidex ou o próprio iFood, não haverá uma segunda corrida.</p>
      {data?.lastEventAt&&<p>Último evento: {data.lastEvent} · {new Date(data.lastEventAt).toLocaleString('pt-BR')}</p>}
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <div className="flex gap-2"><Link href="/empresa/entregadores" className="mf-button mf-button--primary">Abrir Entregadores</Link><button type="button" className="mf-button" onClick={retry}>Atualizar</button></div>
    </div>
  </Panel>;
}
