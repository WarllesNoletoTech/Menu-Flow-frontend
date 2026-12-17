'use client';
import { useState, useEffect, useRef } from 'react';
import { Panel } from '../ui/dashboard';
import { type Props, useTask } from './common';
import {
  type Draft,
  type Flat,
  type Save,
  type Entry,
  amount,
  Editor,
  NewProducts,
  Price,
} from './CatalogForms';
import {
  type Category,
  nextCategory,
  readCategory,
  readSavedItem,
  rememberItem,
  summary,
  saveSelectedPrices,
  saveSelectedStatuses,
} from '../../lib/ifood-catalog';
import { withRequestDeadline } from '../../lib/request-deadline';

type Saved = { id: string; name: string; categoryId: string; menu: string };
type Menu = { catalogId: string; context?: string[]; status?: string };
type Batch = {
  status: string;
  failureCount?: number;
  errors?: unknown[];
  results?: Array<{ result: string }>;
};
const json = (method: string, data: object) => ({ method, body: JSON.stringify(data) });
const normalizeName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function Catalog({ base, store, request, autoLoad = false }: Props & { autoLoad?: boolean }) {
  const { busy, run, feedback } = useTask();
  const [menus, setMenus] = useState<Menu[]>(),
    [menu, setMenu] = useState('');
  const [categories, setCategories] = useState<Category[]>(),
    [category, setCategory] = useState(''),
    [name, setName] = useState('');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [flat, setFlat] = useState<Flat>(),
    [version, setVersion] = useState(0);
  const [saved, setSaved] = useState<Saved>();
  const recent = useRef<Saved | undefined>(undefined);
  const [batch, setBatch] = useState('');
  const current = categories?.find((c) => c.id === category);
  const [query, search] = useState(''),
    [filter, setFilter] = useState('');
  const [quick, setQuick] = useState<{ id: string; value: string }>();
  const needle = normalizeName(query);
  const visibleCategories = needle ? (categories ?? []) : current ? [current] : [];
  const missing = nextCategory(categories ?? [], category, !!needle);
  const incomplete = visibleCategories.find((c) => c.error);
  const waitingForItem = saved && saved.menu === menu && saved.categoryId === category;
  const items = visibleCategories.flatMap((c) =>
    (c.items ?? [])
      .filter((i) => (!filter || i.status === filter) && normalizeName(i.name ?? '').includes(needle))
      .map((i) => ({ ...i, categoryName: c.name, categoryId: c.id })),
  );
  function resetActions() {
    setQuick(undefined);
    setSelected({});
  }
  const editor = useRef<HTMLDivElement>(null);
  // Each editor action reloads the canonical item. Warn before losing another form's draft.
  function discardOthers(keep?: HTMLFormElement) {
    const dirty = Array.from(editor.current?.querySelectorAll('form[data-edited]') ?? []).some(
      (form) => form !== keep,
    );
    return !dirty || confirm('Há alterações sem salvar. Descartar essas alterações e continuar?');
  }
  useEffect(() => {
    if (flat) {
      editor.current?.focus();
      editor.current?.scrollIntoView({ block: 'start' });
    }
  }, [flat]);
  const selectedItems = items.filter((i) => Object.hasOwn(selected, i.id));
  const catalogs = base + '/catalogs';
  const itemPath = base + '/items';
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const session = new AbortController();
    lifetime.current = session;
    return () => session.abort();
  }, []);
  const detail = (id: string) =>
    withRequestDeadline(
      (signal) => request<Flat>(itemPath + '/' + encodeURIComponent(id), { signal, cache: 'no-store' }),
      lifetime.current?.signal,
    );
  // Cancel obsolete reads before they can overwrite a newer selection or an open editor.
  useEffect(() => {
    if (!missing || busy || flat || batch) return;
    const controller = new AbortController();
    const update = (patch: Partial<Category>) => {
      if (controller.signal.aborted) return;
      setCategories((rows) => rows?.map((c) => (c === missing ? { ...c, ...patch, checked: true } : c)));
    };
    const last = recent.current;
    const recentId = last?.menu === menu && last.categoryId === missing.id ? last.id : undefined;
    void readCategory(request, base, missing, controller.signal, recentId).then(
      (items) => update({ items, error: undefined }),
      (error) => update({ error: error instanceof Error ? error.message : 'Falha ao consultar a categoria.' }),
    );
    return () => controller.abort();
  }, [missing, request, base, busy, flat, batch, menu]);
  function showItem(data: Flat, categoryId: string) {
    if (data.item.categoryId && data.item.categoryId !== categoryId)
      throw new Error('A categoria do item mudou. Atualize o cardápio.');
    const row = summary(data);
    setCategories((rows) => rows && rememberItem(rows, categoryId, row));
    setFlat(data);
    setVersion((v) => v + 1);
    setSaved((current) => (current?.id === row.id ? undefined : current));
  }
  async function openSaved(target: Saved) {
    const data = await readSavedItem(() => detail(target.id), lifetime.current!.signal);
    showItem(data, target.categoryId);
  }
  function choose(id: string) {
    setCategory(id);
    resetActions();
    setFlat(undefined);
  }
  async function list(id: string, prefer = '') {
    if (id !== menu) {
      search('');
      setFilter('');
    }
    setMenu(id);
    choose('');
    setCategories(undefined);
    if (!id) return;
    const rows = await request<Category[]>(catalogs + '/' + id + '/categories');
    if (!Array.isArray(rows)) throw new Error('O iFood não retornou as categorias. Atualize o cardápio.');
    setCategories(rows);
    choose(rows.find((c) => c.id === prefer)?.id ?? rows[0]?.id ?? '');
  }
  async function refresh(id = flat?.item.id) {
    if (id) {
      const data = await detail(id);
      showItem(data, data.item.categoryId ?? category);
    } else {
      await list(menu, category);
    }
  }
  async function photo(file?: File) {
    if (!file) return;
    if (file.size >= 5000000) throw new Error('A foto precisa ter menos de 5 MB.');
    const form = new FormData();
    form.append('file', file);
    return (await request<{ imagePath: string }>(base + '/images', { method: 'POST', body: form })).imagePath;
  }
  function create(rows: Draft[], group?: string) {
    void run(async () => {
      const products = [];
      for (const r of rows)
        products.push({
          name: r.name,
          description: r.description,
          price: amount(r.price),
          status: r.status,
          imagePath: await photo(r.file),
        });
      const result =
        group !== undefined && flat
          ? await request<{ id: string }>(
              itemPath + '/' + flat.item.id,
              json('PUT', { name: group, options: products }),
            )
          : await request<{ id: string }>(itemPath, json('POST', { categoryId: category, ...products[0] }));
      if (group !== undefined) {
        await refresh(result.id);
        return 'Grupo enviado e item consultado';
      }
      const target = { id: result.id, categoryId: category, menu, name: products[0].name };
      recent.current = target;
      setSaved(target);
      search('');
      setFilter('');
      resetActions();
      try {
        await openSaved(target);
      } catch {
        throw new Error('O iFood recebeu o cadastro. Consulte o item salvo antes de tentar cadastrar de novo.');
      }
      return 'Item enviado e consultado';
    });
  }
  // The write succeeded. Retry only the read if iFood still returns the previous revision.
  async function verifyEdit(id: string, matches: (data: Flat) => boolean) {
    const data = await readSavedItem(async () => {
      const current = await detail(id);
      if (!matches(current))
        throw new Error('Alteração enviada. O iFood ainda mostra dados diferentes. Recarregue o item antes de repetir.');
      return current;
    }, lifetime.current!.signal);
    showItem(data, data.item.categoryId ?? category);
    return 'Alteração confirmada pelo iFood';
  }
  function edit(row: Draft, productId: string) {
    void run(async () => {
      const id = flat!.item.id;
      const imagePath = await photo(row.file);
      await request(
        itemPath + '/' + id,
        json('PUT', {
          name: row.name,
          description: row.description,
          productId,
          imagePath,
        }),
      );
      return verifyEdit(id, (data) => {
        const product = data.products.find((p) => p.id === productId);
        return (
          product?.name === row.name.trim() &&
          (row.description === undefined || (product.description ?? '') === row.description.trim()) &&
          (!imagePath || product.imagePath === imagePath)
        );
      });
    });
  }
  async function checkBatch(id: string) {
    const result = await request<Batch>(base + '/batch/' + id);
    if (result.status === 'COMPLETED' || ['FAILED', 'CANCELLED', 'ERROR'].includes(result.status)) {
      setBatch('');
      await refresh();
      if (
        result.status !== 'COMPLETED' ||
        result.failureCount ||
        result.errors?.length ||
        result.results?.some((row) => row.result !== 'SUCCESS')
      )
        throw new Error('Lote ' + id + ' com falhas. Confira os dados e os logs antes de repetir.');
      return 'Atualização concluída pelo iFood';
    }
    return 'O iFood ainda está processando. Confira novamente em instantes';
  }
  const patch: Save = (kind, field, changes) => {
    const one = changes.length === 1 ? changes[0] : undefined;
    const target = one
      ? (items.find((i) => i.id === one.id)?.name ??
        flat?.products.find((p) => p.id === flat.options.find((o) => o.id === one.id)?.productId)?.name ??
        'este produto')
      : changes.length + ' itens selecionados';
    const action =
      field === 'price'
        ? 'Alterar o preço de ' + target + (one ? ' para ' + reais.format(one.price!) : '')
        : (changes[0].status === 'AVAILABLE' ? 'Ativar ' : 'Pausar ') + target;
    if (field === 'status' && !discardOthers()) return;
    if (!confirm(action + ' no iFood de ' + store + '?')) return;
    void run(async () => {
      if (changes.length > 100) throw new Error('Selecione até 100 itens por vez.');
      if (kind === 'items' && field === 'status' && !flat) {
        const outcome = await saveSelectedStatuses(changes, async (row) => {
          const result = await request<{ batchId?: string }>(base + '/items/status', json('PATCH', { changes: [row] }));
          if (result.batchId) {
            const batchResult = await request<Batch>(base + '/batch/' + encodeURIComponent(result.batchId));
            if (batchResult.status !== 'COMPLETED' || batchResult.failureCount || batchResult.errors?.length ||
                batchResult.results?.some(r => r.result !== 'SUCCESS'))
              throw new Error('Lote ' + result.batchId + ' ainda não confirmado. Consulte o iFood antes de repetir.');
          }
          setCategories(previous => previous?.map(c => ({ ...c, items: c.items?.map(i =>
            i.id === row.id ? { ...i, status: row.status } : i) })));
          setSelected(previous => { const next = { ...previous }; delete next[row.id]; return next; });
        });
        if (outcome.failed.length) throw new Error(
          outcome.succeeded.length + ' disponibilidade(s) atualizada(s). ' + outcome.failed.length + ' sem confirmação: ' +
          outcome.failed.map(f => (items.find(i => i.id === f.id)?.name ?? f.id) + ': ' + f.message).join('; '));
        return outcome.succeeded.length + ' disponibilidade(s) atualizada(s) no iFood';
      }
      if (changes.length > 1 && kind === 'items' && field === 'price') {
        const outcome = await saveSelectedPrices(changes, async (row) => {
          const result = await request<{ batchId?: string }>(base + '/items/price', json('PATCH', { changes: [row] }));
          if (result.batchId) {
            const batchResult = await request<Batch>(base + '/batch/' + encodeURIComponent(result.batchId));
            if (batchResult.status !== 'COMPLETED' || batchResult.failureCount || batchResult.errors?.length ||
                batchResult.results?.some(r => r.result !== 'SUCCESS'))
              throw new Error('Lote ' + result.batchId + ' ainda não confirmado. Consulte o iFood antes de repetir.');
          }
          setCategories(previous => previous?.map(c => ({ ...c, items: c.items?.map(i =>
            i.id === row.id ? { ...i, price: { ...i.price, value: row.price } } : i) })));
          setSelected(previous => { const next = { ...previous }; delete next[row.id]; return next; });
        });
        if (outcome.failed.length) throw new Error(
          outcome.succeeded.length + ' preço(s) atualizado(s). ' + outcome.failed.length + ' sem confirmação: ' +
          outcome.failed.map(f => (items.find(i => i.id === f.id)?.name ?? f.id) + ': ' + f.message).join('; '));
        return outcome.succeeded.length + ' preços atualizados no iFood';
      }
      const result = await request<{ batchId?: string }>(
        base + '/' + kind + '/' + field,
        json('PATCH', { changes }),
      );
      if (result.batchId) {
        setBatch(result.batchId);
        return checkBatch(result.batchId);
      }
      if (flat && one)
        return verifyEdit(flat.item.id, (data) => {
          const entry = kind === 'items' ? data.item : data.options.find((o) => o.id === one.id);
          return !!entry && (field === 'price' ? entry.price?.value === one.price : entry.status === one.status);
        });
      await refresh();
      return 'Alteração enviada. Confira os dados consultados';
    });
  };
  const bulk = (status?: string) =>
    patch(
      'items',
      status ? 'status' : 'price',
      selectedItems.map((i) =>
        status ? { id: i.id, status } : { id: i.id, productId: i.productId, price: Number(selected[i.id]) },
      ),
    );
  const product = (entry: Entry, option = false) => {
    const match = flat?.products.find((p) => p.id === entry.productId);
    return match ? (
      <Editor key={entry.id} product={match} entry={entry} option={option} save={edit} patch={patch} />
    ) : (
      <p key={entry.id}>Produto não localizado.</p>
    );
  };
  function loadMenus() {
    void run(async () => {
      setMenus(undefined);
      await list('');
      const result = await request<Menu[]>(catalogs);
      setMenus(result);
      if (result.length === 1) await list(result[0].catalogId);
    });
  }
  const started = useRef(false);
  useEffect(() => {
    if (autoLoad && !started.current) {
      started.current = true;
      loadMenus();
    }
  }, [autoLoad]);
  return (
    <div className="space-y-4 text-sm">
      {batch && (
        <p className="break-all rounded-xl border border-border p-3">
          Alteração em processamento no iFood. <span className="text-xs">Referência · {batch}</span>{' '}
          <button disabled={busy} className="mf-button" onClick={() => run(() => checkBatch(batch))}>
            Conferir alteração
          </button>
        </p>
      )}
      <fieldset disabled={busy || !!batch} className="min-w-0 space-y-4">
        {!flat && (
          <Panel
            title={store}
            actions={
              <button className="mf-button" onClick={loadMenus}>
                {autoLoad ? 'Atualizar cardápio' : 'Consultar catálogos'}
              </button>
            }
          >
            {menus?.length === 0 && <p>Nenhum catálogo encontrado para esta loja.</p>}
            {!!menus?.length && (!autoLoad || menus.length > 1) && (
              <label>
                Catálogo
                <select className="field" value={menu} onChange={(e) => run(() => list(e.target.value))}>
                  <option value="">Selecione um catálogo</option>
                  {menus.map((m, index) => (
                    <option key={m.catalogId} value={m.catalogId}>
                      {autoLoad
                        ? 'Cardápio ' +
                          (index + 1) +
                          ' · ' +
                          [m.context]
                            .flat()
                            .map((x) => (x === 'DEFAULT' ? 'Principal' : x))
                            .join(', ') +
                          (m.status === 'AVAILABLE'
                            ? ' · Ativo'
                            : m.status === 'UNAVAILABLE'
                              ? ' · Pausado'
                              : '')
                        : [m.context].flat().join(', ') + ' · ' + m.status + ' · ' + m.catalogId}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {menu && (
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div>
                  <label>
                    Categoria
                    <select
                      className="field"
                      value={category}
                      onChange={(e) => {
                        search('');
                        choose(e.target.value);
                      }}
                    >
                      <option value="" disabled>
                        Selecione uma categoria
                      </option>
                      {categories?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(!autoLoad || !categories || incomplete) && (
                    <button className="mf-button mt-2" onClick={() => run(() => list(menu, category))}>
                      Atualizar categorias e itens
                    </button>
                  )}
                </div>
                <details
                  key={menu + category}
                  className="self-end rounded-xl border border-border p-3"
                  open={!categories?.length}
                >
                  <summary className="cursor-pointer font-semibold">Adicionar categoria</summary>
                  <form
                    className="mt-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(async () => {
                        const result = await request<{ id: string }>(
                          catalogs + '/' + menu + '/categories',
                          json('POST', { name }),
                        );
                        setName('');
                        search('');
                        setFilter('');
                        await list(menu, result?.id);
                        return 'Categoria enviada. Confira a lista';
                      });
                    }}
                  >
                    <label>
                      Nova categoria
                      <input
                        className="field"
                        required
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <button className="mf-button mt-2">Criar categoria</button>
                  </form>
                </details>
              </div>
            )}
          </Panel>
        )}
        {saved && saved.menu === menu && !flat && (
          <div role="status" className="space-y-2 rounded-xl border border-border p-3">
            <strong className="block break-words">{saved.name} · Cadastro enviado ao iFood</strong>
            {busy ? (
              <p>Buscando o item para edição…</p>
            ) : (
              <button className="mf-button mf-button--primary" onClick={() => run(() => openSaved(saved))}>
                Consultar e editar item salvo
              </button>
            )}
          </div>
        )}
        {current && !flat && (
          <Panel
            title={needle ? 'Resultados em todas as categorias' : current.name}
            description="Altere um item ou marque vários para atualizar juntos. As mudanças valem só no iFood."
          >
            <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_auto]">
              <label>
                Buscar em todo o cardápio
                <input
                  className="field"
                  type="search"
                  placeholder="Digite o nome do produto"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    resetActions();
                  }}
                />
              </label>
              <label>
                Mostrar
                <select
                  className="field"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    resetActions();
                  }}
                >
                  <option value="">Todos os itens</option>
                  <option value="AVAILABLE">Ativos</option>
                  <option value="UNAVAILABLE">Pausados</option>
                </select>
              </label>
            </div>
            {missing && <p role="status">Consultando os itens no iFood…</p>}
            {incomplete && (
              <p role="alert" className="mb-3 text-warning">
                {needle ? 'Busca incompleta. ' : 'Não foi possível conferir todos os itens. '}
                {incomplete.error} Use “Atualizar categorias e itens”.
              </p>
            )}
            {!needle && !waitingForItem && (
              <details key={category + version} className="mb-4 rounded-xl border border-border p-3">
                <summary className="cursor-pointer font-bold">Novo item</summary>
                <NewProducts save={create} />
              </details>
            )}
            {!items.length && !missing && !incomplete && !waitingForItem && (
              <p>
                {needle || filter
                  ? 'Nenhum resultado. Confira o nome ou o filtro.'
                  : 'Nenhum item nesta categoria.'}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const item = items.find((i) => i.id === quick?.id);
                if (quick && item)
                  patch('items', 'price', [
                    { id: item.id, productId: item.productId, price: Number(quick.value) },
                  ]);
                else if (selectedItems.length) bulk();
              }}
            >
              {items.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 border-b border-border py-3">
                  <label className="flex min-w-0 grow basis-52 items-center gap-2 break-words">
                    <input
                      type="checkbox"
                      disabled={!!quick}
                      checked={Object.hasOwn(selected, i.id)}
                      onChange={(e) => {
                        const next = { ...selected };
                        if (e.target.checked) next[i.id] = String(i.price?.value ?? '');
                        else delete next[i.id];
                        setSelected(next);
                      }}
                    />
                    <span>
                      <strong className="block break-all">{i.name || 'Item ' + i.id}</strong>
                      {needle && <span className="block text-xs text-text-secondary">{i.categoryName}</span>}
                      {typeof i.price?.value === 'number' ? reais.format(i.price.value) + ' · ' : ''}
                      {i.status === 'AVAILABLE' ? 'Ativo' : i.status === 'UNAVAILABLE' ? 'Pausado' : i.status}
                    </span>
                  </label>
                  {Object.hasOwn(selected, i.id) && (
                    <Price
                      minimum={0.01}
                      label={'Preço de ' + i.name}
                      value={selected[i.id]}
                      onChange={(value) => setSelected({ ...selected, [i.id]: value })}
                    />
                  )}
                  {!selectedItems.length && quick?.id === i.id && (
                    <>
                      <Price
                        minimum={0.01}
                        label="Novo preço (R$)"
                        value={quick.value}
                        onChange={(value) => setQuick({ ...quick, value })}
                      />
                      <button className="mf-button mf-button--primary">Salvar preço</button>
                      <button type="button" className="mf-button" onClick={() => setQuick(undefined)}>
                        Cancelar
                      </button>
                    </>
                  )}
                  {!selectedItems.length && !quick && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="mf-button"
                        onClick={() => setQuick({ id: i.id, value: String(i.price?.value ?? '') })}
                      >
                        Alterar preço
                      </button>
                      {['AVAILABLE', 'UNAVAILABLE'].includes(i.status ?? '') && (
                        <button
                          type="button"
                          className="mf-button"
                          onClick={() =>
                            patch('items', 'status', [
                              { id: i.id, status: i.status === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE' },
                            ])
                          }
                        >
                          {i.status === 'AVAILABLE' ? 'Pausar' : 'Reativar'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="mf-button mf-button--primary"
                        onClick={() =>
                          run(async () => {
                            showItem(await detail(i.id), i.categoryId);
                          })
                        }
                      >
                        Editar e ver complementos
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {!!selectedItems.length && (
                <div className="sticky bottom-3 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2">
                  <strong>{selectedItems.length} selecionado(s)</strong>
                  <button className="mf-button" type="button" onClick={resetActions}>
                    Limpar
                  </button>
                  <button className="mf-button">Atualizar preços</button>
                  <button className="mf-button" type="button" onClick={() => bulk('UNAVAILABLE')}>
                    Pausar selecionados
                  </button>
                  <button className="mf-button" type="button" onClick={() => bulk('AVAILABLE')}>
                    Ativar selecionados
                  </button>
                </div>
              )}
            </form>
          </Panel>
        )}
        {flat && (
          <div
            ref={editor}
            onChangeCapture={(event) => {
              const form = (event.target as HTMLElement).closest('form');
              if (form) form.dataset.edited = 'true';
            }}
            onSubmitCapture={(event) => {
              if (!discardOthers(event.target as HTMLFormElement)) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
            tabIndex={-1}
            className="scroll-mt-28 space-y-3"
          >
            <button
              className="mf-button"
              onClick={() => {
                if (discardOthers()) setFlat(undefined);
              }}
            >
              ← Voltar aos itens
            </button>
            <button
              type="button"
              className="mf-button ml-2"
              onClick={() => {
                if (discardOthers())
                  void run(async () => {
                    await refresh();
                    return 'Item consultado no iFood';
                  });
              }}
            >
              Recarregar item
            </button>
            <Panel
              title="Item e complementos"
              description="Salve cada alteração antes de iniciar outra. As informações serão recarregadas do iFood."
            >
              {flat.item.type !== 'DEFAULT' ? (
                <p>Somente itens padrão podem ser editados aqui.</p>
              ) : (
                <div className="space-y-3" key={flat.item.id + version}>
                  {product(flat.item)}
                  {flat.optionGroups.map((g) => (
                    <div key={g.id} className="space-y-3">
                      <h3 className="font-bold">{g.name}</h3>
                      {g.optionIds?.map((id) => {
                        const opt = flat.options.find((o) => o.id === id);
                        return opt && product(opt, true);
                      })}
                    </div>
                  ))}
                  <details className="rounded-xl border border-border p-3">
                    <summary className="cursor-pointer font-bold">Novo grupo de complementos</summary>
                    <NewProducts group save={create} />
                  </details>
                </div>
              )}
            </Panel>
          </div>
        )}
      </fieldset>
      <div className="sticky bottom-2 z-10 rounded-xl bg-surface shadow-lg [&:has(p)]:p-3">{feedback}</div>
    </div>
  );
}
