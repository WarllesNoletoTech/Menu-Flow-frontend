'use client';

import { Archive, CircleCheck, CircleSlash, Ellipsis, Eye, KeyRound, Pencil, Search, Shield, Trash2, Undo2, UsersRound } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { PasswordField } from '../../../components/auth/PasswordField';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Pagination, StatusBadge } from '../../../components/ui/dashboard';
import { type Role, roleLabel } from '../../../lib/auth';

type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  reportWhatsapp?: string;
  role: Role;
  active: boolean;
  deletedAt?: string | null;
  establishment?: string;
  createdAt?: string;
};
type Result = { items: User[]; pagination: { page: number; pages: number; total: number } };
type UserForm = { name: string; email: string; phone: string; reportWhatsapp?: string; password: string; confirm: string };
type ModalType = 'edit' | 'password' | 'block' | 'delete' | 'detail';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const registration = (value?: string) => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : undefined;
const emptyForm: UserForm = { name: '', email: '', phone: '', password: '', confirm: '' };

export default function UsersPage() {
  const { request } = useDashboard();
  const [result, setResult] = useState<Result>();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const [selected, setSelected] = useState<{ user: User; modal: ModalType }>();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState<UserForm>(emptyForm);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ page: String(page), limit: '20', status });
    if (search.trim()) query.set('search', search.trim());
    if (role) query.set('role', role);
    setLoading(true);
    setLoadError('');
    const timer = setTimeout(() => {
      void request<Result>(`/users?${query}`).then((value) => {
        if (!current) return;
        const lastPage = Math.max(1, value.pagination.pages);
        if (page > lastPage) setPage(lastPage);
        else setResult(value);
      }).catch((cause) => {
        if (!current) return;
        setLoadError(cause instanceof Error ? cause.message : 'Erro ao carregar os usuários.');
      }).finally(() => {
        if (current) setLoading(false);
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [page, refresh, request, role, search, status]);

  const visible = !loading && !loadError ? result : undefined;
  const users = visible?.items ?? [];
  const pages = Math.max(1, visible?.pagination.pages ?? 1);

  function open(user: User, modal: ModalType) {
    setSelected({ user, modal });
    setNotice(undefined);
    setFormError('');
    setForm({
      ...emptyForm,
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      reportWhatsapp: user.role === 'RESTAURANT_ADMIN' ? user.reportWhatsapp || '' : undefined,
    });
  }

  function close() {
    if (!busy) setSelected(undefined);
  }

  async function action(path: string, success: string, body?: unknown) {
    if (busy) return;
    setBusy(true);
    setFormError('');
    setNotice(undefined);
    try {
      await request(path, { method: 'PATCH', ...(body !== undefined && { body: JSON.stringify(body) }) });
      setSelected(undefined);
      setNotice({ message: success });
      setRefresh((value) => value + 1);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível concluir a operação.';
      if (selected) setFormError(message);
      else setNotice({ message, error: true });
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const { user, modal } = selected;
    if (modal === 'password') {
      if (form.password !== form.confirm) {
        setFormError('As senhas não coincidem.');
        return;
      }
      await action(`/users/${user.id}/password`, 'Senha redefinida.', { password: form.password });
      return;
    }
    await action(`/users/${user.id}`, 'Dados do usuário salvos.', {
      name: form.name,
      email: form.email,
      phone: form.phone,
      ...(user.role === 'RESTAURANT_ADMIN' && { reportWhatsapp: form.reportWhatsapp }),
    });
  }

  const selectedUser = selected?.user;
  const dialogTitles: Record<ModalType, string> = {
    edit: 'Editar usuário',
    password: 'Redefinir senha',
    detail: 'Detalhes do usuário',
    block: selectedUser?.active ? 'Bloquear acesso?' : 'Desbloquear acesso?',
    delete: 'Excluir usuário?',
  };

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Usuários" description="Gerencie dados cadastrais, acesso e senhas da plataforma." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <MetricCard label="Usuários encontrados" value={visible?.pagination.total ?? '—'} icon={<UsersRound size={19} />} detail="Resultado dos filtros" />
        <MetricCard label="Ativos" value={visible ? users.filter((user) => !user.deletedAt && user.active).length : '—'} icon={<CircleCheck size={19} />} detail="Nesta página" />
        <MetricCard label="Bloqueados" value={visible ? users.filter((user) => !user.deletedAt && !user.active).length : '—'} icon={<CircleSlash size={19} />} detail="Nesta página" />
        <MetricCard label="Excluídos" value={visible ? users.filter((user) => user.deletedAt).length : '—'} icon={<Archive size={19} />} detail="Nesta página" />
      </div>

      <section className="mf-card" aria-busy={loading}>
        <div className="flex flex-wrap items-end gap-3 border-b border-border p-4 sm:p-5">
          <label className="min-w-[min(100%,220px)] flex-1 text-sm font-semibold">
            Busca
            <span className="relative mt-1.5 block">
              <Search aria-hidden size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
              <input aria-label="Buscar usuários" className="field !mt-0 !pl-10" placeholder="Nome ou e-mail" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            </span>
          </label>
          <label className="min-w-36 flex-1 text-sm font-semibold xl:max-w-52">
            Perfil
            <select className="field !mt-1.5" value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}>
              <option value="">Todos os perfis</option>
              {Object.entries(roleLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="min-w-36 flex-1 text-sm font-semibold xl:max-w-52">
            Situação
            <select className="field !mt-1.5" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="all">Cadastros vigentes</option>
              <option value="active">Ativos</option>
              <option value="blocked">Bloqueados</option>
              <option value="deleted">Excluídos</option>
            </select>
          </label>
        </div>

        {notice && <div className="border-b border-border px-4 py-3 sm:px-5">{notice.error ? <ErrorState description={notice.message} /> : <p role="status" className="text-sm text-success">{notice.message}</p>}</div>}

        {loading ? (
          <div className="p-5"><LoadingState label="Carregando usuários" /></div>
        ) : loadError ? (
          <div className="p-5"><ErrorState description={loadError} retry={() => setRefresh((value) => value + 1)} /></div>
        ) : !users.length ? (
          <div className="p-5"><EmptyState title="Nenhum usuário encontrado" description="Ajuste a busca ou escolha outros filtros." /></div>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(100px,.6fr)_auto] gap-4 border-b border-border bg-background px-5 py-3 text-xs font-semibold text-text-secondary md:grid" aria-hidden>
              <span>Usuário</span><span>Perfil e vínculo</span><span>Situação</span><span>Ações</span>
            </div>
            <ul className="divide-y divide-border">
              {users.map((user) => {
                const registeredAt = registration(user.createdAt);
                return (
                <li key={user.id} className="grid min-w-0 gap-3 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(100px,.6fr)_auto] md:items-center md:gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-background text-sm font-bold text-primary">{user.name.trim().charAt(0).toUpperCase() || 'U'}</span>
                    <div className="min-w-0">
                      <h2 className="break-words text-sm font-bold">{user.name}</h2>
                      <p className="break-all text-sm text-text-secondary">{user.email}</p>
                      {registeredAt && <p className="mt-1 text-xs text-text-secondary">Cadastro em {registeredAt}</p>}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{roleLabel[user.role]}</p>
                    <p className="break-words text-sm text-text-secondary">{user.establishment || 'Sem estabelecimento vinculado'}</p>
                  </div>
                  <div>
                    <StatusBadge tone={user.deletedAt ? 'neutral' : user.active ? 'success' : 'warning'}>
                      {user.deletedAt ? 'Excluído' : user.active ? 'Ativo' : 'Bloqueado'}
                    </StatusBadge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="mf-button" onClick={() => open(user, 'detail')}><Eye aria-hidden size={16} /> Detalhes</button>
                    {user.deletedAt ? (
                      <button type="button" className="mf-button" disabled={busy} onClick={() => void action(`/users/${user.id}/restore`, 'Usuário restaurado com acesso bloqueado.')}><Undo2 aria-hidden size={16} /> Restaurar</button>
                    ) : (
                      <details className="group relative">
                        <summary aria-label={`Mais ações para ${user.name}`} className="mf-button cursor-pointer list-none"><Ellipsis aria-hidden size={18} /><span className="md:sr-only">Mais ações</span></summary>
                        <div className="relative z-10 mt-2 grid min-w-44 gap-0.5 rounded-xl border border-border bg-surface p-1.5 shadow-soft md:absolute md:right-0">
                          <button type="button" className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-background" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); open(user, 'edit'); }}><Pencil aria-hidden size={15} /> Editar</button>
                          <button type="button" className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-background" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); open(user, 'block'); }}><Shield aria-hidden size={15} /> {user.active ? 'Bloquear' : 'Desbloquear'}</button>
                          <button type="button" className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-background" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); open(user, 'password'); }}><KeyRound aria-hidden size={15} /> Redefinir senha</button>
                          <button type="button" className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-background" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); open(user, 'delete'); }}><Trash2 aria-hidden size={15} /> Excluir</button>
                        </div>
                      </details>
                    )}
                  </div>
                </li>
                );
              })}
            </ul>
          </>
        )}

        {visible && pages > 1 && (
          <div className="border-t border-border px-4 py-3 sm:px-5">
            <Pagination label="Paginação dos usuários" page={page} pages={pages} onPageChange={setPage} />
          </div>
        )}
      </section>

      {selected && (
        <Dialog title={dialogTitles[selected.modal]} description={selected.user.name} onClose={close}>
          {formError && <p role="alert" className="mb-4 rounded-xl border border-danger/30 p-3 text-sm text-danger">{formError}</p>}
          {selected.modal === 'edit' || selected.modal === 'password' ? (
            <form onSubmit={save} className="space-y-4">
              {selected.modal === 'password' ? (
                <>
                  <label className="block text-sm font-semibold">Nova senha<PasswordField required minLength={8} autoComplete="new-password" className="field" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
                  <label className="block text-sm font-semibold">Confirmar nova senha<PasswordField required minLength={8} autoComplete="new-password" className="field" value={form.confirm} onChange={(event) => setForm({ ...form, confirm: event.target.value })} /></label>
                </>
              ) : (
                <>
                  <label className="block text-sm font-semibold">Nome<input required className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
                  <label className="block text-sm font-semibold">E-mail<input required type="email" className="field" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
                  <label className="block text-sm font-semibold">Telefone<input type="tel" className="field" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
                  {form.reportWhatsapp !== undefined && <label className="block text-sm font-semibold">WhatsApp para relatórios<input type="tel" className="field" placeholder="(94) 99999-9999" value={form.reportWhatsapp} onChange={(event) => setForm({ ...form, reportWhatsapp: event.target.value })} /></label>}
                </>
              )}
              <footer className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                <button type="button" className="mf-button" disabled={busy} onClick={close}>Cancelar</button>
                <button type="submit" className="mf-button mf-button--primary" disabled={busy}>{busy ? 'Salvando…' : selected.modal === 'password' ? 'Redefinir senha' : 'Salvar alterações'}</button>
              </footer>
            </form>
          ) : selected.modal === 'detail' ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              <Info label="E-mail" value={selected.user.email} />
              <Info label="Telefone" value={selected.user.phone || 'Não informado'} />
              <Info label="Perfil" value={roleLabel[selected.user.role]} />
              <Info label="Estabelecimento" value={selected.user.establishment || 'Sem vínculo'} />
              <Info label="Situação" value={selected.user.deletedAt ? 'Excluído' : selected.user.active ? 'Ativo' : 'Bloqueado'} />
            </dl>
          ) : (
            <>
              <p className="text-sm leading-6 text-text-secondary">{selected.modal === 'delete' ? 'O acesso será removido e o histórico será preservado.' : selected.user.active ? 'O usuário perderá o acesso até que você desbloqueie a conta.' : 'O usuário poderá entrar novamente na plataforma.'}</p>
              <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                <button type="button" className="mf-button" disabled={busy} onClick={close}>Cancelar</button>
                <button type="button" className={`mf-button ${selected.modal === 'delete' || selected.user.active ? 'mf-button--danger' : 'mf-button--primary'}`} disabled={busy} onClick={() => {
                  if (selected.modal === 'delete') void action(`/users/${selected.user.id}/delete`, 'Usuário excluído.');
                  else void action(`/users/${selected.user.id}/status`, selected.user.active ? 'Acesso bloqueado.' : 'Acesso desbloqueado.', { active: !selected.user.active });
                }}>{busy ? 'Processando…' : 'Confirmar'}</button>
              </footer>
            </>
          )}
        </Dialog>
      )}
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-background p-3"><dt className="text-xs text-text-secondary">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{value}</dd></div>;
}
