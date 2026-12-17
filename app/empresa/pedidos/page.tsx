'use client';

import { OrderReception } from '../../../components/ifood/OrderReception';
import { OrdersList } from '../../../components/dashboard/OrdersList';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { ErrorState, LoadingState, PageHeader } from '../../../components/ui/dashboard';

export default function MerchantOrdersPage() {
  const { request, syncReception, establishment, loadingCompany, companyError, refreshCompany } =
    useEmpresa();
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Pedidos"
        description="Controle a aceitação, o preparo e a conclusão dos pedidos da sua loja."
      />
      {establishment && !companyError && (
        <OrderReception
          key={establishment._id}
          restaurantId={establishment._id}
          request={request}
          onLocal={syncReception}
        />
      )}
      {companyError && (
        <ErrorState description={companyError} retry={() => void refreshCompany().catch(() => undefined)} />
      )}
      {establishment ? (
        <OrdersList restaurantId={establishment._id} />
      ) : (
        loadingCompany && <LoadingState label="Carregando estabelecimento" />
      )}
    </section>
  );
}
