import { BRAZIL_STATES } from './brazil-states';
export type City = { id: number; name: string };
const collator = new Intl.Collator('pt-BR');
export const normalizeCity = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

export function parseCityOptions(payload: unknown, uf: string): City[] {
  const state = BRAZIL_STATES.find(item => item.uf === uf);
  if (!state || !Array.isArray(payload) || !payload.length || payload.length > 1000) throw new Error('Lista de municípios indisponível.');
  const cities = new Map<number, City>();
  for (const row of payload) {
    if (!Number.isSafeInteger(row?.id) || !/^\d{7}$/.test(String(row.id)) || !String(row.id).startsWith(String(state.id)) || typeof row?.name !== 'string' || !row.name.trim() || row.name.length > 120) throw new Error('Lista de municípios inválida.');
    const name = row.name.trim();
    if (cities.has(row.id) && cities.get(row.id)!.name !== name) throw new Error('Lista de municípios inválida.');
    cities.set(row.id, { id: row.id, name });
  }
  return [...cities.values()].sort((a,b) => collator.compare(a.name,b.name));
}

/** Never remove an existing saved value when data loading fails or provider spelling differs. */
export function cityOptions(cities: readonly City[], saved: string) {
  const current = saved.trim();
  const exact = cities.find(item => item.name === saved);
  const equivalent = !exact && current ? cities.filter(item => normalizeCity(item.name) === normalizeCity(current)) : [];
  const matched = exact || (equivalent.length === 1 ? equivalent[0] : undefined);
  const options = cities.map(item => ({ key: String(item.id), value: item.id === matched?.id ? saved : item.name, label: item.name }));
  if (current && !matched) options.unshift({ key: 'saved-city', value: saved, label: `${current} (cadastrada)` });
  return options;
}
