'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { formatDevelopmentFee, parseDevelopmentFeeCents } from '../../../lib/development-fee';

type FeeChange = {
  revision: number;
  previousAmountCents: number;
  amountCents: number;
  changedAt: string;
  administratorId: string;
  administratorName: string;
};

type FeeSettings = {
  amountCents: number;
  history: FeeChange[];
  nextBefore: number | null;
};

const endpoint = '/billing/settings/development-fee';
const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

export default function Page() {
  const { request } = useDashboard();
  const [settings, setSettings] = useState<FeeSettings>();
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const applySettings = useCallback((result: FeeSettings) => {
    setSettings(result);
    setAmount(formatDevelopmentFee(result.amountCents, 'input'));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      applySettings(await request<FeeSettings>(endpoint));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a taxa de desenvolvimento.');
    } finally {
      setLoading(false);
    }
  }, [applySettings, request]);

  useEffect(() => { void load(); }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !settings) return;
    setError('');
    setMessage('');

    const amountCents = parseDevelopmentFeeCents(amount);
    if (amountCents === null) {
      setError('Informe um valor em reais com até duas casas decimais.');
      return;
    }

    setBusy(true);
    try {
      applySettings(await request<FeeSettings>(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({ amountCents }),
      }));
      setMessage('Valor global atualizado.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o valor global.');
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (busy || !settings || settings.nextBefore === null) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await request<FeeSettings>(`${endpoint}?before=${settings.nextBefore}`);
      setSettings({
        ...settings,
        history: [...settings.history, ...next.history],
        nextBefore: next.nextBefore,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar mais alterações.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <header className="mf-panel rounded-[32px] p-6 sm:p-8">
        <h1 className="text-3xl font-black tracking-tight text-stone-900">Taxa de desenvolvimento</h1>
        <p className="mt-2 text-sm text-stone-600">O valor global por pedido vale para todos os estabelecimentos com a taxa habilitada.</p>
      </header>

      {loading && <p role="status" className="rounded-2xl border bg-white p-4">Carregando a taxa de desenvolvimento…</p>}
      {error && <p role="alert" className="rounded-2xl border border-danger/20 bg-danger/10 p-4 font-semibold text-danger">{error}</p>}
      {!loading && !settings && (
        <button type="button" onClick={() => void load()} className="min-h-11 rounded-2xl bg-ink px-5 font-black text-white">Tentar novamente</button>
      )}
      {settings && (
        <>
          <form onSubmit={save} className="space-y-4 rounded-[28px] border bg-white p-5 shadow-sm sm:p-6">
            <p className="text-sm text-stone-600">Valor atual <strong className="ml-1 text-ink">{formatDevelopmentFee(settings.amountCents)}</strong></p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="w-full font-bold sm:w-52">
                Valor por pedido (R$)
                <input required className="field" inputMode="decimal" value={amount} disabled={busy} onChange={(event) => setAmount(event.target.value)} />
              </label>
              <button type="submit" disabled={busy} className="min-h-11 rounded-2xl bg-ink px-5 font-black text-white disabled:opacity-50">Salvar valor global</button>
            </div>
            {message && <p role="status" className="text-sm font-semibold text-success">{message}</p>}
          </form>

          <section className="space-y-4 rounded-[28px] border bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-xl font-black text-stone-900">Histórico de alterações</h2>
            {settings.history.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b text-stone-600">
                    <tr>
                      <th scope="col" className="px-3 py-2">Data</th>
                      <th scope="col" className="px-3 py-2">Administrador</th>
                      <th scope="col" className="px-3 py-2">Valor anterior</th>
                      <th scope="col" className="px-3 py-2">Novo valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {settings.history.map((change) => (
                      <tr key={change.revision}>
                        <td className="whitespace-nowrap px-3 py-3"><time dateTime={change.changedAt}>{dateFormat.format(new Date(change.changedAt))}</time></td>
                        <td className="px-3 py-3">{change.administratorName || change.administratorId}</td>
                        <td className="whitespace-nowrap px-3 py-3">{formatDevelopmentFee(change.previousAmountCents)}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-bold">{formatDevelopmentFee(change.amountCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-stone-600">Nenhuma alteração registrada.</p>}
            {settings.nextBefore !== null && (
              <button type="button" disabled={busy} onClick={() => void loadMore()} className="min-h-11 rounded-2xl border px-5 font-black disabled:opacity-50">Carregar mais</button>
            )}
          </section>
        </>
      )}
    </section>
  );
}
