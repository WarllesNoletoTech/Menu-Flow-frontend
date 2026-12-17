'use client';

import { Clock3 } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { EmptyState, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { developmentFeeModeLabels, formatDevelopmentFee } from '../../../lib/development-fee';
import { money } from '../../../lib/merchant-insights';
import { PAYMENT_METHOD_LABELS } from '../../../lib/payment-methods';

type Zone = { _id: string; name: string; coverageType?: 'ALL'|'SPECIFIC'; fee: number; feeCents?: number; active: boolean };
type Payment = { _id: string; name: string; method: string; active: boolean };

export default function Page() {
  const { establishment, settings, developmentSettings, request, refreshCompany } = useEmpresa();
  const [form, setForm] = useState({ minimumOrder: '', preparationMinutes: '', pickupEnabled: true, deliveryEnabled: false, serviceFeePercent: '10', qrOrderingEnabled: false, qrRequireWaiterApproval: true, open: true });
  const [operations, setOperations] = useState<{ deliveryZones: Zone[]; paymentMethods: Payment[] }>({ deliveryZones: [], paymentMethods: [] });
  const [zone, setZone] = useState<{ id?: string; name: string; fee: string }>({ name: '', fee: '' });
  const [coverageType, setCoverageType] = useState<'ALL'|'SPECIFIC'>('SPECIFIC');
  const [allFee, setAllFee] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadOperations() {
    const data = await request<{ deliveryZones: Zone[]; paymentMethods: Payment[] }>('/restaurants/me/operations');
    setOperations(data);
    const universal = data.deliveryZones.find(item=>item.coverageType==='ALL');
    if (universal) { setCoverageType('ALL'); setAllFee(String((universal.feeCents??Math.round(universal.fee*100))/100)); }
  }

  useEffect(() => {
    if (settings && establishment) setForm({ minimumOrder: String(settings.minimumOrder ?? 0), preparationMinutes: String(settings.preparationMinutes ?? ''), pickupEnabled: settings.pickupEnabled ?? true, deliveryEnabled: settings.deliveryEnabled ?? false, serviceFeePercent: String(settings.serviceFeePercent ?? 10), qrOrderingEnabled: settings.qrOrderingEnabled ?? false, qrRequireWaiterApproval: settings.qrRequireWaiterApproval ?? true, open: establishment.open });
  }, [settings, establishment]);
  useEffect(() => { void loadOperations().catch((error) => setMessage(error instanceof Error ? error.message : 'Não foi possível carregar as opções.')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      await Promise.all([
        request('/restaurants/me/settings', { method: 'PATCH', body: JSON.stringify({ minimumOrder: Number(form.minimumOrder), preparationMinutes: form.preparationMinutes ? Number(form.preparationMinutes) : undefined, pickupEnabled: form.pickupEnabled, deliveryEnabled: form.deliveryEnabled, serviceFeePercent: Number(form.serviceFeePercent), qrOrderingEnabled: form.qrOrderingEnabled, qrRequireWaiterApproval: form.qrRequireWaiterApproval }) }),
        establishment && form.open!==establishment.open && request('/order-reception', { method: 'PATCH', body: JSON.stringify({ restaurantId:establishment._id,open: form.open }) }),
      ]);
      await refreshCompany();
      setMessage('Configurações salvas com sucesso.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.'); }
    finally { setBusy(false); }
  }

  async function addZone(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage('');
    try {
      await request('/restaurants/me/delivery-zones', { method: 'POST', body: JSON.stringify({ id: zone.id, coverageType: 'SPECIFIC', name: zone.name, fee: Number(zone.fee), active: true }) });
      await loadOperations(); setZone({ name: '', fee: '' }); setMessage(zone.id ? 'Região de entrega editada.' : 'Região de entrega salva.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível salvar a região.'); }
    finally { setBusy(false); }
  }

  async function saveUniversal(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage('');
    try {
      const current = operations.deliveryZones.find(item=>item.coverageType==='ALL');
      await request('/restaurants/me/delivery-zones', { method: 'POST', body: JSON.stringify({ id: current?._id, coverageType: 'ALL', fee: Number(allFee), active: true }) });
      await loadOperations(); setMessage('Taxa única de entrega salva.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível salvar a taxa.'); }
    finally { setBusy(false); }
  }

  async function togglePayment(method: string, active: boolean) {
    if (busy) return; setBusy(true); setMessage('');
    try {
      await request('/restaurants/me/payment-methods', { method: 'PATCH', body: JSON.stringify({ method, name: PAYMENT_METHOD_LABELS[method], active }) });
      await loadOperations(); setMessage('Forma de pagamento atualizada.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível atualizar.'); }
    finally { setBusy(false); }
  }

  async function toggleZone(item: Zone) {
    if (busy) return; setBusy(true); setMessage('');
    try {
      await request('/restaurants/me/delivery-zones', { method: 'POST', body: JSON.stringify({ id: item._id, coverageType: item.coverageType??'SPECIFIC', name: item.name, fee: item.fee, active: !item.active }) });
      await loadOperations(); setMessage('Região de entrega atualizada.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível atualizar.'); }
    finally { setBusy(false); }
  }

  return <section className="space-y-5">
    <PageHeader title="Configurações da loja" description="Controle os pedidos, a cobertura de entrega e as formas de pagamento." actions={
      <Link href="/empresa/horarios" className="mf-button"><Clock3 size={17} aria-hidden /> Editar horários</Link>
    } />
    {message && <p aria-live="polite" className="mf-card px-4 py-3 text-sm font-semibold">{message}</p>}

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,.55fr)]">
      <Panel title="Recebimento de pedidos" description="Disponibilidade e condições aplicadas ao cardápio.">
        <form onSubmit={save} className="space-y-5">
          <SettingsToggle label="Receber pedidos no Menu Flow" detail="Também disponível em Pedidos. As pausas do iFood são separadas." checked={form.open} onChange={open => setForm({ ...form, open })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingsToggle label="Retirada no local" checked={form.pickupEnabled} onChange={pickupEnabled => setForm({ ...form, pickupEnabled })} />
            <SettingsToggle label="Entrega" checked={form.deliveryEnabled} onChange={deliveryEnabled => setForm({ ...form, deliveryEnabled })} />
          </div>
          {!form.pickupEnabled && !form.deliveryEnabled && !settings?.tableServiceEnabled && <p role="alert" className="text-sm text-danger">Ative pelo menos uma forma para receber pedidos.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">Pedido mínimo (R$)<input min="0" step="0.01" type="number" className="field" value={form.minimumOrder} onChange={e => setForm({ ...form, minimumOrder: e.target.value })}/></label>
            <label className="text-sm font-semibold">Tempo de preparo (minutos)<input min="0" type="number" className="field" value={form.preparationMinutes} onChange={e => setForm({ ...form, preparationMinutes: e.target.value })}/></label>
          </div>
          <fieldset className="space-y-3 rounded-xl border border-border p-4">
            <legend className="px-2 text-sm font-semibold">Salão e garçom</legend>
            <StatusBadge tone={settings?.tableServiceEnabled ? 'success' : 'neutral'}>{settings?.tableServiceEnabled ? 'Controle de mesas ativo' : 'Controle de mesas desativado'}</StatusBadge>
            {settings?.tableServiceEnabled ? <>
              <label className="block text-sm font-semibold">Taxa de serviço (%)<input min="0" max="100" step="0.01" type="number" className="field" value={form.serviceFeePercent} onChange={e => setForm({ ...form, serviceFeePercent: e.target.value })}/></label>
              <SettingsToggle label="Pedidos pelo QR da mesa" checked={form.qrOrderingEnabled} onChange={qrOrderingEnabled => setForm({ ...form, qrOrderingEnabled })} />
              {form.qrOrderingEnabled && <SettingsToggle label="Exigir aprovação do garçom" checked={form.qrRequireWaiterApproval} onChange={qrRequireWaiterApproval => setForm({ ...form, qrRequireWaiterApproval })} />}
            </> : <p className="text-sm text-text-secondary">A administração do Menu Flow libera o controle de mesas para o estabelecimento.</p>}
          </fieldset>
          <button disabled={busy || (!form.pickupEnabled && !form.deliveryEnabled && !settings?.tableServiceEnabled)} className="mf-button mf-button--primary">{busy ? 'Salvando…' : 'Salvar configurações'}</button>
        </form>
      </Panel>

      <div className="grid content-start gap-5">
        <Panel title="Formas de pagamento" description="Selecione quais meios aparecem no checkout.">
          <div className="grid gap-2">
            {Object.entries(PAYMENT_METHOD_LABELS).map(([method, label]) => <SettingsToggle key={method} label={label} checked={operations.paymentMethods.find(item => item.method === method)?.active ?? false} disabled={busy} onChange={active => void togglePayment(method, active)} />)}
          </div>
        </Panel>
        {developmentSettings && <Panel title="Taxa de desenvolvimento e IA" description="Configurações atribuídas pela administração.">
          <dl className="divide-y divide-border">
            <SettingValue label="Cobrança da taxa" value={developmentSettings.developmentFeeEnabled ? 'Habilitada' : 'Desativada'} />
            <SettingValue label="Abrangência" value={developmentFeeModeLabels[developmentSettings.developmentFeeMode]} />
            <SettingValue label="Valor global por pedido" value={formatDevelopmentFee(developmentSettings.developmentFeeCents)} />
            <SettingValue label="Atendimento com IA" value={developmentSettings.aiEnabled ? 'Habilitado' : 'Desativado'} />
          </dl>
        </Panel>}
      </div>
    </div>

    <Panel title="Integrações" description="Consulte a conexão e a autorização das plataformas integradas à sua loja.">
      <Link href="/empresa/integracoes" className="mf-button">Acessar integrações</Link>
    </Panel>
    <Panel title="Cobertura de entrega" description="A cobertura define a taxa. O cliente informa o bairro ao finalizar o pedido.">
      {form.deliveryEnabled && !operations.deliveryZones.some(item => item.active) && <p role="alert" className="mb-4 rounded-lg bg-warning/10 p-3 text-sm font-semibold text-warning">Cadastre e ative uma regra de entrega para disponibilizar essa opção.</p>}
      <fieldset>
        <legend className="text-sm font-semibold">Tipo de cobertura</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-xl border border-border p-4 text-sm"><input type="radio" name="coverage" checked={coverageType === 'ALL'} onChange={() => setCoverageType('ALL')}/> Todos os bairros</label>
          <label className="flex items-center gap-2 rounded-xl border border-border p-4 text-sm"><input type="radio" name="coverage" checked={coverageType === 'SPECIFIC'} onChange={() => setCoverageType('SPECIFIC')}/> Bairros específicos</label>
        </div>
      </fieldset>
      {coverageType === 'ALL' ? (
        <form onSubmit={saveUniversal} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,15rem)_auto] sm:items-end">
          <label className="text-sm font-semibold">Taxa única (R$)<input required min="0" step="0.01" type="number" className="field" value={allFee} onChange={e => setAllFee(e.target.value)}/></label>
          <button disabled={busy} className="mf-button mf-button--primary justify-self-start">Salvar taxa</button>
        </form>
      ) : <>
        <form onSubmit={addZone} className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_auto] lg:items-end">
          <label className="text-sm font-semibold">Bairro<input required className="field" placeholder="Ex.: Centro" value={zone.name} onChange={e => setZone({ ...zone, name: e.target.value })}/></label>
          <label className="text-sm font-semibold">Taxa (R$)<input required min="0" step="0.01" type="number" className="field" value={zone.fee} onChange={e => setZone({ ...zone, fee: e.target.value })}/></label>
          <div className="flex flex-wrap gap-2"><button disabled={busy} className="mf-button mf-button--primary">{zone.id ? 'Salvar bairro' : 'Adicionar bairro'}</button>{zone.id && <button type="button" onClick={() => setZone({ name: '', fee: '' })} className="mf-button">Cancelar</button>}</div>
        </form>
        <div className="mt-4 divide-y divide-border">
          {operations.deliveryZones.filter(item => item.coverageType !== 'ALL').map(item => (
            <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm"><strong className="break-words">{item.name}</strong><span>{money(item.feeCents ?? Math.round(item.fee * 100))}</span><StatusBadge tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Ativo' : 'Inativo'}</StatusBadge></div>
              <div className="flex flex-wrap gap-2"><button disabled={busy} type="button" onClick={() => setZone({ id: item._id, name: item.name, fee: String(item.feeCents !== undefined ? item.feeCents / 100 : item.fee) })} className="mf-button">Editar</button><button disabled={busy} type="button" onClick={() => void toggleZone(item)} className="mf-button">{item.active ? 'Desativar' : 'Ativar'}</button></div>
            </div>
          ))}
          {!operations.deliveryZones.some(item => item.coverageType !== 'ALL') && <EmptyState title="Nenhum bairro cadastrado" description="Adicione um bairro para definir uma taxa específica." />}
        </div>
      </>}
    </Panel>
  </section>;
}

function SettingsToggle({ label, detail, checked, onChange, disabled }: {
  label: string; detail?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean;
}) {
  return <label className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border px-3 py-3 text-sm font-semibold">
    <span>{label}{detail && <small className="mt-0.5 block font-normal text-text-secondary">{detail}</small>}</span>
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={e => onChange(e.target.checked)} disabled={disabled}/>
      <span className="h-6 w-10 rounded-full bg-border peer-checked:bg-primary peer-disabled:opacity-50 peer-focus-visible:ring-2 peer-focus-visible:ring-primary after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
    </span>
  </label>;
}

function SettingValue({ label, value }: { label: string; value: string }) {
  return <div className="py-2.5 text-sm"><dt className="text-text-secondary">{label}</dt><dd className="mt-0.5 font-semibold">{value}</dd></div>;
}
