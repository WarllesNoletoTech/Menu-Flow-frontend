'use client';

import { ReactNode, useCallback, useEffect, useState } from 'react';
import { EmpresaProvider, useEmpresa } from './EmpresaContext';
import { DashboardShell } from '../dashboard/DashboardShell';
import { WhatsappHandoffAlert } from './WhatsappHandoffAlert';
import { BackgroundRefresh } from '../../lib/background-refresh';
import { IfoodWidgetOverlay } from './IfoodWidgetOverlay';
import { useAuth } from '../AuthProvider';
import { getSession, STAFF_SESSION_KEY } from '../../lib/auth';
import { useOrderSocket } from '../../lib/order-socket';

export function EmpresaShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  useEffect(() => {
    if (!user) return;
    const token = getSession()?.accessToken;
    function changed(event: StorageEvent) {
      if (event.key !== null && event.key !== STAFF_SESSION_KEY) return;
      // A staff logout in another tab must not restore this tab's old session.
      try { sessionStorage.removeItem(STAFF_SESSION_KEY); } catch { /* storage unavailable */ }
      if (getSession()?.accessToken !== token) window.location.replace('/login');
    }
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [user]);
  return <EmpresaProvider key={user?.id + '/' + user?.restaurantId}><CompanyDashboard>{children}</CompanyDashboard></EmpresaProvider>;
}

function IfoodPendingCount({ update }: { update: (count: number) => void }) {
  const { request, establishment } = useEmpresa();
  const merchant = establishment?._id;
  useEffect(() => {
    if (!merchant) return;
    const refresh = new BackgroundRefresh();
    const load = () => {
      if (document.hidden) return;
      void refresh.run(merchant, async ({ signal, isCurrent }) => {
        try {
          const data = await request<{ enabled: boolean; counts?: { pending: number } }>(
            '/restaurants/me/ifood-orders?group=pending&limit=1',
            { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) });
          if (isCurrent()) update(data.enabled ? data.counts?.pending ?? 0 : 0);
        } catch { if (isCurrent()) update(0); }
      }, true);
    };
    load();
    const timer = window.setInterval(load, 30000);
    window.addEventListener('menu-flow:orders-updated', load);
    window.addEventListener('focus', load);
    window.addEventListener('online', load);
    return () => {
      refresh.cancel();
      update(0);
      window.clearInterval(timer);
      window.removeEventListener('menu-flow:orders-updated', load);
      window.removeEventListener('focus', load);
      window.removeEventListener('online', load);
    };
  }, [request, merchant, update]);
  return null;
}

function CompanyDashboard({ children }: { children: ReactNode }) {
  const { establishment, loadingCompany, companyError, refreshCompany, request } = useEmpresa();
  const [ifoodPending, setIfoodPending] = useState(0);
  const [pending, setPending] = useState(0);
  const [unreadBillingReports, setUnreadBillingReports] = useState(0);

  const loadPending = useCallback(
    () => establishment
      ? request<{ counts: { pending: number } }>(`/restaurants/${establishment._id}/orders?group=pending&page=1&limit=1`)
          .then((result) => setPending(result.counts.pending))
          .catch(() => undefined)
      : Promise.resolve(),
    [establishment, request],
  );

  const loadUnreadBillingReports = useCallback(
    () => establishment
      ? request<{ count: number }>('/billing/me/reports/unread-count', { cache: 'no-store' })
          .then((result) => setUnreadBillingReports(result.count))
          .catch(() => undefined)
      : Promise.resolve(),
    [establishment, request],
  );

  useEffect(() => {
    void loadPending();
    void loadUnreadBillingReports();
  }, [loadPending, loadUnreadBillingReports]);

  useEffect(() => {
    const refreshOrders = () => { void loadPending(); };
    const refreshBilling = () => { void loadUnreadBillingReports(); };
    const refreshAll = () => {
      void loadPending();
      void loadUnreadBillingReports();
    };
    window.addEventListener('menu-flow:orders-updated', refreshOrders);
    window.addEventListener('menu-flow:billing-reports-viewed', refreshBilling);
    window.addEventListener('focus', refreshAll);
    const interval = window.setInterval(refreshBilling, 60_000);
    return () => {
      window.removeEventListener('menu-flow:orders-updated', refreshOrders);
      window.removeEventListener('menu-flow:billing-reports-viewed', refreshBilling);
      window.removeEventListener('focus', refreshAll);
      window.clearInterval(interval);
    };
  }, [loadPending, loadUnreadBillingReports]);

  const refreshOrders = useCallback(() => {
    window.dispatchEvent(new Event('menu-flow:orders-updated'));
  }, []);
  const ordersChanged = useCallback((event:'created'|'updated',value:unknown) => {
    if(event==='created'||(value as {newIfood?:boolean}|null)?.newIfood===true)
      window.dispatchEvent(new Event('menu-flow:new-order'));
    refreshOrders();
  }, [refreshOrders]);
  useOrderSocket(ordersChanged, 'STAFF', refreshOrders);

  const extra = establishment?.slug ? [{ icon: '↗', label: 'Ver loja', href: `/${establishment.slug}` }] : [];

  return (
    <DashboardShell
      role="RESTAURANT_ADMIN"
      establishment={establishment}
      extraItems={extra}
      pendingOrders={pending + ifoodPending}
      unreadBillingReports={unreadBillingReports}
    >
      {loadingCompany ? (
        <div className="h-32 animate-pulse rounded-2xl bg-stone-200" />
      ) : companyError ? (
        <section role="alert" className="mx-auto max-w-2xl rounded-2xl bg-surface p-8 text-center shadow-sm">
          <h2 className="text-xl font-black">Não foi possível carregar os dados do estabelecimento.</h2>
          <p className="mt-2 text-stone-600">{companyError}</p>
          <button type="button" onClick={() => void refreshCompany().catch(() => undefined)} className="mt-5 rounded-xl bg-ink px-5 py-3 font-bold text-white">Tentar novamente</button>
        </section>
      ) : <><WhatsappHandoffAlert /><IfoodWidgetOverlay><IfoodPendingCount update={setIfoodPending} />{children}</IfoodWidgetOverlay></>}
    </DashboardShell>
  );
}
