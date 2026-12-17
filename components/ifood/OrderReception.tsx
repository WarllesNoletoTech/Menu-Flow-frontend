'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Dialog } from '../ui/dashboard';
import type { Requester } from './common';
import { brasiliaDate, pauseInstant, type IfoodPause as Pause } from '../../lib/ifood-brasilia';
import { usePauses } from './usePauses';

export type Reception = {
  restaurantId: string;
  name: string;
  open: boolean;
  receiving: boolean;
  hours: 'UNCONFIGURED' | 'OPEN' | 'CLOSED';
  merchantId?: string;
  apps: string[];
};
type Props = {
  request: Requester;
  restaurantId: string;
  onLocal?: (id: string, open: boolean, receiving: boolean, hours: Reception['hours']) => void;
};
export function OrderReception({ request, restaurantId, onLocal }: Props) {
  const [store, show] = useState<Reception>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const [dialog, choose] = useState<'local' | 'remote'>();
  const path =
    store?.apps[0] && store.merchantId
      ? '/ifood-management/' +
        store.apps[0] +
        '/' +
        store.restaurantId +
        '/' +
        store.merchantId +
        '/merchant/interruptions'
      : '';
  const pauses = usePauses(request, path, dialog === 'remote');
  const lock = useRef(false);
  const update = useCallback(
    async (open?: boolean) => {
      if (lock.current) return;
      lock.current = true;
      wait(true);
      fail('');
      try {
        const data = await request<Reception>(
          '/order-reception',
          open === undefined ? undefined : { method: 'PATCH', body: JSON.stringify({ restaurantId, open }) },
        );
        if (data.restaurantId !== restaurantId) throw new Error('A loja mudou. Recarregue a página.');
        show(data);
        onLocal?.(restaurantId, data.open, data.receiving, data.hours);
      } catch (e) {
        show(undefined);
        fail(e instanceof Error ? e.message : 'Não foi possível conferir a situação da loja.');
      } finally {
        lock.current = false;
        wait(false);
        choose(undefined);
      }
    },
    [request, restaurantId, onLocal],
  );
  useEffect(() => {
    void update();
  }, [update]);
  // Recheck only the local schedule when the operator comes back to Orders.
  useEffect(() => {
    const refresh = () => {
      if (!dialog && !document.hidden && !lock.current) void update();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [update, dialog]);
  if (!store)
    return (
      <div className="mf-card p-4 text-sm" aria-live="polite">
        {busy || !error ? (
          'Conferindo a situação da loja…'
        ) : (
          <>
            <span role="alert">{error}</span>{' '}
            <button className="mf-button" onClick={() => void update()}>
              Conferir de novo
            </button>
          </>
        )}
      </div>
    );
  const action = store.open ? 'Pausar loja' : 'Reativar loja';
  return (
    <section aria-label="Recebimento de pedidos" className="mf-card flex flex-wrap items-center gap-3 p-4">
      <div className="grow" aria-live="polite">
        <p className="text-sm text-text-secondary">Menu Flow · {store.name}</p>
        <strong className={store.receiving ? 'text-success' : 'text-warning'}>
          {!store.open
            ? 'Loja pausada'
            : store.receiving
              ? 'Recebendo pedidos'
              : store.hours === 'UNCONFIGURED'
                ? 'Horários não definidos'
                : 'Fora do horário de funcionamento'}
        </strong>
        {store.hours === 'UNCONFIGURED' && (
          <p className="mt-1 text-sm text-text-secondary">
            {onLocal ? (
              <a className="font-semibold underline" href="/empresa/horarios">
                Definir horários do Menu Flow
              </a>
            ) : (
              'Peça ao lojista para definir os horários do Menu Flow.'
            )}{' '}
            O iFood tem horários próprios.
          </p>
        )}
      </div>
      <button className="mf-button" disabled={busy} onClick={() => void update()}>
        {busy ? 'Conferindo…' : 'Atualizar situação'}
      </button>
      <button
        className={'mf-button ' + (store.open ? '' : 'mf-button--primary')}
        disabled={busy}
        onClick={() => choose('local')}
      >
        {action}
      </button>
      {store.apps.length > 0 && (
        <button disabled={busy} className="mf-button" onClick={() => choose('remote')}>
          Pausas do iFood
        </button>
      )}
      {dialog === 'local' && (
        <Dialog
          title={action + ' no Menu Flow?'}
          onClose={() => {
            if (!busy) choose(undefined);
          }}
        >
          <div className="space-y-4">
            <p>
              {store.open
                ? 'A loja deixará de receber novos pedidos pelo Menu Flow até você reativá-la. Os pedidos em andamento continuam.'
                : store.hours === 'OPEN'
                  ? 'A loja voltará a receber pedidos pelo Menu Flow.'
                  : store.hours === 'CLOSED'
                    ? 'A loja voltará a receber pedidos no próximo horário de funcionamento.'
                    : 'Depois de reativar, configure os horários para receber pedidos.'}
            </p>
            <p className="text-sm text-text-secondary">Esta ação não altera o iFood.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button className="mf-button" disabled={busy} onClick={() => choose(undefined)}>
                Voltar
              </button>
              <button
                className={'mf-button ' + (store.open ? 'mf-button--danger' : 'mf-button--primary')}
                disabled={busy}
                onClick={() => void update(!store.open)}
              >
                {busy ? 'Salvando…' : action}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {dialog === 'remote' && <RemotePauses pauses={pauses} store={store} close={() => choose(undefined)} />}
    </section>
  );
}

function RemotePauses({
  pauses,
  store,
  close,
}: {
  pauses: ReturnType<typeof usePauses>;
  store: Reception;
  close: () => void;
}) {
  const [minutes, duration] = useState(30);
  const [reason, describe] = useState('Cozinha sobrecarregada');
  const [error, fail] = useState('');
  const { list, rows, now, feedback, pending, sending, reading, mismatch } = pauses;
  const active = rows?.filter((p) => pauseInstant(p.start) <= now);
  const future = rows?.filter((p) => pauseInstant(p.start) > now);
  function pause() {
    fail('');
    const start = Math.floor(Date.now() / 1000) * 1000,
      end = start + minutes * 60000;
    if (rows?.some((p) => pauseInstant(p.start) < end && pauseInstant(p.end) > start)) {
      fail('Já existe uma pausa nesse período. Confira a lista ou escolha uma duração menor.');
      return;
    }
    void list.change({
      kind: 'create',
      pause: {
        description: reason,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
      },
    });
  }
  function resume(p: Pause) {
    if (!confirm('Encerrar a pausa de ' + store.name + ' no iFood agora?')) return;
    fail('');
    if (pauseInstant(p.start) > Date.now() || pauseInstant(p.end) <= Date.now()) {
      void list.refresh();
      return;
    }
    void list.change({ kind: 'remove', pause: p });
  }
  return (
    <Dialog
      title="Pausas do iFood"
      onClose={() => {
        if (!sending) close();
      }}
    >
      <div className="space-y-4 text-sm">
        <p>{store.name} · Horário de Brasília. A pausa afeta apenas o iFood.</p>
        {feedback}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {mismatch && (
          <p>O lojista pode remover a pausa em Integrações → Loja, pausas e horários → Listar pausas.</p>
        )}
        {active?.map((p) => (
          <div key={p.id} className="space-y-2 rounded-xl border border-border p-3">
            <strong className="block">Pausa ativa até {brasiliaDate(p.end)}</strong>
            <p>{p.description}</p>
            <button
              className="mf-button mf-button--primary"
              disabled={!!pending || pauses.offline}
              onClick={() => resume(p)}
            >
              {active.length === 1 ? 'Reativar no iFood' : 'Encerrar esta pausa'}
            </button>
          </div>
        ))}
        {future?.map((p) => (
          <p key={p.id}>
            Programada de {brasiliaDate(p.start)} até {brasiliaDate(p.end)} · {p.description}
          </p>
        ))}
        {rows && rows.length > 0 && (
          <details className="break-words text-xs text-text-secondary">
            <summary className="cursor-pointer">Horários originais da resposta do iFood</summary>
            {rows.map((p) => (
              <p key={p.id}>
                {p.description} · {p.start} / {p.end}
              </p>
            ))}
          </details>
        )}
        {!mismatch && !pending && active?.length === 0 && (
          <fieldset className="min-w-0 space-y-3" disabled={pauses.offline}>
            <strong className="block">Nenhuma pausa ativa</strong>
            <label className="block">
              Motivo
              <select className="field" value={reason} onChange={(e) => describe(e.target.value)}>
                <option>Cozinha sobrecarregada</option>
                <option>Intervalo</option>
                <option>Imprevisto na loja</option>
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              {[15, 30, 60].map((m) => (
                <button
                  key={m}
                  aria-pressed={minutes === m}
                  className={'mf-button ' + (minutes === m ? 'mf-button--primary' : '')}
                  onClick={() => duration(m)}
                >
                  {m} min
                </button>
              ))}
            </div>
            <button className="mf-button mf-button--danger" onClick={pause}>
              Pausar iFood por {minutes} minutos
            </button>
          </fieldset>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            className="mf-button"
            disabled={reading || sending || pauses.offline}
            onClick={() => {
              fail('');
              void list.refresh();
            }}
          >
            Atualizar pausas
          </button>
          <button className="mf-button" disabled={sending} onClick={close}>
            Fechar
          </button>
        </div>
      </div>
    </Dialog>
  );
}
