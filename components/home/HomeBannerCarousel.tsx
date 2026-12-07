'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiUrl } from '../../lib/api';
const imageSrc = (value: string) => value.startsWith('/public/home-banners/') ? apiUrl(value) : value;

export type PublicHomeBanner = { id: string; title?: string; description?: string; desktopImageUrl: string; mobileImageUrl: string; targetUrl?: string | null };

export function HomeBannerCarousel({ banners }: { banners: PublicHomeBanner[] }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);

  useEffect(() => { if (current >= banners.length) setCurrent(0); }, [banners.length, current]);
  useEffect(() => {
    if (paused || interacting || banners.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setCurrent((value) => (value + 1) % banners.length), 5000);
    return () => window.clearInterval(timer);
  }, [banners.length, interacting, paused]);

  if (!banners.length) return null;
  const banner = banners[current] ?? banners[0];
  const picture = (
    <picture className="block h-full w-full">
      <source media="(max-width: 767px)" srcSet={imageSrc(banner.mobileImageUrl || banner.desktopImageUrl)} />
      <img src={imageSrc(banner.desktopImageUrl)} alt={banner.title || 'Banner promocional Menu Flow'} draggable={false} className="h-full w-full object-cover" />
    </picture>
  );
  const move = (direction: number) => { setPaused(true); setCurrent((value) => (value + direction + banners.length) % banners.length); };
  const linkEvents = { onClick: () => setPaused(true) };
  const campaign = banner.targetUrl
    ? banner.targetUrl.startsWith('/')
      ? <Link href={banner.targetUrl} aria-label={banner.title || 'Abrir campanha'} className="block h-full w-full cursor-pointer" {...linkEvents}>{picture}</Link>
      : <a href={banner.targetUrl} target="_blank" rel="noopener noreferrer" aria-label={banner.title || 'Abrir campanha'} className="block h-full w-full cursor-pointer" {...linkEvents}>{picture}</a>
    : picture;

  return (
    <section aria-label="Campanhas em destaque" onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)} onFocus={() => setInteracting(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }} className="mt-6">
      <div className="relative aspect-[5/6] overflow-hidden rounded-2xl border border-border bg-background md:aspect-[16/6] lg:aspect-[16/5]">
        {campaign}
        {banners.length > 1 && <>
          <button type="button" aria-label="Banner anterior" onClick={() => move(-1)} className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/75 sm:left-4"><ChevronLeft size={22} aria-hidden="true" /></button>
          <button type="button" aria-label="Próximo banner" onClick={() => move(1)} className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/75 sm:right-4"><ChevronRight size={22} aria-hidden="true" /></button>
          <button type="button" aria-label={paused ? 'Reproduzir banners' : 'Pausar banners'} onClick={() => setPaused((value) => !value)} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/75 sm:right-4 sm:top-4">{paused ? <Play size={16} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}</button>
          <div className="absolute bottom-2 left-1/2 flex max-w-[calc(100%-1rem)] -translate-x-1/2 gap-0.5 overflow-x-auto rounded-full bg-black/60 px-1 sm:bottom-4">
            {banners.map((item, index) => <button key={item.id} type="button" aria-label={`Exibir banner ${index + 1}`} aria-current={index === current} onClick={() => { setPaused(true); setCurrent(index); }} className="grid size-9 shrink-0 place-items-center"><span className={`h-2 rounded-full transition-all ${index === current ? 'w-5 bg-lime' : 'w-2 bg-white/75'}`} aria-hidden="true" /></button>)}
          </div>
        </>}
      </div>
    </section>
  );
}
