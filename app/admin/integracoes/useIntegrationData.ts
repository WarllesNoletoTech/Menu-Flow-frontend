import { useCallback, useEffect, useRef, useState } from 'react';
import { useOrderSocket } from '../../../lib/order-socket';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { useLiveResource } from '../../../components/dashboard/useLiveResource';
import { resolveWidget, type WidgetConfig } from '../../../lib/ifood-widget';
import type { RappidexStore } from './RappidexPanel';

export type IntegrationStore = {id:string;name:string;merchantId:string;storeName:string;pdvEnabled:boolean;mode:'OFF'|'TEST'|'LIVE';
  logisticsMode?:string;autoRelease:boolean;drivers:number;received:number;pending:number;errors:number;unresolved:number;
  lastImport?:string;lastPdv?:string;lastLogistics?:string;lastRemote?:string;lastEvent?:string;lastWebhook?:string;exclusiveUntil?:string};
export type OperationalConfig={configured:boolean;pdvConfigured:boolean;rappidexAvailable:boolean;stores:IntegrationStore[];eventMode:string;polling:boolean;applicationMode?:'shared'|'independent'|'conflict';sharedApplication?:boolean};
export const timeLabel=(value?:string)=>value?new Date(value).toLocaleString('pt-BR'):'Sem registro';
export type Binding = {
  pdvEnabled: boolean; pdvConfigured: boolean; pdvManageAll: boolean;
  restaurantId: string; merchantId: string; storeName: string; enabled: boolean; revision: number; updatedAt: string | null;
};
export type Store = Binding & { name: string; city: string; state: string };
type Whatsapp = { ready: boolean; stores: Array<{ connected: boolean; enabled: boolean }> };

export const ifoodPath = '/restaurants/integrations/ifood-widget';
export const configPath = ifoodPath + '/config';

function useResource<T>(path: string, parse?: (response: T) => T) {
  const { request } = useDashboard();
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError('');
    setData(undefined);
    request<T>(path, { signal, cache: 'no-store' }).then(result => {
      if (!signal.aborted) setData(parse ? parse(result) : result);
    }).catch(cause => { if (!signal.aborted) setError(cause.message || 'Erro ao consultar a integração.'); });
    return () => controller.abort();
  }, [path, parse, version, request]);
  return { data, setData, error, retry: () => setVersion(v => v + 1) };
}

function readConfig(result: { config: WidgetConfig | null }) {
  return { config: resolveWidget(result.config) };
}

export function useIntegrationData() {
  const global = useResource(configPath, readConfig);
  const stores = useResource<Store[]>(ifoodPath);
  const rappidex = useLiveResource<RappidexStore[]>('/restaurants/integrations/rappidex');
  const whatsapp = useResource<Whatsapp>('/whatsapp/admin/stores');
  const activity=useLiveResource<OperationalConfig>('/admin/ifood-logistics/operational',30000);
  const scheduled=useRef<number|undefined>(undefined);
  const reload=activity.retry;
  const onChange=useCallback(()=>{
    if(document.hidden||scheduled.current!==undefined)return;
    scheduled.current=window.setTimeout(()=>{
      scheduled.current=undefined;
      if(!document.hidden)reload();
    },3000);
  },[reload]);
  useEffect(()=>()=>window.clearTimeout(scheduled.current),[]);
  useOrderSocket(onChange,'STAFF',onChange);
  return { global, stores, rappidex, whatsapp,activity };
}

export type Integrations = ReturnType<typeof useIntegrationData>;
