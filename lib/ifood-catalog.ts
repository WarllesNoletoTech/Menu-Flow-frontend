import { withRequestDeadline } from './request-deadline';

type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;
export type CatalogRow = {
  id: string;
  name: string;
  productId?: string;
  status?: string;
  price?: { value: number };
};
export type Category = { id: string; name: string; items?: CatalogRow[]; checked?: boolean; error?: string };
type Detail = {
  item: Omit<CatalogRow, 'name'> & { categoryId?: string };
  products: { id: string; name: string }[];
};

export function summary(detail: Detail): CatalogRow {
  const { id, productId, status, price } = detail.item;
  const name = detail.products.find((p) => p.id === productId)?.name;
  if (!name) throw new Error('O iFood ainda não informou o nome do produto.');
  return { id, productId, status, price, name };
}

export function rememberItem(rows: Category[], categoryId: string, item: CatalogRow) {
  return rows.map((row) => {
    if (row.id !== categoryId) return row;
    const items = new Map((row.items ?? []).map((i) => [i.id, i]));
    items.set(item.id, item);
    return { ...row, items: [...items.values()] };
  });
}

// Load only the selected category. A global search also fills gaps in the overview, one at a time.
export function nextCategory(rows: Category[], selected: string, searchAll: boolean) {
  const current = rows.find((c) => c.id === selected);
  if (current && !current.checked) return current;
  if (searchAll && !rows.some((c) => c.error)) return rows.find((c) => !c.checked && !c.items?.length);
}

export async function readCategory(
  request: Requester,
  base: string,
  row: Category,
  signal: AbortSignal,
  recentId?: string,
) {
  const get = <T>(path: string) =>
    withRequestDeadline((s) => request<T>(base + path, { signal: s, cache: 'no-store' }), signal);
  const direct = await get<CatalogRow[]>('/categories/' + encodeURIComponent(row.id) + '/items');
  if (!Array.isArray(direct)) throw new Error('O iFood não retornou os itens desta categoria.');
  const items = new Map((row.items ?? []).map((i) => [i.id, i]));
  for (const item of direct) {
    const before = items.get(item.id);
    items.set(item.id, { ...before, ...item, name: item.name || before?.name || '' });
  }
  // A newly created item may be absent from both lists on a manual refresh.
  // Recheck its detail instead of reusing a potentially stale copy.
  if (recentId && !items.has(recentId)) {
    const flat = await get<Detail>('/items/' + encodeURIComponent(recentId));
    if (flat.item.id === recentId && flat.item.categoryId === row.id) items.set(recentId, summary(flat));
  }
  // Only incomplete rows need a separate lookup. Bound the cost of missing product names.
  const unnamed = [...items.values()].filter((i) => !i.name);
  for (const item of unnamed.slice(0, 8)) {
    try {
      const flat = await get<Detail>('/items/' + encodeURIComponent(item.id));
      if (flat.item.id === item.id && (!flat.item.categoryId || flat.item.categoryId === row.id))
        items.set(item.id, summary(flat));
    } catch {
      if (signal.aborted) throw signal.reason;
      break;
    }
  }
  return [...items.values()];
}

// Only retry reads. The PUT to iFood has already succeeded.
export async function readSavedItem<T>(read: () => Promise<T>, signal: AbortSignal): Promise<T> {
  const delays = [1500, 4000];
  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw signal.reason;
    const delay = delays[attempt - 1];
    if (delay)
      await new Promise<void>((resolve, reject) => {
        const abort = () => {
          clearTimeout(timer);
          reject(signal.reason);
        };
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', abort);
          resolve();
        }, delay);
        signal.addEventListener('abort', abort, { once: true });
      });
    try {
      return await read();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (
        attempt >= delays.length ||
        signal.aborted ||
        (status && status < 500 && status !== 404) ||
        /iFood HTTP (?!404)4\d\d/.test(String(error))
      )
        throw error;
    }
  }
}

// Use the individual item contract for each selected price; never replay a write.
export async function saveSelectedPrices(
  changes: { id: string; price?: number }[],
  save: (row: { id: string; price: number }) => Promise<void>,
) {
  if (!changes.length || changes.length > 100 || new Set(changes.map(c => c.id)).size !== changes.length ||
      changes.some(c => !c.id || typeof c.price !== 'number' || !Number.isFinite(c.price) ||
        c.price < 0.01 || !Number.isSafeInteger(Math.round(c.price * 100)) || Number(c.price.toFixed(2)) !== c.price))
    throw new Error('Informe preços válidos para todos os produtos selecionados.');
  const succeeded: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const row of changes) {
    try {
      await save({ id: row.id, price: row.price! });
      succeeded.push(row.id);
    } catch (error) {
      failed.push({ id: row.id, message: error instanceof Error ? error.message : 'Falha na atualização.' });
    }
  }
  return { succeeded, failed };
}

// Validate the entire selection before any write, then isolate each result.
export async function saveSelectedStatuses(
  changes: { id: string; status?: string }[],
  save: (row: { id: string; status: string }) => Promise<void>,
) {
  if (!changes.length || changes.length > 100 || new Set(changes.map(c => c.id)).size !== changes.length ||
      changes.some(c => !c.id || !['AVAILABLE', 'UNAVAILABLE'].includes(c.status ?? '')))
    throw new Error('Seleção ou disponibilidade inválida.');
  const succeeded: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const row of changes) {
    try {
      await save({ id: row.id, status: row.status! });
      succeeded.push(row.id);
    } catch (error) {
      failed.push({ id: row.id, message: error instanceof Error ? error.message : 'Falha na atualização.' });
    }
  }
  return { succeeded, failed };
}
