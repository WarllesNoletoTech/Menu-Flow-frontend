'use client';

import { CircleCheck, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { Role, User } from '../../lib/auth';
import { getCustomerSession, getSession, roleLabel } from '../../lib/auth';
import { useAuth } from '../AuthProvider';
import { PageHeader } from '../ui/dashboard';
import { useDashboard } from './DashboardContext';

export function AccountPage({ role, customer = false }: { role: Role; customer?: boolean }) {
  const auth = useAuth();
  const user = customer ? auth.customerUser : auth.user;
  const login = customer ? auth.loginCustomer : auth.login;
  const { request } = useDashboard();
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '', reportWhatsapp: user?.reportWhatsapp || '' });
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string }>();
  const [saving, setSaving] = useState(false);

  useEffect(() => setForm({ name: user?.name || '', phone: user?.phone || '', reportWhatsapp: user?.reportWhatsapp || '' }), [user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(undefined);
    try {
      const input = customer ? { name: form.name, phone: form.phone } : form;
      const updated = await request<User>(customer ? '/customer/me' : '/auth/me', { method: 'PATCH', body: JSON.stringify(input) });
      const session = customer ? getCustomerSession() : getSession();
      if (session) login({ ...session, user: { ...session.user, ...updated, role } });
      setFeedback({ type: 'success', message: 'Dados salvos com sucesso.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível salvar.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Minha conta" description="Gerencie os dados de contato e consulte seu perfil de acesso." />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
        <form onSubmit={(event) => void submit(event)} className="mf-card min-w-0 p-5 sm:p-6">
          <div className="flex items-start gap-3 border-b border-border pb-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success"><UserRound aria-hidden="true" className="h-5 w-5" /></span>
            <div>
              <h2 className="text-xl font-bold text-text-primary">Dados pessoais</h2>
              <p className="mt-1 text-sm text-text-secondary">Atualize as informações usadas para contato.</p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-text-primary">
              Nome
              <input autoComplete="name" required className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
            <label className="text-sm font-semibold text-text-primary">
              Telefone
              <input autoComplete="tel" type="tel" className="field" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </label>
            <label className="text-sm font-semibold text-text-primary">
              E-mail de acesso
              <input disabled className="field" value={user?.email || ''} />
            </label>
            <label className="text-sm font-semibold text-text-primary">
              Tipo de acesso
              <input disabled className="field" value={roleLabel[role]} />
            </label>
            {role === 'RESTAURANT_ADMIN' && (
              <label className="text-sm font-semibold text-text-primary">
                WhatsApp para relatórios
                <input type="tel" required className="field" placeholder="(94) 99999-9999" value={form.reportWhatsapp} onChange={(event) => setForm({ ...form, reportWhatsapp: event.target.value })} />
              </label>
            )}
          </div>

          {feedback && (
            <p role={feedback.type === 'error' ? 'alert' : 'status'} className={`mt-5 rounded-xl border p-3 text-sm font-semibold ${feedback.type === 'error' ? 'border-danger/30 bg-danger/10 text-danger' : 'border-success/30 bg-success/10 text-success'}`}>{feedback.message}</p>
          )}

          <footer className="mt-6 flex justify-end border-t border-border pt-4">
            <button type="submit" disabled={saving} className="min-h-11 w-full rounded-xl bg-lime px-5 text-sm font-extrabold text-[#0F141A] disabled:opacity-50 sm:w-auto">{saving ? 'Salvando…' : 'Salvar alterações'}</button>
          </footer>
        </form>

        <aside className="mf-card min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-success/10 text-success"><ShieldCheck aria-hidden="true" className="h-5 w-5" /></span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-bold text-success"><CircleCheck aria-hidden="true" className="h-3.5 w-3.5" />Conta ativa</span>
          </div>
          <h2 className="mt-4 text-xl font-bold text-text-primary">Seu acesso</h2>
          <dl className="mt-4 space-y-4">
            <div className="flex min-w-0 items-start gap-3">
              <UserRound aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-text-secondary" />
              <div className="min-w-0"><dt className="text-xs text-text-secondary">Perfil</dt><dd className="mt-0.5 break-words text-sm font-semibold text-text-primary">{roleLabel[role]}</dd></div>
            </div>
            <div className="flex min-w-0 items-start gap-3">
              <Mail aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-text-secondary" />
              <div className="min-w-0"><dt className="text-xs text-text-secondary">E-mail</dt><dd className="mt-0.5 break-all text-sm font-semibold text-text-primary">{user?.email || '—'}</dd></div>
            </div>
          </dl>
          <p className="mt-5 flex gap-2 rounded-xl border border-border bg-background p-3 text-sm leading-5 text-text-secondary"><LockKeyhole aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />O e-mail de acesso e o perfil são protegidos pelo sistema.</p>
        </aside>
      </div>
    </section>
  );
}
