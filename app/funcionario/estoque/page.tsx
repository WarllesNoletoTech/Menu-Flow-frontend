'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../../components/AuthProvider';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import {
  PageHeader,
  EmptyState,
  LoadingState,
  ErrorState,
  StatusBadge,
} from '../../../components/ui/dashboard';
type Item = { _id: string; name: string; quantity: number; minimum: number; unit: string };
export default function Stock() {
  const { user } = useAuth(),
    { request } = useDashboard();
  const [items, set] = useState<Item[]>(),
    [q, search] = useState(''),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const [item, select] = useState<Item>(),
    [direction, change] = useState(1),
    [notice, notify] = useState('');
  const attempt = useRef<{ body: string; id: string } | null>(null);
  const load = useCallback(
    () =>
      request<Item[]>('/merchant/tools/stock')
        .then((rows) => {
          set(rows);
          fail('');
        })
        .catch((e) => fail(e.message)),
    [request],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const rows = items?.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Estoque"
        description="Confira os saldos e os itens que precisam de reposição."
        actions={
          <button className="mf-button" onClick={load}>
            Atualizar
          </button>
        }
      />
      {error && <ErrorState description={error} retry={load} />}
      {notice && <p role="status">{notice}</p>}
      <input
        className="field"
        type="search"
        aria-label="Buscar insumo"
        placeholder="Buscar insumo"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {!items && !error && <LoadingState label="Consultando estoque" />}
      {rows?.length === 0 && <EmptyState title="Nenhum insumo encontrado" />}
      {rows?.map((i) => (
        <article key={i._id} className="mf-card space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="mr-auto">
              <h2 className="font-bold">{i.name}</h2>
              <p className="text-sm">
                {i.quantity} {i.unit} · Mínimo de {i.minimum} {i.unit}
              </p>
            </div>
            {i.quantity <= i.minimum && <StatusBadge tone="warning">Repor</StatusBadge>}
            {user?.permissions?.includes('STOCK_MOVE') && (
              <button
                disabled={busy}
                className="mf-button"
                onClick={() => {
                  select(i);
                  change(1);
                  notify('');
                }}
              >
                Movimentar
              </button>
            )}
          </div>
          {item?._id === i._id && (
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const form = new FormData(e.currentTarget),
                  delta = direction * Number(form.get('quantity')),
                  note = String(form.get('note')).trim();
                const body = JSON.stringify([i._id, delta, note]);
                if (attempt.current?.body !== body) attempt.current = { body, id: crypto.randomUUID() };
                lock(true);
                fail('');
                try {
                  await request('/merchant/tools/ingredients/' + i._id + '/movements', {
                    method: 'POST',
                    body: JSON.stringify({ delta, note, operationId: attempt.current.id }),
                  });
                  attempt.current = null;
                  select(undefined);
                  notify('Movimento registrado em ' + i.name + '.');
                  await load();
                } catch (e) {
                  fail(e instanceof Error ? e.message : 'Confira o saldo antes de repetir.');
                } finally {
                  lock(false);
                }
              }}
            >
              <label>
                Movimento
                <select className="field" value={direction} onChange={(e) => change(Number(e.target.value))}>
                  <option value={1}>Entrada</option>
                  <option value={-1}>Saída</option>
                </select>
              </label>
              <label>
                Quantidade ({i.unit})
                <input type="number" min="1" step="1" required className="field" name="quantity" />
              </label>
              <label className="sm:col-span-2">
                Motivo
                <input className="field" name="note" maxLength={200} required />
              </label>
              <button type="button" className="mf-button" disabled={busy} onClick={() => select(undefined)}>
                Cancelar
              </button>
              <button className="mf-button mf-button--primary" disabled={busy}>
                Confirmar movimento
              </button>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
