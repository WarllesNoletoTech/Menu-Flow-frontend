import { useEffect, useState } from 'react';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { ErrorState, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { BackgroundRefresh } from '../../../lib/background-refresh';

type Order = {
  orderId: string; displayId: string; status: string; totalCents: number; placedAt: string;
  items: { name: string; quantity: number }[];
};
type Inbox = { enabled: boolean; items: Order[] };
const price = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function IfoodOrdersPanel() {
  const { request } = useEmpresa();
  const [data, setData] = useState<Inbox>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const refresh = new BackgroundRefresh();
    const load = () => {
      if (document.hidden) return;
      void refresh.run('ifood', async ({ signal, isCurrent }) => {
        try {
          const result = await request<Inbox>('/restaurants/me/ifood-orders', {
            signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]), cache: 'no-store',
          });
          if (isCurrent()) { setData(result); setError(''); }
        } catch {
          if (isCurrent()) { setData(undefined); setError('Falha ao consultar pedidos do iFood. Confira o Gestor de Pedidos.'); }
        }
      });
    };
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener('online', load);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      refresh.cancel();
      window.clearInterval(timer);
      window.removeEventListener('online', load);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [request, attempt]);
  if (data && !data.enabled) return null;
  return <Panel title="Pedidos do iFood" actions={<StatusBadge tone="warning">Homologação · Somente leitura</StatusBadge>}
    description="Até 30 pedidos recebidos. Confirme o status e gerencie os pedidos no Gestor do iFood.">
    {error ? <ErrorState description={error} retry={() => setAttempt(n => n + 1)} /> :
      !data ? <p role="status">Consultando pedidos…</p> :
      !data.items.length ? <p className="text-sm">Nenhum pedido recebido pelo PDV.</p> :
      <div className="max-h-80 divide-y divide-border overflow-y-auto">
        {data.items.map(order => <details key={order.orderId} className="py-2 text-sm">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2">
            <strong>#{order.displayId} · {order.status}</strong>
            <span>{new Date(order.placedAt).toLocaleString('pt-BR')} · {price.format(order.totalCents / 100)}</span>
            <span className="text-success">Ver itens</span>
          </summary>
          <ul>{order.items.map((item, i) => <li key={i}>{item.quantity} × {item.name}</li>)}</ul>
        </details>)}
      </div>}
  </Panel>;
}
