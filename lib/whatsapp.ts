export function normalizeWhatsAppText(value: string) {
  return value
    .normalize('NFC')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export function buildWhatsAppUrl(number: string, message: string) {
  const digits = number.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(normalizeWhatsAppText(message))}`;
}

export const DEMO_WHATSAPP_MESSAGE = 'Olá! Gostaria de conhecer o Menu Flow e solicitar uma demonstração para meu estabelecimento.';
export const COMMERCIAL_WHATSAPP_MESSAGE = 'Olá! Gostaria de mais informações sobre o Menu Flow para meu estabelecimento.';

export function commercialWhatsAppUrl(number: string | undefined, message = DEMO_WHATSAPP_MESSAGE): string | undefined {
  const digits = (number ?? '').replace(/\D/g, '');
  return /^55[1-9]\d{9,10}$/.test(digits) ? buildWhatsAppUrl(digits, message) : undefined;
}

/** Local DDD 55 must not be mistaken for the Brazil country code. */
export function customerWhatsAppHref(phone?: string) {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return /^55\d{10,11}$/.test(digits) ? `https://wa.me/${digits}` : '';
}
