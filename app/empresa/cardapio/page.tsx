import Link from 'next/link';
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
      <nav aria-label="Canal do cardápio" className="mf-card mx-auto mb-4 grid max-w-7xl grid-cols-1 gap-2 p-2 sm:grid-cols-2">
        <Link
          href="/empresa/cardapio"
          aria-current={!remote ? 'page' : undefined}
          className={'mf-button justify-center min-h-12 ' + (!remote ? 'mf-button--primary' : '')}
        >
          Cardápio do Menu Flow
        </Link>
        <Link
          href="/empresa/cardapio?tab=ifood"
          aria-current={remote ? 'page' : undefined}
          className={'mf-button justify-center min-h-12 ' + (remote ? 'mf-button--primary' : '')}
        >
          Cardápio do iFood
        </Link>
      </nav>
      {remote ? <OwnerCatalog /> : <MerchantCatalogManager key={initialTab} initialTab={initialTab} />}
    </>
  );
}
