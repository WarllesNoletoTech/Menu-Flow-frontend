'use client';
import Link from 'next/link';
import type { Reception } from './OrderReception';
import { useEffect, useState } from 'react';
import { Panel } from '../ui/dashboard';
import { Merchant } from './Merchant';
import { Catalog } from './Catalog';

import { type Props, type Requester, useTask } from './common';
type Store = { name: string; merchantId: string; corporateName?: string; restaurantId?: string };
type List = { clientId: string; stores: Store[] };
export function Management({ request, module, restaurantId }: { request: Requester; module: 'merchant' | 'catalog'; restaurantId?: string }) {
  const [app, setApp] = useState('pdv');
  const [list, setList] = useState<List>();
  const [selected, setSelected] = useState('');
  const { busy, run, feedback } = useTask();
  const current = list?.stores.find((s) => s.restaurantId === selected);
  const path = '/ifood-management/' + app;
  const catalog = module === 'catalog';
  return (
    <div className="space-y-4">
      <Panel
        title={catalog ? 'iFood Catalog · PDV' : 'iFood Merchant'}
        description={
          catalog
            ? 'Gerencie o cardápio publicado no iFood. O cardápio do site continua separado.'
            : 'Consulte lojas, disponibilidade, pausas e horários diretamente no iFood.'
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          {!catalog && (
            <select
              aria-label="Aplicativo iFood"
              className="mf-button"
              disabled={busy}
              value={app}
              onChange={(e) => {
                setApp(e.target.value);
                setList(undefined);
                setSelected('');
              }}
            >
              <option value="pdv">Menu Flow PDV</option>
              <option value="logistics">Menu Flow Logistics</option>
            </select>
          )}
          <button
            className="mf-button mf-button--primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                setList(undefined);
                setSelected('');
                const result = await request<List>(path + '/stores');
                setList(result);
                if (restaurantId && result.stores.some(store => store.restaurantId === restaurantId)) setSelected(restaurantId);
              })
            }
          >
            Listar lojas
          </button>
          {list && <span className="break-all text-xs text-text-secondary">Client ID · {list.clientId}</span>}
        </div>
        {feedback}
        {list && (
          <>
            <p className="my-3 text-sm font-bold">{list.stores.length} loja(s) autorizada(s)</p>
            <div className="grid max-h-72 gap-2 overflow-y-auto md:grid-cols-2">
              {list.stores.map((s) => (
                <button
                  key={s.merchantId}
                  disabled={!s.restaurantId}
                  aria-pressed={selected === s.restaurantId}
                  className={
                    'min-w-0 rounded-xl border p-3 text-left text-sm disabled:opacity-60 ' +
                    (selected === s.restaurantId ? 'border-primary bg-background' : 'border-border')
                  }
                  onClick={() => setSelected(s.restaurantId!)}
                >
                  <strong>{s.name}</strong>
                  <span className="block">{s.corporateName}</span>
                  <span className="block break-all text-xs text-text-secondary">{s.merchantId}</span>
                  {!s.restaurantId && <span>Habilite o vínculo deste aplicativo no Menu Flow.</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </Panel>
      {current && (
        <StoreView
          key={app + selected + module}
          request={request}
          base={path + '/' + selected + '/' + current.merchantId + '/' + module}
          store={current.name}
          catalog={catalog}
          recording={{ clientId: list!.clientId, merchantId: current.merchantId }}
        />
      )}
    </div>
  );
}
function StoreView({ catalog, recording, ...props }: Props & {
  catalog: boolean;
  recording: { clientId: string; merchantId: string };
}) {
  return catalog ? <Catalog {...props} /> : <Merchant {...props} recording={recording} />;
}
type OwnerProps = { request: Requester; restaurantId: string };
export function OwnerStore({ request, restaurantId, catalog = false }: OwnerProps & { catalog?: boolean }) {
  const [store, setStore] = useState<Reception>(),
    [app, select] = useState(''),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    fail(false);
    setStore(undefined);
    request<Reception>('/order-reception')
      .then((row) => {
        if (!live) return;
        if (row.restaurantId !== restaurantId) {
          fail(true);
          return;
        }
        select(catalog ? 'pdv' : (row.apps[0] ?? ''));
        setStore(row);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [request, restaurantId, catalog, attempt]);
  if (error)
    return (
      <p role="alert">
        Não foi possível conferir o vínculo da loja.{' '}
        <button className="mf-button" onClick={() => retry((n) => n + 1)}>
          Tentar novamente
        </button>
      </p>
    );
  if (!store) return <p role="status">Conferindo a loja…</p>;
  if (!store.merchantId || !store.apps.includes(app))
    return (
      <p className="mf-card p-4">
        {catalog
          ? 'Para editar o cardápio, peça ao administrador que conecte esta loja ao iFood PDV.'
          : 'Peça ao administrador que conecte a loja ao iFood.'}
      </p>
    );
  const base = '/ifood-management/' + app + '/' + restaurantId + '/' + store.merchantId;
  if (catalog)
    return <Catalog key={base} base={base + '/catalog'} request={request} store={store.name} autoLoad />;
  return (
    <>
      {store.apps.length > 1 && (
        <label>
          Conexão da loja
          <select value={app} className="field" onChange={(e) => select(e.target.value)}>
            {store.apps.map((a) => (
              <option key={a} value={a}>
                {a === 'pdv' ? 'Pedidos (PDV)' : 'Entregas (Logistics)'}
              </option>
            ))}
          </select>
        </label>
      )}
      <Merchant key={base} base={base + '/merchant'} request={request} store={store.name} />
    </>
  );
}
export function OwnerManagement({showShortcuts = true, ...props}: OwnerProps & {showShortcuts?: boolean}) {
  const [expanded, toggle] = useState(false);
  const [advanced, show] = useState(false);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {showShortcuts && <>
          <Link href="/empresa/cardapio?tab=ifood" className="mf-button mf-button--primary">Editar cardápio do iFood</Link>
          <Link href="/empresa/pedidos" className="mf-button">Pausar ou reativar em Pedidos</Link>
        </>}
        <button className="mf-button" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
          Loja, pausas e horários
        </button>
      </div>
      {expanded && <OwnerStore {...props} />}
      <details onToggle={(e) => show(e.currentTarget.open)}>
        <summary className="cursor-pointer py-3 font-semibold">
          Consultar lojas e aplicativos vinculados
        </summary>
        {advanced && <Management request={props.request} module="merchant" />}
      </details>
    </div>
  );
}
