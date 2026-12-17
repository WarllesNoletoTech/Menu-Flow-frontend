'use client';
import { useEmpresa } from '../empresa/EmpresaContext';
import { ErrorState, LoadingState, PageHeader } from '../ui/dashboard';
import { OwnerStore } from './Management';

export function OwnerCatalog() {
  const { establishment, request, companyError, refreshCompany } = useEmpresa();
  if (companyError)
    return (
      <ErrorState description={companyError} retry={() => void refreshCompany().catch(() => undefined)} />
    );
  if (!establishment) return <LoadingState label="Carregando loja" />;
  return (
    <section className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title="Cardápio do iFood"
        description="Busque pelo nome para trocar o preço, pausar uma venda ou editar os complementos. O cardápio do Menu Flow permanece separado."
      />
      <OwnerStore key={establishment._id} request={request} restaurantId={establishment._id} catalog />
    </section>
  );
}
