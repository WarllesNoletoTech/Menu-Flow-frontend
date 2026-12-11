import { type AuthSession } from './auth';

export type CheckoutAttempt = {
  key: string;
  restaurantId: string;
  customerId?: string;
  body: string;
};

export type CheckoutAccountIssue = 'SIGN_IN' | 'DIFFERENT_ACCOUNT' | 'LEGACY_ATTEMPT';

export function checkoutAccountIssue(attempt: CheckoutAttempt | undefined, session: AuthSession | null): CheckoutAccountIssue | undefined {
  // Older guest attempts may already have created an order. Never silently
  // attach them to a different identity or create a fresh confirmation.
  if (attempt && !attempt.customerId) return 'LEGACY_ATTEMPT';
  if (!session?.accessToken || session.user.role !== 'CUSTOMER' || !session.user.id) return 'SIGN_IN';
  if (attempt && attempt.customerId !== session.user.id) return 'DIFFERENT_ACCOUNT';
}

export function authenticatedCheckoutRequest(attempt: CheckoutAttempt, session: AuthSession | null): RequestInit {
  if (checkoutAccountIssue(attempt, session) || !session) throw new Error('Entre na mesma conta de cliente para confirmar o pedido.');
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}`, 'Idempotency-Key': attempt.key },
    body: attempt.body,
  };
}

export function confirmedTrackingUrl(orderNumber: string, trackingUrl: unknown): string | undefined {
  if (typeof trackingUrl !== 'string' || !trackingUrl.startsWith('/') || /[\\\x00-\x1f\x7f]/.test(trackingUrl)) return;
  try {
    const url = new URL(trackingUrl, 'https://menu-flow.invalid');
    if (url.origin !== 'https://menu-flow.invalid' || url.pathname !== `/acompanhar/${encodeURIComponent(orderNumber)}` || !url.searchParams.get('token')) return;
    url.searchParams.set('confirmed', '1');
    return `${url.pathname}${url.search}`;
  } catch { return; }
}

export function readCheckoutAttempt(key: string): CheckoutAttempt | undefined {
  try {
    const attempt = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Partial<CheckoutAttempt> | null;
    if (typeof attempt?.key === 'string' && typeof attempt.restaurantId === 'string' &&
      typeof attempt.body === 'string' && (attempt.customerId === undefined || typeof attempt.customerId === 'string')) {
      return { ...attempt, key: attempt.key, restaurantId: attempt.restaurantId, body: attempt.body };
    }
  } catch { /* A tentativa continua disponível em memória quando o navegador bloqueia o armazenamento. */ }
}

export function writeCheckoutAttempt(key: string, attempt?: CheckoutAttempt) {
  try {
    if (attempt) sessionStorage.setItem(key, JSON.stringify(attempt));
    else sessionStorage.removeItem(key);
  } catch { /* O checkout ainda funciona quando o navegador bloqueia o armazenamento. */ }
}

export function isCheckoutRejection(status: number) {
  return [400, 403, 404, 409, 422].includes(status);
}
