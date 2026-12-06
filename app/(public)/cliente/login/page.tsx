'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, CircleAlert, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../components/AuthProvider';
import { safeReturnTo } from '../../../../lib/auth';
import { apiUrl } from '../../../../lib/api';
import { PasswordField } from '../../../../components/auth/PasswordField';
import { AuthFrame } from '../../../../components/auth/AuthFrame';

function customerReturnTo(value: string | null) {
  const destination = safeReturnTo(value);
  // Evita loop de /cliente/login -> /cliente/login, inclusive quando uma versão
  // antiga do layout protegido gravou a própria tela de login como returnTo.
  if (destination === '/cliente/login' || destination.startsWith('/cliente/login?')) return '/';
  return destination;
}

export default function CustomerLoginPage() {
  const router = useRouter();
  const { loginCustomer: login } = useAuth();
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (new URLSearchParams(window.location.search).get('register') === '1') setRegister(true); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const form = new FormData(event.currentTarget);
    setLoading(true);
    setError('');
    const endpoint = register ? '/auth/customer/register' : '/auth/login';
    const payload = Object.fromEntries(form);

    try {
      const response = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null) as {
        accessToken?: string;
        user?: { id: string; name: string; email: string; phone?: string; role: 'CUSTOMER' };
        message?: string | string[];
      } | null;

      const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
      if (!response.ok) throw new Error(message ?? 'Não foi possível continuar.');
      if (!data?.accessToken || data.user?.role !== 'CUSTOMER') {
        throw new Error('Esta conta não é uma conta de cliente.');
      }

      login({ accessToken: data.accessToken, user: data.user });
      const requestedReturn = new URLSearchParams(window.location.search).get('returnTo');
      router.replace(requestedReturn ? customerReturnTo(requestedReturn) : '/cliente');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame title={register ? 'Crie sua conta' : 'Minha conta'} description={register ? 'Cadastre seus dados para acompanhar pedidos e salvar endereços.' : 'Acesse seu histórico de pedidos e endereços salvos.'}>
      <form onSubmit={submit} className="space-y-4" aria-busy={loading}>
        {register && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="customer-name" className="text-sm font-semibold">Nome</label><input className="field" id="customer-name" required name="name" autoComplete="name" /></div>
            <div><label htmlFor="customer-phone" className="text-sm font-semibold">Telefone</label><input className="field" id="customer-phone" required name="phone" autoComplete="tel" type="tel" /></div>
          </div>
        )}
        <div><label htmlFor="customer-email" className="text-sm font-semibold">E-mail</label><input className="field" id="customer-email" required name="email" type="email" autoComplete="email" /></div>
        <div>
          <label htmlFor="customer-password" className="text-sm font-semibold">Senha</label>
          <PasswordField id="customer-password" required name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} aria-describedby={register ? 'customer-password-help' : undefined} />
          {register && <p id="customer-password-help" className="mt-1 text-xs text-text-secondary">Use pelo menos 8 caracteres.</p>}
        </div>
        {error && <p className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm font-medium text-danger" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{error}</p>}
        <button type="submit" disabled={loading} className="mf-button mf-button--primary !min-h-12 w-full">
          {loading ? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> AGUARDE…</> : <>{register ? 'CRIAR CONTA' : 'ENTRAR'} <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
        <button type="button" disabled={loading} onClick={() => { setRegister(!register); setError(''); }} className="flex min-h-11 w-full items-center justify-center border-t border-border pt-3 text-center text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-60">
          {register ? 'Já tenho uma conta' : 'Ainda não tenho uma conta'}
        </button>
      </form>
    </AuthFrame>
  );
}
