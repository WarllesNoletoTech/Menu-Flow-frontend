import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandLogo } from '../BrandLogo';

export function AuthFrame({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="mf-auth-shell flex min-h-[100dvh] items-center justify-center bg-background px-4 py-5 sm:px-8 sm:py-9">
      <section className="mf-auth-card grid w-full max-w-5xl overflow-hidden rounded-3xl border border-border bg-surface shadow-soft md:grid-cols-[minmax(0,.95fr)_minmax(0,1.2fr)]">
        <aside className="mf-auth-brand relative isolate min-h-[9rem] overflow-hidden bg-sidebar p-5 text-white sm:p-7 md:min-h-[36rem] md:p-9 lg:p-12">
          <div className="pointer-events-none absolute -bottom-[22rem] -right-[15rem] hidden size-[39rem] -rotate-[32deg] rounded-[45%] border-[5rem] border-primary md:block" aria-hidden="true" />
          <div className="relative flex h-full flex-col justify-between">
            <Link href="/" aria-label="Menu Flow — página inicial" className="inline-block rounded-lg md:hidden"><BrandLogo variant="wordmark" tone="dark" priority className="w-44 sm:w-52" /></Link>
            <div className="my-auto hidden py-8 md:block"><BrandLogo variant="full" tone="dark" className="w-full max-w-[280px]" /><p className="mt-6 max-w-[16ch] font-heading text-3xl font-bold leading-tight tracking-tight lg:text-4xl">Seu negócio em movimento.</p></div>
          </div>
        </aside>
        <div className="flex min-w-0 flex-col justify-center p-5 text-text-primary sm:p-8 lg:p-12">
          <Link href="/" className="mb-5 inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-text-secondary hover:text-primary"><ArrowLeft size={17} aria-hidden="true" /> Voltar para o início</Link>
          <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary sm:text-base">{description}</p>
          <div className="mt-7">{children}</div>
        </div>
      </section>
    </main>
  );
}
