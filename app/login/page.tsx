'use client';

import { ArrowRight, CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { AuthFrame } from '../../components/auth/AuthFrame';
import { PasswordField } from '../../components/auth/PasswordField';
import { useAuth } from '../../components/AuthProvider';
import { dashboardForRole, type Role, safeReturnTo } from '../../lib/auth';
import { apiUrl } from '../../lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { login: setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [returnTo, setReturnTo] = useState('/');

  useEffect(() => setReturnTo(safeReturnTo(new URLSearchParams(window.location.search).get('returnTo'))), []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    if (!email.trim() || !password) { setError('Informe seu e-mail e senha para entrar.'); return; }
    setLoading(true);
    setError('');
    try {
      const response = await fetch(apiUrl('/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const body = await response.json().catch(() => null) as { accessToken?: string; user?: { id: string; name: string; role: Role; restaurantId?: string }; message?: string | string[] } | null;
      if (!response.ok || !body?.accessToken || !body.user || !(body.user.role in dashboardForRole)) {
        const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
        setError(response.status === 401 ? 'E-mail ou senha inválidos. Verifique seus dados e tente novamente.' : message ?? 'Não foi possível entrar. Tente novamente.');
        return;
      }
      setSession({ accessToken: body.accessToken, user: body.user });
      const requested = new URLSearchParams(window.location.search).get('returnTo');
      const requestedDestination = requested ? safeReturnTo(requested) : dashboardForRole[body.user.role];
      const destination = body.user.role === 'RESTAURANT_ADMIN' ? '/empresa/pedidos' : requestedDestination;
      if (body.user.role === 'RESTAURANT_ADMIN' || destination.startsWith('/empresa')) window.location.replace(destination);
      else router.replace(destination);
    } catch {
      setError('Não foi possível conectar ao servidor. Tente novamente em instantes.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame title="Acesse seu painel" description="Entre com a conta da sua equipe ou estabelecimento.">
      <form className="space-y-5" onSubmit={login} aria-busy={loading}>
        <div><label className="text-sm font-semibold" htmlFor="email">E-mail</label><input className="field" id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
        <div><label className="text-sm font-semibold" htmlFor="password">Senha</label><PasswordField id="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
        {error && <p className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm font-medium text-danger" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{error}</p>}
        <button disabled={loading} className="mf-button mf-button--primary !min-h-12 w-full" type="submit">
          {loading ? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> ENTRANDO…</> : <>ENTRAR <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
        <p className="border-t border-border pt-4 text-center text-sm text-text-secondary">Vai fazer um pedido? <Link className="font-bold text-primary underline-offset-4 hover:underline" href={`/cliente/login?returnTo=${encodeURIComponent(returnTo)}`}>Sou cliente</Link></p>
      </form>
    </AuthFrame>
  );
}
