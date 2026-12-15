'use client';

import { LogIn, Menu } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { UserMenu } from '../auth/UserMenu';
import { BrandLogo } from '../BrandLogo';
import { useAuth } from '../AuthProvider';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { commercialWhatsAppUrl } from '../../lib/whatsapp';

const links = [
  { href: '#recursos', label: 'Recursos' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#explorar', label: 'Explorar lojas' },
  { href: '#contato', label: 'Contato' },
];

export function Header() {
  const mobile = useRef<HTMLDetailsElement>(null);
  const { user, customerUser, loading, customerLoading } = useAuth();
  const demoUrl = commercialWhatsAppUrl(process.env.NEXT_PUBLIC_MENU_FLOW_WHATSAPP);

  function closeMobileMenu() {
    if (mobile.current) mobile.current.open = false;
  }

  return (
    <header className="mf-portal-header relative z-30 border-b border-border bg-white text-sidebar">
      <div className="mx-auto flex min-h-[68px] max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-8 lg:min-h-[94px] lg:px-[3%] xl:px-[5%]">
        <Link href="/" aria-label="Menu Flow — página inicial" className="shrink-0 rounded-md">
          <BrandLogo variant="wordmark" priority className="w-[clamp(8.75rem,15vw,15.5rem)]" />
        </Link>
        <nav aria-label="Menu principal" className="hidden items-center gap-4 text-sm font-semibold xl:flex xl:gap-6">
          {links.map(({ href, label }) => <a key={href} href={href} className="whitespace-nowrap text-text-secondary hover:text-primary">{label}</a>)}
        </nav>
        <div className="order-3 flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:order-none sm:w-auto sm:shrink-0">
          {loading || customerLoading ? <span role="status" aria-label="Verificando sessão" className="h-11 w-24 animate-pulse rounded-full bg-background" /> : customerUser ? <UserMenu audience="customer" /> : user ? <UserMenu audience="staff" /> : (
            <Link href="/login" className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-white px-4 text-sm font-bold text-sidebar hover:border-primary sm:flex-none">
              <LogIn size={17} aria-hidden="true" /> Login
            </Link>
          )}
          <a href={demoUrl ?? '#contato'} target={demoUrl ? '_blank' : undefined} rel={demoUrl ? 'noopener noreferrer' : undefined} className="inline-flex min-h-11 flex-[2] min-w-0 items-center justify-center gap-2 text-center rounded-full bg-lime px-4 text-sm font-bold text-sidebar hover:brightness-95 sm:flex-none">
            {demoUrl && <WhatsAppIcon size={19} />} Solicitar demonstração
          </a>
        </div>
        <details ref={mobile} className="group relative shrink-0 xl:hidden">
            <summary aria-label="Abrir navegação" className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-xl border border-border [&::-webkit-details-marker]:hidden"><Menu size={21} aria-hidden="true" /></summary>
            <nav aria-label="Navegação móvel" className="mf-popover absolute right-0 top-full mt-2 grid w-60 max-w-[calc(100vw-2.5rem)] gap-1 rounded-2xl border border-border bg-white p-2.5 text-sm font-semibold shadow-lg">
              {links.map(({ href, label }) => <a key={href} href={href} onClick={closeMobileMenu} className="rounded-lg px-3 py-3 hover:bg-background">{label}</a>)}
            </nav>
        </details>
      </div>
    </header>
  );
}
