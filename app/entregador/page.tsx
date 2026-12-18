import { Suspense } from 'react';
import { Workspace } from '../../components/couriers/Workspace';
export default function Page() {
  return <Suspense fallback={<p role="status" className="p-4 text-sm">Carregando entregas…</p>}><Workspace driver /></Suspense>;
}
