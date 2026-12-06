import { ArrowLeft, ArrowUpRight, FileText, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandLogo } from '../BrandLogo';

const legalLinks = [
  { href: '/politica-de-privacidade', label: 'Política de Privacidade' },
  { href: '/termos-de-uso', label: 'Termos de Uso' },
  { href: '/exclusao-de-dados', label: 'Exclusão de Dados' },
] as const;

export const LEGAL_CONTACT_EMAIL = 'menuflow09@gmail.com';

export function ContactEmail() {
  return <a className="break-all font-semibold text-primary underline underline-offset-4 hover:text-primary-hover" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>;
}

export function LegalPage({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-[72px] w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Link href="/" aria-label="Voltar ao início do Menu Flow" className="w-fit rounded-lg"><BrandLogo variant="wordmark" className="w-36 sm:w-48" /></Link>
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold hover:border-primary/45 sm:text-sm"><ArrowLeft size={16} aria-hidden="true" /> Voltar ao início</Link>
        </div>
      </header>

      <section className="bg-sidebar px-5 py-9 text-white sm:px-8 sm:py-12">
        <div className="mx-auto max-w-5xl">
          <p className="flex items-center gap-2 text-sm font-semibold text-lime"><ShieldCheck size={19} aria-hidden="true" /> Transparência e proteção de dados</p>
          <h1 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[color:var(--mf-silver)] sm:text-base">{summary}</p>
          <p className="mt-4 text-xs text-[color:var(--mf-silver)]">Última atualização em <time dateTime="2026-11-08">8 de novembro de 2026</time>.</p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-8 sm:px-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:py-12">
        <aside>
          <nav aria-label="Documentos legais" className="rounded-2xl border border-border bg-surface p-2 lg:sticky lg:top-6">
            {legalLinks.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={label === title ? 'page' : undefined} className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ${label === title ? 'bg-background text-primary' : 'hover:bg-background'}`}>
                <FileText size={16} className="shrink-0" aria-hidden="true" />{label}
              </Link>
            ))}
          </nav>
        </aside>
        <article className="min-w-0 space-y-8 rounded-2xl border border-border bg-surface p-5 text-[15px] leading-7 text-text-secondary sm:p-8 sm:text-base [&_h2]:!text-text-primary">
          {children}
        </article>
      </div>

      <footer className="border-t border-border bg-surface px-5 py-7 text-sm text-text-secondary sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <p>Contato para privacidade <ContactEmail /></p>
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline">Menu Flow <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
      </footer>
    </main>
  );
}
