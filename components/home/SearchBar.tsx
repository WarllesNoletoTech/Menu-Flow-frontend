import { Search } from 'lucide-react';

export function SearchBar({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block min-w-0">
      <span className="sr-only">Buscar estabelecimentos</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
      <input type="search" className="h-12 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm font-medium text-text-primary placeholder:text-text-secondary" placeholder="Buscar lojas, restaurantes ou categorias" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
