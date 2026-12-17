import { pauseInstant, pausePeriod, verifyPause, type IfoodPause, type PauseRequest } from './ifood-brasilia';
import { withRequestDeadline } from './request-deadline';

type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;
type Change = { kind: 'create'; pause: PauseRequest } | { kind: 'remove'; pause: IfoodPause };

export type PauseSnapshot = {
  rows?: IfoodPause[];
  pending?: Change;
  sending: boolean;
  reading: boolean;
  checkedAt?: number;
  notice?: string;
  error?: string;
  mismatch?: string;
};

const FIRST_CHECK = 5_000;
const NEXT_CHECK = 30_000;
const REFRESH = 60_000;
const CONFIRMATION_LIMIT = 180_000;

function currentRows(data: unknown, now: number): IfoodPause[] {
  if (!Array.isArray(data)) throw new Error('O iFood não retornou uma lista de pausas válida.');
  const rows = new Map<string, IfoodPause>();
  for (const row of data) {
    if (
      !row ||
      !row.id ||
      typeof row.start !== 'string' ||
      typeof row.end !== 'string' ||
      !(pauseInstant(row.start) < pauseInstant(row.end))
    ) {
      throw new Error('Não foi possível conferir os horários do iFood. Atualize as pausas.');
    }
    if (pauseInstant(row.end) > now)
      rows.set(String(row.id), {
        id: String(row.id),
        start: row.start,
        end: row.end,
        description: typeof row.description === 'string' ? row.description : '',
      });
  }
  return [...rows.values()].sort((a, b) => pauseInstant(a.start) - pauseInstant(b.start));
}

// One instance per authenticated request function and merchant path. Only GET is scheduled.
export class PauseList {
  private state: PauseSnapshot = { reading: false, sending: false };
  private listeners = new Set<() => void>();
  private read?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  private visible = false;
  private due = 0;
  private started = 0;
  private failures = 0;
  private mismatch?: PauseRequest;

  constructor(
    private readonly request: Requester,
    private readonly path: string,
  ) {}

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(patch: Partial<PauseSnapshot>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.due = Date.now() + delay;
    if (this.visible) this.timer = setTimeout(this.refresh, delay);
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    clearTimeout(this.timer);
    if (!visible) {
      this.cancelRead();
      return;
    }
    if (this.state.sending || this.read) return;
    const remaining = this.due - Date.now();
    if (
      remaining > 0 &&
      (this.state.pending || this.failures || Date.now() - (this.state.checkedAt ?? 0) < NEXT_CHECK)
    )
      this.schedule(remaining);
    else void this.refresh();
  }

  private cancelRead() {
    if (!this.read) return;
    this.read.abort();
    this.read = undefined;
    this.due = 0;
    this.update({ reading: false });
  }

  private reconcile(rows: IfoodPause[], now: number) {
    const action = this.state.pending;
    const patch: Partial<PauseSnapshot> = { rows, checkedAt: now, error: undefined, reading: false };
    const input = action?.kind === 'create' ? action.pause : this.mismatch;
    if (input) {
      const check = verifyPause(input, rows);
      if (check.state === 'different') {
        this.mismatch = input;
        if (action?.kind === 'create') patch.pending = undefined;
        patch.mismatch =
          'O horário da pausa não confere. Você pediu de ' +
          pausePeriod(input) +
          '. O iFood listou de ' +
          pausePeriod(check.saved) +
          '. Confira no Portal do Parceiro.';
      } else {
        this.mismatch = undefined;
        patch.mismatch = undefined;
        if (check.state === 'confirmed' && action?.kind !== 'remove') {
          patch.pending = undefined;
          patch.notice = 'Pausa confirmada pelo iFood.';
        }
      }
    }
    if (action && pauseInstant(action.pause.end) <= now && !('pending' in patch)) {
      patch.pending = undefined;
      patch.notice = 'O período da pausa terminou. Confira a disponibilidade da loja no iFood.';
    } else if (action?.kind === 'remove' && !rows.some((row) => row.id === action.pause.id)) {
      patch.pending = undefined;
      patch.notice = 'Pausa removida da lista do iFood. A reabertura depende da disponibilidade da loja.';
    }
    if (action && !('pending' in patch) && now - this.started >= CONFIRMATION_LIMIT) {
      patch.pending = undefined;
      patch.error =
        'O iFood ainda não confirmou a alteração. Confira no Portal do Parceiro antes de repetir.';
    }
    this.update(patch);
  }

  refresh = async () => {
    if (!this.visible || this.read || this.state.sending) return;
    clearTimeout(this.timer);
    const read = new AbortController();
    this.read = read;
    this.update({ reading: true, notice: undefined });
    try {
      const result = await withRequestDeadline(
        (signal) => this.request<unknown>(this.path, { signal, cache: 'no-store' }),
        read.signal,
      );
      if (this.read !== read) return;
      const now = Date.now();
      this.reconcile(currentRows(result, now), now);
      this.failures = 0;
      // A manual refresh before the first check must not postpone confirmation.
      const firstIn = this.started + FIRST_CHECK - now;
      this.schedule(this.state.pending ? (firstIn > 0 ? firstIn : NEXT_CHECK) : REFRESH);
    } catch (error) {
      if (this.read !== read) return;
      const status = (error as { status?: number })?.status;
      const denied = status === 401 || status === 403 || status === 409;
      if (denied) this.mismatch = undefined;
      this.update({
        reading: false,
        ...(denied ? { rows: undefined, pending: undefined, mismatch: undefined } : {}),
        error: error instanceof Error ? error.message : 'Não foi possível consultar as pausas.',
      });
      if (!denied) {
        this.failures++;
        this.schedule(Math.min(240_000, NEXT_CHECK * 2 ** Math.min(3, this.failures - 1)));
      }
    } finally {
      if (this.read === read) this.read = undefined;
    }
  };

  // Do not let an older list overwrite an accepted operation, even if the transport ignores abort.
  async change(action: Change): Promise<boolean> {
    if (!this.visible || this.state.pending || this.state.sending) return false;
    const create = action.kind === 'create';
    if (create && this.state.mismatch) return false;
    if (!create && pauseInstant(action.pause.end) <= Date.now()) {
      void this.refresh();
      return false;
    }
    this.cancelRead();
    clearTimeout(this.timer);
    this.update({ pending: action, sending: true, notice: undefined, error: undefined });
    try {
      const response = await withRequestDeadline(
        (signal) =>
          this.request<{ result?: { id?: string } }>(
            create ? this.path : this.path + '/' + encodeURIComponent(action.pause.id),
            create
              ? { signal, method: 'POST', body: JSON.stringify(action.pause) }
              : { signal, method: 'DELETE' },
          ),
        undefined,
        20_000,
      );
      const id = response?.result?.id;
      this.started = Date.now();
      this.update({
        sending: false,
        pending: create && id ? { kind: 'create', pause: { ...action.pause, id: String(id) } } : action,
      });
      this.schedule(FIRST_CHECK);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha na comunicação com o iFood.';
      const status = (error as { status?: number })?.status;
      // A lost reply can still mean the operation was processed. Only query its outcome.
      const uncertain = (!status || status >= 500) && !/iFood HTTP 4\d\d/.test(message);
      this.started = Date.now();
      this.update({
        sending: false,
        pending: uncertain ? action : undefined,
        error: uncertain ? 'O envio ficou sem resposta. Vamos conferir a lista do iFood.' : message,
      });
      this.schedule(uncertain ? FIRST_CHECK : REFRESH);
      return false;
    }
  }
}
