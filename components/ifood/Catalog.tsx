'use client';
import { useState } from 'react';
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

type Category = { id: string; name: string; items?: (Partial<Entry> & { id: string; name: string })[] };
type Menu = { catalogId: string; context?: string[]; status?: string };
type Batch = {
  status: string;
  failureCount?: number;
  errors?: unknown[];
  results?: Array<{ result: string }>;
};
const json = (method: string, data: object) => ({ method, body: JSON.stringify(data) });
export function Catalog({ base, store, request }: Props) {
  const { busy, run, feedback } = useTask();
  const [menus, setMenus] = useState<Menu[]>(),
    [menu, setMenu] = useState('');
  const [categories, setCategories] = useState<Category[]>(),
    [category, setCategory] = useState(''),
    [name, setName] = useState('');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [flat, setFlat] = useState<Flat>(),
    [version, setVersion] = useState(0);
  const [batch, setBatch] = useState('');
  const current = categories?.find((c) => c.id === category);
  const items = current?.items ?? [];
  const selectedItems = items.filter((i) => Object.hasOwn(selected, i.id));
  const catalogs = base + '/catalogs';
  const itemPath = base + '/items';
  const detail = (id: string) => request<Flat>(itemPath + '/' + id);
  function choose(id: string) {
    setCategory(id);
    setSelected({});
    setFlat(undefined);
  }
  async function list(id: string, prefer = '') {
    setMenu(id);
    choose('');
    setCategories(undefined);
    if (!id) return;
    const rows = await request<Category[]>(catalogs + '/' + id + '/categories');
    setCategories(rows);
    choose(rows.find((c) => c.id === prefer)?.id ?? rows[0]?.id ?? '');
  }
  async function refresh(id = flat?.item.id) {
    await list(menu, category);
    if (id) setFlat(await detail(id));
    setVersion((v) => v + 1);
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
      await refresh(result.id);
      return group !== undefined ? 'Grupo enviado e item consultado' : 'Item enviado e consultado';
    });
  }
  function edit(row: Draft, productId: string) {
    void run(async () => {
      await request(
        itemPath + '/' + flat!.item.id,
        json('PUT', { name: row.name, productId, imagePath: await photo(row.file) }),
      );
      await refresh();
      return 'Nome e foto enviados. Confira os dados consultados';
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
      return 'Lote concluído pelo iFood';
    }
    return 'Lote em processamento. Consulte novamente em instantes';
  }
  const patch: Save = (kind, field, changes) => {
    if (
      !confirm(
        'Alterar ' +
          (field === 'price' ? 'preço' : 'disponibilidade') +
          ' de ' +
          changes.length +
          ' registro(s) de ' +
          store +
          ' no iFood?',
      )
    )
      return;
    void run(async () => {
      if (kind === 'items' && field === 'price') {
        for (const row of changes) if (!row.productId) row.productId = (await detail(row.id)).item.productId;
      }
      const result = await request<{ batchId?: string }>(
        base + '/' + kind + '/' + field,
        json('PATCH', { changes }),
      );
      if (result.batchId) {
        setBatch(result.batchId);
        return checkBatch(result.batchId);
      }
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
  return (
    <div className="space-y-4 text-sm">
      {batch && (
        <p className="break-all rounded-xl border border-border p-3">
          Lote · {batch}{' '}
          <button disabled={busy} className="mf-button" onClick={() => run(() => checkBatch(batch))}>
            Consultar lote
          </button>
        </p>
      )}
      <fieldset disabled={busy || !!batch} className="min-w-0 space-y-4">
        <Panel
          title={store}
          actions={
            <button
              className="mf-button"
              onClick={() =>
                run(async () => {
                  setMenus(undefined);
                  await list('');
                  const result = await request<Menu[]>(catalogs);
                  setMenus(result);
                  if (result.length === 1) await list(result[0].catalogId);
                })
              }
            >
              Consultar catálogos
            </button>
          }
        >
          {menus?.length === 0 && <p>Nenhum catálogo encontrado para esta loja.</p>}
          {!!menus?.length && (
            <label>
              Catálogo
              <select className="field" value={menu} onChange={(e) => run(() => list(e.target.value))}>
                <option value="">Selecione um catálogo</option>
                {menus.map((m) => (
                  <option key={m.catalogId} value={m.catalogId}>
                    {[m.context].flat().join(', ')} · {m.status} · {m.catalogId}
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
                  <select className="field" value={category} onChange={(e) => choose(e.target.value)}>
                    <option value="">Selecione uma categoria</option>
                    {categories?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="mf-button mt-2" onClick={() => run(() => list(menu, category))}>
                  Atualizar categorias e itens
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const result = await request<{ id: string }>(
                      catalogs + '/' + menu + '/categories',
                      json('POST', { name }),
                    );
                    setName('');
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
            </div>
          )}
        </Panel>
        {current && (
          <Panel
            title={current.name}
            description="Selecione os itens para alterar preços ou disponibilidade em lote. Abra um item para editar seus complementos."
          >
            <details key={category + version} className="mb-4 rounded-xl border border-border p-3">
              <summary className="cursor-pointer font-bold">Novo item</summary>
              <NewProducts save={create} />
            </details>
            {!items.length && <p>Nenhum item listado nesta categoria.</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                bulk();
              }}
            >
              {items.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 border-b border-border py-3">
                  <label className="flex flex-1 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Object.hasOwn(selected, i.id)}
                      onChange={(e) => {
                        const next = { ...selected };
                        if (e.target.checked) next[i.id] = String(i.price?.value ?? '');
                        else delete next[i.id];
                        setSelected(next);
                      }}
                    />
                    <span>
                      {i.name} ·{' '}
                      {i.status === 'AVAILABLE' ? 'Ativo' : i.status === 'UNAVAILABLE' ? 'Pausado' : i.status}
                    </span>
                  </label>
                  {Object.hasOwn(selected, i.id) && (
                    <Price
                      label={'Preço de ' + i.name}
                      value={selected[i.id]}
                      onChange={(value) => setSelected({ ...selected, [i.id]: value })}
                    />
                  )}
                  <button
                    type="button"
                    className="mf-button"
                    onClick={() =>
                      run(async () => {
                        setFlat(await detail(i.id));
                        setVersion((v) => v + 1);
                      })
                    }
                  >
                    Abrir item
                  </button>
                </div>
              ))}
              {!!selectedItems.length && (
                <div className="mt-3 flex flex-wrap gap-2">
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
        )}
      </fieldset>
      <div className="sticky bottom-2 z-10 rounded-xl bg-surface shadow-lg [&:has(p)]:p-3">{feedback}</div>
    </div>
  );
}
