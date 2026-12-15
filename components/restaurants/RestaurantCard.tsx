import { ArrowUpRight, MapPin, Store } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { PublicRestaurant } from '../../lib/public-restaurants';
import { legacyEstablishmentLabel } from '../../lib/public-restaurants';

export function RestaurantCard({ restaurant }: { restaurant: PublicRestaurant }) {
  const name = restaurant.tradeName || restaurant.name;
  const badge = restaurant.isOpenNow ? 'Aberto agora' : restaurant.businessHoursConfigured ? 'Fechado' : 'Horário não informado';
  const desktopBanner = restaurant.bannerDesktopUrl || restaurant.bannerUrl || restaurant.bannerMobileUrl;
  const mobileBanner = restaurant.bannerMobileUrl || desktopBanner;
  const location = [restaurant.city, restaurant.state].filter(Boolean).join(' - ');
  const category = restaurant.establishmentTypeName ?? legacyEstablishmentLabel(restaurant.establishmentType);
  const isRestaurant = restaurant.establishmentType === 'RESTAURANT';

  return (
    <article className="mf-store-card group min-w-0 overflow-hidden rounded-[20px] border border-border bg-surface shadow-sm transition hover:border-primary/35 hover:shadow-soft">
      <Link href={`/${restaurant.slug}`} className="flex h-full flex-col focus-visible:outline-offset-[-3px]">
        <div className="relative aspect-[16/8] overflow-hidden bg-[var(--mf-mint)]">
          {desktopBanner ? (
            <picture className="block h-full w-full">
              {mobileBanner && <source media="(max-width: 639px)" srcSet={mobileBanner} />}
              <img src={desktopBanner} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.025]" />
            </picture>
          ) : <Store className="absolute inset-0 m-auto size-14 text-primary/50" strokeWidth={1.25} aria-hidden="true" />}
          <span className={`absolute right-3 top-3 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ${restaurant.isOpenNow ? 'bg-[var(--mf-mint)] text-primary' : 'bg-white text-text-secondary'}`}>
            <span className={`size-1.5 shrink-0 rounded-full ${restaurant.isOpenNow ? 'bg-primary' : 'bg-[#697885]'}`} aria-hidden="true" />{badge}
          </span>
        </div>
        <div className="relative flex min-w-0 flex-1 flex-col px-4 pb-4 pt-9 sm:px-5 sm:pb-5">
          <span className="absolute -top-6 left-4 grid size-[3.25rem] place-items-center overflow-hidden rounded-xl border-[3px] border-surface bg-sidebar text-lg font-bold text-white shadow-sm sm:left-5">
            {restaurant.logoUrl ? <Image src={restaurant.logoUrl} alt="" fill sizes="52px" className="object-cover" /> : name.charAt(0)}
          </span>
          <p className="text-xs font-semibold text-primary">{category}</p>
          <h4 className="mt-1 break-words text-lg font-bold tracking-tight text-text-primary">{name}</h4>
          {restaurant.restaurantCategories?.length ? <p className="mt-1 line-clamp-1 text-xs font-medium text-text-secondary">{restaurant.restaurantCategories.slice(0, 2).join(' · ')}</p> : null}
          {restaurant.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-secondary">{restaurant.description}</p>}
          <div className="mt-auto pt-4">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-t border-border pt-3 text-xs sm:text-sm">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-text-secondary"><MapPin className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">{location || 'Localização não informada'}</span></span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-primary">{isRestaurant ? 'Ver cardápio' : 'Ver produtos'}<ArrowUpRight size={15} aria-hidden="true" /></span>
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
}
