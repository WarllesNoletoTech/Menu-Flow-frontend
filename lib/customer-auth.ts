import { authenticatedSession, type AuthSession } from './auth';
export { customerReturnTo } from './auth';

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
  const value = authenticatedSession(data);
  if (!value || value.user.role !== 'CUSTOMER') {
    throw new Error('Entre com uma conta de cliente para continuar.');
  }
  if (expectedCustomerId && value.user.id !== expectedCustomerId) {
    throw new Error('Entre na mesma conta usada ao confirmar este pedido. Sua confirmação continua salva.');
  }
  return { accessToken: value.accessToken, user: value.user };
}

