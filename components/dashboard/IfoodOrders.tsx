'use client';

import { useEffect, useState } from 'react';
import { useEmpresa } from '../empresa/EmpresaContext';
import { Dialog, StatusBadge } from '../ui/dashboard';
import { BackgroundRefresh } from '../../lib/background-refresh';
import type { IfoodAction, IfoodSummary, OrderCounts } from '../../lib/order-channels';
import type { DateRange } from '../../lib/date-range';

type Inbox = { enabled: boolean; items: IfoodSummary[]; counts?: OrderCounts; hasMore?: boolean };
const price = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// Load independently so a failure in this channel never blocks local orders.
export function useIfoodOrders(merchant: string | undefined, group: string, range: DateRange, limit: number) {
  const { request } = useEmpresa();
  const [data, setData] = useState<{ scope: string; inbox?: Inbox; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const scope = [merchant, group, range.start, range.end].join('/');
  useEffect(() => {
    if (!merchant) return;
    const refresh = new BackgroundRefresh();
    const load = (afterCurrent = false) => {
      if (document.hidden) return;
      void refresh.run(scope, async ({ signal, isCurrent }) => {
        try {
          const items: IfoodSummary[] = [];
          const size = Math.min(limit, 50);
          for (let page = 1; ; page++) {
            const params = new URLSearchParams({ group, page: String(page), limit: String(size), ...range });
            const result = await request<Inbox>(`/restaurants/me/ifood-orders?${params}`, {
              signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]), cache: 'no-store',
            });
            if (!isCurrent()) return;
            if (!result.enabled) { setData({ scope }); return; }
            if (!result.counts) throw new Error('Atualize a API do PDV.');
            items.push(...result.items);
            if (page * size < limit && result.hasMore) continue;
            setData({ scope, inbox: { ...result, items } });
            break;
          }
        } catch {
          if (isCurrent()) setData({ scope, error: 'Falha ao consultar o iFood. Confira os pedidos no Gestor do iFood.' });
        }
      }, afterCurrent);
    };
    const changed = () => load(true);
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener('menu-flow:orders-updated', changed);
    window.addEventListener('online', changed);
    window.addEventListener('focus', changed);
    document.addEventListener('visibilitychange', changed);
    return () => {
      refresh.cancel();
      window.clearInterval(timer);
      window.removeEventListener('menu-flow:orders-updated', changed);
      window.removeEventListener('online', changed);
      window.removeEventListener('focus', changed);
      document.removeEventListener('visibilitychange', changed);
    };
  }, [request, merchant, scope, group, range, limit, attempt]);
  const current = merchant && data?.scope === scope ? data : undefined;
  return { ...current, loading: !!merchant && !current, retry: () => setAttempt(n => n + 1) };
}

export function IfoodOrderCard({ order }: { order: IfoodSummary }) {
  const pending = order.status === 'Recebido';
  const manageable = order.manageable ?? order.test === true;
  const tone = pending ? 'warning' : order.status === 'Cancelado' ? 'danger' : order.status === 'Concluído' ? 'success' : 'info';
  return <article className="mf-card min-w-0 space-y-4 border-l-4 border-l-[#ea1d2c] p-4 sm:p-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 className="break-all font-heading text-lg font-extrabold">#{order.displayId}</h3>
        <span className="rounded-full bg-[#c81026] px-3 py-1 text-xs font-bold text-white">iFood</span>
      </div>
      <StatusBadge tone={tone}>{pending ? 'Aguardando aceitação' : order.status}</StatusBadge>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background p-3 text-sm">
      <time dateTime={order.placedAt}>{new Date(order.placedAt).toLocaleString('pt-BR')}</time>
      <strong>{price.format(order.totalCents / 100)}</strong>
    </div>
    <ul className="space-y-2 break-words text-sm font-semibold">
      {order.items.map((item, i) => <li key={i}>{item.quantity} × {item.name}</li>)}
    </ul>
    <footer className="space-y-2 border-t border-border pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {order.test && <StatusBadge tone="warning">Pedido de teste</StatusBadge>}
        {manageable ? <StatusBadge tone="info">Gestão pelo PDV</StatusBadge> :
          <StatusBadge tone="warning">Somente leitura</StatusBadge>}
        {order.orderType === 'TAKEOUT' && <span>Retirada</span>}
        {order.orderType === 'DELIVERY' && <span>{order.deliveredBy === 'IFOOD' ? 'Entrega iFood' :
          order.deliveredBy === 'MERCHANT' ? 'Entrega própria' : 'Entrega'}</span>}
      </div>
      {manageable ? <IfoodControls key={order.eventId} order={order} /> :
        pending && <p>Use o Gestor do iFood para este pedido. Para liberar ações pelo PDV, peça à administração que confira a permissão em Integrações → iFood → Editar vínculo.</p>}
    </footer>
  </article>;
}

