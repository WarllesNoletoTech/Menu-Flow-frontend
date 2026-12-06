'use client';

import Link from 'next/link';
import { BrandLogo } from '../components/BrandLogo';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="grid min-h-[70dvh] place-items-center px-4 py-8">
    <section className="mf-card w-full max-w-md space-y-4 p-6 sm:p-8" role="alert">
      <BrandLogo variant="wordmark" className="w-36" />
      <h1 className="text-2xl font-extrabold">Algo deu errado</h1>
      <p className="text-sm text-text-secondary">Tente carregar esta página novamente.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={reset} className="mf-button mf-button--primary">Tentar novamente</button>
        <Link href="/" className="mf-button">Voltar ao início</Link>
      </div>
    </section>
  </main>;
}
