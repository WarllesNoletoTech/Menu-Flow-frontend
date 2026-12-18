import { Bell, ChevronDown, Copy, MessageCircle, Route, Save } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { ErrorState, LoadingState, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { environmentWidgetId, validUuid, type WidgetConfig } from '../../../lib/ifood-widget';
import { timeLabel,configPath, type Integrations } from './useIntegrationData';
import { Bindings } from './Bindings';
import { IfoodConnectivityPanel } from '../../../components/empresa/IfoodConnectivityPanel';

export function WidgetStatus({ config }: { config: WidgetConfig }) {
  if (!config.enabled) return <StatusBadge>Desativado</StatusBadge>;
  return validUuid(config.widgetId) ? <StatusBadge tone="success">Configurado</StatusBadge> : <StatusBadge tone="warning">Pendente</StatusBadge>;
}

export function IfoodPanel({ data, restaurantId }: { data: Integrations; restaurantId?: string }) {
  const { global, stores, rappidex } = data;
  const config = global.data?.config;
  const { request } = useDashboard();
  const [localSelection, setSelected] = useState('');
  const selected = restaurantId ?? localSelection;
  const linked = stores.data?.filter(s => validUuid(s.merchantId)) ?? [];
  const activity=data.activity.data?.stores.find(s=>s.id===selected);
  const store = linked.find(s => s.restaurantId === selected);
  return <div className="space-y-5">
    {stores.error ? <ErrorState description={stores.error} retry={stores.retry} /> : stores.data
      ? <Bindings stores={stores.data} resource={stores} rappidex={rappidex} config={config} />
      : <LoadingState label="Carregando estabelecimentos" />}
    <Panel title="Diagnóstico iFood PDV">
      {!restaurantId && <label className="block text-sm font-semibold">Estabelecimento vinculado
        <select className="field" value={store?.restaurantId ?? ''} onChange={e => setSelected(e.target.value)}>
          <option value="">Selecione a loja</option>
          {linked.map(s => <option key={s.restaurantId} value={s.restaurantId}>{s.name}</option>)}
        </select>
      </label>}
      {restaurantId && !store && <p className="text-sm text-text-secondary">Vincule este estabelecimento ao PDV para consultar a conexão.</p>}
      {activity&&<div className="mt-3 space-y-1 text-sm">
        <p>Recebimento · {data.activity.data?.eventMode} · Última importação · {timeLabel(activity.lastPdv)}</p>
        <p>Último webhook · {timeLabel(activity.lastWebhook)}</p>
        <p className="break-all">Webhook PDV · /integrations/ifood/webhook</p>
      </div>}
    </Panel>
    {store && <IfoodConnectivityPanel key={store.restaurantId + '/' + store.revision} request={request} restaurantId={store.restaurantId}
      path={'/restaurants/' + store.restaurantId + '/integrations/ifood-connectivity'} />}
    <Panel title="Pedidos via API do iFood" actions={<StatusBadge tone={stores.data?.some(s=>s.pdvEnabled&&s.pdvConfigured)?'success':'neutral'}>{stores.data?.some(s=>s.pdvEnabled&&s.pdvConfigured)?'PDV configurado':'PDV não configurado'}</StatusBadge>}>
      <p className="text-sm leading-relaxed text-text-secondary">Autorize a aplicação centralizada do Menu Flow no iFood e habilite o PDV no vínculo da loja. Em Editar vínculo, defina se o lojista poderá gerenciar apenas testes identificados ou todos os pedidos da loja. Pedidos de entrega própria seguem o responsável logístico confirmado; pedidos entregues pelo iFood permanecem com o iFood.</p>
    </Panel>
  </div>;
}

export function IfoodWidgetPanel({data,showBindings=true}:{data:Integrations;showBindings?:boolean}){
  const {global,stores,rappidex}=data;
  const config=global.data?.config;
  return <div className="space-y-5">
    {global.error?<ErrorState description={global.error} retry={global.retry}/>:config?<WidgetForm config={config} resource={global}/>:<LoadingState label="Carregando widget"/>}
    {showBindings&&(stores.error?<ErrorState description={stores.error} retry={stores.retry}/>:stores.data?<Bindings stores={stores.data} resource={stores} rappidex={rappidex} config={config}/>:<LoadingState/>)}
  </div>;
}
function WidgetForm({ config, resource }: { config: WidgetConfig; resource: Integrations['global'] }) {
  const { request } = useDashboard();
  const [draft, setDraft] = useState(config);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const valid = validUuid(draft.widgetId.trim());

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !valid || !draft.name.trim()) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const saved = await request<WidgetConfig>(configPath, {
        method: 'PATCH',
        body: JSON.stringify({ ...draft, name: draft.name.trim(), widgetId: draft.widgetId.trim() }),
      });
      resource.setData({ config: saved });
      setDraft(saved);
      setNotice('Configurações do widget salvas.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar o widget.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.widgetId.trim());
      setNotice('Widget ID copiado.');
    } catch { setNotice('Selecione o Widget ID no campo e copie manualmente.'); }
  }

  return <Panel title="Widget oficial do iFood" actions={<WidgetStatus config={config} />}>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(16rem,1fr)]">
      <form onSubmit={save} onChange={() => setNotice('')}>
        <fieldset className="space-y-4" disabled={busy}>
          <label className="block text-sm font-semibold">Nome do widget
            <input className="field font-normal" required maxLength={120} value={draft.name}
              onChange={e => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <div>
            <label className="text-sm font-semibold" htmlFor="widget-id">Widget ID</label>
            <div className="mt-2 flex flex-wrap gap-2">
              <input id="widget-id" className="mf-field min-w-0 flex-[1_1_22rem] font-mono sm:!text-sm" required
                value={draft.widgetId} autoComplete="off" spellCheck={false} aria-invalid={!valid}
                onChange={e => setDraft({ ...draft, widgetId: e.target.value })} />
              <button className="mf-button" type="button" onClick={copy} disabled={!valid}><Copy size={15} /> Copiar Widget ID</button>
            </div>
            {!valid && <p role="alert" className="mt-2 text-sm text-danger">Informe o UUID público do widget.</p>}
            <p className="mt-2 text-xs text-text-secondary">Origem do ID atual · {config.revision ? 'Painel administrativo' : environmentWidgetId ? 'Variável de ambiente' : 'Cadastro padrão do Menu Flow'}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-5" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />
              Habilitar nas lojas vinculadas
            </label>
            <button className="mf-button mf-button--primary" disabled={!valid || !draft.name.trim()}><Save size={16} />{busy ? 'Salvando…' : 'Salvar configurações'}</button>
          </div>
        </fieldset>
        {notice && <p role="status" className="mt-3 text-sm font-semibold">{notice}</p>}
        {error && <div role="alert" className="mt-3 space-y-2 text-sm text-danger"><p>{error}</p>
          <button type="button" className="mf-button" onClick={resource.retry}>Recarregar configuração salva</button>
        </div>}
      </form>
      <aside className="rounded-xl bg-background p-4 text-sm">
        <h3 className="font-bold">Recursos do widget</h3>
        <ul className="my-3 space-y-2 text-text-secondary">
          <li className="flex items-center gap-2"><MessageCircle size={16} />Chat com o cliente</li>
          <li className="flex items-center gap-2"><Bell size={16} />Notificações</li>
          <li className="flex items-center gap-2"><Route size={16} />Acompanhamento de pedidos</li>
        </ul>
        <details className="border-t border-border pt-3">
          <summary className="flex min-h-9 cursor-pointer items-center justify-between gap-2 font-bold text-success">Instalação e autorização <ChevronDown size={17} /></summary>
          <ol className="mt-2 list-decimal space-y-2 pl-4 leading-relaxed text-text-secondary">
            <li>Salve o ID público do Portal do Desenvolvedor. A configuração salva tem prioridade sobre a do ambiente.</li>
            <li>Vincule a loja pelo Merchant ID em Minha loja → Loja no Portal do Parceiro. Habilite o widget também no vínculo.</li>
            <li>O lojista deve autorizar o acesso no widget oficial. Use uma única aba e um perfil de navegador por loja.</li>
          </ol>
        </details>
        <p className="mt-2 text-xs leading-relaxed text-text-secondary">O estado indica a configuração no Menu Flow. Somente o iFood confirma a autorização.</p>
      </aside>
    </div>
  </Panel>;
}
