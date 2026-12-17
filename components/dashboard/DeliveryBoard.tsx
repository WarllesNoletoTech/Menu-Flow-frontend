'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { BackgroundRefresh } from '../../lib/background-refresh';
import { withRequestDeadline } from '../../lib/request-deadline';
import { DeliveryActions, type Delivery } from '../couriers/DeliveryActions';
import { origin, when } from '../couriers/model';
import { useDashboard } from './DashboardContext';
import { refreshOrders } from './useOrderFeed';

const Board = createContext(new Map<string, Delivery>());

export function DeliveryBoard({ children }: { children: ReactNode }) {
  const { request } = useDashboard();
  const [rows, setRows] = useState<Delivery[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const poll = new BackgroundRefresh();
    const load = (fresh = false) => {
      if (document.hidden) return;
      void poll.run(
        'delivery-board',
        async ({ signal, isCurrent }) => {
          try {
            const jobs = await withRequestDeadline(
              (s) => request<Delivery[]>('/couriers/order-board', { signal: s, cache: 'no-store' }),
              signal,
            );
            if (!Array.isArray(jobs)) throw new Error();
            if (isCurrent()) {
              setRows(jobs);
              setFailed(false);
            }
          } catch {
            if (isCurrent()) {
              setFailed(true);
              setRows([]);
            }
          }
        },
        fresh,
      );
    };
    const reload = () => load(true);
    const visibility = () => (document.hidden ? poll.cancel() : reload());
    const timer = window.setInterval(() => load(), 20000);
    window.addEventListener('menu-flow:orders-updated', reload);
    window.addEventListener('online', reload);
    document.addEventListener('visibilitychange', visibility);
    load();
    return () => {
      poll.cancel();
      clearInterval(timer);
      window.removeEventListener('menu-flow:orders-updated', reload);
      window.removeEventListener('online', reload);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [request]);
  const jobs = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const issues = rows.filter((row) => row.issue);
  return (
    <Board.Provider value={jobs}>
      {failed && (
        <p role="alert" className="text-sm text-danger">
          Não foi possível conferir os problemas de entrega.{' '}
          <button className="underline" onClick={refreshOrders}>
            Atualizar
          </button>
        </p>
      )}
      {!!issues.length && (
        <section
          aria-label="Problemas de entrega"
          className="mf-card min-w-0 space-y-3 border-l-4 border-l-warning p-4"
        >
          <h2 className="flex items-center gap-2 font-bold" role="status">
            <AlertTriangle size={19} aria-hidden className="shrink-0 text-warning" />
            {issues.length === 1
              ? '1 entrega precisa de atenção'
              : issues.length + ' entregas precisam de atenção'}
          </h2>
          <div className="grid max-h-[27rem] gap-3 overflow-y-auto sm:grid-cols-2">
            {issues.map((j) => (
              <div key={j.id} className="min-w-0 space-y-2 break-words text-sm">
                <p>
                  <strong>#{j.number}</strong> · {origin[j.source] || j.source} · {j.driverName}
                  {j.test && ' · Teste'}
                  {j.stage === 'DONE' && ' · Finalizada'}
                  {j.stage === 'CANCELLED' && ' · Cancelada'}
                </p>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{j.issue}</p>
                <p className="text-xs text-text-secondary">
                  {j.reportedBy && 'Relato de ' + j.reportedBy}
                  {j.issueAt && ' · ' + when(j.issueAt)}
                </p>
                {j.version !== undefined && (
                  <details>
                    <summary className="cursor-pointer py-1 font-bold text-primary">
                      Atender ocorrência
                    </summary>
                    <DeliveryActions job={j} refresh={refreshOrders} showReport={false} />
                  </details>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {children}
    </Board.Provider>
  );
}

export function DeliveryOnOrder({ id, ifood = false }: { id?: string; ifood?: boolean }) {
  const jobs = useContext(Board);
  const job = id ? jobs.get(id) : undefined;
  if (!job || (job.source === 'IFOOD') !== ifood) return null;
  return (
    <section className="min-w-0 space-y-2 break-words text-sm" aria-label="Entrega própria">
      <p>
        Motoboy · <strong>{job.driverName}</strong>
      </p>
      <DeliveryActions job={job} refresh={refreshOrders} />
    </section>
  );
}
