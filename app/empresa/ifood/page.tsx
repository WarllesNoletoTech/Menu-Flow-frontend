'use client';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { IfoodConnectivityPanel } from '../../../components/empresa/IfoodConnectivityPanel';
import { PageHeader } from '../../../components/ui/dashboard';
export default function IfoodPage() {
  const { establishment, request } = useEmpresa();
  return <section className="mx-auto max-w-7xl space-y-6">
    <PageHeader title="iFood" description="Consulte a conexão e o status da sua loja diretamente pela API." />
    {establishment && <IfoodConnectivityPanel key={establishment._id} request={request} restaurantId={establishment._id} path="/restaurants/me/ifood-connectivity" />}
  </section>;
}
