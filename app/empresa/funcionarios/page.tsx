'use client';

import { ArrowUpRight, Plus, UserCheck, UserRound, UserRoundX, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import type { Employee } from '../../../components/empresa/types';
import { PasswordField } from '../../../components/auth/PasswordField';
import { ChartCard } from '../../../components/ui/charts';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Pagination, Panel, StatusBadge } from '../../../components/ui/dashboard';

import { ProfileFields,initial,Profile } from '../../../components/couriers/ProfileFields';
type Position = 'WAITER'|'KITCHEN'|'BAR'|'CASHIER'|'MANAGER'|'COURIER'|'OTHER';
type Form = { courier?:Profile; name: string; email: string; phone: string; password: string; confirmPassword: string; active: boolean; employeePosition: Position; permissions: string[] };
const TABLE_PERMISSIONS = [
  ['TABLES_VIEW','Visualizar mesas'],
  ['TABLES_OPEN','Abrir mesa'],
  ['TABLES_ORDER','Adicionar pedidos'],
  ['TABLES_KITCHEN','Operar cozinha / marcar pronto'],
  ['TABLES_DELIVER','Entregar pedido na mesa'],
  ['TABLES_CANCEL','Cancelar pedido de mesa'],
  ['TABLES_TRANSFER','Transferir/juntar mesas e trocar garçom'],
  ['TABLES_REQUEST_BILL','Solicitar conta'],
  ['TABLES_PAYMENT','Registrar pagamentos'],
  ['TABLES_PRINT','Imprimir pedidos e contas'],
  ['TABLES_DISCOUNT','Aplicar desconto'],
  ['TABLES_CLOSE','Fechar mesa'],
] as const;
const PRESETS: Record<Position,string[]> = {
  WAITER: ['TABLES_VIEW','TABLES_OPEN','TABLES_ORDER','TABLES_DELIVER','TABLES_TRANSFER','TABLES_REQUEST_BILL'],
  KITCHEN: ['TABLES_VIEW','TABLES_KITCHEN','TABLES_PRINT'],
  BAR: ['TABLES_VIEW','TABLES_KITCHEN','TABLES_PRINT'],
  CASHIER: ['TABLES_VIEW','TABLES_PAYMENT','TABLES_PRINT','TABLES_DISCOUNT','TABLES_CLOSE'],
  MANAGER: TABLE_PERMISSIONS.map(([value])=>value),
  COURIER: [], OTHER: [],
};
const POSITION_LABEL: Record<Position,string> = { WAITER:'Garçom', KITCHEN:'Cozinha', BAR:'Bar', CASHIER:'Caixa', MANAGER:'Gerente', COURIER:'Motoboy / Entregador', OTHER:'Outro' };
const blank: Form = { name: '', email: '', phone: '', password: '', confirmPassword: '', active: true, employeePosition: 'OTHER', permissions: [] };

