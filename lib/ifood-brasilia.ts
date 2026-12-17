const zone = 'America/Sao_Paulo';

export function brasiliaInput(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ms);
  const read = (name: string) => parts.find((part) => part.type === name)?.value ?? '';
  return read('year') + '-' + read('month') + '-' + read('day') + 'T' + read('hour') + ':' + read('minute');
}

export function brasiliaInstant(input: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) throw new Error('Confira a data e o horário.');
  const target = Date.parse(input + ':00Z');
  if (!Number.isFinite(target) || new Date(target).toISOString().slice(0, 16) !== input)
    throw new Error('Confira a data e o horário.');
  let instant = target;
  for (let i = 0; i < 4; i++) {
    const represented = Date.parse(brasiliaInput(instant) + ':00Z');
    const delta = target - represented;
    if (delta === 0) return new Date(instant).toISOString();
    instant += delta;
  }
  throw new Error('Horário inválido no fuso de Brasília.');
}

export function pauseInstant(value: string): number {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)) {
    const local = value.slice(0, 16);
    try {
      return Date.parse(brasiliaInstant(local)) + Number(value.slice(17, 19) || 0) * 1000;
    } catch {
      return NaN;
    }
  }
  return Date.parse(value);
}

export function brasiliaDate(value: string): string {
  const ms = pauseInstant(value);
  if (!Number.isFinite(ms)) return 'Horário indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: zone,
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(ms);
}

export type IfoodPause = { id: string; description: string; start: string; end: string };
export type PauseRequest = Omit<IfoodPause, 'id'> & { id?: string };

// The POST may be accepted before the new pause appears in GET. Never match by proximity alone.
export function verifyPause(input: PauseRequest, rows: IfoodPause[]) {
  const matches = (p: IfoodPause) =>
    pauseInstant(p.start) === Date.parse(input.start) && pauseInstant(p.end) === Date.parse(input.end);
  const saved = rows.find((p) =>
    input.id ? p.id === input.id : p.description === input.description && matches(p),
  );
  if (!saved) return { state: 'pending' as const };
  if (!matches(saved)) return { state: 'different' as const, saved };
  return { state: 'confirmed' as const, saved };
}

export function pausePeriod(p: Pick<IfoodPause, 'start' | 'end'>) {
  return brasiliaDate(p.start) + ' até ' + brasiliaDate(p.end);
}
