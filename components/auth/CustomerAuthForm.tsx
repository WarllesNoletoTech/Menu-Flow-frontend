'use client';

import { ArrowRight, CircleAlert, LoaderCircle } from 'lucide-react';
import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { apiUrl } from '../../lib/api';
import { withRequestDeadline } from '../../lib/request-deadline';
import { authenticatedSession, landing, type AuthSession } from '../../lib/auth';
import { customerAuthPayload, customerAuthSession, type CustomerAuthMode } from '../../lib/customer-auth';
import { useAuth } from '../AuthProvider';
import { PasswordField } from './PasswordField';

type Props = {
  initialMode?: CustomerAuthMode;
  expectedCustomerId?: string;
  checkout?: boolean;
  onAuthenticated: (session: AuthSession) => void;
  onModeChange?: (mode: CustomerAuthMode) => void;
};

/** Universal sign-in. Registration and order confirmation remain customer-only. */
export function CustomerAuthForm({ initialMode = 'login', expectedCustomerId, checkout = false, onAuthenticated, onModeChange }: Props) {
  const { login: setSession } = useAuth();
  const [mode, setMode] = useState<CustomerAuthMode>(initialMode);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  const id = useId();
  const register = mode === 'register' && !expectedCustomerId;

  useEffect(() => { setMode(initialMode); }, [initialMode]);
  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const form = new FormData(event.currentTarget);
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const { response, data } = await withRequestDeadline(async signal => {
        const response = await fetch(apiUrl(register ? '/auth/customer/register' : '/auth/login'), {
          method: 'POST', cache: 'no-store', signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(customerAuthPayload(register ? 'register' : 'login', form)),
        });
        const data: unknown = await response.json().catch(() => null);
        return { response, data };
      }, controller.signal);
      if (controller.signal.aborted) return;
      if (!response.ok) {
        const detail = data && typeof data === 'object' && 'message' in data ? data.message : undefined;
        const message = Array.isArray(detail) ? detail[0] : detail;
        throw new Error(response.status === 401 ? 'E-mail ou senha inválidos. Verifique seus dados e tente novamente.'
          : response.status === 429 ? 'Muitas tentativas. Aguarde um minuto e tente novamente.'
          : response.status >= 500 ? 'O servidor está temporariamente indisponível. Tente novamente.'
          : typeof message === 'string' ? message : 'Não foi possível entrar. Tente novamente.');
      }
      const session = register ? customerAuthSession(data, expectedCustomerId) : authenticatedSession(data);
      if (!session) throw new Error('Não foi possível validar seu acesso. Tente novamente.');
      if (session.user.role === 'CUSTOMER') {
        // A pending order must still be resumed by its original customer.
        customerAuthSession(session, expectedCustomerId);
        setSession(session);
        onAuthenticated(session);
      } else {
        // Never attach an operational account to a customer order or call the
        // checkout continuation. Save only the staff session and open its home.
        setSession(session);
        if (checkout) window.location.replace(landing(session.user));
        else onAuthenticated(session);
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível conectar. Tente novamente.');
    } finally {
      if (request.current === controller) request.current = undefined;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-busy={loading}>
      <fieldset disabled={loading} className="space-y-4">
        {register && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor={`${id}-name`} className="text-sm font-semibold">Nome</label><input className="field" id={`${id}-name`} required name="name" autoComplete="name" maxLength={120} /></div>
            <div><label htmlFor={`${id}-phone`} className="text-sm font-semibold">Telefone</label><input className="field" id={`${id}-phone`} required name="phone" autoComplete="tel" type="tel" maxLength={30} /></div>
          </div>
        )}
        <div><label htmlFor={`${id}-email`} className="text-sm font-semibold">E-mail</label><input className="field" id={`${id}-email`} required name="email" type="email" autoComplete="email" /></div>
        <div>
          <label htmlFor={`${id}-password`} className="text-sm font-semibold">Senha</label>
          <PasswordField id={`${id}-password`} required name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} aria-describedby={register ? `${id}-password-help` : undefined} />
          {register && <p id={`${id}-password-help`} className="mt-1 text-xs text-text-secondary">Use pelo menos 8 caracteres.</p>}
        </div>
        {error && <p className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm font-medium text-danger" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{error}</p>}
        <button type="submit" className="mf-button mf-button--primary !min-h-12 w-full">
          {loading ? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Aguarde…</> : <>{register ? 'Criar conta' : 'Entrar'}{checkout ? ' e continuar' : ''} <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
        {!expectedCustomerId && <button type="button" onClick={() => {
          const next = register ? 'login' : 'register';
          setMode(next); setError(''); onModeChange?.(next);
        }} className="flex min-h-11 w-full items-center justify-center border-t border-border pt-3 text-center text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-60">
          {register ? 'Já tenho uma conta' : 'Criar uma conta de cliente'}
        </button>}
      </fieldset>
    </form>
  );
}
