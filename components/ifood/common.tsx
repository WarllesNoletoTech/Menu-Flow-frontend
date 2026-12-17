'use client';
import { useState, useRef } from 'react';
import { brasiliaDate } from '../../lib/ifood-brasilia';
export type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;
type Task = () => Promise<string | void>;
export function useTask() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const lock = useRef(false);
  const run = async (task: Task) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const msg = await task();
      if (msg) setNotice(msg + ' · ' + brasiliaDate(new Date().toISOString()) + ' (Brasília)');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro na comunicação com o iFood.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const feedback = (
    <div aria-live="polite" className="text-sm break-words">
      {busy && <span>Consultando o iFood…</span>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {notice && <p className="font-semibold text-success">{notice}</p>}
    </div>
  );
  return { busy, run, feedback };
}
export type Props = { request: Requester; base: string; store: string };
