'use client';
import { OrderReception } from '../../../components/ifood/OrderReception';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { useAuth } from '../../../components/AuthProvider';
import { OrdersList } from '../../../components/dashboard/OrdersList';
import { PageHeader } from '../../../components/ui/dashboard';

export default function EmployeeOrdersPage() {
  const { user } = useAuth(),
    { request } = useDashboard();
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Pedidos"
        description="Consulte os pedidos e o andamento da operação do seu estabelecimento."
      />
      {user?.restaurantId &&
        user.permissions?.includes('ORDERS_VIEW') &&
        user.permissions.includes('STORE_PAUSE') && (
          <OrderReception key={user.restaurantId} restaurantId={user.restaurantId} request={request} />
        )}
      <OrdersList employee />
    </section>
  );
}
