'use client';
import { useEffect, useState } from 'react';
export type Draft = { name: string; description?: string; file?: File; price: string; status: string };
export type Entry = { id: string; productId: string; status: string; price?: { value: number } };
export type Product = { id: string; name: string; description?: string; imagePath?: string };
export type Flat = {
  item: Entry & { type: string; categoryId?: string };
  products: Product[];
  options: Entry[];
  optionGroups: { id: string; name: string; optionIds: string[] }[];
};
export type Save = (
  kind: 'items' | 'options',
  field: 'price' | 'status',
  changes: { id: string; productId?: string; price?: number; status?: string }[],
) => void;
const blank = (): Draft => ({ name: '', price: '', status: 'AVAILABLE' });
export function amount(value: string) {
  if (!value.trim() || !Number.isFinite(Number(value)))
    throw new Error('Informe o preço de cada produto selecionado.');
  return Number(value);
}
export function Price({
  value,
  onChange,
  minimum = 0,
  label = 'Preço (R$)',
}: {
  value: string;
  onChange: (n: string) => void;
  minimum?: number;
  label?: string;
}) {
  return (
    <label>
      {label}
      <input
        className="field"
        type="number"
        required
        min={minimum}
        inputMode="decimal"
        step="0.01"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Fields({ value, set, creating }: { value: Draft; set: (d: Draft) => void; creating?: boolean }) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!value.file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(value.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.file]);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label>
        Nome
        <input
          className="field"
          required
          maxLength={100}
          value={value.name}
          onChange={(e) => set({ ...value, name: e.target.value })}
        />
      </label>
      <label className="min-w-0">
        {creating ? 'Foto' : 'Nova foto'} · JPG ou PNG, menos de 5 MB
        <input
          type="file"
          accept="image/jpeg,image/png"
          className="block w-full py-2"
          onChange={(e) => set({ ...value, file: e.target.files?.[0] })}
        />
      </label>
      <label className="sm:col-span-2">
        Descrição (opcional)
        <textarea
          className="field"
          rows={2}
          maxLength={1000}
          value={value.description ?? ''}
          onChange={(e) => set({ ...value, description: e.target.value })}
        />
      </label>
      {preview && (
        <img src={preview} className="h-24 rounded-lg object-contain" alt="Prévia da foto escolhida" />
      )}
      {creating && (
        <>
          <Price value={value.price} onChange={(price) => set({ ...value, price })} />
          <label>
            Disponibilidade
            <select
              className="field"
              value={value.status}
              onChange={(e) => set({ ...value, status: e.target.value })}
            >
              <option value="AVAILABLE">Ativo</option>
              <option value="UNAVAILABLE">Pausado</option>
            </select>
          </label>
        </>
      )}
    </div>
  );
}
export function NewProducts({
  group = false,
  save,
}: {
  group?: boolean;
  save: (rows: Draft[], groupName?: string) => void;
}) {
  const [name, setName] = useState('');
  const [rows, setRows] = useState(() => (group ? [blank(), blank()] : [blank()]));
  return (
    <form
      className="mt-3 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(rows, group ? name : undefined);
      }}
    >
      {group && (
        <label>
          Nome do grupo
          <input
            className="field"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      )}
      {rows.map((r, i) => (
        <div key={i} className="space-y-2">
          {group && <strong>Complemento {i + 1}</strong>}
          <Fields creating value={r} set={(d) => setRows(rows.map((v, j) => (j === i ? d : v)))} />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {group && (
          <>
            <button
              type="button"
              className="mf-button"
              disabled={rows.length >= 50}
              onClick={() => setRows([...rows, blank()])}
            >
              Adicionar complemento
            </button>
            <button
              type="button"
              disabled={rows.length === 1}
              className="mf-button"
              onClick={() => setRows(rows.slice(0, -1))}
            >
              Retirar último
            </button>
          </>
        )}
        <button className="mf-button mf-button--primary">
          {group ? 'Criar grupo e complementos' : 'Criar item no iFood'}
        </button>
      </div>
    </form>
  );
}
export function Editor({
  entry,
  product,
  option,
  save,
  patch,
}: {
  entry: Entry;
  product: Product;
  option?: boolean;
  save: (row: Draft, id: string) => void;
  patch: Save;
}) {
  const [draft, setDraft] = useState<Draft>({
    ...blank(),
    name: product.name,
    description: product.description,
  });
  const [price, setPrice] = useState(String(entry.price?.value ?? ''));
  const kind = option ? 'options' : 'items',
    active = entry.status === 'AVAILABLE';
  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <h4 className="font-bold">
        {option ? 'Complemento' : 'Item'} · {product.name} · {active ? 'Ativo' : 'Pausado'}
      </h4>
      {product.imagePath && (
        <details className="break-all text-xs">
          <summary className="cursor-pointer">Foto cadastrada no iFood</summary>
          {product.imagePath}
        </details>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          save(
            {
              ...draft,
              description: draft.description === product.description ? undefined : draft.description,
            },
            entry.productId,
          );
        }}
      >
        <Fields value={draft} set={setDraft} />
        <button className="mf-button">Salvar dados e foto</button>
      </form>
      <div className="flex flex-wrap items-end gap-2">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            patch(kind, 'price', [{ id: entry.id, productId: entry.productId, price: Number(price) }]);
          }}
        >
          <Price minimum={option ? 0 : 0.01} value={price} onChange={setPrice} />
          <button className="mf-button">Atualizar preço</button>
        </form>
        <button
          className="mf-button"
          onClick={() =>
            patch(kind, 'status', [{ id: entry.id, status: active ? 'UNAVAILABLE' : 'AVAILABLE' }])
          }
        >
          {active ? 'Pausar' : 'Ativar'} {option ? 'complemento' : 'item'}
        </button>
      </div>
    </section>
  );
}
