'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Dialog } from '../ui/dashboard';
import { type Requester, useTask } from './common';
import {
  brasiliaDate,
  pauseInstant,
  pausePeriod,
  verifyPause,
  type IfoodPause as Pause,
  type PauseRequest,
} from '../../lib/ifood-brasilia';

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
  const lastPause = useRef<{ path: string; input: PauseRequest } | undefined>(undefined);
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
      {dialog === 'remote' && (
        <RemotePauses request={request} store={store} lastPause={lastPause} close={() => choose(undefined)} />
      )}
    </section>
  );
}

function RemotePauses({
  request,
  store,
  lastPause,
  close,
}: {
  request: Requester;
  store: Reception;
  lastPause: { current: { path: string; input: PauseRequest } | undefined };
  close: () => void;
}) {
  const [rows, setRows] = useState<Pause[]>(),
    [minutes, duration] = useState(30),
    [reason, describe] = useState('Cozinha sobrecarregada');
  const [now, tick] = useState(Date.now);
  const { busy, run, feedback } = useTask();
  const path =
    '/ifood-management/' +
    store.apps[0] +
    '/' +
    store.restaurantId +
    '/' +
    store.merchantId +
    '/merchant/interruptions';
  const [warning, setWarning] = useState('');
  async function read(afterPost = false) {
    setRows(undefined);
    const result = await request<Pause[]>(path);
    if (
      !Array.isArray(result) ||
      result.some(
        (p) => !p.id || !Number.isFinite(pauseInstant(p.start)) || !Number.isFinite(pauseInstant(p.end)),
      )
    )
      throw new Error('Não foi possível conferir as pausas. Confira no Portal do Parceiro.');
    tick(Date.now());
    const submitted = lastPause.current?.path === path ? lastPause.current.input : undefined;
    const check = submitted && verifyPause(submitted, result);
    if (afterPost && check?.state === 'pending') {
      throw new Error('O iFood ainda não confirmou esse horário. Atualize as pausas antes de repetir.');
    }
    if (submitted && check?.state === 'different') {
      setWarning(
        'O horário da pausa não confere. Você pediu de ' +
          pausePeriod(submitted) +
          '. O iFood listou de ' +
          pausePeriod(check.saved) +
          '. Confira no Portal do Parceiro antes de criar outra pausa.',
      );
    } else {
      setWarning('');
      if (submitted) lastPause.current = undefined;
    }
    setRows(result);
    return { rows: result, state: check?.state };
  }
  const refresh = () =>
    run(async () => {
      await read();
    });
  useEffect(() => {
    void refresh();
  }, [path]);
  // Only a local timer. No periodic requests to iFood.
  useEffect(() => {
    const next = Math.min(
      ...(rows ?? []).flatMap((p) => [pauseInstant(p.start), pauseInstant(p.end)]).filter((ms) => ms > now),
    );
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => tick(Date.now()), Math.min(2147483647, Math.max(1, next - Date.now())));
    return () => clearTimeout(timer);
  }, [rows, now]);
  const active = rows?.filter((p) => pauseInstant(p.start) <= now && pauseInstant(p.end) > now);
  const future = rows?.filter((p) => pauseInstant(p.start) > now);
  function pause() {
    void run(async () => {
      const start = Math.floor(Date.now() / 1000) * 1000,
        end = start + minutes * 60000;
      if (future?.some((p) => pauseInstant(p.start) < end))
        throw new Error('Já existe uma pausa programada nesse período. Escolha uma duração menor.');
      setRows(undefined);
      const input = {
        description: reason,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
      };
      const saved = await request<{ result?: { id?: string } }>(path, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const submitted = { ...input, id: saved?.result?.id };
      lastPause.current = { path, input: submitted };
      const result = await read(true);
      if (result.state !== 'confirmed') return;
      return 'Pausa confirmada pelo iFood';
    });
  }
  function resume(p: Pause) {
    if (!confirm('Encerrar a pausa de ' + store.name + ' no iFood agora?')) return;
    void run(async () => {
      if (pauseInstant(p.start) > Date.now() || pauseInstant(p.end) <= Date.now())
        throw new Error('Atualize as pausas antes de continuar.');
      setRows(undefined);
      await request(path + '/' + encodeURIComponent(p.id), { method: 'DELETE' });
      const result = await read();
      if (result.rows.some((r) => r.id === p.id && pauseInstant(r.end) > Date.now()))
        throw new Error('A pausa ainda aparece no iFood. Atualize para conferir.');
      return 'Pausa encerrada. A reabertura depende dos horários e da disponibilidade no iFood';
    });
  }
  return (
    <Dialog
      title="Pausas do iFood"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="space-y-4 text-sm">
        <p>{store.name} · Horário de Brasília. A pausa afeta apenas o iFood.</p>
        {feedback}
        {warning && (
          <div className="space-y-2">
            <p className="text-danger" role="alert">
              {warning}
            </p>
            <p>O lojista pode remover a pausa em Integrações → iFood Merchant → Listar pausas.</p>
          </div>
        )}
        {active?.map((p) => (
          <div key={p.id} className="space-y-2 rounded-xl border border-border p-3">
            <strong className="block">Pausa ativa até {brasiliaDate(p.end)}</strong>
            <p>{p.description}</p>
            <button className="mf-button mf-button--primary" disabled={busy} onClick={() => resume(p)}>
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
        {!warning && active?.length === 0 && (
          <fieldset className="min-w-0 space-y-3" disabled={busy}>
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
          <button className="mf-button" disabled={busy} onClick={refresh}>
            Atualizar pausas
          </button>
          <button className="mf-button" disabled={busy} onClick={close}>
            Fechar
          </button>
        </div>
      </div>
    </Dialog>
  );
}
