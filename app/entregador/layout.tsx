import { RoleGuard } from '../../components/dashboard/RoleGuard';
import { DashboardProvider } from '../../components/dashboard/DashboardContext';
export const metadata = {
  title: 'Menu Flow Entregador',
  manifest: '/manifest-entregador.webmanifest',
  appleWebApp: { capable: true, title: 'MF Entregas' },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRole="EMPLOYEE">
      <DashboardProvider role="EMPLOYEE">{children}</DashboardProvider>
    </RoleGuard>
  );
}
