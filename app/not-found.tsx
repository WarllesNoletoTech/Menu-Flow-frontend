import Link from 'next/link';
import { BrandLogo } from '../components/BrandLogo';

export default function NotFound() {
  return <main className="grid min-h-[75dvh] place-items-center px-4 py-8">
    <section className="mf-card w-full max-w-md p-6 sm:p-8">
      <BrandLogo variant="wordmark" className="w-36" />
      <h1 className="mt-5 text-2xl font-extrabold">Página indisponível</h1>
      <p className="my-4 text-sm text-text-secondary">Confira o endereço ou volte para encontrar o que procura.</p>
      <Link href="/" className="mf-button mf-button--primary">Voltar ao início</Link>
    </section>
  </main>;
}
