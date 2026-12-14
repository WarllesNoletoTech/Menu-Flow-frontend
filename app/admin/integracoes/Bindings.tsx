import { Copy, Link2, Pencil, Plus, Unlink } from 'lucide-react';
import { type FormEvent, useDeferredValue, useMemo, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Dialog, EmptyState, Pagination, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { bindingLabel } from '../../../lib/logistics-routing';
import { validUuid, type WidgetConfig } from '../../../lib/ifood-widget';
import type { Binding, Integrations, Store } from './useIntegrationData';

const perPage = 10;
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const location = (store: Store) => [store.city, store.state].filter(Boolean).join(' / ');
const searchKey = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const matches = (store: Store, query: string) =>
  searchKey([store.name, store.city, store.state, store.restaurantId, store.merchantId, store.storeName].join(' ')).includes(query);

type Action = { type: 'create' } | { type: 'edit' | 'unlink'; store: Store };

export function Bindings({ stores, resource, rappidex, config }: {
  stores: Store[]; resource: Integrations['stores']; rappidex: Integrations['rappidex']; config?: WidgetConfig;
}) {
  const [query, setQuery] = useState('');
  const keyword = useDeferredValue(searchKey(query));
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState('');
  const logistics = useMemo(() => new Map(rappidex.data?.map(s => [s.restaurantId,s])), [rappidex.data]);
  const available = useMemo(() => stores.filter(store => !store.merchantId), [stores]);
  const filtered = useMemo(() => stores.filter(store => {
    if (filter === 'unlinked' && store.merchantId) return false;
    if (filter === 'linked' && !store.merchantId) return false;
    if (filter === 'enabled' && (!store.merchantId || !store.enabled)) return false;
    if (filter === 'disabled' && (!store.merchantId || store.enabled)) return false;
    return !keyword || matches(store, keyword);
  }).sort((a, b) => Number(Boolean(b.merchantId)) - Number(Boolean(a.merchantId))), [filter, keyword, stores]);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * perPage, current * perPage);

  function saved(result: Binding, name: string) {
    resource.setData(old => old?.map(store => store.restaurantId === result.restaurantId ? { ...store, ...result } : store));
    if (action?.type === 'create') {
      setQuery(result.restaurantId);
      setFilter('all');
      setPage(1);
    }
    setNotice(result.merchantId ? 'Vínculo salvo para ' + name + '.' : 'Loja desvinculada de ' + name + '.');
    setAction(undefined);
    rappidex.retry();
  }

  return <Panel title="Estabelecimentos vinculados"
    description={String(stores.length - available.length) + ' de ' + stores.length + ' estabelecimentos com Merchant ID. Cada ID pertence a uma única loja.'}
    actions={<button type="button" className="mf-button mf-button--primary" disabled={!available.length} onClick={() => setAction({ type: 'create' })}>
      <Plus size={17} /> Cadastrar vínculo
    </button>}>
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,.5fr)]">
      <label className="text-sm font-semibold">Pesquisar estabelecimento
        <input className="field font-normal" type="search" placeholder="Nome, cidade, ID ou Merchant ID" value={query}
          onChange={e => { setQuery(e.target.value); setPage(1); setNotice(''); }} />
      </label>
      <label className="text-sm font-semibold">Situação
        <select className="field font-normal" value={filter} onChange={e => { setFilter(e.target.value); setPage(1); setNotice(''); }}>
          <option value="all">Todas as lojas</option><option value="linked">Com vínculo</option><option value="unlinked">Sem vínculo</option>
          <option value="enabled">Habilitado na loja</option><option value="disabled">Desativado na loja</option>
        </select>
      </label>
    </div>
    {notice && <p className="mt-4 rounded-xl bg-success/10 p-3 text-sm font-semibold text-success" role="status">{notice}</p>}
    {!rows.length ? <EmptyState title={stores.length ? 'Nenhuma loja encontrada' : 'Nenhum estabelecimento cadastrado'}
      description={stores.length ? 'Ajuste a pesquisa ou a situação.' : 'Cadastre um estabelecimento no Menu Flow antes de vinculá-lo.'} /> :
      <table className="my-4 block w-full text-left text-sm xl:table xl:table-fixed">
        <caption className="sr-only">Vínculos entre estabelecimentos do Menu Flow e lojas iFood</caption>
        <thead className="hidden xl:table-header-group"><tr>
          <th className="w-[23%] p-3">Estabelecimento</th><th className="w-[28%] p-3">Loja iFood</th>
          <th className="p-3">Integrações</th><th className="w-44 p-3">Ações</th>
        </tr></thead>
        <tbody className="block divide-y divide-border xl:table-row-group">
          {rows.map(store => {
            const remote=logistics.get(store.restaurantId);
            const local=remote&&remote.ifoodMerchantId===store.merchantId?remote.ifoodRappidexState:undefined;
            const linked = Boolean(store.merchantId);
            return <tr key={store.restaurantId} className="grid gap-3 py-4 sm:grid-cols-2 xl:table-row">
              <td className="xl:p-3">
                <strong className="block">{store.name}</strong>
                <p className="mt-1 text-xs text-text-secondary">{location(store)}</p>
                <p className="mt-1 break-all font-mono text-xs text-text-secondary">{store.restaurantId}</p>
              </td>
              <td className="xl:p-3">
                {linked ? <>
                  <strong>{store.storeName || 'Nome não informado'}</strong>
                  <code className="mt-1 block break-all text-xs text-text-secondary">{store.merchantId}</code>
                  <CopyMerchant merchantId={store.merchantId} />
                </> : <span className="text-text-secondary">Sem vínculo</span>}
              </td>
              <td className="space-y-1 text-xs text-text-secondary xl:p-3">
                <div><BindingStatus store={store} config={config} /></div>
                <p>PDV · {store.pdvEnabled ? store.pdvConfigured ? 'Em homologação' : 'Servidor pendente' : 'Desativado'}</p>
                {store.pdvEnabled && <p>Gestão · {store.pdvManageAll ? 'Todos os pedidos' : 'Somente testes identificados'}</p>}
                <p>Rappidex · {linked?bindingLabel(local):'Sem Merchant ID no Menu Flow'}</p>
                <p>Alteração · {store.updatedAt ? dateTime.format(new Date(store.updatedAt)) : 'Sem registro'}</p>
              </td>
              <td className="xl:p-3">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="mf-button" onClick={() => setAction({ type: 'edit', store })}>
                    {linked ? <><Pencil size={15} />Editar vínculo</> : <><Link2 size={15} />Vincular</>}
                  </button>
                  {linked && <button type="button" className="mf-button mf-button--danger" onClick={() => setAction({ type: 'unlink', store })}>
                    <Unlink size={15} />Desvincular
                  </button>}
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>}
    <Pagination page={current} pages={pages} onPageChange={setPage} label="Paginação de lojas iFood" />
    {action && <BindingDialog action={action} available={available} saved={saved} close={() => setAction(undefined)}
      reload={() => { setAction(undefined); resource.retry(); }} />}
  </Panel>;
}

function BindingStatus({ store, config }: { store: Store; config?: WidgetConfig }) {
  if (!validUuid(store.merchantId)) return <StatusBadge tone="warning">Vínculo pendente</StatusBadge>;
  if (!store.enabled) return <StatusBadge>Desativado na loja</StatusBadge>;
  if (!config || !validUuid(config.widgetId)) return <StatusBadge tone="warning">Widget pendente</StatusBadge>;
  if (!config.enabled) return <StatusBadge>Desativado globalmente</StatusBadge>;
  return <StatusBadge tone="success">Widget habilitado</StatusBadge>;
}

function CopyMerchant({ merchantId }: { merchantId: string }) {
  const [notice, setNotice] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(merchantId); setNotice('ID copiado.'); }
    catch { setNotice('Selecione e copie o ID acima.'); }
  }
  return <>
    <button type="button" className="flex min-h-11 items-center gap-1.5 text-xs font-bold text-success" onClick={copy}>
      <Copy size={14} />Copiar Merchant ID
    </button>
    {notice && <span role="status" className="text-xs">{notice}</span>}
  </>;
}