export default function Page() {
  const { request, settings } = useEmpresa();
  const [items, setItems] = useState<Employee[]>([]);
  const [form, setForm] = useState<Form>(blank);
  const [editing, setEditing] = useState<string>();
  const [formOpen, setFormOpen] = useState(false);
  const [confirming, setConfirming] = useState<Employee>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [position, setPosition] = useState<Position | ''>('');
  const [page, setPage] = useState(1);
  const filters = search.trim().toLocaleLowerCase('pt-BR');
  const found = items.filter(item => (!position || (item.employeePosition ?? 'OTHER') === position)
    && (!filters || [item.name, item.email, item.phone].some(value => value?.toLocaleLowerCase('pt-BR').includes(filters))));
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(found.length / pageSize));
  const activePage = Math.min(page, pages);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await request<Employee[]>('/restaurants/me/users'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os funcionários.');
    } finally {
      setLoading(false);
    }
  }, [request]);
  useEffect(() => { void load(); }, [load]);

  function choosePosition(position: Position) {
    setForm({ ...form, employeePosition: position, permissions: PRESETS[position] });
  }

  function togglePermission(permission: string) {
    setForm({ ...form, permissions: form.permissions.includes(permission) ? form.permissions.filter(item => item !== permission) : [...form.permissions, permission] });
  }

  function startCreate() {
    setEditing(undefined);
    setForm(blank);
    setFormError('');
    setFormOpen(true);
  }

  function edit(item: Employee) {
    setEditing(item.id);
    setForm({ courier:item.courier, name: item.name, email: item.email, phone: item.phone || '', password: '', confirmPassword: '', active: item.active, employeePosition: item.employeePosition ?? 'OTHER', permissions: item.permissions ?? [] });
    setFormError('');
    setFormOpen(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (form.password !== form.confirmPassword) {
      setFormError('As senhas não coincidem.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const body = editing
        ? { name: form.name, email: form.email, phone: form.phone, active: form.active, employeePosition: form.employeePosition, permissions: form.permissions, ...(form.password ? { password: form.password } : {}) }
        : { name: form.name, email: form.email, phone: form.phone, password: form.password, employeePosition: form.employeePosition, permissions: form.permissions };
      await request('/restaurants/me/users' + (editing ? '/' + editing : ''), { method: editing ? 'PATCH' : 'POST', body: JSON.stringify({...body,active:form.active,...(form.employeePosition==="COURIER"&&{courier:form.courier??initial})}) });
      setFormOpen(false);
      setForm(blank);
      setEditing(undefined);
      setMessage('Funcionário salvo com sucesso.');
      await load();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: Employee) {
    if (busy) return;
    setBusy(true);
    setFormError('');
    try {
      await request('/restaurants/me/users/' + item.id, { method: 'DELETE' });
      setConfirming(undefined);
      setMessage('Funcionário excluído com sucesso.');
      await load();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Não foi possível excluir.');
    } finally {
      setBusy(false);
    }
  }

  const activeCount = items.filter(item => item.active).length;
  const positions = Object.entries(POSITION_LABEL).map(([key, label]) => ({
    label, value: items.filter(item => (item.employeePosition ?? 'OTHER') === key).length,
  })).filter(item => item.value > 0);

  return <section className="space-y-5">
    <PageHeader title="Funcionários" description="Gerencie as pessoas, as funções e os acessos da sua equipe." actions={<button type="button" className="mf-button mf-button--primary" onClick={startCreate}><Plus size={18} aria-hidden /> Novo funcionário</button>} />
    {message && <p className="rounded-xl border border-success/20 bg-success/10 p-3 text-sm text-success" role="status">{message}</p>}
    <div className="grid gap-3 mf-metric-grid">
      <MetricCard label="Total da equipe" value={loading || error ? '—' : items.length} icon={<UsersRound size={19} />} />
      <MetricCard label="Ativos" value={loading || error ? '—' : activeCount} icon={<UserCheck size={19} />} />
      <MetricCard label="Bloqueados" value={loading || error ? '—' : items.length - activeCount} icon={<UserRoundX size={19} />} />
    </div>
    {error ? <ErrorState description={error} retry={() => void load()} /> : loading ? <LoadingState label="Carregando equipe" /> : <>
      {positions.length > 0 && <ChartCard title="Equipe por função" description="Distribuição das pessoas cadastradas." data={positions} />}
      <Panel title="Pessoas" actions={<Link href="/empresa/faturamento" className="mf-button">Desempenho dos garçons <ArrowUpRight size={16} aria-hidden /></Link>}>
        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <input className="field !mt-0" placeholder="Buscar nome, e-mail ou telefone" aria-label="Buscar funcionário" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          <select className="field !mt-0" aria-label="Filtrar por função" value={position} onChange={event => { setPosition(event.target.value as Position | ''); setPage(1); }}>
            <option value="">Todas as funções</option>{Object.entries(POSITION_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        {!found.length ? <EmptyState title={items.length ? 'Nenhum funcionário corresponde aos filtros' : 'Nenhum funcionário cadastrado'}
          action={!items.length ? <button type="button" className="mf-button mf-button--primary" onClick={startCreate}>Cadastrar funcionário</button> : undefined}/>
          : <div className="divide-y divide-border">{found.slice((activePage - 1) * pageSize, activePage * pageSize).map(item => (
            <article key={item.id} className="grid min-w-0 gap-3 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div className="flex min-w-0 items-start gap-3">
                <span className="mf-icon-box shrink-0" aria-hidden><UserRound size={18} /></span>
                <div className="min-w-0">
                  <strong className="block break-words">{item.name}</strong>
                  <p className="break-words text-sm text-text-secondary">{item.email}{item.phone && ' · ' + item.phone}</p>
                  <p className="mt-1 text-xs text-text-secondary">{POSITION_LABEL[item.employeePosition ?? 'OTHER']}{(item.permissions ?? []).includes('TABLES_VIEW') && ' · Acesso ao salão'}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Ativo' : 'Bloqueado'}</StatusBadge><button type="button" className="mf-button" onClick={() => edit(item)}>Editar</button><button type="button" className="mf-button mf-button--danger" onClick={() => { setFormError(''); setConfirming(item); }}>Excluir</button></div>
            </article>
          ))}</div>}
        <Pagination page={activePage} pages={pages} onPageChange={setPage} label="Páginas da equipe" />
      </Panel>
    </>}
    {formOpen && <Dialog title={editing ? 'Editar funcionário' : 'Novo funcionário'} description="Defina a identificação e os acessos da conta." onClose={() => { if (!busy) setFormOpen(false); }} wide>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {([['name', 'Nome', 'text'], ['email', 'E-mail', 'email'], ['phone', 'Telefone', 'tel']] as const).map(([key, label, type]) => (
            <label key={key} className="text-sm font-semibold">{label}<input required={key !== 'phone'} type={type} className="field" value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })}/></label>
          ))}
          <label className="text-sm font-semibold">Função<select className="field" value={form.employeePosition} onChange={event => choosePosition(event.target.value as Position)}>{Object.entries(POSITION_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <PasswordField label={editing ? 'Nova senha (opcional)' : 'Senha'} required={!editing} minLength={8} autoComplete="new-password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} />
          <PasswordField label={editing ? 'Confirmar nova senha' : 'Confirmar senha'} required={!editing} minLength={8} autoComplete="new-password" value={form.confirmPassword} onChange={event => setForm({ ...form, confirmPassword: event.target.value })} />
          {(editing || form.employeePosition==="COURIER") && <label className="text-sm font-semibold">Status<select className="field" value={String(form.active)} onChange={event => setForm({ ...form, active: event.target.value === 'true' })}><option value="true">Ativo</option><option value="false">Bloqueado</option></select></label>}
        </div>
         {form.employeePosition==='COURIER' && <ProfileFields value={form.courier??initial} change={courier=>setForm({...form,courier})}/>}
        {form.employeePosition!=='COURIER' && settings?.tableServiceEnabled && <fieldset className="rounded-xl border border-border p-3"><legend className="px-2 text-sm font-semibold">Permissões do salão</legend><p className="mb-3 text-sm text-text-secondary">Ao selecionar uma função, as permissões sugeridas são preenchidas e podem ser ajustadas.</p>
          <div className="grid gap-2 sm:grid-cols-2">{TABLE_PERMISSIONS.map(([value, label]) => <label key={value} className="flex items-center gap-3 rounded-lg bg-background p-3 text-sm"><input type="checkbox" checked={form.permissions.includes(value)} onChange={() => togglePermission(value)}/>{label}</label>)}</div>
        </fieldset>}
        {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}
        <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setFormOpen(false)} disabled={busy} className="mf-button">Cancelar</button><button disabled={busy} className="mf-button mf-button--primary">{busy ? 'Salvando…' : 'Salvar funcionário'}</button></div>
      </form>
    </Dialog>}
    {confirming && <Dialog title="Excluir funcionário" description={'Confirme a exclusão de ' + confirming.name + '. O histórico de operações será preservado.'} onClose={() => { if (!busy) setConfirming(undefined); }}>
      {formError && <p role="alert" className="mb-3 text-sm text-danger">{formError}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={busy} className="mf-button" onClick={() => setConfirming(undefined)}>Cancelar</button><button type="button" disabled={busy} className="mf-button mf-button--danger" onClick={() => void remove(confirming)}>{busy ? 'Excluindo…' : 'Excluir funcionário'}</button></div>
    </Dialog>}
  </section>;
}
