'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleAlert, RotateCw, Store } from 'lucide-react';
import { HomeBannerCarousel, type PublicHomeBanner } from './HomeBannerCarousel';
import { CitySelector } from './CitySelector';
import { SearchBar } from './SearchBar';
import { RestaurantGrid, RestaurantGridSkeleton } from '../restaurants/RestaurantGrid';
import { apiUrl } from '../../lib/api';
import type { City, EstablishmentTypeOption, RestaurantPage } from '../../lib/public-restaurants';

const CITY_KEY = 'menu-flow.selected-city';

export function Discovery() {
  const [cities, setCities] = useState<City[]>([]);
  const [types, setTypes] = useState<EstablishmentTypeOption[]>([]);
  const [banners, setBanners] = useState<PublicHomeBanner[]>([]);
  const [city, setCity] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [type, setType] = useState('');
  const [result, setResult] = useState<RestaurantPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersError, setFiltersError] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [statusRefresh, setStatusRefresh] = useState(0);

  useEffect(() => {
    try { setCity(localStorage.getItem(CITY_KEY) || ''); } catch { /* Storage may be disabled. */ }
    void fetch(apiUrl('/public/home-banners'), { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => setBanners(data as PublicHomeBanner[]))
      .catch(() => setBanners([]));
    void Promise.all([fetch(apiUrl('/public/cities')), fetch(apiUrl('/public/establishment-types'))])
      .then(async ([citiesResponse, typesResponse]) => {
        if (!citiesResponse.ok || !typesResponse.ok) throw new Error();
        setCities(await citiesResponse.json() as City[]);
        setTypes(await typesResponse.json() as EstablishmentTypeOption[]);
      })
      .catch(() => setFiltersError('Não foi possível carregar todos os filtros.'));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const timer = window.setInterval(() => setStatusRefresh((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: '12' });
    const [selectedCity, state] = city.split('|');
    if (selectedCity) params.set('city', selectedCity);
    if (state) params.set('state', state);
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (openOnly) params.set('open', 'true');
    if (type) params.set('type', type);
    setLoading(true);
    setError('');
    void fetch(apiUrl(`/public/establishments?${params}`), { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json() as RestaurantPage;
        if (controller.signal.aborted) return;
        if (data.pagination.pages > 0 && page > data.pagination.pages) setPage(data.pagination.pages);
        setResult(data);
      })
      .catch(() => { if (!controller.signal.aborted) setError('Não foi possível carregar os estabelecimentos.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [city, debouncedSearch, openOnly, type, page, statusRefresh]);

  function selectCity(value: string) {
    setCity(value); setPage(1);
    try {
      if (value) localStorage.setItem(CITY_KEY, value);
      else localStorage.removeItem(CITY_KEY);
    } catch { /* Storage may be disabled. */ }
  }

  const selectedName = city.split('|')[0];
  const selectedType = types.find((item) => item.slug === type);
  const heading = selectedType
    ? selectedName ? `${selectedType.name} em ${selectedName}` : selectedType.name
    : selectedName ? `Estabelecimentos em ${selectedName}` : 'Todos os estabelecimentos';

  return (
    <section id="explorar" aria-labelledby="directory-title" className="scroll-mt-6 border-y border-border bg-surface">
      <div className="mx-auto w-full max-w-[1440px] px-5 py-12 sm:px-8 lg:px-[5%] lg:py-20">
        <div className="flex items-start justify-between gap-4 sm:items-end">
          <div>
            <h2 id="directory-title" className="text-balance text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Encontre sua próxima parada.</h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-text-secondary">Explore estabelecimentos, consulte cardápios e faça seu pedido direto com a loja.</p>
          </div>
          <Store className="hidden size-9 shrink-0 text-primary sm:block" aria-hidden="true" />
        </div>
        <HomeBannerCarousel banners={banners} />

        <div className="mt-7 rounded-2xl border border-border bg-background p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(9rem,15rem)_1fr]">
            <CitySelector cities={cities} value={city} onChange={selectCity} />
            <SearchBar value={search} onChange={setSearch} />
          </div>
          {filtersError && <p role="status" className="mt-3 text-sm text-text-secondary">{filtersError}</p>}
          <div className="scrollbar-none -mx-1 mt-4 overflow-x-auto px-1" aria-label="Filtrar por tipo">
            <div className="flex min-w-max gap-2 pb-1 md:min-w-0 md:flex-wrap">
              {[{ id: 'all', name: 'Todos', slug: '' }, ...types].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => { setType(option.slug); setPage(1); }}
                  aria-pressed={type === option.slug}
                  className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition ${type === option.slug ? 'border-transparent bg-lime text-sidebar' : 'border-border bg-surface text-text-primary hover:border-primary/50'}`}
                >
                  {option.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">{heading}</h3>
            {result && !loading && <p className="mt-1 text-sm text-text-secondary" aria-live="polite">{result.pagination.total} {result.pagination.total === 1 ? 'estabelecimento encontrado' : 'estabelecimentos encontrados'}</p>}
          </div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-text-primary">
            <input type="checkbox" className="size-4 accent-primary" checked={openOnly} onChange={(event) => { setOpenOnly(event.target.checked); setPage(1); }} />
            Abertos agora
          </label>
        </div>
        <div className="mt-5" aria-busy={loading}>
          {error ? (
            <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-8 text-center text-danger">
              <CircleAlert className="mx-auto size-6" aria-hidden="true" />
              <p className="mt-3 font-semibold">{error}</p>
              <button type="button" onClick={() => setStatusRefresh((value) => value + 1)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-danger/30 px-4 text-sm font-semibold"><RotateCw size={16} aria-hidden="true" /> Tentar novamente</button>
            </div>
          ) : loading ? <RestaurantGridSkeleton /> : result?.items.length ? (
            <>
              <RestaurantGrid restaurants={result.items} />
              {result.pagination.pages > 1 && (
                <nav aria-label="Páginas dos estabelecimentos" className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-40"><ArrowLeft size={16} aria-hidden="true" /> Anterior</button>
                  <span className="text-sm font-semibold text-text-secondary">Página {page} de {result.pagination.pages}</span>
                  <button disabled={page >= result.pagination.pages} onClick={() => setPage((value) => value + 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-40">Próxima <ArrowRight size={16} aria-hidden="true" /></button>
                </nav>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-background px-5 py-9 text-center">
              <Store className="mx-auto size-7 text-primary" aria-hidden="true" /><h4 className="mt-3 text-lg font-bold text-text-primary">Nenhum estabelecimento encontrado</h4><p className="mt-2 text-sm text-text-secondary">Tente outra busca ou ajuste os filtros.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
