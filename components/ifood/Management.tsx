'use client';
import { useState } from 'react';
import { Panel } from '../ui/dashboard';
import { Merchant } from './Merchant';
import { Catalog } from './Catalog';

import { type Props, type Requester, useTask } from './common';
type Store = { name: string; merchantId: string; corporateName?: string; restaurantId?: string };
type List = { clientId: string; stores: Store[] };
export function Management({ request, module }: { request: Requester; module: 'merchant' | 'catalog' }) {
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
                setList(await request<List>(path + '/stores'));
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
        />
      )}
    </div>
  );
}
function StoreView({ catalog, ...props }: Props & { catalog: boolean }) {
  return catalog ? <Catalog {...props} /> : <Merchant {...props} />;
}
export function OwnerManagement({ request }: { request: Requester }) {
  const [active, setActive] = useState<'merchant' | 'catalog'>();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(['merchant', 'catalog'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={t === active}
            className={'mf-button ' + (active === t ? 'mf-button--primary' : '')}
            onClick={() => setActive(active === t ? undefined : t)}
          >
            {t === 'merchant' ? 'iFood Merchant' : 'iFood Catalog'}
          </button>
        ))}
      </div>
      {active && <Management request={request} key={active} module={active} />}
    </div>
  );
}
