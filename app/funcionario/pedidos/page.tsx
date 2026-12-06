import { OrdersList } from '../../../components/dashboard/OrdersList';
import { PageHeader } from '../../../components/ui/dashboard';

export default function EmployeeOrdersPage() {
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Pedidos" description="Consulte os pedidos e o andamento da operação do seu estabelecimento." />
      <OrdersList employee />
    </section>
  );
}
