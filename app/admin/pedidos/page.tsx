import { OrdersList } from '../../../components/dashboard/OrdersList';
import { PageHeader } from '../../../components/ui/dashboard';

export default function AdminOrdersPage() {
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Pedidos" description="Acompanhe as filas dos estabelecimentos ativos e consulte o histórico por cidade e período." />
      <OrdersList admin />
    </section>
  );
}
