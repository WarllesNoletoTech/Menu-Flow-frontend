'use client';

import { useEffect, useState } from 'react';
import { BackgroundRefresh } from '../../lib/background-refresh';
import type { OrderCounts } from '../../lib/order-channels';
import { useDashboard } from './DashboardContext';

type Page<T> = { items: T[]; hasMore: boolean; counts: OrderCounts; enabled?: boolean };
type Snapshot<T> = { filter: string; group: string; limit: number; page?: Page<T>; error?: string };

export function refreshOrders() {
  window.dispatchEvent(new Event('menu-flow:orders-updated'));
}

// Keep the channels independent. A failed or slow iFood request must not block local orders.
export function useOrderFeed<T>(path: string | undefined, identity: string, filters: string, group: string, limit: number) {
  const { request } = useDashboard();
  const [snapshot, setSnapshot] = useState<Snapshot<T>>();
  const filter = JSON.stringify([path, identity, filters]);
  useEffect(() => {
    if (!path) return;
    const refresh = new BackgroundRefresh();
    const load = (afterCurrent = false) => {
      if (document.hidden) return;
      void refresh.run(filter, async ({ signal, isCurrent }) => {
        const items: T[] = [];
        const size = Math.min(limit, 50);
        const params = new URLSearchParams(filters);
        params.set('group', group);
        params.set('limit', String(size));
        try {
          // Replace every visible page, so orders that changed groups disappear.
          for (let page = 1; ; page++) {
            params.set('page', String(page));
            const result = await request<Page<T>>(path + '?' + params, {
              signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]), cache: 'no-store',
            });
            if (!isCurrent()) return;
            if (result.enabled === false) { setSnapshot({ filter, group, limit }); return; }
            if (!result.counts) throw new Error('Atualize a API de pedidos.');
            items.push(...result.items);
            if (page * size < limit && result.hasMore) continue;
            setSnapshot({ filter, group, limit, page: { ...result, items } });
            break;
          }
        } catch (error) {
          if (isCurrent()) setSnapshot({ filter, group, limit,
            error: error instanceof Error ? error.message : 'Não foi possível carregar os pedidos.' });
        }
      }, afterCurrent);
    };
    const changed = () => load(true);
    const loadOnFocus = () => load();
    const visibility = () => document.hidden ? refresh.cancel() : load();
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener('menu-flow:orders-updated', changed);
    window.addEventListener('online', changed);
    window.addEventListener('focus', loadOnFocus);
    window.addEventListener('pageshow', loadOnFocus);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      refresh.cancel();
      window.clearInterval(timer);
      window.removeEventListener('menu-flow:orders-updated', changed);
      window.removeEventListener('online', changed);
      window.removeEventListener('focus', loadOnFocus);
      window.removeEventListener('pageshow', loadOnFocus);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [path, filter, filters, group, limit, request]);
  // Counts apply to all groups, but cards only belong to their requested group.
  const sameFilter = path && snapshot?.filter === filter ? snapshot : undefined;
  const current = sameFilter?.group === group ? sameFilter : undefined;
  return { counts: sameFilter?.page?.counts, items: current?.page?.items ?? [], hasMore: current?.page?.hasMore,
    error: current?.error, loading: !!path && !current, loadingMore: !!current && current.limit < limit };
}
