import type { ReactNode } from 'react';
import { PrivateDashboard } from '../../components/dashboard/PrivateDashboard';

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <PrivateDashboard role="CUSTOMER">{children}</PrivateDashboard>;
}
