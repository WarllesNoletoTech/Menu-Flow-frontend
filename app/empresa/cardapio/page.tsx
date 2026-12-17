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
      <nav aria-label="Canal do cardápio" className="mx-auto mb-4 flex max-w-7xl flex-wrap gap-2">
        <Link
          href="/empresa/cardapio"
          aria-current={!remote ? 'page' : undefined}
          className={'mf-button ' + (!remote ? 'mf-button--primary' : '')}
        >
          Cardápio do Menu Flow
        </Link>
        <Link
          href="/empresa/cardapio?tab=ifood"
          aria-current={remote ? 'page' : undefined}
          className={'mf-button ' + (remote ? 'mf-button--primary' : '')}
        >
          Cardápio do iFood
        </Link>
      </nav>
      {remote ? <OwnerCatalog /> : <MerchantCatalogManager key={initialTab} initialTab={initialTab} />}
    </>
  );
}
