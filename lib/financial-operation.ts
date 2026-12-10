import { ApiError, authenticatedRequest } from './authenticated-request';
import { isCheckoutRejection } from './checkout-attempt';

type FinancialAttempt = { key: string; body: string };
const attempts = new Map<string, FinancialAttempt>();
const inFlight = new Map<string, Promise<unknown>>();
const prefix = (userId: string) => `menu-flow:financial:${userId}:`;
const scopeFor = (userId: string, path: string) => prefix(userId) + path;

function readAttempt(scope: string): FinancialAttempt | undefined {
  const memory = attempts.get(scope);
  if (memory) return memory;
  try {
    const stored = JSON.parse(sessionStorage.getItem(scope) ?? 'null') as Partial<FinancialAttempt> | null;
    if (typeof stored?.key === 'string' && typeof stored.body === 'string') return { key: stored.key, body: stored.body };
  } catch { /* The current tab can still recover from a network failure in memory. */ }
}

export function pendingOperations(userId: string): Array<{ path: string; input: Record<string, unknown> }> {
  const userPrefix = prefix(userId);
  const scopes = new Set([...attempts.keys()].filter(scope => scope.startsWith(userPrefix)));
  try {
    for (let index = 0; index < sessionStorage.length; index++) {
      const scope = sessionStorage.key(index);
      if (scope?.startsWith(userPrefix)) scopes.add(scope);
    }
  } catch { /* Storage may be disabled. */ }
  return [...scopes].flatMap(scope => {
    const path = scope.slice(userPrefix.length);
    if (!/^\/(?:cash-register\/(?:supply|withdrawal)|table-service\/sessions\/[a-f0-9]{24}\/(?:payments|orders))$/i.test(path)) return [];
    const attempt = readAttempt(scope);
    if (!attempt) return [];
    try {
      const input = JSON.parse(attempt.body);
      return input && typeof input === 'object' && !Array.isArray(input) ? [{ path, input }] : [];
    } catch { return []; }
  });
}

async function sendAttempt<T>(scope: string, path: string, attempt: FinancialAttempt): Promise<T> {
  const current = inFlight.get(scope);
  if (current) return current as Promise<T>;
  attempts.set(scope, attempt);
  try { sessionStorage.setItem(scope, JSON.stringify(attempt)); } catch {}
  const clear = () => {
    // Do not remove a different operation if another caller has replaced it.
    if (attempts.get(scope)?.key !== attempt.key) return;
    attempts.delete(scope);
    try { sessionStorage.removeItem(scope); } catch {}
  };
  const request = (async () => {
    try {
      const result = await authenticatedRequest<T>(path, {
        method: 'POST', body: attempt.body, headers: { 'Idempotency-Key': attempt.key },
      });
      if (result == null) throw new ApiError('O servidor não confirmou o lançamento. Retome a operação pendente.');
      clear();
      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status !== undefined && error.status !== 403 && isCheckoutRejection(error.status)) clear();
      throw error;
    }
  })();
  inFlight.set(scope, request);
  try { return await request; }
  finally { if (inFlight.get(scope) === request) inFlight.delete(scope); }
}

export async function submitFinancialOperation<T>(userId: string, path: string, input: object): Promise<T> {
  const scope = scopeFor(userId, path);
  const body = JSON.stringify(input);
  const pending = readAttempt(scope);
  if (pending && pending.body !== body)
    throw new ApiError('Há um lançamento anterior aguardando confirmação. Retome a operação pendente para confirmar o resultado.');
  return sendAttempt<T>(scope, path, pending ?? { key: crypto.randomUUID(), body });
}

export async function resumeFinancialOperation<T>(userId: string, path: string): Promise<T> {
  const scope = scopeFor(userId, path);
  const pending = readAttempt(scope);
  if (!pending) throw new ApiError('Não há operação pendente para retomar.');
  // The exact original body and key are reused, not regenerated from form values.
  return sendAttempt<T>(scope, path, pending);
}
