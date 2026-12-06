export type CheckoutQuote = {
  subtotalCents: number;
  deliveryFeeCents: number;
  discountCents: number;
  customerServiceFeeCents: number;
  developmentFeeCents: number;
  totalCents: number;
};

export function isCheckoutQuote(value: unknown): value is CheckoutQuote {
  if (typeof value !== 'object' || value === null) return false;
  const quote = value as Partial<CheckoutQuote>;
  return [
    quote.subtotalCents,
    quote.deliveryFeeCents,
    quote.discountCents,
    quote.customerServiceFeeCents,
    quote.developmentFeeCents,
    quote.totalCents,
  ].every((amount) => typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0);
}

export function updatedCheckoutQuote(status: number, body: unknown): CheckoutQuote | undefined {
  if (status !== 409 || typeof body !== 'object' || body === null) return;
  const { code, quote } = body as { code?: unknown; quote?: unknown };
  if (code === 'CHECKOUT_QUOTE_CHANGED' && isCheckoutQuote(quote)) return quote;
}

export function parseCashTenderedCents(value: string): number | undefined {
  const cleaned = value.replace(/[^\d,.]/g, '');
  if (!/\d/.test(cleaned)) return;
  const separator = Math.max(cleaned.lastIndexOf(','), cleaned.lastIndexOf('.'));
  const reais = separator < 0 ? cleaned : cleaned.slice(0, separator).replace(/[.,]/g, '');
  const fraction = separator < 0 ? '' : cleaned.slice(separator + 1);
  const cents = Number(reais + fraction.slice(0, 2).padEnd(2, '0')) + (Number(fraction[2]) >= 5 ? 1 : 0);
  return Number.isSafeInteger(cents) ? cents : undefined;
}
