'use client';
import { useState } from 'react';
import { Panel } from '../ui/dashboard';
import { type Props, useTask } from './common';
import { brasiliaInput, brasiliaInstant, brasiliaDate, pauseInstant } from '../../lib/ifood-brasilia';
import { usePauses } from './usePauses';

type Shift = { dayOfWeek: string; start: string; duration: number };
type Schedule = { version: string; shifts: Shift[] };
type Details = {
  name: string;
  corporateName: string;
  id: string;
  address?: Record<string, unknown>;
  operations?: unknown;
};
type Status = {
  operation: string;
  salesChannel?: string;
  state: string;
  available?: boolean;
  message?: string;
  validations?: { code: string; state: string; message?: string }[];
};
const days: Record<string, string> = {
  MONDAY: 'Segunda',
  TUESDAY: 'Terça',
  WEDNESDAY: 'Quarta',
  THURSDAY: 'Quinta',
  FRIDAY: 'Sexta',
  SATURDAY: 'Sábado',
  SUNDAY: 'Domingo',
};
const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
const time = (n: number) =>
  String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
export function Merchant({ base, store, request }: Props) {
  const [details, setDetails] = useState<Details>(),
    [status, setStatus] = useState<Status[]>();
  const [schedule, setSchedule] = useState<Schedule>();
  const [reason, setReason] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState('');
  const { busy, run, feedback } = useTask();
  const hours = base + '/opening-hours',
    interruptions = base + '/interruptions';
  const readHours = async () => setSchedule(await request<Schedule>(hours));
  const pauses = usePauses(request, interruptions);
  const [formError, setFormError] = useState('');
  async function createPause() {
    setFormError('');
    try {
      const pause = { description: reason.trim(), start: brasiliaInstant(start), end: brasiliaInstant(end) };
      if (
        !pause.description ||
        Date.parse(pause.end) <= Date.now() ||
        Date.parse(pause.end) - Date.parse(pause.start) < 60000
      ) {
        setFormError('Informe o motivo e uma pausa de pelo menos um minuto com término no futuro.');
        return;
      }
      if (
        !confirm(
          'Interromper o recebimento de pedidos de ' + store + ' no iFood durante o período informado?',
        )
      )
        return;
      setStatus(undefined);
      if (await pauses.list.change({ kind: 'create', pause })) {
        setReason('');
        setStart('');
        setEnd('');
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Confira os dados da pausa.');
    }
  }
  const change = (shifts: Shift[]) => setSchedule({ ...schedule!, shifts });
  function update(i: number, values: Partial<Shift>) {
    change(schedule!.shifts.map((s, k) => (k === i ? { ...s, ...values } : s)));
  }
  return (
    <fieldset className="min-w-0 space-y-4 text-sm" disabled={busy}>
      <Panel
        title={store}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              className="mf-button"
              onClick={() =>
                run(async () => {
                  setDetails(await request<Details>(base + '/details'));
                  return 'Dados consultados';
                })
              }
            >
              Detalhes da loja
            </button>
            <button
              className="mf-button mf-button--primary"
              onClick={() =>
                run(async () => {
                  setStatus(await request<Status[]>(base + '/status'));
                  return 'Disponibilidade consultada';
                })
              }
            >
              Consultar disponibilidade
            </button>
          </div>
        }
      >
        {details && (
          <div className="mb-3 space-y-1 break-words">
            <strong>{details.name}</strong>
            <p>{details.corporateName}</p>
            <p>
              {Object.values(details.address ?? {})
                .filter((v) => typeof v === 'string')
                .join(' · ')}
            </p>
            <details>
              <summary className="cursor-pointer font-bold">Ver dados completos e detalhes técnicos</summary>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-background p-3 text-xs">
                {JSON.stringify(details, null, 2)}
              </pre>
            </details>
          </div>
        )}
        {status?.length === 0 && <p>O iFood não informou operações.</p>}
        {status?.map((s, i) => (
          <div key={i} className="rounded-lg border border-border p-3">
            <strong>
              {s.operation.toLowerCase() === 'delivery'
                ? 'Entrega'
                : s.operation.toLowerCase() === 'takeout'
                  ? 'Retirada'
                  : s.operation}{' '}
              · {s.salesChannel === 'ifood-app' ? 'Aplicativo iFood' : s.salesChannel}
            </strong>
            <p className={s.available ? 'text-success' : 'text-warning'}>
              {s.available === true
                ? 'Disponível para pedidos'
                : s.available === false
                  ? 'Indisponível para pedidos'
                  : 'Disponibilidade não informada'}{' '}
              {s.message}
            </p>
            <details>
              <summary className="cursor-pointer text-sm">Ver detalhes da consulta</summary>
              {s.operation} · {s.salesChannel} · {s.state}
              {s.validations?.map((v, j) => (
                <p key={j}>
                  {v.code} · {v.state} {v.message}
                </p>
              ))}
            </details>
          </div>
        ))}
      </Panel>
      <Panel
        title="Pausas da loja"
        actions={
          <button
            className="mf-button"
            disabled={pauses.reading || pauses.sending || pauses.offline}
            onClick={pauses.list.refresh}
          >
            Listar pausas
          </button>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void createPause();
          }}
        >
          <fieldset
            className="min-w-0 space-y-3"
            disabled={!!pauses.pending || !!pauses.mismatch || pauses.offline}
          >
            <label className="block">
              Motivo da pausa
              <input
                className="field"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                maxLength={255}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Início
                <input
                  className="field"
                  required
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                Fim
                <input
                  className="field"
                  required
                  type="datetime-local"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <p className="text-xs text-text-secondary">Horário de Brasília · America/Sao_Paulo</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="mf-button"
                onClick={() => {
                  const nextMinute = Date.now() + 60000;
                  setStart(brasiliaInput(nextMinute));
                  setEnd(brasiliaInput(nextMinute + 30 * 60000));
                }}
              >
                Preencher 30 minutos
              </button>
              <button className="mf-button mf-button--primary">Cadastrar pausa</button>
            </div>
          </fieldset>
        </form>
        {formError && (
          <p role="alert" className="mt-2 text-danger">
            {formError}
          </p>
        )}
        <div className="mt-3">{pauses.feedback}</div>
        {pauses.rows?.length === 0 && !pauses.pending && (
          <p className="mt-3">Nenhuma pausa ativa ou programada.</p>
        )}
        {pauses.rows?.map((p) => (
          <div
            key={p.id}
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
          >
            <div>
              <strong>{p.description}</strong>
              <p>
                {brasiliaDate(p.start)} até {brasiliaDate(p.end)}
              </p>
              <p>{pauseInstant(p.start) > pauses.now ? 'Programada' : 'Ativa'}</p>
            </div>
            <button
              className="mf-button text-danger"
              disabled={!!pauses.pending || pauses.offline}
              onClick={() => {
                if (!confirm('Remover a pausa “' + p.description + '” de ' + store + ' no iFood?')) return;
                setStatus(undefined);
                void pauses.list.change({ kind: 'remove', pause: p });
              }}
            >
              Remover pausa
            </button>
          </div>
        ))}
      </Panel>
      <Panel
        title="Horário de funcionamento"
        description="Turnos no horário local da loja. Confira a semana completa antes de salvar."
        actions={
          <button
            className="mf-button"
            onClick={() =>
              run(async () => {
                await readHours();
                return 'Agenda consultada';
              })
            }
          >
            Consultar horários
          </button>
        }
      >
        {schedule && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (confirm('Substituir a agenda semanal de ' + store + ' no iFood pelos turnos exibidos?'))
                void run(async () => {
                  await request(hours, { method: 'PUT', body: JSON.stringify(schedule) });
                  setSchedule(undefined);
                  await readHours();
                  return 'Agenda enviada e consultada novamente. Confira no Portal do Parceiro';
                });
            }}
          >
            {Object.entries(days).map(([day, name]) => (
              <div key={day} className="border-b border-border py-3">
                <div className="flex items-center justify-between">
                  <strong>{name}</strong>
                  <button
                    className="mf-button"
                    type="button"
                    onClick={() =>
                      change([...schedule.shifts, { dayOfWeek: day, start: '09:00:00', duration: 180 }])
                    }
                  >
                    Adicionar turno
                  </button>
                </div>
                {schedule.shifts.map((s, i) => {
                  if (s.dayOfWeek !== day) return null;
                  const from = minutes(s.start),
                    to = from + s.duration;
                  return (
                    <div key={i} className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        className="mf-button"
                        required
                        type="time"
                        aria-label={'Abertura ' + name}
                        value={s.start.slice(0, 5)}
                        onChange={(e) => {
                          if (e.target.value)
                            update(i, {
                              start: e.target.value + ':00',
                              duration: (to - minutes(e.target.value) + 1440) % 1440 || 1440,
                            });
                        }}
                      />{' '}
                      às
                      <input
                        className="mf-button"
                        required
                        type="time"
                        aria-label={'Fechamento ' + name}
                        value={time(to)}
                        onChange={(e) => {
                          if (e.target.value)
                            update(i, { duration: (minutes(e.target.value) - from + 1440) % 1440 || 1440 });
                        }}
                      />
                      {to >= 1440 && <span>Dia seguinte</span>}
                      <button
                        className="mf-button text-danger"
                        type="button"
                        onClick={() => change(schedule.shifts.filter((_, idx) => idx !== i))}
                      >
                        Excluir turno
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
            <button className="mf-button mf-button--primary mt-4">Salvar horários no iFood</button>
          </form>
        )}
      </Panel>
      <div className="sticky bottom-2 z-10 rounded-xl bg-surface shadow-lg [&:has(p)]:p-3">{feedback}</div>
    </fieldset>
  );
}
