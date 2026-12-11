'use client';

import { useIfoodOrdersMerchant } from '../../../components/empresa/IfoodWidgetOverlay';
import { IfoodOrdersPanel } from './IfoodOrdersPanel';
import { OrdersList } from '../../../components/dashboard/OrdersList';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { ErrorState, LoadingState, PageHeader } from '../../../components/ui/dashboard';

export default function MerchantOrdersPage() {
  const { establishment, loadingCompany, companyError, refreshCompany } = useEmpresa();
  const merchant = useIfoodOrdersMerchant();
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Pedidos" description="Controle a aceitação, o preparo e a conclusão dos pedidos da sua loja." />
      {companyError && <ErrorState description={companyError} retry={() => void refreshCompany().catch(() => undefined)} />}
      {merchant && <IfoodOrdersPanel key={merchant} />}
      {establishment ? <OrdersList restaurantId={establishment._id} /> : loadingCompany && <LoadingState label="Carregando estabelecimento" />}
    </section>
  );
}
