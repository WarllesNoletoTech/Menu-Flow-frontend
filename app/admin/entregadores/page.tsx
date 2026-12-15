'use client';
import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Dialog, ErrorState, LoadingState, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { errorText, modes } from '../../../components/couriers/model';
import { AdminLogistics } from '../../../components/couriers/Logistics';
import { useLiveResource } from '../../../components/dashboard/useLiveResource';
import { bindingLabel,bindingTone,deliveryMode } from '../../../lib/logistics-routing';
import type {RappidexStore} from '../integracoes/RappidexPanel';
type Admin = {
  automatic?:boolean;
  shops: {
    id: string;
    name: string;
    plan: string;
    planId?:string|null;
    enabled: boolean;
    override?: boolean;
    mode: string;
    revision:number;
    drivers: number;
    stats?: { active: number; done: number; errors: number };
    failures: string[];
  }[];
  plans: { id: string; name: string; enabled: boolean; isDefault?:boolean; shopCount?:number; tierCount?:number }[];
};
export default function Page() {
  const { request } = useDashboard();
  const bindings=useLiveResource<RappidexStore[]>('/restaurants/integrations/rappidex');
  const [selected,select]=useState<{id:string;name:string}>();
  const [search,setSearch]=useState('');
  const [data, set] = useState<Admin>(),
    [error, fail] = useState(''),
    [mode, filter] = useState(''),
    [busy, wait] = useState(false);
  const load = useCallback(
    () =>
      request<Admin>('/couriers/admin')
        .then(set)
        .catch((e) => fail(errorText(e))),
    [request],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function change(id: string, kind: string, enabled: boolean | null) {
    wait(true);
    fail('');
    try {
      await request('/couriers/admin/' + id, { method: 'PATCH', body: JSON.stringify({ kind, enabled }) });
      await load();
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  }
  async function selectMode(shop:Admin['shops'][number],next:string){
    if(busy||!next||!window.confirm('Alterar modalidade de entrega para '+modes[next]+'? Pedidos sem responsável serão reavaliados. Entregas já vinculadas não serão transferidas.'))return;
    wait(true);fail('');
    try{
      await request('/couriers/admin/'+shop.id+'/mode',{method:'PATCH',body:JSON.stringify({mode:next,revision:shop.revision})});
      await load();
    }catch(e){fail(errorText(e));await load();}finally{wait(false);}
  }
  const renderPlan=(p:Admin['plans'][number])=><label key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
    <span className="min-w-0">
      <strong>{p.name}</strong> <StatusBadge tone={p.isDefault?'success':'neutral'}>{p.isDefault?'Plano padrão':'Plano adicional'}</StatusBadge>
      <span className="mt-1 block text-xs text-text-secondary">{p.shopCount??0} estabelecimento(s) · {p.tierCount??0} faixa(s) · ID final {p.id.slice(-8)}</span>
    </span>
    <span className="flex items-center gap-2"><input disabled={busy} type="checkbox" checked={p.enabled} onChange={e=>void change(p.id,'plan',e.target.checked)}/>Motoboys próprios</span>
  </label>;
  const remote=new Map(bindings.data?.map(s=>[s.restaurantId,s]));
  const effectiveMode=(s:Admin['shops'][number])=>data?.automatic?deliveryMode(remote.get(s.id)?.rappidexState,s.enabled):s.mode;
  return (
    <section className="space-y-5">
      <PageHeader
        title="Entregadores"
        description="Controle exclusivo da administração: modalidade, acesso, preferências e vínculo confirmado. As corridas atribuídas são preservadas."
      />
      {error && <ErrorState description={error} retry={load} />}
      {bindings.error&&<ErrorState description={'Vínculos Rappidex: '+bindings.error} retry={bindings.retry}/>}
      {!data ? (
        <LoadingState />
      ) : (
        <>
          <Panel title="Acesso por plano" description="O plano padrão e os planos atualmente utilizados aparecem primeiro. Alterações são somente no acesso a motoboys próprios, não nos valores da mensalidade.">
            <div className="space-y-3">
              {data.plans.filter(p=>p.isDefault||(p.shopCount??0)>0).map(p=>renderPlan(p))}
              {data.plans.some(p=>!p.isDefault&&!(p.shopCount??0))&&<details className="rounded-xl border border-border p-3">
                <summary className="cursor-pointer font-semibold">Outros planos ativos sem lojas vinculadas ({data.plans.filter(p=>!p.isDefault&&!(p.shopCount??0)).length})</summary>
                <div className="mt-3 space-y-3">{data.plans.filter(p=>!p.isDefault&&!(p.shopCount??0)).map(p=>renderPlan(p))}</div>
              </details>}
              {!data.plans.length&&<p className="text-sm text-text-secondary">Nenhum plano ativo.</p>}
            </div>
          </Panel>
          <Panel
            title="Estabelecimentos"
            description="Escolha como cada estabelecimento realiza suas entregas. A escolha vale para novos pedidos e pedidos ainda sem responsável."
            actions={
              <select
                aria-label="Modalidade"
                className="field"
                value={mode}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">Todas as modalidades</option>
                {Object.entries(modes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            }
          >
            <div className="flex flex-wrap gap-2 mb-3"><input className="field min-w-0 flex-1" aria-label="Pesquisar estabelecimento" placeholder="Nome do estabelecimento" value={search} onChange={e=>setSearch(e.target.value)}/><button type="button" className="mf-button" onClick={bindings.retry}>Atualizar vínculos</button></div>
            {data.shops
              .filter(s=>(!mode||effectiveMode(s)===mode)&&s.name.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')))
              .map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-4 text-sm"
                >
                  <div>
                    <strong>
                      {s.name} · {s.plan}{s.planId&&data.plans.some(p=>p.id===s.planId&&p.isDefault)?' (padrão)':s.planId?' · '+s.planId.slice(-8):''}
                    </strong>{' '}
                    <StatusBadge tone={s.enabled ? 'success' : 'neutral'}>
                      {s.enabled ? 'Motoboys próprios habilitados' : 'Motoboys próprios desabilitados'}
                    </StatusBadge>
                    <p>
                      {modes[effectiveMode(s)]} · {s.drivers} entregadores · {s.stats?.active || 0} em andamento ·{' '}
                      {s.stats?.done || 0} concluídas
                    </p>
                    {data.automatic&&<div className="mt-1"><StatusBadge tone={bindingTone(remote.get(s.id)?.rappidexState)}>{bindingLabel(remote.get(s.id)?.rappidexState)}</StatusBadge></div>}
                    {!!s.stats?.errors && <p className="text-danger">{s.stats.errors} despachos pendentes</p>}
                    {!!s.failures.length&&<details className="mt-2">
                      <summary className="cursor-pointer text-warning">{s.failures.length} pendência(s) de entrega</summary>
                      {s.failures.map((m,i)=><p key={i} className="text-danger">{m.replaceAll('da Rappidex','do Rappidex')}</p>)}
                    </details>}
                  </div>
                  <div className="flex flex-wrap items-end gap-3"><label className="min-w-0">
                    Modalidade de entrega
                    <select aria-label={'Modalidade de entrega · '+s.name} className="field" disabled={busy}
                      value={['MANUAL','OWN','RAPPIDEX'].includes(s.mode)?s.mode:''} onChange={e=>void selectMode(s,e.target.value)}>
                      <option value="" disabled>Selecionar modalidade</option>
                      <option value="MANUAL">Entrega manual</option>
                      <option value="OWN" disabled={!s.enabled}>App de entregadores Menu Flow</option>
                      <option value="RAPPIDEX">Rappidex</option>
                    </select>
                  </label><label>
                    Acesso da loja
                    <select
                      disabled={busy}
                      className="field"
                      value={s.override == null ? 'plan' : String(s.override)}
                      onChange={(e) =>
                        void change(s.id, 'store', e.target.value === 'plan' ? null : e.target.value === 'true')
                      }
                    >
                      <option value="plan">Seguir plano</option>
                      <option value="true">Habilitar</option>
                      <option value="false">Desabilitar</option>
                    </select>
                  </label><button type="button" className="mf-button mf-button--primary" disabled={busy} onClick={()=>select({id:s.id,name:s.name})}>Configurações avançadas</button></div>
                </div>
              ))}
          </Panel>
        </>
      )}
      {selected&&<Dialog title={'Logística · '+selected.name} onClose={()=>select(undefined)}><AdminLogistics key={selected.id} restaurantId={selected.id} onSaved={()=>{void load();}}/></Dialog>}
    </section>
  );
}
