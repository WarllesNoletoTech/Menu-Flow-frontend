import { safeReturnTo, type AuthSession } from './auth';

export type CustomerAuthMode = 'login' | 'register';

export function customerAuthPayload(mode: CustomerAuthMode, form: FormData) {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');

  return mode === 'register'
    ? {
        name: String(form.get('name') ?? '').trim(),
        phone: String(form.get('phone') ?? '').trim(),
        email,
        password,
      }
    : { email, password };
}

export function customerAuthSession(data: unknown, expectedCustomerId?: string): AuthSession {
  const value = data as Partial<AuthSession> | null;
  if (!value || typeof value.accessToken !== 'string' || !value.accessToken ||
    value.user?.role !== 'CUSTOMER' || typeof value.user.id !== 'string' || !value.user.id || typeof value.user.name !== 'string') {
    throw new Error('Entre com uma conta de cliente para continuar.');
  }
  if (expectedCustomerId && value.user.id !== expectedCustomerId) {
    throw new Error('Entre na mesma conta usada ao confirmar este pedido. Sua confirmação continua salva.');
  }
  return { accessToken: value.accessToken, user: value.user };
}

export function customerReturnTo(value: string | null) {
  if (!value) return '/cliente';
  const destination = safeReturnTo(value);
  try {
    const url = new URL(destination, 'https://menu-flow.invalid');
    const pathname = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
    if (pathname === '/cliente/login' || /^\/(?:admin|empresa|funcionario)(?:\/|$)/.test(pathname)) return '/cliente';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return '/cliente'; }
}
