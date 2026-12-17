'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CheckCircle2 } from 'lucide-react';
import { useDashboard } from '../dashboard/DashboardContext';
import { Dialog } from '../ui/dashboard';
import { withRequestDeadline } from '../../lib/request-deadline';
import { money, when, errorText } from './model';

export type Delivery = {
  id: string;
  number: string;
  source: string;
  version?: number;
  driver?: string;
  driverName?: string;
  stage: string;
  issue?: string;
  issueAt?: string;
  reportedBy?: string;
  blocked?: string;
  ifoodDriver?: string;
  reassignedLocally?: boolean;
  awaitingAssignment?: boolean;
  test?: boolean;
};
type Candidate = {
  id: string;
  name: string;
  plate?: string;
  count: number;
  limit: number;
  manual: boolean;
  price?: number;
  daily: number;
};
type DialogKind = 'REASSIGN' | 'RESOLVE_ISSUE';

export function DeliveryActions({
  job,
  refresh,
  disabled = false,
  showReport = true,
}: {
  job: Delivery;
  refresh: () => void;
  disabled?: boolean;
  showReport?: boolean;
}) {
  const [dialog, open] = useState<{ kind: DialogKind; snapshot: Delivery }>();
  const [notice, setNotice] = useState('');
  const canManage = job.version !== undefined;
  const canTransfer = canManage && !!job.driver && !job.blocked;
  const start = (kind: DialogKind) => {
    setNotice('');
    open({ kind, snapshot: job });
  };
  return (
    <div className="min-w-0 space-y-2 text-sm">
      {showReport && job.issue && (
        <div className="space-y-1 rounded-xl border border-warning/50 bg-warning/10 p-3">
          <strong className="flex items-center gap-2">
            <AlertTriangle size={17} aria-hidden />
            Problema na entrega
          </strong>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{job.issue}</p>
          <p className="text-xs text-text-secondary">
            Relato de {job.reportedBy || job.driverName || 'motoboy'}
            {job.issueAt && ' · ' + when(job.issueAt)}
          </p>
        </div>
      )}
      {job.ifoodDriver && job.reassignedLocally && (
        <p className="rounded-lg bg-background p-2">
          O iFood mantém a atribuição de <strong>{job.ifoodDriver}</strong>. A troca vale na frota do Menu
          Flow.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {canTransfer && (
          <button type="button" className="mf-button" disabled={disabled} onClick={() => start('REASSIGN')}>
            <ArrowLeftRight size={16} aria-hidden /> Trocar motoboy
          </button>
        )}
        {job.issue && canManage && (
          <button
            type="button"
            className="mf-button"
            disabled={disabled}
            onClick={() => start('RESOLVE_ISSUE')}
          >
            <CheckCircle2 size={16} aria-hidden /> Marcar como resolvido
          </button>
        )}
      </div>
      {job.blocked && job.driver && !['DONE', 'CANCELLED', 'VERIFYING'].includes(job.stage) && (
        <p className="text-xs text-text-secondary">{job.blocked}</p>
      )}
      {notice && (
        <p role="status" className="font-semibold text-success">
          {notice}
        </p>
      )}
      {dialog && (
        <ChangeDelivery
          job={dialog.snapshot}
          kind={dialog.kind}
          stale={job.version !== dialog.snapshot.version || disabled}
          refresh={refresh}
          close={(message) => {
            open(undefined);
            if (message) setNotice(message);
          }}
        />
      )}
    </div>
  );
}

function ChangeDelivery({
  job,
  kind,
  stale,
  close,
  refresh,
}: {
  job: Delivery;
  kind: DialogKind;
  stale: boolean;
  close: (message?: string) => void;
  refresh: () => void;
}) {
  const { request } = useDashboard();
  const transfer = kind === 'REASSIGN';
  const [options, setOptions] = useState<Candidate[]>();
  const [driver, select] = useState('');
  const [manual, setManual] = useState('');
  const [message, setMessage] = useState('');
  const [confirmed, confirm] = useState(false);
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const path = '/couriers/jobs/' + job.id;
  const next = options?.find((p) => p.id === driver);
  const picked = ['PICKED', 'OUT', 'ARRIVED'].includes(job.stage);
  useEffect(() => {
    if (!transfer) return;
    const controller = new AbortController();
    void withRequestDeadline(
      (signal) =>
        request<{ version: number; options: Candidate[] }>(path + '/replacements', {
          signal,
          cache: 'no-store',
        }),
      controller.signal,
    )
      .then((res) => {
        if (res.version !== job.version) throw new Error('Esta entrega mudou. Reabra a troca.');
        setOptions(res.options);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(errorText(e));
      });
    return () => controller.abort();
  }, [request, path, transfer, job.version]);
  async function save() {
    if (locked.current || stale || (transfer && (!next || !message.trim() || !confirmed))) return;
    locked.current = true;
    setBusy(true);
    fail('');
    try {
      const price = Math.round(Number(manual) * 100);
      if (next?.manual && (!manual.trim() || !Number.isSafeInteger(price) || price < 0 || price > 10000000))
        throw new Error('Confira o valor do repasse.');
      await withRequestDeadline((signal) =>
        request(path, {
          method: 'POST',
          signal,
          body: JSON.stringify({
            action: kind,
            version: job.version,
            message: message.trim(),
            ...(transfer && {
              driver,
              manual: next?.manual ? price : undefined,
              expectedPrice: next?.price,
              expectedDaily: next?.daily,
              handoverConfirmed: confirmed,
            }),
          }),
        }),
      );
      close(transfer ? 'Entrega transferida para ' + next!.name + '.' : 'Problema marcado como resolvido.');
    } catch (e) {
      fail(errorText(e));
    } finally {
      locked.current = false;
      setBusy(false);
      refresh();
    }
  }
  return (
    <Dialog
      title={(transfer ? 'Trocar motoboy' : 'Resolver problema') + ' · #' + job.number}
      onClose={() => {
        if (!locked.current) close();
      }}
    >
      <form
        className="space-y-3 break-words text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p>
          Motoboy atual · <strong>{job.driverName}</strong>
        </p>
        {job.issue && <p className="rounded-lg bg-warning/10 p-3 [overflow-wrap:anywhere]">{job.issue}</p>}
        {transfer && (
          <>
            {job.ifoodDriver && (
              <p className="rounded-lg border border-warning/50 p-3">
                A troca vale somente no Menu Flow. O iFood mantém <strong>{job.ifoodDriver}</strong> como
                entregador. O novo motoboy continuará da etapa atual.
              </p>
            )}
            {job.awaitingAssignment && (
              <p>A atribuição no iFood ainda depende da confirmação pelo novo motoboy.</p>
            )}
            {!options && !error && <p role="status">Consultando motoboys disponíveis…</p>}
            {options &&
              (options.length ? (
                <label className="block font-semibold">
                  Novo motoboy
                  <select
                    className="field w-full"
                    value={driver}
                    required
                    disabled={busy}
                    onChange={(e) => {
                      select(e.target.value);
                      setManual('');
                      confirm(false);
                    }}
                  >
                    <option value="">Selecione um motoboy</option>
                    {options.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.plate || p.id.slice(-6)}
                      </option>
                    ))}
                  </select>
                  {next && (
                    <span className="mt-1 block text-xs font-normal text-text-secondary">
                      {next.count} de {next.limit} entregas em andamento
                    </span>
                  )}
                </label>
              ) : (
                <p role="status">
                  Nenhum outro motoboy disponível. Confira o cadastro, a disponibilidade, o limite de entregas
                  e a tarifa do bairro.
                </p>
              ))}
            {next &&
              (job.test ? (
                <p>Teste do iFood · sem repasse.</p>
              ) : next.manual ? (
                <label className="block font-semibold">
                  Repasse do novo motoboy (R$)
                  <input
                    className="field"
                    type="number"
                    required
                    min="0"
                    max="100000"
                    step="0.01"
                    inputMode="decimal"
                    value={manual}
                    onChange={(e) => {
                      setManual(e.target.value);
                      confirm(false);
                    }}
                  />
                </label>
              ) : (
                <p>
                  Repasse da corrida · <strong>{money(next.price)}</strong>
                  {next.daily > 0 && ' · Diária de ' + money(next.daily) + ' conforme o cadastro.'}
                </p>
              ))}
          </>
        )}
        <label className="block font-semibold">
          {transfer ? 'Motivo da troca' : 'Como foi resolvido? (opcional)'}
          <textarea
            className="field mt-1"
            maxLength={300}
            required={transfer}
            value={message}
            placeholder={transfer ? 'Ex. Moto com defeito' : 'Ex. Cliente confirmou o endereço'}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        {transfer ? (
          <>
            {job.issue && <p>O relato continuará aberto até a loja marcar o problema como resolvido.</p>}
            {next && (
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0"
                  required
                  checked={confirmed}
                  onChange={(e) => confirm(e.target.checked)}
                />
                <span>
                  {picked ? 'Confirmo que o pedido já está com ' : 'Confirmo a transferência para '}
                  <strong>{next.name}</strong>. O motoboy anterior perderá acesso à corrida.
                  {!job.test && ' O repasse seguirá o cadastro do novo motoboy.'}
                </span>
              </label>
            )}
          </>
        ) : (
          <p>A entrega continuará na mesma etapa. O relato ficará salvo no histórico.</p>
        )}
        {(stale || error) && (
          <p role="alert" className="text-danger">
            {stale ? 'A entrega mudou ou está indisponível. Feche e confira os dados atualizados.' : error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="mf-button" disabled={busy} onClick={() => close()}>
            Voltar
          </button>
          <button
            type="submit"
            className="mf-button mf-button--primary"
            disabled={stale || busy || (transfer && (!confirmed || !next || !message.trim()))}
          >
            {busy ? 'Salvando…' : transfer ? 'Confirmar troca' : 'Confirmar resolução'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
