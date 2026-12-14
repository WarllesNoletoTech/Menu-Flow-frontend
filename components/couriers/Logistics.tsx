'use client';
import { useState, useEffect } from 'react';
import { Bike, ClipboardList, Truck } from 'lucide-react';
import { useDashboard } from '../dashboard/DashboardContext';
import { LoadingState, Panel } from '../ui/dashboard';
import { Config, errorText, modes } from './model';

export function Logistics() {
  const { request } = useDashboard();
  const [original, remember] = useState('');
  const [value, set] = useState<Config>(),
    [error, fail] = useState(''),
    [saved, ok] = useState(false),
    [busy, wait] = useState(false);
  useEffect(() => {
    void request<Config>('/couriers/config')
      .then((d) => {
        set(d);
        remember(d.mode);
      })
      .catch((e) => fail(errorText(e)));
  }, [request]);
  function update(next: Partial<Config>) {
    if (value) set({ ...value, ...next });
    ok(false);
  }
  async function save() {
    if (!value) return;
    const { mode, autoRelease, requireCode, delayMinutes } = value;
    if (
      original === 'RAPPIDEX' &&
      mode !== original &&
      !confirm(
        'As corridas locais sem motoboy serão retiradas da Rappidex após confirmação do parceiro. As já atribuídas permanecem com ele. Continuar?',
      )
    )
      return;
    fail('');
    wait(true);
    try {
      await request('/couriers/config', {
        method: 'PATCH',
        body: JSON.stringify({ mode, autoRelease, requireCode, delayMinutes }),
      });
      remember(mode);
      ok(true);
      set({ ...value, legacy: false });
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Panel
      title="Logística de entrega"
      description="Corridas atribuídas continuam com o responsável atual. Uma entrega vinculada à Rappidex aguarda a confirmação de desvinculação."
    >
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!value ? (
        !error && <LoadingState />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="space-y-4 text-sm"
        >
          <div className="grid gap-2 md:grid-cols-3">
            {Object.entries({ OWN: Bike, RAPPIDEX: Truck, MANUAL: ClipboardList }).map(([key, Icon]) => (
              <label
                key={key}
                className={
                  'flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border p-4 font-bold ' +
                  (value.mode === key ? 'border-primary bg-accent/10' : 'border-border')
                }
              >
                <input
                  type="radio"
                  name="mode"
                  checked={value.mode === key}
                  disabled={key === 'OWN' && !value.enabled}
                  onChange={() => update({ mode: key })}
                />
                <Icon className="shrink-0" size={20} />
                {modes[key]}
              </label>
            ))}
          </div>
          {!value.enabled && (
            <p>Para ativar entregadores próprios, solicite a habilitação à administração do Menu Flow.</p>
          )}
          {value.legacy && (
            <p>Configuração anterior mantida. A integração consulta o vínculo no aceite do pedido.</p>
          )}
          {value.mode === 'OWN' && (
            <div className="grid gap-4 md:grid-cols-2">
              <label>
                <input
                  type="checkbox"
                  checked={value.autoRelease}
                  onChange={(e) => update({ autoRelease: e.target.checked })}
                />{' '}
                Liberar automaticamente quando pronto
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={value.requireCode}
                  onChange={(e) => update({ requireCode: e.target.checked })}
                />{' '}
                Exigir código do cliente nos pedidos locais
              </label>
              <label>
                Avisar atraso após a atribuição (minutos)
                <input
                  className="field"
                  required
                  type="number"
                  min={1}
                  max={1440}
                  value={value.delayMinutes || ''}
                  onChange={(e) => update({ delayMinutes: Number(e.target.value) })}
                />
              </label>
            </div>
          )}
          <button className="mf-button mf-button--primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar modalidade'}
          </button>
          {saved && (
            <p role="status" className="text-success">
              Modalidade atualizada. A fila está sendo conciliada.
            </p>
          )}
        </form>
      )}
    </Panel>
  );
}
