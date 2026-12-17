'use client';

import { CalendarDays, Clock3, Plus, Trash2 } from 'lucide-react';
import { ErrorState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../ui/dashboard';
import { useCallback, useEffect, useRef, useState } from 'react';

export type BusinessDay = { dayOfWeek: number; isOpen: boolean; periods: Array<{ openTime: string; closeTime: string }> };
type Response = { configured?: boolean; timezone?: string; days?: BusinessDay[] };

const names = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const emptyDay = (dayOfWeek: number): BusinessDay => ({ dayOfWeek, isOpen: false, periods: [] });

export function normalizeBusinessDays(receivedDays?: BusinessDay[]): BusinessDay[] {
  const savedByDay = new Map(
    (Array.isArray(receivedDays) ? receivedDays : [])
      .filter((day) => Number.isInteger(day?.dayOfWeek) && day.dayOfWeek >= 0 && day.dayOfWeek <= 6)
      .map((day) => [day.dayOfWeek, day]),
  );
  return names.map((_, dayOfWeek) => savedByDay.get(dayOfWeek) ?? emptyDay(dayOfWeek));
}

function scheduleKey(days: BusinessDay[]) {
  return JSON.stringify(normalizeBusinessDays(days).map(day => [
    day.dayOfWeek, day.isOpen, day.periods.map(period => [period.openTime, period.closeTime]),
  ]));
}

export function BusinessHoursEditor({ request, endpoint, onSaved }: {
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
  endpoint: string;
  onSaved?: () => Promise<void>;
}) {
  const [days, setDays] = useState<BusinessDay[]>([]);
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const requestNumber = useRef(0);

  const applyResponse = useCallback((result: Response) => {
    const normalized = normalizeBusinessDays(result.days);
    setDays(normalized);
    // Persisted days are authoritative even if an older API omitted or misreported configured.
    setConfigured(normalized.some((day) => day.isOpen || day.periods.length > 0) || Boolean(result.configured));
    if (result.timezone) setTimezone(result.timezone);
  }, []);

  const load = useCallback(async () => {
    const currentRequest = ++requestNumber.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await request<Response>(endpoint, { cache: 'no-store' });
      if (currentRequest !== requestNumber.current) return;
      applyResponse(result);
      setMessage('');
    } catch {
      if (currentRequest !== requestNumber.current) return;
      setDays([]);
      setLoadError('Não foi possível carregar os horários de funcionamento.');
    } finally {
      if (currentRequest === requestNumber.current) setLoading(false);
    }
  }, [applyResponse, endpoint, request]);

  useEffect(() => {
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]);

  const change = (index: number, value: BusinessDay) => setDays((items) => items.map((item, itemIndex) => itemIndex === index ? value : item));

  async function save() {
    if (busy || loading || loadError) return;
    setBusy(true);
    setMessage('');
    try {
      await request<Response>(endpoint, { method: 'PATCH', cache: 'no-store', body: JSON.stringify({ days }) });
      // Confirm the persisted representation instead of trusting React state or only the PATCH response.
      const confirmed = await request<Response>(endpoint, { cache: 'no-store' });
      if (confirmed.days?.length !== 7 || scheduleKey(confirmed.days) !== scheduleKey(days)) {
        setMessage('A agenda consultada é diferente da enviada. Confira os horários antes de salvar novamente.');
        return;
      }
      applyResponse(confirmed);
      try {
        await onSaved?.();
        setMessage('Horários de funcionamento atualizados com sucesso.');
      } catch {
        setMessage('Horários salvos. Atualize a situação da loja em Pedidos.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível atualizar os horários.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-5">
    <PageHeader title="Horários de funcionamento" description="Defina quando a loja recebe pedidos, incluindo turnos que terminam após a meia-noite." actions={<StatusBadge tone={configured ? 'success' : 'neutral'}>{configured ? 'Horários configurados' : 'Configuração inicial'}</StatusBadge>} />
    {loading && <LoadingState label="Carregando horários de funcionamento" />}
    {!loading && loadError && <ErrorState description={loadError} retry={() => void load()} />}
    {!loading && !loadError && <>
      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Dias abertos" value={days.filter(day => day.isOpen).length} icon={<CalendarDays size={19} />} />
        <MetricCard label="Turnos cadastrados" value={days.reduce((total, day) => total + day.periods.length, 0)} icon={<Clock3 size={19} />} />
        <MetricCard label="Fuso horário" value={timezone} className="[&>p]:text-base sm:[&>p]:text-lg" />
      </div>
      <Panel title="Agenda semanal" description="Adicione um ou mais turnos a cada dia aberto.">
        <fieldset disabled={busy} className="min-w-0 divide-y divide-border">
          {days.map((day, index) => <article key={day.dayOfWeek} className="grid min-w-0 gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
            <div>
              <h2 className="font-bold">{names[day.dayOfWeek]}</h2>
              <label className="mt-2 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold">
                <input type="checkbox" role="switch" checked={day.isOpen} onChange={(event) => change(index, { ...day, isOpen: event.target.checked, periods: event.target.checked ? (day.periods.length ? day.periods : [{ openTime: '08:00', closeTime: '18:00' }]) : [] })}/>
                {day.isOpen ? 'Aberto' : 'Fechado'}
              </label>
            </div>
            {day.isOpen ? <div className="space-y-2">
              {day.periods.map((period, periodIndex) => <div key={periodIndex} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <label className="min-w-0 text-sm font-semibold">Abertura<input aria-label={'Abertura de ' + names[day.dayOfWeek]} type="time" className="field" value={period.openTime} onChange={event => change(index, { ...day, periods: day.periods.map((item, itemIndex) => itemIndex === periodIndex ? { ...item, openTime: event.target.value } : item) })}/></label>
                <label className="min-w-0 text-sm font-semibold">Fechamento<input aria-label={'Fechamento de ' + names[day.dayOfWeek]} type="time" className="field" value={period.closeTime} onChange={event => change(index, { ...day, periods: day.periods.map((item, itemIndex) => itemIndex === periodIndex ? { ...item, closeTime: event.target.value } : item) })}/></label>
                <button type="button" disabled={day.periods.length === 1} aria-label="Remover período" className="mf-button mf-button--danger col-span-2 justify-self-start sm:col-span-1" onClick={() => change(index, { ...day, periods: day.periods.filter((_, itemIndex) => itemIndex !== periodIndex) })}><Trash2 size={17} aria-hidden /><span className="sm:sr-only">Remover período</span></button>
              </div>)}
              <button type="button" className="mf-button" onClick={() => change(index, { ...day, periods: [...day.periods, { openTime: '08:00', closeTime: '18:00' }] })}><Plus size={17} aria-hidden /> Adicionar período</button>
            </div> : <p className="self-center text-sm text-text-secondary">Fechado para pedidos</p>}
          </article>)}
        </fieldset>
      </Panel>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {message && <p role="status" className="mr-auto text-sm font-semibold">{message}</p>}
        <button type="button" disabled={busy} onClick={() => void save()} className="mf-button mf-button--primary">{busy ? 'Salvando…' : 'Salvar horários'}</button>
      </div>
    </>}
  </section>;
}
