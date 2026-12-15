'use client';
import {useState} from 'react';
import {LockKeyhole} from 'lucide-react';
import {useDashboard} from '../dashboard/DashboardContext';
import {useLiveResource} from '../dashboard/useLiveResource';
import {LoadingState,Panel,StatusBadge} from '../ui/dashboard';
import {bindingLabel,bindingTone,deliveryMode} from '../../lib/logistics-routing';
import {Config,errorText,modes} from './model';

function CurrentRouting({value,technical=false}:{value:Config;technical?:boolean}){
  const routing=value.routing;
  const resolved=value.automatic?deliveryMode(routing?.menuFlow,value.enabled):value.mode;
  return <div className="space-y-3 rounded-xl border border-border p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>{value.automatic?'Direcionamento automático':'Modalidade definida pela administração'}</strong>
      <StatusBadge tone="info">{modes[resolved]}</StatusBadge>
    </div>
    <p>Cardápio digital, WhatsApp e pedidos manuais: <strong>{modes[resolved]}</strong></p>
    {routing?.merchantId&&<p>iFood · entrega própria: <strong>{value.automatic?modes[deliveryMode(routing.ifood,value.enabled)]:modes[value.mode]}</strong></p>}
    <p>Entregas realizadas pelo iFood permanecem com o iFood. Pedidos já vinculados ou atribuídos mantêm o responsável.</p>
    {technical&&<details className="text-xs text-text-secondary"><summary className="cursor-pointer">Diagnóstico de integração</summary>
      <p className="my-2"><StatusBadge tone={bindingTone(routing?.menuFlow)}>{bindingLabel(routing?.menuFlow)}</StatusBadge></p>
      {routing?.merchantId&&<p>Vínculo iFood: {bindingLabel(routing.ifood)}</p>}
      <p>{routing?.checkedAt?'Última consulta ao Rappidex: '+new Date(routing.checkedAt).toLocaleString('pt-BR'):'Vínculo remoto não confirmado. Falha de comunicação não autoriza transferência de pedidos.'}</p>
    </details>}
  </div>;
}

// Store administrators can read the configuration, but cannot change it.
export function Logistics(){
  const {data:value,error,retry}=useLiveResource<Config>('/couriers/config');
  return <Panel title="Logística de entrega" description="Configurações definidas pela administração do Menu Flow." actions={<button type="button" className="mf-button" onClick={retry}>Atualizar vínculo</button>}>
    <div className="space-y-4 text-sm">
      <p className="flex items-center gap-2 font-semibold"><LockKeyhole size={17} className="shrink-0"/>Somente a administração pode alterar estas configurações.</p>
      {error&&<p role="alert" className="text-danger">Não foi possível consultar a configuração atual: {error}</p>}
      {!value?!error&&<LoadingState/>:<>
        <CurrentRouting value={value}/>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-text-secondary">Entregadores próprios</dt><dd className="font-semibold">{value.enabled?'Habilitados':'Desabilitados'}</dd></div>
          <div><dt className="text-text-secondary">Liberação automática quando pronto</dt><dd className="font-semibold">{value.autoRelease?'Ativada':'Desativada'}</dd></div>
          <div><dt className="text-text-secondary">Código do cliente nos pedidos locais</dt><dd className="font-semibold">{value.requireCode?'Exigido':'Não exigido'}</dd></div>
          <div><dt className="text-text-secondary">Aviso de atraso após atribuição</dt><dd className="font-semibold">{value.delayMinutes} minutos</dd></div>
        </dl>
      </>}
    </div>
  </Panel>;
}

type Draft=Pick<Config,'mode'|'autoRelease'|'requireCode'|'delayMinutes'|'revision'>;
function preferences(config:Config):Draft{
  return {mode:config.mode,autoRelease:config.autoRelease,requireCode:config.requireCode,delayMinutes:config.delayMinutes,revision:config.revision};
}
export function AdminLogistics({restaurantId,onSaved}:{restaurantId:string;onSaved?:()=>void}){
  const {request}=useDashboard();
  const path='/couriers/admin/'+restaurantId+'/config';
  const {data:value,error,retry,refresh}=useLiveResource<Config>(path);
  const [draft,setDraft]=useState<Draft>();
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failure,setFailure]=useState('');
  const form=draft??(value&&preferences(value));
  const changed=!!(draft&&value&&draft.revision!==value.revision);
  function update(patch:Partial<Draft>){
    if(form)setDraft({...form,...patch});
    setNotice('');setFailure('');
  }
  async function save(){
    if(!form||!value||busy||changed)return;
    if(form.mode!==value.mode&&!window.confirm('Alterar a modalidade? Pedidos sem responsável serão reavaliados; entregas vinculadas ou atribuídas mantêm o responsável atual.'))return;
    setBusy(true);setFailure('');setNotice('');
    try{
      await request(path,{method:'PATCH',body:JSON.stringify(form)});
      setDraft(undefined);setNotice('Configurações salvas. Pedidos sem responsável serão reavaliados.');
      await refresh();onSaved?.();
    }catch(e){setFailure(errorText(e));await refresh();}
    finally{setBusy(false);}
  }
  return <div className="space-y-4 text-sm">
    {error&&<p role="alert" className="text-danger">{error}</p>}
    {!value||!form?!error&&<LoadingState/>:<>
      <CurrentRouting value={value} technical/>
      <form className="space-y-4" onSubmit={e=>{e.preventDefault();void save();}}>
        <fieldset disabled={busy} className="space-y-4">
          <label className="block font-semibold">Modalidade de entrega
            <select className="field font-normal" value={form.mode} onChange={e=>update({mode:e.target.value})}>
              {['OWN','RAPPIDEX','MANUAL'].map(mode=><option key={mode} value={mode} disabled={mode==='OWN'&&!value.enabled}>{modes[mode]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.autoRelease} onChange={e=>update({autoRelease:e.target.checked})}/>Liberar a frota própria automaticamente quando pronto</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.requireCode} onChange={e=>update({requireCode:e.target.checked})}/>Exigir código do cliente nos pedidos locais</label>
          <label className="block">Avisar atraso após atribuição (minutos)
            <input className="field" required type="number" min={1} max={1440} value={form.delayMinutes||''} onChange={e=>update({delayMinutes:Number(e.target.value)})}/>
          </label>
        </fieldset>
        {changed&&<p role="alert" className="text-danger">Outro administrador alterou a configuração. Recarregue os valores antes de salvar.</p>}
        <div className="flex flex-wrap gap-2">
          <button className="mf-button mf-button--primary" disabled={busy||changed||!Number.isInteger(form.delayMinutes)||form.delayMinutes<1||form.delayMinutes>1440}>{busy?'Salvando…':'Salvar configurações'}</button>
          <button type="button" className="mf-button" disabled={busy} onClick={()=>{setDraft(undefined);setFailure('');setNotice('');retry();}}>Recarregar valores</button>
        </div>
      </form>
    </>}
    {notice&&<p role="status" className="text-success">{notice}</p>}
    {failure&&<p role="alert" className="text-danger">{failure}</p>}
  </div>;
}
