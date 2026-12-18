import Link from 'next/link';
import { Suspense } from 'react';
import { BookOpen, Store } from 'lucide-react';
import { OwnerCatalog } from '../../../components/ifood/OwnerCatalog';
import { MerchantCatalogManager, type CatalogTab } from '../../../components/empresa/CatalogManager';

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab =
    tab && ['builder', 'products', 'categories', 'preview', 'performance'].includes(tab)
      ? (tab as CatalogTab)
      : 'products';
  const remote = tab === 'ifood';
  return (
    <>
      <nav aria-label="Canal do cardápio" className="mf-channel-switch mf-card mx-auto mb-5 grid max-w-7xl grid-cols-2 gap-2 p-2">
        <Link
          href="/empresa/cardapio"
          aria-current={!remote ? 'page' : undefined}
          className={'mf-button justify-center min-h-12 ' + (!remote ? 'mf-button--primary' : '')}
        >
          <Store size={18} aria-hidden /> <span>Cardápio do Menu Flow</span>
        </Link>
        <Link
          href="/empresa/cardapio?tab=ifood"
          aria-current={remote ? 'page' : undefined}
          className={'mf-button justify-center min-h-12 ' + (remote ? 'mf-button--primary' : '')}
        >
          <BookOpen size={18} aria-hidden /> <span>Cardápio do iFood</span>
        </Link>
      </nav>
      {remote ? <OwnerCatalog /> : <Suspense fallback={<p role="status">Carregando cardápio…</p>}><MerchantCatalogManager initialTab={initialTab} /></Suspense>}
    </>
  );
}
