'use client';

import { Building2, CheckCircle2, CirclePause, Layers3, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { ChartCard } from '../../../components/ui/charts';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, StatusBadge } from '../../../components/ui/dashboard';

type Item = { id: string; name: string; slug: string; active: boolean; sortOrder: number; usageCount: number };
type FormState = { name: string; active: boolean; sortOrder: number };

const initialForm: FormState = { name: '', active: true, sortOrder: 0 };

export default function EstablishmentTypesPage() {
  const { request } = useDashboard();
  const [items, setItems] = useState<Item[]>();
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<Item | null>();
  const [deleting, setDeleting] = useState<Item>();
  const [form, setForm] = useState<FormState>(initialForm);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setItems(await request<Item[]>('/establishment-types'));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Não foi possível carregar os tipos.');
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);

  function open(item?: Item) {
    setEditing(item ?? null);
    setForm(item ? { name: item.name, active: item.active, sortOrder: item.sortOrder } : initialForm);
    setActionError('');
  }

  function close() {
    if (!busy) {
      setEditing(undefined);
      setDeleting(undefined);
      setActionError('');
    }
  }

  async function mutate(path: string, method: string, body?: Partial<FormState>) {
    if (busy) return;
    setBusy(true);
    setActionError('');
    try {
      await request(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) });
      setEditing(undefined);
      setDeleting(undefined);
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Não foi possível concluir a operação.');
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate(editing ? `/establishment-types/${editing.id}` : '/establishment-types', editing ? 'PATCH' : 'POST', form);
  }

  const loaded = !loading && !loadError ? items : undefined;
  const term = filter.trim().toLocaleLowerCase('pt-BR');
  const shown = loaded?.filter((item) => `${item.name} ${item.slug}`.toLocaleLowerCase('pt-BR').includes(term));
  const active = loaded?.filter((item) => item.active).length;
  const inUse = loaded?.filter((item) => item.usageCount > 0) ?? [];
  const distribution = [...inUse].sort((first, second) => second.usageCount - first.usageCount).slice(0, 8)
    .map(({ name, usageCount }) => ({ label: name, value: usageCount }));

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Tipos de estabelecimento"
        description="Organize os segmentos disponíveis no cadastro de lojas e nos filtros do portal."
        actions={<button type="button" className="mf-button mf-button--primary" disabled={busy} onClick={() => open()}><Plus aria-hidden size={19} /> Novo tipo</button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <MetricCard label="Tipos cadastrados" value={loaded?.length ?? '—'} icon={<Layers3 size={19} />} />
        <MetricCard label="Ativos" value={active ?? '—'} icon={<CheckCircle2 size={19} />} detail="Disponíveis no portal" />
        <MetricCard label="Inativos" value={loaded && active !== undefined ? loaded.length - active : '—'} icon={<CirclePause size={19} />} />
        <MetricCard label="Em uso" value={loaded ? inUse.length : '—'} icon={<Building2 size={19} />} detail="Tipos com lojas vinculadas" />
      </div>

      {distribution.length > 0 && (
        <ChartCard title="Estabelecimentos por tipo" description="Até oito segmentos com mais estabelecimentos vinculados." data={distribution} />
      )}

      <section className="mf-card" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
          <div>
            <h2 className="text-lg font-bold">Segmentos cadastrados</h2>
            {loaded && <p className="mt-1 text-sm text-text-secondary">{shown?.length ?? 0} de {loaded.length} tipos</p>}
          </div>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Buscar tipo de estabelecimento</span>
            <Search aria-hidden size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input className="field !mt-0 !pl-10" placeholder="Buscar por nome ou endereço" value={filter} onChange={(event) => setFilter(event.target.value)} />
          </label>
        </div>

        {actionError && editing === undefined && !deleting && <p role="alert" className="m-4 rounded-xl border border-danger/30 p-3 text-sm text-danger">{actionError}</p>}

        {loading ? (
          <div className="p-5"><LoadingState label="Carregando tipos" /></div>
        ) : loadError ? (
          <div className="p-5"><ErrorState description={loadError} retry={() => void load()} /></div>
        ) : !shown?.length ? (
          <div className="p-5">
            <EmptyState
              title={term ? 'Nenhum segmento corresponde à busca' : 'Nenhum tipo cadastrado'}
              description={term ? 'Use outro termo para localizar um segmento.' : 'Cadastre um tipo para organizar os estabelecimentos da plataforma.'}
              action={!term && <button type="button" className="mf-button mf-button--primary" onClick={() => open()}><Plus aria-hidden size={18} /> Novo tipo</button>}
            />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((item) => (
              <li key={item.id} className="grid min-w-0 gap-4 p-4 sm:p-5 xl:grid-cols-[minmax(180px,1.4fr)_minmax(200px,1fr)_auto] xl:items-center">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-background text-primary"><Layers3 aria-hidden size={18} /></span>
                  <div className="min-w-0">
                    <h3 className="break-words font-bold">{item.name}</h3>
                    <p className="break-all text-sm text-text-secondary">/{item.slug}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Ativo' : 'Inativo'}</StatusBadge>
                  <span className="text-sm text-text-secondary">{item.usageCount} {item.usageCount === 1 ? 'estabelecimento' : 'estabelecimentos'}</span>
                  <span className="text-sm text-text-secondary">Ordem {item.sortOrder}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="mf-button" disabled={busy} onClick={() => open(item)}><Pencil aria-hidden size={15} /> Editar</button>
                  <button type="button" className="mf-button" disabled={busy} onClick={() => void mutate(`/establishment-types/${item.id}`, 'PATCH', { active: !item.active })}>{item.active ? 'Desativar' : 'Ativar'}</button>
                  <button type="button" className="mf-button" disabled={busy} onClick={() => {
                    setActionError('');
                    if (item.usageCount) setActionError(`O tipo ${item.name} está em uso em ${item.usageCount} estabelecimento(s). Desative o tipo para retirá-lo dos novos cadastros.`);
                    else setDeleting(item);
                  }}><Trash2 aria-hidden size={15} /> Excluir</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing !== undefined && (
        <Dialog title={editing ? 'Editar tipo de estabelecimento' : 'Novo tipo de estabelecimento'} onClose={close}>
          <form onSubmit={save} className="space-y-4">
            {actionError && <p role="alert" className="rounded-xl border border-danger/30 p-3 text-sm text-danger">{actionError}</p>}
            <label className="block text-sm font-semibold">Nome<input autoFocus required className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">
                Situação
                <select className="field" value={form.active ? 'active' : 'inactive'} onChange={(event) => setForm({ ...form, active: event.target.value === 'active' })}>
                  <option value="active">Ativo</option><option value="inactive">Inativo</option>
                </select>
              </label>
              <label className="block text-sm font-semibold">Ordem de exibição<input required min="0" type="number" className="field" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })} /></label>
            </div>
            <footer className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <button type="button" className="mf-button" disabled={busy} onClick={close}>Cancelar</button>
              <button type="submit" className="mf-button mf-button--primary" disabled={busy}>{busy ? 'Salvando…' : editing ? 'Salvar alterações' : 'Cadastrar tipo'}</button>
            </footer>
          </form>
        </Dialog>
      )}

      {deleting && (
        <Dialog title="Excluir tipo de estabelecimento?" description={deleting.name} onClose={close}>
          {actionError && <p role="alert" className="mb-3 rounded-xl border border-danger/30 p-3 text-sm text-danger">{actionError}</p>}
          <p className="text-sm leading-6 text-text-secondary">O tipo será excluído do cadastro da plataforma.</p>
          <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="mf-button" disabled={busy} onClick={close}>Voltar</button>
            <button type="button" className="mf-button mf-button--danger" disabled={busy} onClick={() => void mutate(`/establishment-types/${deleting.id}`, 'DELETE')}>{busy ? 'Excluindo…' : 'Excluir tipo'}</button>
          </footer>
        </Dialog>
      )}
    </section>
  );
}
