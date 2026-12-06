import type { PublicRestaurant } from '../../lib/public-restaurants';
import { RestaurantCard } from './RestaurantCard';

const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4';

export function RestaurantGrid({ restaurants }: { restaurants: PublicRestaurant[] }) {
  return <div className={grid}>{restaurants.map((restaurant) => <RestaurantCard key={restaurant._id} restaurant={restaurant} />)}</div>;
}

export function RestaurantGridSkeleton() {
  return (
    <div className={grid} role="status" aria-label="Carregando estabelecimentos">
      {Array.from({ length: 6 }, (_, index) => <div key={index} aria-hidden="true" className="min-h-64 animate-pulse overflow-hidden rounded-2xl border border-border bg-background"><div className="h-32 bg-border/70" /><div className="space-y-3 p-4"><div className="h-4 w-3/5 rounded-full bg-border/70" /><div className="h-3 w-4/5 rounded-full bg-border/60" /></div></div>)}
    </div>
  );
}