function BindingDialog({ action, available, saved, close, reload }: {
  action: Action; available: Store[]; saved: (result: Binding, name: string) => void; close: () => void; reload: () => void;
}) {
  const { request } = useDashboard();
  const initial = action.type === 'create' ? undefined : action.store;
  const unlink = action.type === 'unlink';
  const [query, setQuery] = useState('');
  const [id, setId] = useState('');
  const [storeName, setStoreName] = useState(initial?.storeName ?? '');
  const [merchantId, setMerchantId] = useState(initial?.merchantId ?? '');
  const [pdvEnabled, setPdvEnabled] = useState(initial?.pdvEnabled ?? false);
  const [pdvManageAll, setPdvManageAll] = useState(initial?.pdvManageAll ?? false);
  const [enabled, setEnabled] = useState(initial?.enabled ?? false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => available.filter(store => matches(store, searchKey(query))), [available, query]);
  const selected = initial ?? options.find(store => store.restaurantId === id);
  const valid = validUuid(merchantId.trim());
  const title = unlink ? 'Desvincular loja?' : initial?.merchantId ? 'Editar vínculo' : 'Cadastrar vínculo';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !selected || (!unlink && (!valid || !storeName.trim()))) return;
    setBusy(true);
    setError('');
    try {
      const change = unlink ? { enabled: false, unlink: true } : { enabled, pdvEnabled, pdvManageAll: pdvEnabled && pdvManageAll, merchantId: merchantId.trim(), storeName: storeName.trim() };
      const result = await request<Binding>('/restaurants/' + selected.restaurantId + '/integrations/ifood-widget', {
        method: 'PATCH', body: JSON.stringify({ ...change, revision: selected.revision }),
      });
      saved(result, selected.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível alterar o vínculo.');
    } finally { setBusy(false); }
  }

  return <Dialog title={title} onClose={() => { if (!busy) close(); }}>
    <form onSubmit={submit}>
      <fieldset className="space-y-4 text-sm" disabled={busy}>
        {initial ? <div className="rounded-xl bg-background p-3">
          <strong>{initial.name}</strong><p>{location(initial)}</p><code className="break-all text-xs">{initial.restaurantId}</code>
        </div> : <>
          <label className="block font-semibold">Buscar loja sem vínculo
            <input className="field font-normal" type="search" value={query} placeholder="Nome, cidade ou ID"
              onChange={e => { setQuery(e.target.value); setId(''); setPdvManageAll(false); }} />
          </label>
          <label className="block font-semibold">Estabelecimento Menu Flow
            <select className="field font-normal" required value={id} onChange={e => { setId(e.target.value); setPdvManageAll(false); }}>
              <option value="">{options.length ? 'Selecione a loja' : 'Nenhuma loja encontrada'}</option>
              {options.map(store => <option key={store.restaurantId} value={store.restaurantId}>{store.name} · {location(store)} · {store.restaurantId}</option>)}
            </select>
          </label>
          {selected && <p className="break-words">{selected.name} · {location(selected)} · {selected.restaurantId}</p>}
        </>}
        {unlink ? <p>O widget será desativado e o vínculo com <strong>{storeName || merchantId}</strong> será removido do Menu Flow. A loja no iFood e a logística da Rappidex serão mantidas.</p> : <>
          <label className="block font-semibold">Nome da loja iFood
            <input className="field font-normal" required maxLength={120} value={storeName} onChange={e => setStoreName(e.target.value)} />
          </label>
          <label className="block font-semibold">Merchant ID iFood
            <input className="field font-mono font-normal" required value={merchantId} autoComplete="off" spellCheck={false}
              placeholder="UUID da loja no iFood" onChange={e => { setMerchantId(e.target.value); setPdvEnabled(false); setPdvManageAll(false); }} />
          </label>
          {merchantId && !valid && <p role="alert" className="text-danger">Informe um Merchant ID no formato UUID.</p>}
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input type="checkbox" className="size-5" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Widget habilitado nesta loja
          </label>
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input type="checkbox" className="size-5 shrink-0" checked={pdvEnabled} onChange={e => { setPdvEnabled(e.target.checked); setPdvManageAll(false); }} />
            Habilitar o PDV iFood em homologação
          </label>
          {pdvEnabled && <div className="rounded-xl border border-border bg-background p-3">
            <label className="flex min-h-11 items-center gap-2 font-semibold">
              <input type="checkbox" className="size-5 shrink-0" checked={pdvManageAll} disabled={!valid || !selected}
                aria-describedby="pdv-permission" onChange={e => setPdvManageAll(e.target.checked)} />
              Gerenciar todos os pedidos desta loja pelo PDV
            </label>
            <p id="pdv-permission" className="mt-1 text-xs leading-relaxed text-text-secondary">
              Por padrão, só pedidos marcados como teste pelo iFood permitem ações. Ao marcar, o lojista poderá aceitar, preparar e solicitar cancelamento de qualquer pedido deste vínculo, inclusive pedidos reais. Para homologação, confira se o UUID é da loja de teste.
            </p>
          </div>}
          <p className="leading-relaxed text-text-secondary">Confira o ID em Minha loja → Loja no Portal do Parceiro. Este vínculo usa uma loja existente. O lojista autoriza o acesso no widget oficial do iFood.</p>
        </>}
        {error && <div role="alert" className="space-y-2 text-danger"><p>{error}</p>
          <button type="button" className="mf-button" onClick={reload}>Fechar e atualizar vínculos</button>
        </div>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="mf-button" onClick={close}>Cancelar</button>
          <button className={'mf-button ' + (unlink ? 'mf-button--danger' : 'mf-button--primary')}
            disabled={!selected || (!unlink && (!valid || !storeName.trim()))}>
            {busy ? 'Salvando…' : unlink ? 'Confirmar desvinculação' : initial?.merchantId ? 'Salvar alterações' : 'Salvar vínculo'}
          </button>
        </div>
      </fieldset>
    </form>
  </Dialog>;
}
