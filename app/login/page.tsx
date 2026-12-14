'use client';

import { ArrowRight, CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AuthFrame } from '../../components/auth/AuthFrame';
import { PasswordField } from '../../components/auth/PasswordField';
import { useAuth } from '../../components/AuthProvider';
import { dashboardForRole, loginDestination, type User, safeReturnTo } from '../../lib/auth';
import { apiUrl } from '../../lib/api';
import { RequestTimeoutError, withRequestDeadline } from '../../lib/request-deadline';
import { WhatsAppIcon } from '../../components/WhatsAppIcon';
import { commercialWhatsAppUrl } from '../../lib/whatsapp';

const demoUrl = commercialWhatsAppUrl(process.env.NEXT_PUBLIC_MENU_FLOW_WHATSAPP);

export default function LoginPage() {
  const router = useRouter();
  const { login: setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [returnTo, setReturnTo] = useState('/');
  const request = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => setReturnTo(safeReturnTo(new URLSearchParams(window.location.search).get('returnTo'))), []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    if (!email.trim() || !password) { setError('Informe seu e-mail e senha para entrar.'); return; }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const { response, body } = await withRequestDeadline(async signal => {
        const response = await fetch(apiUrl('/auth/login'), {
          method: 'POST', cache: 'no-store', signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const body = await response.json().catch(() => null) as { accessToken?: string; user?: User; message?: string | string[] } | null;
        return { response, body };
      }, controller.signal);
      if (controller.signal.aborted) return;
      if (!response.ok || !body?.accessToken || !body.user || !Object.prototype.hasOwnProperty.call(dashboardForRole, body.user.role)) {
        const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
        setError(response.status === 401 ? 'E-mail ou senha inválidos. Verifique seus dados e tente novamente.'
          : response.status === 429 ? 'Muitas tentativas. Aguarde um minuto e tente novamente.'
          : response.status >= 500 ? 'O servidor está temporariamente indisponível. Tente novamente.'
          : message ?? 'Não foi possível entrar. Tente novamente.');
        return;
      }
      setSession({ accessToken: body.accessToken, user: body.user });
      const requested = new URLSearchParams(window.location.search).get('returnTo');
      const destination = body.user.employeePosition==='COURIER'?'/entregador':loginDestination(body.user.role, requested);
      if (body.user.role === 'RESTAURANT_ADMIN' || destination.startsWith('/empresa')) window.location.replace(destination);
      else router.replace(destination);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof RequestTimeoutError
        ? cause.message : 'Não foi possível conectar ao servidor. Tente novamente em instantes.');
    } finally {
      if (request.current === controller) request.current = undefined;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <AuthFrame title="Entre no Menu Flow" description="Use seu e-mail e senha. Identificamos automaticamente seu perfil de cliente, lojista, funcionário ou administrador.">
      <form className="space-y-5" onSubmit={login} aria-busy={loading}>
        <div><label className="text-sm font-semibold" htmlFor="email">E-mail</label><input className="field" id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
        <div><label className="text-sm font-semibold" htmlFor="password">Senha</label><PasswordField id="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
        {error && <p className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm font-medium text-danger" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{error}</p>}
        <button disabled={loading} className="mf-button mf-button--primary !min-h-12 w-full" type="submit">
          {loading ? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> ENTRANDO…</> : <>ENTRAR <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
        <p className="border-t border-border pt-4 text-center text-sm text-text-secondary">Ainda não possui conta? <Link className="font-bold text-primary underline-offset-4 hover:underline" href={`/cliente/login?register=1&returnTo=${encodeURIComponent(returnTo)}`}>Cadastrar como cliente</Link></p>
      </form>
      <div className="mt-6 space-y-3 rounded-2xl border border-border p-4">
        <p className="font-bold">Tem um estabelecimento?</p>
        <p className="text-sm text-text-secondary">Conheça o Menu Flow e solicite uma demonstração com nossa equipe.</p>
        {demoUrl ? <a className="mf-button mf-button--primary w-full" href={demoUrl} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={19}/> Solicitar demonstração</a> : <Link className="mf-button mf-button--primary w-full" href="/#contato">Solicitar demonstração</Link>}
      </div>
    </AuthFrame>
  );
}
