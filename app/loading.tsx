import { BrandLogo } from '../components/BrandLogo';

export default function Loading() {
  return <main className="grid min-h-[65dvh] place-items-center bg-background px-5" role="status">
    <div className="grid justify-items-center gap-4">
      <BrandLogo variant="symbol" className="w-14 rounded-xl" />
      <p className="text-sm font-medium text-text-secondary">Carregando Menu Flow</p>
    </div>
  </main>;
}
