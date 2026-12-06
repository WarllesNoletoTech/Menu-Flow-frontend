import { ChevronDown, MapPin } from 'lucide-react';
import type { City } from '../../lib/public-restaurants';

export function CitySelector({ cities, value, onChange }: { cities: City[]; value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block min-w-0">
      <span className="sr-only">Selecionar cidade</span>
      <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" aria-hidden="true" />
      <select className="h-12 w-full appearance-none rounded-xl border border-border bg-surface pl-9 pr-9 text-sm font-semibold text-text-primary" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Todas as cidades</option>
        {cities.map((city) => <option key={`${city.city}-${city.state}`} value={`${city.city}|${city.state}`}>{city.city} - {city.state} ({city.count})</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
    </label>
  );
}
