'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CalendarClock, CircleDollarSign, ClipboardList, CreditCard, MapPin, Settings, Truck, Users } from 'lucide-react';
import { FormEvent, use, useCallback, useEffect, useState } from 'react';
import { PAYMENT_METHOD_LABELS, paymentMethodLabel } from '../../../../lib/payment-methods';
import { developmentFeeModeLabels, formatDevelopmentFee, type DevelopmentSettings, type DevelopmentSettingsForm } from '../../../../lib/development-fee';
import { BusinessHoursEditor } from '../../../../components/empresa/BusinessHoursEditor';
import { CatalogManager } from '../../../../components/empresa/CatalogManager';
import { useDashboard } from '../../../../components/dashboard/DashboardContext';
import { EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../../components/ui/dashboard';
import { adminCount, moneyCents } from '../../../../lib/admin-analytics';

type Zone = { _id: string; name: string; coverageType?: 'ALL' | 'SPECIFIC'; fee: number; feeCents?: number; active: boolean };
type Payment = { _id: string; name: string; method: string; active: boolean };
type Detail = {
  establishment: { _id: string; name: string; tradeName?: string; slug: string; city?: string; state?: string; address?: string; mapUrl?: string; pickupInstructions?: string; open?: boolean; blocked?: boolean; billingPlanId?: string; billingPlanMode?: "DEFAULT" | "CUSTOM" };
  owner?: { name: string; email: string } | null;
  settings?: { minimumOrder?: number; preparationMinutes?: number; pickupEnabled?: boolean; deliveryEnabled?: boolean; rappidexEnabled?: boolean; tableServiceEnabled?: boolean; waiterAppEnabled?: boolean; serviceFeePercent?: number; qrOrderingEnabled?: boolean; qrRequireWaiterApproval?: boolean };
  developmentSettings: DevelopmentSettings;
  deliveryZones: Zone[];
  paymentMethods: Payment[];
};

type Tab = 'overview' | 'settings' | 'hours' | 'catalog';

type ConfigForm = {
  minimumOrder: string;
  preparationMinutes: string;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  tableServiceEnabled: boolean;
  waiterAppEnabled: boolean;
  serviceFeePercent: string;
  qrOrderingEnabled: boolean;
  qrRequireWaiterApproval: boolean;
  open: boolean;
};

const initialConfig: ConfigForm = {
  minimumOrder: '0',
  preparationMinutes: '',
  pickupEnabled: true,
  deliveryEnabled: false,
  tableServiceEnabled: false,
  waiterAppEnabled: false,
  serviceFeePercent: '10',
  qrOrderingEnabled: false,
  qrRequireWaiterApproval: true,
  open: true,
};

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { request } = useDashboard();
  const [tab, setTab] = useState<Tab>('overview');
  const [detail, setDetail] = useState<Detail>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<ConfigForm>(initialConfig);
  const [developmentDraft, setDevelopmentDraft] = useState<DevelopmentSettingsForm>();
  const [zone, setZone] = useState<{ id?: string; name: string; fee: string }>({ name: '', fee: '' });
  const [coverageType, setCoverageType] = useState<'ALL' | 'SPECIFIC'>('SPECIFIC');
  const [allFee, setAllFee] = useState('');
  const [billingPlans, setBillingPlans] = useState<Array<{ _id: string; name: string; active: boolean; isDefault: boolean; tiers: Array<{ minRevenueCents?: number }> }>>();
  const [billingPlan, setBillingPlan] = useState('');
  const [billingError, setBillingError] = useState('');
  const [billingNotice, setBillingNotice] = useState('');
  const [billingBusy, setBillingBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    request<typeof billingPlans>('/billing/plans', {cache:'no-store', signal:controller.signal})
      .then(value => { if (!controller.signal.aborted) setBillingPlans(value); })
      .catch(cause => { if (!controller.signal.aborted) setBillingError(cause instanceof Error ? cause.message : 'Não foi possível carregar os modelos.'); });
    return () => controller.abort();
  }, [request]);

  async function saveBillingPlan() {
    setBillingBusy(true); setBillingError(''); setBillingNotice('');
    try {
      await request(`/billing/restaurants/${id}`, { method:'PATCH', body:JSON.stringify({billingPlanId:billingPlan}) });
      setBillingNotice('Modelo de cobrança atualizado. As mensalidades já emitidas foram preservadas.');
      await loadDetail();
    } catch (cause) { setBillingError(cause instanceof Error ? cause.message : 'Não foi possível salvar.'); }
    finally { setBillingBusy(false); }
  }

  const applyDetail = useCallback((data: Detail) => {
    setDetail(data);
    setBillingPlan(data.establishment.billingPlanMode === "CUSTOM" ? data.establishment.billingPlanId ?? "" : "");
    setConfig({
      minimumOrder: String(data.settings?.minimumOrder ?? 0),
      preparationMinutes: data.settings?.preparationMinutes === undefined ? '' : String(data.settings.preparationMinutes),
      pickupEnabled: data.settings?.pickupEnabled ?? true,
      deliveryEnabled: data.settings?.deliveryEnabled ?? false,
      tableServiceEnabled: data.settings?.tableServiceEnabled ?? false,
      waiterAppEnabled: data.settings?.waiterAppEnabled ?? false,
      serviceFeePercent: String(data.settings?.serviceFeePercent ?? 10),
      qrOrderingEnabled: data.settings?.qrOrderingEnabled ?? false,
      qrRequireWaiterApproval: data.settings?.qrRequireWaiterApproval ?? true,
      open: data.establishment?.open ?? true,
    });
    const universal = data.deliveryZones?.find((item) => item.coverageType === 'ALL');
    const activeUniversal = data.deliveryZones?.some((item) => item.coverageType === 'ALL' && item.active);
    setCoverageType(activeUniversal ? 'ALL' : 'SPECIFIC');
    setAllFee(universal ? String((universal.feeCents ?? Math.round(universal.fee * 100)) / 100) : '');
  }, []);

  const loadDetail = useCallback(async () => {
    setError('');
    try {
      const data = await request<Detail>(`/restaurants/${id}/admin-detail`, { cache: 'no-store' });
      applyDetail(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o estabelecimento.');
    }
  }, [applyDetail, id, request]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (busy || (!config.pickupEnabled && !config.deliveryEnabled && !config.tableServiceEnabled)) return;
    setBusy(true);
    setMessage('');
    try {
      await Promise.all([
        request(`/restaurants/${id}/settings`, {
          method: 'PATCH',
          body: JSON.stringify({
            minimumOrder: Number(config.minimumOrder),
            preparationMinutes: config.preparationMinutes ? Number(config.preparationMinutes) : undefined,
            pickupEnabled: config.pickupEnabled,
            deliveryEnabled: config.deliveryEnabled,
            tableServiceEnabled: config.tableServiceEnabled,
            waiterAppEnabled: config.waiterAppEnabled,
            serviceFeePercent: Number(config.serviceFeePercent),
            qrOrderingEnabled: config.qrOrderingEnabled,
            qrRequireWaiterApproval: config.qrRequireWaiterApproval,
          }),
        }),
        request(`/restaurants/${id}`, { method: 'PATCH', body: JSON.stringify({ open: config.open }) }),
      ]);
      await loadDetail();
      setMessage('Configurações do estabelecimento salvas com sucesso.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Não foi possível salvar as configurações.');
    } finally {
      setBusy(false);
    }
  }

  async function saveDevelopmentSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !developmentDraft) return;
    setBusy(true);
    setMessage('');
    try {
      const { developmentFeeEnabled, developmentFeeMode, aiEnabled } = developmentDraft;
      const saved = await request<DevelopmentSettings>(`/restaurants/${id}/development-settings`, {
        method: 'PATCH',
        body: JSON.stringify({ developmentFeeEnabled, developmentFeeMode, aiEnabled }),
      });
      setDetail((current) => current && { ...current, developmentSettings: saved });
      setDevelopmentDraft(undefined);
      setMessage('Configurações da taxa de desenvolvimento e do atendimento com IA salvas.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Não foi possível salvar as configurações da taxa de desenvolvimento e do atendimento com IA.');
    } finally {
      setBusy(false);
    }
  }

  async function saveSpecificZone(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await request(`/restaurants/${id}/delivery-zones`, {
        method: 'POST',
        body: JSON.stringify({ id: zone.id, coverageType: 'SPECIFIC', name: zone.name, fee: Number(zone.fee), active: true }),
      });
      await loadDetail();
      setZone({ name: '', fee: '' });
      setCoverageType('SPECIFIC');
      setMessage(zone.id ? 'Região de entrega editada com sucesso.' : 'Região de entrega adicionada com sucesso.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Não foi possível salvar a região de entrega.');
    } finally {
      setBusy(false);
    }
  }

  async function saveUniversalZone(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const current = detail?.deliveryZones.find((item) => item.coverageType === 'ALL');
      await request(`/restaurants/${id}/delivery-zones`, {
        method: 'POST',
        body: JSON.stringify({ id: current?._id, coverageType: 'ALL', fee: Number(allFee), active: true }),
      });
      await loadDetail();
      setCoverageType('ALL');
      setMessage('Taxa única de entrega salva com sucesso.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Não foi possível salvar a taxa de entrega.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleZone(item: Zone) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await request(`/restaurants/${id}/delivery-zones`, {
        method: 'POST',
        body: JSON.stringify({
          id: item._id,
          coverageType: item.coverageType ?? 'SPECIFIC',
          name: item.name,
          fee: item.feeCents !== undefined ? item.feeCents / 100 : item.fee,
          active: !item.active,
        }),
      });
      await loadDetail();
      setMessage('Região de entrega atualizada com sucesso.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Não foi possível atualizar a região de entrega.');
    } finally {
      setBusy(false);
    }
  }

  async function togglePayment(method: string, active: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await request(`/restaurants/${id}/payment-methods`, {
        method: 'PATCH',
        body: JSON.stringify({ method, name: PAYMENT_METHOD_LABELS[method], active }),
      });
      await loadDetail();
      setMessage('Forma de pagamento atualizada com sucesso.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Não foi possível atualizar a forma de pagamento.');
    } finally {
      setBusy(false);
    }
  }

  const establishment = detail?.establishment;
  const deliveryZones = detail?.deliveryZones ?? [];
  const paymentMethods = detail?.paymentMethods ?? [];
  const activeZones = deliveryZones.filter(item => item.active);
  const activePayments = paymentMethods.filter(method => method.active);
  const developmentSettings = detail?.developmentSettings;
  const developmentForm = developmentDraft ?? developmentSettings;
  const services = [
    config.pickupEnabled && 'Retirada', config.deliveryEnabled && 'Entrega', config.tableServiceEnabled && 'Mesas',
  ].filter(Boolean).join(', ') || 'Não configurado';
  const sections = [
    { id: 'overview', label: 'Visão geral', icon: ClipboardList },
    { id: 'settings', label: 'Configurações', icon: Settings },
    { id: 'hours', label: 'Horários', icon: CalendarClock },
    { id: 'catalog', label: 'Cardápio', icon: ClipboardList },
  ] as const;

  return (
    <section className="space-y-6">
      <Link href="/admin/restaurantes" className="inline-flex items-center gap-2 text-sm font-semibold text-text-secondary hover:text-primary"><ArrowLeft size={15} /> Estabelecimentos</Link>
      <PageHeader
        title={establishment?.tradeName || establishment?.name || 'Estabelecimento'}
        description={establishment ? [establishment.city, establishment.state, '/' + establishment.slug].filter(Boolean).join(' · ') : undefined}
        actions={establishment?.slug && <>
          <StatusBadge tone={establishment.blocked ? 'danger' : establishment.open !== false ? 'success' : 'warning'}>{establishment.blocked ? 'Bloqueado' : establishment.open !== false ? 'Recebimento ativo' : 'Recebimento pausado'}</StatusBadge>
          <Link href={`/${establishment.slug}`} className="mf-button">Abrir cardápio público <ArrowUpRight size={16} /></Link>
        </>}
      />
      {error && <ErrorState description={error} retry={() => void loadDetail()} />}
      {!error && !detail && <LoadingState label="Carregando configuração da loja" />}
      {message && <p role="status" className="mf-card px-4 py-3 text-sm text-text-primary">{message}</p>}

      {detail && <>
        <nav className="mf-card flex flex-wrap gap-2 p-2" aria-label="Seções do estabelecimento">
          {sections.map(({ id: value, label, icon: Icon }) => (
            <button type="button" key={value} aria-pressed={tab === value} onClick={() => { setTab(value); setMessage(''); }} className={`mf-button ${tab === value ? 'mf-button--primary' : ''}`}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>

        {tab === 'overview' && <div className="grid gap-4 xl:grid-cols-2">
          <div className="grid gap-3 xl:col-span-2 mf-metric-grid">
            <MetricCard label="Regiões de entrega ativas" value={adminCount(activeZones.length)} icon={<MapPin size={19} />} />
            <MetricCard label="Formas de pagamento ativas" value={adminCount(activePayments.length)} icon={<CreditCard size={19} />} />
            <MetricCard label="Taxa de desenvolvimento" value={developmentSettings?.developmentFeeEnabled ? formatDevelopmentFee(developmentSettings.developmentFeeCents) : 'Desativada'} icon={<CircleDollarSign size={19} />} detail={developmentSettings?.developmentFeeEnabled ? 'Valor vigente por pedido elegível' : undefined} />
          </div>

          <Panel title="Dados da loja" actions={<button className="mf-button" type="button" onClick={() => setTab('settings')}><Settings size={16} /> Configurações</button>}>
            <dl className="grid gap-3 sm:grid-cols-2">
              <DetailItem label="Endereço público" value={'/' + detail.establishment.slug} />
              <DetailItem label="Cidade e estado" value={[establishment?.city, establishment?.state].filter(Boolean).join(' / ') || 'Não informado'} />
              <DetailItem label="Lojista responsável" value={detail.owner?.name || 'Não vinculado'} />
              <DetailItem label="Modalidades de atendimento" value={services} />
              <DetailItem label="Endereço físico" value={establishment?.address || 'Não informado'} />
              <DetailItem label="Localização" value={establishment?.mapUrl
                ? <a href={establishment.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary">Abrir mapa <ArrowUpRight size={14} /></a>
                : 'Não cadastrada'} />
            </dl>
          </Panel>

          <div className="grid gap-3">
            <Panel title="Entrega e pagamentos">
              <div className="grid gap-4 sm:grid-cols-2">
                <div><h3 className="font-semibold">Cobertura</h3>
                  {activeZones.length ? <ul className="mt-2 space-y-2 text-sm">{activeZones.map(item => (
                    <li key={item._id} className="flex justify-between gap-2 border-b border-border pb-2">
                      <span>{item.coverageType === 'ALL' ? 'Todos os bairros' : item.name}</span>
                      <strong>{moneyCents(item.feeCents ?? Math.round(item.fee * 100))}</strong>
                    </li>
                  ))}</ul> : <p className="mt-2 text-sm text-text-secondary">Nenhuma região ativa.</p>}
                </div>
                <div><h3 className="font-semibold">Meios aceitos</h3>
                  <div className="mt-2 flex flex-wrap gap-2">{activePayments.length ? activePayments.map(item => <StatusBadge key={item._id} tone="success">{paymentMethodLabel(item.method, item.name)}</StatusBadge>) : <p className="text-sm text-text-secondary">Nenhum meio ativo.</p>}</div>
                </div>
              </div>
            </Panel>
            <Panel title="Modelo de mensalidade" description="O padrão acompanha automaticamente as alterações nas faixas. Escolha um modelo específico apenas para condições comerciais especiais.">
              <label className="text-sm font-semibold">Modelo aplicado<select className="field" value={billingPlan} disabled={!billingPlans || billingBusy} onChange={event=>{setBillingPlan(event.target.value);setBillingNotice('');}}>
                <option value="">Padrão vigente {billingPlans?.find(plan=>plan.isDefault && plan.active)?.name ? `— ${billingPlans.find(plan=>plan.isDefault && plan.active)?.name}` : ''}</option>
                {billingPlans?.filter(plan=>plan.active && plan.tiers?.length && plan.tiers.every(t=>Number.isInteger(t.minRevenueCents))).map(plan=><option key={plan._id} value={plan._id}>{plan.name} (específico)</option>)}
              </select></label>
              {detail.establishment.billingPlanId && !detail.establishment.billingPlanMode && <p className="mt-2 text-xs text-text-secondary">Vínculo antigo: {billingPlans?.find(plan=>plan._id===detail.establishment.billingPlanId)?.name ?? detail.establishment.billingPlanId}. A loja segue o padrão vigente; selecione um modelo específico se existir um acordo individual.</p>}
              {billingError && <p role="alert" className="mt-2 text-sm text-danger">{billingError}</p>}
              {billingNotice && <p role="status" className="mt-2 text-sm text-success">{billingNotice}</p>}
              <button type="button" className="mf-button mt-3" disabled={billingBusy || !billingPlans} onClick={()=>void saveBillingPlan()}>{billingBusy?'Salvando…':'Salvar modelo'}</button>
            </Panel>
            <Panel title="Integrações e cobrança">
              <div className="flex flex-wrap items-center gap-2">
                <Link href="/admin/integracoes" className="mf-button"><Truck size={16} /> Rappidex <ArrowUpRight size={14} /></Link>
                <Link href="/admin/whatsapp" className="mf-button"><Users size={16} /> WhatsApp <ArrowUpRight size={14} /></Link>
                <Link href={`/admin/cobrancas/mensalidades?restaurantId=${id}`} className="mf-button"><CreditCard size={16} /> Mensalidades <ArrowUpRight size={14} /></Link>
                {developmentSettings?.aiEnabled && <StatusBadge tone="info">IA habilitada na configuração da loja</StatusBadge>}
              </div>
            </Panel>
          </div>
        </div>}

        {tab === 'settings' && <div className="grid items-start gap-4 2xl:grid-cols-2">
          <Panel title="Operação" description="Controles de pedidos, modalidades e atendimento no salão.">
            <form onSubmit={saveSettings} className="space-y-4">
              <SwitchRow title="Recebimento de pedidos" detail="Pause temporariamente sem alterar os horários cadastrados." checked={config.open} change={open => setConfig({ ...config, open })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <SwitchRow title="Retirada no local" checked={config.pickupEnabled} change={pickupEnabled => setConfig({ ...config, pickupEnabled })} />
                <SwitchRow title="Entrega" checked={config.deliveryEnabled} change={deliveryEnabled => setConfig({ ...config, deliveryEnabled })} />
                <label className="text-sm font-semibold">Pedido mínimo (R$)<input type="number" min="0" step="0.01" className="field" value={config.minimumOrder} onChange={event => setConfig({ ...config, minimumOrder: event.target.value })} /></label>
                <label className="text-sm font-semibold">Tempo de preparo (minutos)<input type="number" min="0" className="field" value={config.preparationMinutes} onChange={event => setConfig({ ...config, preparationMinutes: event.target.value })} /></label>
              </div>
              <fieldset className="rounded-xl border border-border p-3"><legend className="px-1 text-sm font-bold">Salão e aplicativo do garçom</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SwitchRow title="Controle de mesas" checked={config.tableServiceEnabled} change={tableServiceEnabled => setConfig({
                    ...config, tableServiceEnabled, waiterAppEnabled: tableServiceEnabled && config.waiterAppEnabled,
                  })} />
                  <SwitchRow title="Aplicativo do garçom" checked={config.waiterAppEnabled} disabled={!config.tableServiceEnabled} change={waiterAppEnabled => setConfig({ ...config, waiterAppEnabled })} />
                  <label className="text-sm font-semibold">Taxa de serviço do salão (%)<input type="number" min="0" max="100" step="0.01" className="field" value={config.serviceFeePercent} onChange={event => setConfig({ ...config, serviceFeePercent: event.target.value })} /></label>
                  <SwitchRow title="Pedidos pelo QR da mesa" checked={config.qrOrderingEnabled} disabled={!config.tableServiceEnabled} change={qrOrderingEnabled => setConfig({ ...config, qrOrderingEnabled })} />
                </div>
                {config.qrOrderingEnabled && <div className="mt-3"><SwitchRow title="Pedir aprovação do garçom" checked={config.qrRequireWaiterApproval} change={qrRequireWaiterApproval => setConfig({ ...config, qrRequireWaiterApproval })} /></div>}
              </fieldset>
              {!config.pickupEnabled && !config.deliveryEnabled && !config.tableServiceEnabled && <p role="alert" className="text-sm font-semibold text-danger">Ative pelo menos uma modalidade de atendimento.</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="mf-button mf-button--primary" disabled={busy || (!config.pickupEnabled && !config.deliveryEnabled && !config.tableServiceEnabled)}>{busy ? 'Salvando…' : 'Salvar operação'}</button>
                <button type="button" className="mf-button" onClick={() => setTab('hours')}>Editar horários</button>
              </div>
            </form>
          </Panel>

          {developmentSettings && developmentForm && <Panel
            title="Taxa de desenvolvimento e atendimento com IA"
            description={'Valor global por pedido elegível · ' + formatDevelopmentFee(developmentSettings.developmentFeeCents)}
            actions={<Link href="/admin/taxa-de-desenvolvimento" className="mf-button">Valor global <ArrowUpRight size={16} /></Link>}
          >
            <form onSubmit={saveDevelopmentSettings} className="space-y-4">
              <SwitchRow title="Cobrar taxa de desenvolvimento" checked={developmentForm.developmentFeeEnabled} disabled={busy} change={developmentFeeEnabled => setDevelopmentDraft({ ...developmentForm, developmentFeeEnabled })} />
              <label className="block text-sm font-semibold">Aplicar taxa a<select className="field" disabled={busy} value={developmentForm.developmentFeeMode} onChange={event => setDevelopmentDraft({
                ...developmentForm, developmentFeeMode: event.target.value === 'AI_ONLY' ? 'AI_ONLY' : 'ALL_DIGITAL',
              })}>
                <option value="ALL_DIGITAL">{developmentFeeModeLabels.ALL_DIGITAL}</option>
                <option value="AI_ONLY">{developmentFeeModeLabels.AI_ONLY}</option>
              </select></label>
              <SwitchRow title="Habilitar atendimento com inteligência artificial" checked={developmentForm.aiEnabled} disabled={busy} change={aiEnabled => setDevelopmentDraft({ ...developmentForm, aiEnabled })} />
              <button type="submit" className="mf-button mf-button--primary" disabled={busy || !developmentDraft}>Salvar taxa e atendimento com IA</button>
            </form>
          </Panel>}

          <Panel title="Cobertura de entrega" description="Configure uma taxa única ou preços por bairro.">
            {config.deliveryEnabled && !activeZones.length && <p role="alert" className="mb-4 rounded-xl bg-gold/15 p-3 text-sm font-semibold text-warning">Entrega ativada sem uma região de cobertura ativa.</p>}
            <fieldset className="flex flex-wrap gap-3"><legend className="mb-2 text-sm font-semibold">Tipo de cobertura</legend>
              <label className="mf-button"><input type="radio" name="coverage" checked={coverageType === 'ALL'} onChange={() => setCoverageType('ALL')} /> Todos os bairros</label>
              <label className="mf-button"><input type="radio" name="coverage" checked={coverageType === 'SPECIFIC'} onChange={() => setCoverageType('SPECIFIC')} /> Bairros específicos</label>
            </fieldset>
            {coverageType === 'ALL'
              ? <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={saveUniversalZone}>
                  <label className="text-sm font-semibold">Taxa única (R$)<input required type="number" min="0" step="0.01" className="field" value={allFee} onChange={event => setAllFee(event.target.value)} /></label>
                  <button className="mf-button mf-button--primary" disabled={busy}>Salvar taxa</button>
                </form>
              : <>
                  <form className="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,120px)_auto]" onSubmit={saveSpecificZone}>
                    <label className="text-sm font-semibold">Bairro<input required className="field" value={zone.name} onChange={event => setZone({ ...zone, name: event.target.value })} /></label>
                    <label className="text-sm font-semibold">Taxa (R$)<input required type="number" min="0" step="0.01" className="field" value={zone.fee} onChange={event => setZone({ ...zone, fee: event.target.value })} /></label>
                    <div className="flex flex-wrap gap-2">
                      <button className="mf-button mf-button--primary" disabled={busy}>{zone.id ? 'Salvar' : 'Adicionar'}</button>
                      {zone.id && <button className="mf-button" type="button" onClick={() => setZone({ name: '', fee: '' })}>Cancelar</button>}
                    </div>
                  </form>
                  <ul className="mt-3 divide-y divide-border">{deliveryZones.filter(item => item.coverageType !== 'ALL').map(item => (
                    <li key={item._id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{item.name} · {moneyCents(item.feeCents ?? Math.round(item.fee * 100))} <StatusBadge tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Ativo' : 'Inativo'}</StatusBadge></span>
                      <span className="flex gap-2">
                        <button className="mf-button" type="button" disabled={busy} onClick={() => {
                          setCoverageType('SPECIFIC');
                          setZone({ id: item._id, name: item.name, fee: String(item.feeCents === undefined ? item.fee : item.feeCents / 100) });
                        }}>Editar</button>
                        <button className="mf-button" type="button" disabled={busy} onClick={() => void toggleZone(item)}>{item.active ? 'Desativar' : 'Ativar'}</button>
                      </span>
                    </li>
                  ))}</ul>
                  {!deliveryZones.some(item => item.coverageType !== 'ALL') && <EmptyState title="Nenhum bairro cadastrado" />}
                </>}
          </Panel>

          <Panel title="Meios de pagamento" description="Formas disponíveis para novos pedidos.">
            <div className="grid gap-3 sm:grid-cols-2">{Object.entries(PAYMENT_METHOD_LABELS).map(([method, label]) => (
              <SwitchRow key={method} title={label} checked={paymentMethods.some(item => item.method === method && item.active)} disabled={busy} change={active => void togglePayment(method, active)} />
            ))}</div>
          </Panel>
        </div>}

        {tab === 'hours' && <Panel><BusinessHoursEditor request={request} endpoint={`/restaurants/${id}/business-hours`} /></Panel>}
        {tab === 'catalog' && <Panel><CatalogManager request={request} base={`/restaurants/${id}/manage-catalog`} establishment={establishment} /></Panel>}
      </>}
    </section>
  );
}

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="min-w-0 rounded-xl border border-border bg-background px-3 py-2.5">
    <dt className="text-xs font-medium text-text-secondary">{label}</dt>
    <dd className="mt-0.5 break-words text-sm font-semibold">{value}</dd>
  </div>;
}

function SwitchRow({ title, detail, checked, disabled, change }: { title: string; detail?: string; checked: boolean; disabled?: boolean; change: (checked: boolean) => void }) {
  return <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
    <span className="min-w-0"><strong className="block text-sm font-semibold">{title}</strong>{detail && <small className="text-text-secondary">{detail}</small>}</span>
    <input type="checkbox" role="switch" aria-label={title} checked={checked} disabled={disabled} className="peer sr-only" onChange={event => change(event.target.checked)} />
    <span aria-hidden="true" className="relative h-6 w-10 shrink-0 rounded-full bg-text-secondary/40 transition-colors after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50" />
  </label>;
}