const actionLabels: Record<IfoodAction, string> = {
  confirm: 'Aceitar pedido', startPreparation: 'Iniciar preparo', readyToPickup: 'Pronto para retirada',
  dispatch: 'Informar saída para entrega', requestCancellation: 'Solicitar cancelamento',
};
type Reason = { code: string; description: string };

function IfoodControls({ order }: { order: IfoodSummary }) {
  const { request } = useEmpresa();
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [reasons, setReasons] = useState<Reason[]>();
  const [code, setCode] = useState('');
  const path = '/restaurants/me/ifood-orders/' + order.orderId;
  useEffect(() => {
    if (!submitted) return;
    const timer = window.setTimeout(() => setSubmitted(false), 90000);
    return () => window.clearTimeout(timer);
  }, [submitted]);

  async function run(action: IfoodAction, cancellationCode?: string) {
    if (busy || submitted || order.waiting) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'requestCancellation' && !cancellationCode) {
        const options = await request<Reason[]>(path + '/cancellation-reasons');
        if (!options.length) throw new Error('O iFood não disponibilizou motivos de cancelamento.');
        setCode('');
        setReasons(options);
        return;
      }
      await request(path + '/actions', { method: 'POST',
        body: JSON.stringify({ eventId: order.eventId, action, cancellationCode }) });
      setSubmitted(true);
      setReasons(undefined);
      window.dispatchEvent(new Event('menu-flow:orders-updated'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confira o pedido no Gestor do iFood.');
    } finally { setBusy(false); }
  }

  return <>
    {error && !reasons && <p role="alert" className="text-danger">{error}</p>}
    {order.waiting || submitted ? <p role="status">Aguardando confirmação do iFood. Confira o Gestor se demorar.</p> :
      <div className="flex flex-wrap gap-2">
        {order.actions.map(action => <button key={action} type="button" disabled={busy}
          className={`mf-button ${action === 'requestCancellation' ? 'mf-button--danger' : 'mf-button--primary'}`}
          onClick={() => void run(action)}>
          {action === 'requestCancellation' && order.status === 'Recebido' ? 'Recusar pedido' : actionLabels[action]}
        </button>)}
      </div>}
    {reasons && <Dialog title={'Cancelar pedido iFood #' + order.displayId + '?'}
      description="Escolha o motivo que será enviado ao iFood." onClose={() => { if (!busy) setReasons(undefined); }}>
      <label className="block text-sm font-semibold">Motivo do cancelamento
        <select className="field" value={code} onChange={event => setCode(event.target.value)} disabled={busy}>
          <option value="">Selecione um motivo</option>
          {reasons.map(reason => <option value={reason.code} key={reason.code}>{reason.description}</option>)}
        </select>
      </label>
      {error && <p className="mt-2 text-danger" role="alert">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="mf-button" disabled={busy} onClick={() => setReasons(undefined)}>Voltar</button>
        <button type="button" className="mf-button mf-button--danger" disabled={busy || !code}
          onClick={() => void run('requestCancellation', code)}>Solicitar cancelamento</button>
      </div>
    </Dialog>}
  </>;
}
