export type CheckoutAttempt = {
  key: string;
  restaurantId: string;
  customerId?: string;
  body: string;
};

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
