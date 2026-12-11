'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useDashboard } from '../../../../components/dashboard/DashboardContext';
import { PageHeader, Panel } from '../../../../components/ui/dashboard';

type Store = { restaurantId: string; name: string; city: string; state: string; merchantId: string; enabled: boolean };
const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function AdminIfoodWidgetPage() {
  const { request } = useDashboard();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    request<Store[]>('/restaurants/integrations/ifood-widget', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setStores(data); })
      .catch(error => { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Falha ao carregar estabelecimentos.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request]);

  async function save(event: FormEvent, store: Store) {
    event.preventDefault();
    if (busy) return;
    setBusy(store.restaurantId);
    setMessage('');
    try {
      if (store.enabled && !validUuid.test(store.merchantId.trim())) {
        setMessage('O ID da loja iFood deve ser um UUID válido.');
        return;
      }
      const result = await request<{ restaurantId: string; merchantId: string; enabled: boolean }>(
        `/restaurants/${store.restaurantId}/integrations/ifood-widget`,
        { method: 'PATCH', body: JSON.stringify({ merchantId: store.merchantId.trim(), enabled: store.enabled }) },
      );
      setStores(old => old.map(item => item.restaurantId === store.restaurantId ? { ...item, ...result } : item));
      setMessage(`Configuração do widget iFood de ${store.name} salva.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar o vínculo.');
    } finally {
      setBusy(null);
    }
  }

  function edit(id: string, change: Partial<Store>) {
    setStores(old => old.map(item => item.restaurantId === id ? { ...item, ...change } : item));
  }

  const filtered = stores.filter(store => [store.name, store.city, store.state, store.restaurantId, store.merchantId]
    .some(value => value?.toLocaleLowerCase('pt-BR').includes(filter.trim().toLocaleLowerCase('pt-BR'))));
  return <section className="space-y-5">
    <PageHeader title="iFood · Chat oficial" description="Associe cada loja do Menu Flow ao seu próprio merchant UUID do iFood. O Rappidex permanece responsável pelas entregas." />
    <Panel title="Antes de ativar" description="Integração do widget (chat e notificações), independente da API de pedidos e do iFood Logistics do Rappidex.">
      <p className="text-sm text-text-secondary">
        Cadastre um widget no Portal do Desenvolvedor iFood e configure seu Widget ID no ambiente do frontend.
        O merchant UUID pode ser encontrado no Portal do Parceiro, em Minha loja → Loja.
        A primeira utilização exige autorização do próprio iFood no navegador do lojista.
      </p>
      <Link href="/admin/integracoes" className="mt-3 inline-block text-sm font-bold underline">Voltar às integrações</Link>
    </Panel>
    {message && <div role="status" className="mf-card px-4 py-3 text-sm">{message}</div>}
    <Panel title="Lojas" description="Um merchant iFood só pode ser associado a um estabelecimento Menu Flow.">
      <label className="block max-w-lg text-sm font-semibold">Buscar loja
        <input className="field" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Nome, cidade ou merchant ID" />
      </label>
      {loading ? <p className="mt-4">Carregando lojas...</p> : !filtered.length ? <p className="mt-4">Nenhuma loja encontrada.</p> :
        <div className="mt-4 space-y-4">
          {filtered.map(store => <form key={store.restaurantId} onSubmit={event => void save(event, store)} className="rounded-xl border border-border p-4">
            <h3 className="font-bold">{store.name}</h3>
            <p className="text-xs text-text-secondary">{[store.city, store.state].filter(Boolean).join(' / ')}</p>
            <label className="mt-3 block text-sm font-semibold">Merchant UUID iFood
              <input className="field" value={store.merchantId ?? ''} onChange={event => edit(store.restaurantId, { merchantId: event.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" maxLength={36} autoComplete="off" spellCheck={false} />
            </label>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={store.enabled} onChange={event => edit(store.restaurantId, { enabled: event.target.checked })} />
                Widget habilitado
              </label>
              <button type="submit" disabled={busy !== null} className="mf-button mf-button--primary">
                {busy === store.restaurantId ? 'Salvando...' : 'Salvar vínculo'}
              </button>
            </div>
          </form>)}
        </div>
      }
    </Panel>
  </section>;
}
