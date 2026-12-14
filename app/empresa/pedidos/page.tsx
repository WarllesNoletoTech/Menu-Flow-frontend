'use client';

import { IfoodConnectivityPanel } from '../../../components/empresa/IfoodConnectivityPanel';
import { useIfoodOrdersMerchant } from '../../../components/empresa/IfoodWidgetOverlay';
import { OrdersList } from '../../../components/dashboard/OrdersList';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { ErrorState, LoadingState, PageHeader } from '../../../components/ui/dashboard';

export default function MerchantOrdersPage() {
  const { establishment, loadingCompany, companyError, refreshCompany, request } = useEmpresa();
  const merchant = useIfoodOrdersMerchant();
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Pedidos" description="Controle a aceitação, o preparo e a conclusão dos pedidos da sua loja." />
      {companyError && <ErrorState description={companyError} retry={() => void refreshCompany().catch(() => undefined)} />}
      {establishment && merchant && <IfoodConnectivityPanel key={merchant} request={request} restaurantId={establishment._id} path="/restaurants/me/ifood-connectivity" />}
      {establishment ? <OrdersList restaurantId={establishment._id} ifoodMerchant={merchant} /> : loadingCompany && <LoadingState label="Carregando estabelecimento" />}
    </section>
  );
}
