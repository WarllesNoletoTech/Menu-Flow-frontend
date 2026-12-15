import type { ReactNode } from 'react';
import { PrivateDashboard } from '../../components/dashboard/PrivateDashboard';

export const metadata={title:'Menu Flow Cliente',applicationName:'Menu Flow Cliente',
  manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:'MF Cliente',statusBarStyle:'default'}};
export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <PrivateDashboard role="CUSTOMER">{children}</PrivateDashboard>;
}
