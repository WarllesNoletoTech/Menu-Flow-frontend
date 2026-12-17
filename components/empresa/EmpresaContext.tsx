'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { dashboardForRole } from '../../lib/auth';
import { ApiError, authenticatedRequest } from '../../lib/authenticated-request';
import type { DevelopmentSettings } from '../../lib/development-fee';
import { useAuth } from '../AuthProvider';
import type { Reception } from '../ifood/OrderReception';
import type { Establishment, Settings } from './types';

type Value = { syncReception:(id:string,open:boolean,receiving:boolean,hours:Reception['hours'])=>void; establishment: Establishment | null; settings: Settings | null; developmentSettings: DevelopmentSettings | null; loadingCompany: boolean; companyError: string; request: <T>(path: string, init?: RequestInit) => Promise<T>; refreshCompany: () => Promise<void> };
const Context = createContext<Value | null>(null);
export function EmpresaProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth(); const router = useRouter(); const pathname=usePathname();
  const [establishment, setEstablishment] = useState<Establishment | null>(null); const [settings, setSettings] = useState<Settings | null>(null); const [loadingCompany, setLoadingCompany] = useState(true); const [companyError,setCompanyError]=useState('');
  const [developmentSettings, setDevelopmentSettings] = useState<DevelopmentSettings | null>(null);
  const request = useCallback(async <T,>(path: string, init?: RequestInit) => {
    try{return await authenticatedRequest<T>(path,init)}catch(error){if(error instanceof ApiError&&error.status===401)router.replace(`/login?returnTo=${encodeURIComponent(window.location.pathname)}`);throw error}
  }, [router]);
  const refreshCompany = useCallback(async () => {
    setLoadingCompany(true);
    setCompanyError('');
    try {
      const result = await request<{ establishment: Establishment; settings: Settings | null; developmentSettings?: DevelopmentSettings }>('/restaurants/me');
      setEstablishment(result.establishment);
      setSettings(result.settings);
      setDevelopmentSettings(result.developmentSettings ?? null);
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : 'Não foi possível carregar os dados do estabelecimento.');
      throw error;
    } finally {
      setLoadingCompany(false);
    }
  }, [request]);
  const role = user?.role;
  const userId = user?.id;
  const restaurantId = user?.restaurantId;
  useEffect(() => { if (loading) return; if (!role) { router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`); return; } if (role !== 'RESTAURANT_ADMIN') router.replace(dashboardForRole[role]); }, [loading, pathname, router, role]);
  useEffect(() => { if (!loading && role === 'RESTAURANT_ADMIN' && userId) void refreshCompany().catch(()=>undefined); }, [loading, role, userId, restaurantId, refreshCompany]);
  const syncReception=useCallback((id:string,open:boolean,receiving:boolean,hours:Reception['hours'])=>{
    setEstablishment(old=>old?._id===id?{...old,open,canAcceptOrdersNow:receiving,openingStatus:{status:hours,isOpen:hours==='UNCONFIGURED'?null:hours==='OPEN'}}:old);
  },[]);
  if (loading || !user || user.role !== 'RESTAURANT_ADMIN') return <main className="min-h-screen bg-background" aria-label="Carregando painel" />;
  return <Context.Provider value={{ syncReception, establishment, settings, developmentSettings, loadingCompany, companyError, request, refreshCompany }}>{children}</Context.Provider>;
}
export function useEmpresa() { const value = useContext(Context); if (!value) throw new Error('useEmpresa deve ser usado dentro de EmpresaProvider'); return value; }
