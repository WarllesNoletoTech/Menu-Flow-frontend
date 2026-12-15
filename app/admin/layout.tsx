import { PrivateDashboard } from '../../components/dashboard/PrivateDashboard';
export const metadata={title:'Menu Flow Admin',applicationName:'Menu Flow Admin',
  manifest:'/manifest-admin.webmanifest',appleWebApp:{capable:true,title:'MF Admin',statusBarStyle:'default'}};
export default function AdminLayout({children}:{children:React.ReactNode}){return <PrivateDashboard role="SUPER_ADMIN">{children}</PrivateDashboard>}
