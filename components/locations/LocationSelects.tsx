'use client';

import { useEffect, useState } from 'react';
import { apiUrl } from '../../lib/api';
import { BRAZIL_STATES } from '../../lib/brazil-states';
import { PARA_CITIES } from '../../lib/para-cities';
import { City, cityOptions, parseCityOptions } from '../../lib/location-options';

type CityLoad = { uf: string; status: 'loading' | 'ready' | 'error'; cities: City[] };
const para = parseCityOptions(PARA_CITIES, 'PA');

export function LocationSelects({ state, city, onState, onCity }: { state: string; city: string; onState: (value: string) => void; onCity: (value: string) => void }) {
  const uf = state.trim().toUpperCase();
  const knownState = BRAZIL_STATES.some(item => item.uf === uf);
  const [retry, setRetry] = useState(0);
  const [load, setLoad] = useState<CityLoad>({ uf: '', status: 'ready', cities: [] });
  useEffect(() => {
    if (!knownState || uf === 'PA') return;
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 12000);
    setLoad({ uf, status: 'loading', cities: [] });
    void (async () => {
      try {
        const response = await fetch(apiUrl(`/locations/states/${encodeURIComponent(uf)}/cities`), { signal: controller.signal });
        if (!response.ok) throw new Error('Consulta indisponível.');
        const cities = parseCityOptions(await response.json(), uf);
        if (controller.signal.aborted) throw new Error('Consulta interrompida.');
        if (active) setLoad({ uf, status: 'ready', cities });
      } catch {
        if (active) setLoad({ uf, status: 'error', cities: [] });
      } finally { clearTimeout(timeout); }
    })();
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [uf, knownState, retry]);

  // State-scoped results: even before the effect runs, no previous-state options are exposed.
  const current: CityLoad = uf === 'PA' ? { uf, status: 'ready', cities: para } : !knownState ? { uf, status: 'ready', cities: [] } : load.uf === uf ? load : { uf, status: 'loading', cities: [] };
  const options = cityOptions(current.cities, city);
  const loading = current.status === 'loading';
  const failed = current.status === 'error';
  return <>
    <label className="font-bold">Estado
      <select required className="field" value={knownState ? uf : state} onChange={event => onState(event.target.value)}>
        <option value="">Selecione o estado</option>
        {state && !knownState && <option value={state}>{state} (cadastrado)</option>}
        {BRAZIL_STATES.map(item => <option key={item.id} value={item.uf}>{item.name} ({item.uf})</option>)}
      </select>
    </label>
    <div className="min-w-0">
      <label className="block font-bold">Cidade
        <select required disabled={!state} aria-busy={loading} className="field" value={city} onChange={event => onCity(event.target.value)}>
          <option value="">{loading ? 'Carregando municípios…' : failed ? 'Consulta indisponível' : 'Selecione a cidade'}</option>
          {options.map(item => <option key={item.key} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      {loading && <p role="status" className="mt-1 text-xs text-text-secondary">Carregando cidades. A cidade já cadastrada será mantida.</p>}
      {failed && <div role="status" className="mt-1 space-y-1 text-xs text-text-secondary">
        <p>Não foi possível consultar os municípios. {city ? 'Você pode manter a cidade cadastrada ou tentar novamente.' : 'Tente novamente para selecionar uma cidade.'}</p>
        <button type="button" className="mf-button text-xs" onClick={() => { setLoad({ uf, status: 'loading', cities: [] }); setRetry(value => value + 1); }}>Tentar novamente</button>
      </div>}
    </div>
  </>;
}
