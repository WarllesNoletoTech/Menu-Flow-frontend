import { ApiError, authenticatedRequest } from './authenticated-request';
import { isCheckoutRejection } from './checkout-attempt';

type FinancialAttempt = { key: string; body: string };
const attempts = new Map<string, FinancialAttempt>();

export async function submitFinancialOperation<T>(userId: string, path: string, input: object): Promise<T> {
  const scope = `menu-flow:financial:${userId}:${path}`;
  const body = JSON.stringify(input);
  let pending = attempts.get(scope);
  if (!pending) {
    try {
      const stored = JSON.parse(sessionStorage.getItem(scope) ?? 'null') as Partial<FinancialAttempt> | null;
      if (typeof stored?.key === 'string' && typeof stored.body === 'string') pending = { key: stored.key, body: stored.body };
    } catch { /* The current tab can still recover from a network failure in memory. */ }
  }
  if (pending && pending.body !== body)
    throw new ApiError('Há um lançamento anterior aguardando confirmação. Repita os mesmos dados para confirmar o resultado.');
  const attempt = pending ?? { key: crypto.randomUUID(), body };
  attempts.set(scope, attempt);
  try { sessionStorage.setItem(scope, JSON.stringify(attempt)); } catch {}

  const clear = () => {
    attempts.delete(scope);
    try { sessionStorage.removeItem(scope); } catch {}
  };
  try {
    const result = await authenticatedRequest<T>(path, {
      method: 'POST', body: attempt.body, headers: { 'Idempotency-Key': attempt.key },
    });
    if (result == null) throw new ApiError('O servidor não confirmou o lançamento. Repita a operação com os mesmos dados.');
    clear();
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status !== undefined && error.status !== 403 && isCheckoutRejection(error.status)) clear();
    throw error;
  }
}
