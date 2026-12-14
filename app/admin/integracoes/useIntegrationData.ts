import { useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { useLiveResource } from '../../../components/dashboard/useLiveResource';
import { resolveWidget, type WidgetConfig } from '../../../lib/ifood-widget';
import type { RappidexStore } from './RappidexPanel';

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
  return { global, stores, rappidex, whatsapp };
}

export type Integrations = ReturnType<typeof useIntegrationData>;
