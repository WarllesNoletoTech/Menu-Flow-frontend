'use client';
import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { ErrorState, LoadingState, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { errorText, modes } from '../../../components/couriers/model';
type Admin = {
  shops: {
    id: string;
    name: string;
    plan: string;
    enabled: boolean;
    override?: boolean;
    mode: string;
    drivers: number;
    stats?: { active: number; done: number; errors: number };
    failures: string[];
  }[];
  plans: { id: string; name: string; enabled: boolean }[];
};
export default function Page() {
  const { request } = useDashboard();
  const [data, set] = useState<Admin>(),
    [error, fail] = useState(''),
    [mode, filter] = useState(''),
    [busy, wait] = useState(false);
  const load = useCallback(
    () =>
      request<Admin>('/couriers/admin')
        .then(set)
        .catch((e) => fail(errorText(e))),
    [request],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function change(id: string, kind: string, enabled: boolean | null) {
    wait(true);
    fail('');
    try {
      await request('/couriers/admin/' + id, { method: 'PATCH', body: JSON.stringify({ kind, enabled }) });
      await load();
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="space-y-5">
      <PageHeader
        title="Entregadores"
        description="Disponibilidade por plano e estabelecimento. Os preços e as corridas atribuídas são preservados."
      />
      {error && <ErrorState description={error} retry={load} />}
      {!data ? (
        <LoadingState />
      ) : (
        <>
          <Panel title="Acesso por plano">
            <div className="flex flex-wrap gap-4">
              {data.plans.map((p) => (
                <label key={p.id}>
                  <input
                    disabled={busy}
                    type="checkbox"
                    checked={p.enabled}
                    onChange={(e) => void change(p.id, 'plan', e.target.checked)}
                  />{' '}
                  {p.name}
                </label>
              ))}
            </div>
          </Panel>
          <Panel
            title="Estabelecimentos"
            actions={
              <select
                aria-label="Modalidade"
                className="field"
                value={mode}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">Todas as modalidades</option>
                {Object.entries(modes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            }
          >
            {data.shops
              .filter((s) => !mode || s.mode === mode)
              .map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-4 text-sm"
                >
                  <div>
                    <strong>
                      {s.name} · {s.plan}
                    </strong>{' '}
                    <StatusBadge tone={s.enabled ? 'success' : 'neutral'}>
                      {s.enabled ? 'Habilitado' : 'Desabilitado'}
                    </StatusBadge>
                    <p>
                      {modes[s.mode]} · {s.drivers} entregadores · {s.stats?.active || 0} em andamento ·{' '}
                      {s.stats?.done || 0} concluídas
                    </p>
                    {!!s.stats?.errors && <p className="text-danger">{s.stats.errors} despachos pendentes</p>}
                    {s.failures.map((m, i) => (
                      <p key={i} className="text-danger">
                        {m}
                      </p>
                    ))}
                  </div>
                  <label>
                    Acesso da loja
                    <select
                      disabled={busy}
                      className="field"
                      value={s.override == null ? 'plan' : String(s.override)}
                      onChange={(e) =>
                        void change(s.id, 'store', e.target.value === 'plan' ? null : e.target.value === 'true')
                      }
                    >
                      <option value="plan">Seguir plano</option>
                      <option value="true">Habilitar</option>
                      <option value="false">Desabilitar</option>
                    </select>
                  </label>
                </div>
              ))}
          </Panel>
        </>
      )}
    </section>
  );
}
