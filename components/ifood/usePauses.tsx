'use client';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { brasiliaDate, pauseInstant, pausePeriod } from '../../lib/ifood-brasilia';
import { PauseList } from '../../lib/ifood-pauses';
import type { Requester } from './common';

export function usePauses(request: Requester, path: string, enabled = true) {
  const list = useMemo(() => new PauseList(request, path), [request, path]);
  const state = useSyncExternalStore(list.subscribe, list.snapshot, list.snapshot);
  const [, tick] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!enabled || !path) return;
    const check = () => {
      setOffline(navigator.onLine === false);
      list.setVisible(!document.hidden && navigator.onLine !== false);
    };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      list.setVisible(false);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, [list, path, enabled]);

  const { rows, pending, sending, reading, checkedAt, notice, error, mismatch } = state;
  const now = Date.now();
  const next = Math.min(
    ...(rows ?? [])
      .flatMap((row) => [pauseInstant(row.start), pauseInstant(row.end)])
      .filter((ms) => ms > now),
  );
  useEffect(() => {
    if (!enabled || !Number.isFinite(next)) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.min(2147483647, Math.max(1, next - Date.now())));
    return () => clearTimeout(timer);
  }, [enabled, next]);

  // Pending changes have their own card. A stale GET must not put the removal button back.
  const current = rows?.filter(
    (row) => pauseInstant(row.end) > now && !(pending?.kind === 'remove' && pending.pause.id === row.id),
  );
  const message =
    pending?.kind === 'create'
      ? sending
        ? 'Cadastrando pausa…'
        : 'Aguardando o iFood confirmar a pausa…'
      : sending
        ? 'Enviando remoção…'
        : 'Aguardando o iFood confirmar a remoção…';
  const feedback = (
    <div className="space-y-2 break-words text-sm" aria-live="polite">
      {pending && (
        <div className="rounded-xl border border-border bg-background p-3" role="status">
          <strong className="block text-warning">{message}</strong>
          <p>
            {pending.pause.description} · {pausePeriod(pending.pause)}
          </p>
          <p className="text-xs text-text-secondary">
            A lista será atualizada automaticamente. Não é preciso repetir a ação.
          </p>
        </div>
      )}
      {offline && <p role="alert">Sem conexão. A lista será conferida quando a internet voltar.</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {mismatch && (
        <p role="alert" className="text-danger">
          {mismatch}
        </p>
      )}
      {notice && <p className="font-semibold text-success">{notice}</p>}
      {reading ? (
        <p className="text-xs text-text-secondary">Atualizando pausas…</p>
      ) : (
        checkedAt && (
          <p className="text-xs text-text-secondary">
            Última consulta em {brasiliaDate(new Date(checkedAt).toISOString())} (Brasília)
          </p>
        )
      )}
    </div>
  );
  return { list, rows: current, pending, sending, reading, mismatch, feedback, now, offline };
}
