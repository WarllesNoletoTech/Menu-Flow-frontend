'use client';

import Link from 'next/link';
import { ArrowRight, MapPin, ShoppingBag, Store, UserRound } from 'lucide-react';
import { useAuth } from '../../components/AuthProvider';

const shortcuts = [
  { label: 'Meus pedidos', description: 'Acompanhe seus pedidos e consulte compras anteriores.', href: '/cliente/pedidos', Icon: ShoppingBag },
  { label: 'Meus endereços', description: 'Organize os endereços que você usa para receber pedidos.', href: '/cliente/enderecos', Icon: MapPin },
  { label: 'Minha conta', description: 'Atualize seus dados de contato.', href: '/cliente/conta', Icon: UserRound },
];

export default function Page() {
  const { customerUser } = useAuth();
  const firstName = customerUser?.name.trim().split(/\s+/)[0];

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="grid gap-6 rounded-3xl bg-sidebar p-6 text-white sm:p-9 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-lime">
            <UserRound aria-hidden="true" className="h-5 w-5" />
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{firstName ? `Olá, ${firstName}!` : 'Minha área'}</h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-slate-300 sm:text-base">Veja suas compras, acompanhe entregas e mantenha seu perfil atualizado.</p>
        </div>
        <Link href="/#explorar" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime px-5 text-sm font-extrabold text-[#0F141A] hover:brightness-95">
          <Store aria-hidden="true" className="h-4 w-4" />
          Explorar estabelecimentos
        </Link>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {shortcuts.map(({ label, description, href, Icon }) => (
          <Link key={href} href={href} className="mf-card group flex min-w-0 items-start gap-4 p-5 transition hover:border-success">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-text-primary">{label}</h2>
              <p className="mt-1 text-sm leading-5 text-text-secondary">{description}</p>
            </div>
            <ArrowRight aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-text-secondary transition group-hover:translate-x-1 group-hover:text-success" />
          </Link>
        ))}
      </div>
    </section>
  );
}
