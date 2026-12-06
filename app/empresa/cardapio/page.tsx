import { MerchantCatalogManager, type CatalogTab } from '../../../components/empresa/CatalogManager';

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = tab && ['builder', 'products', 'categories', 'preview', 'performance'].includes(tab)
    ? tab as CatalogTab : 'products';
  return <MerchantCatalogManager key={initialTab} initialTab={initialTab} />;
}
