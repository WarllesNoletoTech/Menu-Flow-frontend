'use client';

import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getSession } from '../../lib/auth';
import { mountIfoodWidget } from '../../lib/ifood-runtime';
import { type MerchantWidget, resolveWidget, validUuid, widgetParameters } from '../../lib/ifood-widget';
import { useAuth } from '../AuthProvider';
import { Panel, StatusBadge } from '../ui/dashboard';
import { IfoodLauncherMark } from './IfoodLauncherMark';
import { useEmpresa } from './EmpresaContext';

type State = { data?: MerchantWidget; error?: string; retry: () => void };
const Context = createContext<State | null>(null);

export function IfoodWidgetOverlay({ children }: { children: ReactNode }) {
  const { establishment, request } = useEmpresa();
  const { user, authError } = useAuth();
  const userId = user?.id;
  const restaurantId = user?.restaurantId === establishment?._id ? user?.restaurantId : undefined;
  const [data, setData] = useState<MerchantWidget>();
  const [error, setError] = useState('');
  const [runtimeError, setRuntimeError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pathname = usePathname();

  useEffect(() => {
    if (!restaurantId || !userId || authError) return;
    const token = getSession()?.accessToken;
    let pending: AbortController | undefined;
    const reset = () => {
      pending?.abort();
      pending = undefined;
      setData(undefined);
    };
    async function refresh() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const { signal } = controller;
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      try {
        const result = await request<MerchantWidget>('/restaurants/me/ifood-widget', { signal, cache: 'no-store' });
        if (signal.aborted) return;
        if (!token || getSession()?.accessToken !== token || result.restaurantId !== restaurantId) throw new Error();
        resolveWidget(result.config);
        setData(result);
        setError('');
      } catch {
        if (signal !== pending?.signal) return;
        setData(undefined);
        setError('Não foi possível verificar o vínculo com o iFood.');
      } finally {
        window.clearTimeout(timeout);
      }
    }
    const onFocus = () => { if (!document.hidden) void refresh(); };
    const offline = () => { reset(); setError('Sem conexão para consultar o iFood.'); };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) onFocus(); };
    void refresh();
    const interval = window.setInterval(onFocus, 60000);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    window.addEventListener('offline', offline);
    window.addEventListener('pagehide', reset);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      pending?.abort();
      pending = undefined;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      window.removeEventListener('offline', offline);
      window.removeEventListener('pagehide', reset);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [request, restaurantId, userId, authError, attempt]);

  const verified = restaurantId && data?.restaurantId === restaurantId && !authError ? data : undefined;
  const params = verified ? widgetParameters(verified, verified.restaurantId) : null;
  const widgetId = params?.widgetId;
  const merchantId = params?.merchantIds[0];

  useLayoutEffect(() => {
    setRuntimeError('');
    if (!userId || !restaurantId || !widgetId || !merchantId) return;
    return mountIfoodWidget(userId, restaurantId, widgetId, merchantId, setRuntimeError);
  }, [userId, restaurantId, widgetId, merchantId]);

  const retry = () => { setData(undefined); setAttempt(value => value + 1); };
  const state = { data: verified, error: authError || error || runtimeError, retry };
  return <Context.Provider value={state}>
    {runtimeError && pathname !== '/empresa/configuracoes' &&
      <p role="alert" className="mf-card mb-3 p-3 text-sm">{runtimeError} <a className="font-bold underline" href="/empresa/configuracoes">Ver configuração</a></p>}
    {params && !runtimeError && <IfoodLauncherMark />}
    {children}
  </Context.Provider>;
}

export function useIfoodOrdersMerchant() {
  const data = useContext(Context)?.data;
  return data?.pdvEnabled && validUuid(data.merchantId) ? data.merchantId : undefined;
}

export function IfoodSettings() {
  const state = useContext(Context);
  if (!state) return null;
  const { data, error, retry } = state;
  const enabled = data && widgetParameters(data, data.restaurantId);
  return <Panel title="Integração iFood" actions={data && (validUuid(data.merchantId)
    ? <StatusBadge tone="success">Loja vinculada</StatusBadge> : <StatusBadge tone="warning">Sem vínculo</StatusBadge>)}>
    <div className="space-y-2 text-sm leading-relaxed text-text-secondary">
      {!data && !error && <p role="status">Consultando vínculo…</p>}
      {data && <>
        <p className="font-semibold text-text-primary">Chat oficial {enabled ? 'habilitado' : 'desativado'}</p>
        {validUuid(data.merchantId) ? <p>Merchant ID · <code className="break-all">{data.merchantId}</code></p> : null}
        {!enabled && <p>Solicite à administração que confira o vínculo e a ativação do widget para sua loja.</p>}
      </>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      <p>Abra o widget oficial e autorize o acesso no Portal do Parceiro com a conta desta loja. Use uma aba por vez e um perfil de navegador separado para cada loja.</p>
      <p>{data?.pdvEnabled ? 'Em Pedidos, confira as ações disponíveis para sua loja. A gestão pelo PDV depende da permissão do vínculo e da autorização do iFood.' : 'Consulte os pedidos no iFood. O recebimento no Menu Flow depende da ativação e homologação do PDV.'}</p>
      <button type="button" className="mf-button" onClick={retry}>Atualizar situação</button>
      {error && <button type="button" className="mf-button ml-1" onClick={() => window.location.reload()}>Recarregar painel</button>}
    </div>
  </Panel>;
}
