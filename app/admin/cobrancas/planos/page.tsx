'use client';

import { Check, Layers3, Pencil, Plus, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useDashboard } from '../../../../components/dashboard/DashboardContext';
import { FinanceNavigation } from '../../../../components/finance/FinanceNavigation';
import { DataTable, EmptyState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../../components/ui/dashboard';
import { money, tierLabel } from '../../../../lib/finance-display';
import { serializeTiers, type TierForm } from '../../../../lib/billing-plan-form';

type Tier = { minRevenueCents: number; maxRevenueCents: number | null; amountCents: number };
type Plan = { _id: string; name: string; active: boolean; isDefault: boolean; dueDay?: number; tiers: Tier[] };
type PlanForm = { name: string; active: boolean; isDefault: boolean; dueDay: string; tiers: TierForm[] };

const reais = (value?: number | null) => value == null ? '' : (value / 100).toFixed(2).replace('.', ',');
const initialForm: PlanForm = {
  name: 'Menu Flow por faturamento', active: true, isDefault: false, dueDay: '5',
  tiers: [{ min: '0,00', max: '', amount: '' }],
};
const planForm = (plan: Plan): PlanForm => ({
  name: plan.name, active: plan.active, isDefault: plan.isDefault, dueDay: String(plan.dueDay ?? 5),
  tiers: plan.tiers.map(tier => ({ min: reais(tier.minRevenueCents), max: reais(tier.maxRevenueCents), amount: reais(tier.amountCents) })),
});

const hasRevenueTiers = (plan: Plan) => plan.tiers?.some((tier) => tier.minRevenueCents !== undefined);

export default function Page() {
  const { request } = useDashboard();
  const formRef = useRef<HTMLFormElement>(null);
  const initialized = useRef(false);
  const [plans, setPlans] = useState<Plan[]>();
  const [form, setForm] = useState<PlanForm>(initialForm);
  const [editing, setEditing] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await request<Plan[]>('/billing/plans', { cache: 'no-store', signal });
      if (!signal?.aborted) {
        setPlans(result);
        if (!initialized.current) {
          const current = result.find(plan => plan.active && plan.isDefault && hasRevenueTiers(plan));
          if (current) { setEditing(current._id); setForm(planForm(current)); }
          initialized.current = true;
        }
      }
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as faixas.');
    }
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const activePlan = plans?.find((plan) => plan.active && plan.isDefault && hasRevenueTiers(plan));

  function resetForm() {
    setEditing(activePlan?._id ?? '');
    setForm(activePlan ? planForm(activePlan) : initialForm);
  }
  function newForm() { setEditing(''); setForm(initialForm); setError(''); setNotice(''); }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        name: form.name.trim(),
        active: form.active,
        isDefault: form.isDefault,
        dueDay: Number(form.dueDay),
        tiers: serializeTiers(form.tiers),
      };
      const saved = await request<Plan>(editing ? `/billing/plans/${editing}` : '/billing/plans', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      setEditing(saved._id);
      setForm(planForm(saved));
      await load();
      setNotice('Faixas de cobrança salvas.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar as faixas.');
    } finally {
      setBusy(false);
    }
  }

  function edit(plan: Plan) {
    if (!hasRevenueTiers(plan)) {
      setError('Planos legados por quantidade de pedidos estão disponíveis para consulta.');
      return;
    }
    setError('');
    setNotice('');
    setEditing(plan._id);
    setForm(planForm(plan));
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateTier(index: number, field: keyof TierForm, value: string) {
    setForm((previous) => ({ ...previous, tiers: previous.tiers.map((tier, offset) => offset === index ? { ...tier, [field]: value } : tier) }));
  }

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Faixas por faturamento" description="Altere as faixas vigentes; a página inicial, estimativas e novas mensalidades usam o modelo padrão salvo. Cobranças emitidas mantêm seus valores." />
      <FinanceNavigation scope="admin" current="/admin/cobrancas/planos" />

      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Modelos cadastrados" value={plans?.length ?? '—'} icon={<Layers3 size={19} />} />
        <MetricCard label="Modelos ativos" value={plans?.filter((plan) => plan.active && hasRevenueTiers(plan)).length ?? '—'} icon={<Check size={19} />} />
        <MetricCard label="Faixas do modelo padrão" value={activePlan?.tiers.length ?? '—'} icon={<SlidersHorizontal size={19} />} detail={activePlan?.name} />
      </div>

      {activePlan && <Panel title="Modelo padrão vigente" description={activePlan.name} actions={<button type="button" className="mf-button" onClick={() => edit(activePlan)}><Pencil size={16}/> Editar faixas vigentes</button>}>
        <DataTable caption="Faixas do modelo padrão">
          <thead><tr><th scope="col">Faturamento elegível</th><th scope="col" className="text-right">Mensalidade</th></tr></thead>
          <tbody>{activePlan.tiers.map((tier) => <tr key={tier.minRevenueCents}><td>{tierLabel(tier)}</td><td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(tier.amountCents)}</td></tr>)}</tbody>
        </DataTable>
        {activePlan.dueDay && <p className="mt-3 text-sm text-text-secondary">Vencimento padrão no dia {activePlan.dueDay}.</p>}
      </Panel>}

      <Panel
        title={editing ? 'Editar modelo' : 'Novo modelo de cobrança'}
        description="Preencha faixas contínuas de faturamento e deixe o último limite vazio para uma faixa ilimitada."
        actions={<div className="flex flex-wrap gap-2"><button type="button" onClick={resetForm} className="mf-button">Voltar ao padrão</button><button type="button" onClick={newForm} className="mf-button"><Plus size={16}/> Novo modelo</button></div>}
      >
        <form ref={formRef} onSubmit={save} className="scroll-m-28 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 basis-full text-sm font-semibold sm:basis-64">Nome<input required className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label className="text-sm font-semibold">Dia do vencimento<input type="number" required min={1} max={28} className="field" value={form.dueDay} onChange={event => setForm({...form, dueDay: event.target.value})}/></label>
            <label className="flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} /> Modelo ativo</label>
            <label className="flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold"><input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} /> Modelo padrão</label>
          </div>

          {form.tiers.map((tier, index) => (
            <fieldset key={index} className="grid gap-3 rounded-xl border border-border bg-background p-4 sm:grid-cols-3">
              <legend className="px-1 text-sm font-semibold">Faixa {index + 1}</legend>
              <label className="text-sm font-semibold">Faturamento mínimo (R$)<input required className="field" inputMode="decimal" value={tier.min} onChange={(event) => updateTier(index, 'min', event.target.value)} /></label>
              <label className="text-sm font-semibold">Faturamento máximo (R$)<input className="field" inputMode="decimal" placeholder="Sem limite" value={tier.max} onChange={(event) => updateTier(index, 'max', event.target.value)} /></label>
              <label className="text-sm font-semibold">Mensalidade (R$)<input required className="field" inputMode="decimal" value={tier.amount} onChange={(event) => updateTier(index, 'amount', event.target.value)} /></label>
              {form.tiers.length > 1 && <button type="button" className="mf-button text-danger sm:col-span-3 w-fit" onClick={() => setForm(previous => ({...previous, tiers: previous.tiers.filter((_, offset) => offset !== index)}))}><Trash2 size={16}/> Remover faixa</button>}
            </fieldset>
          ))}

          <button type="button" className="mf-button" onClick={() => setForm(previous => ({...previous, tiers: [...previous.tiers, {min: "", max: "", amount: ""}]}))}><Plus size={16}/> Adicionar faixa</button>
          <p className="text-sm text-text-secondary">A base da mensalidade é o valor dos produtos vendidos menos descontos, considerando vendas concluídas.</p>
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
          {notice && <p role="status" className="text-sm font-semibold text-success">{notice}</p>}
          <div className="flex justify-end"><button type="submit" disabled={busy || !plans} className="mf-button mf-button--primary"><Save size={17} aria-hidden="true" /> {busy ? 'Salvando…' : 'Salvar faixas'}</button></div>
        </form>
      </Panel>

      <Panel title="Histórico de modelos">
        {plans?.length ? (
          <div className="divide-y divide-border">
            {plans.map((plan) => {
              const current = hasRevenueTiers(plan);
              return (
                <article key={plan._id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1 basis-56">
                    <h3 className="break-words font-bold">{plan.name}</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <StatusBadge tone={plan.active ? 'success' : 'neutral'}>{plan.active ? 'Ativo' : 'Inativo'}</StatusBadge>
                      {plan.isDefault && <StatusBadge tone="neutral">Padrão</StatusBadge>}
                      {!current && <StatusBadge tone="neutral">Legado por pedidos</StatusBadge>}
                    </div>
                    {current && <p className="mt-2 text-sm text-text-secondary">{plan.tiers.map((tier) => `${tierLabel(tier)} · ${money(tier.amountCents)}`).join(' / ')}</p>}
                  </div>
                  <button type="button" onClick={() => edit(plan)} className="mf-button"><Pencil size={16} aria-hidden="true" /> Editar</button>
                </article>
              );
            })}
          </div>
        ) : plans ? <EmptyState title="Nenhum modelo cadastrado" /> : !error && <p role="status" className="text-sm text-text-secondary">Carregando modelos…</p>}
      </Panel>
    </section>
  );
}
