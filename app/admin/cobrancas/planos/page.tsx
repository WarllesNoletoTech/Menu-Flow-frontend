'use client';

import { Check, Layers3, Pencil, Save, SlidersHorizontal } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useDashboard } from '../../../../components/dashboard/DashboardContext';
import { FinanceNavigation } from '../../../../components/finance/FinanceNavigation';
import { DataTable, EmptyState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../../components/ui/dashboard';
import { money, tierLabel } from '../../../../lib/finance-display';

type Tier = { minRevenueCents: number; maxRevenueCents: number | null; amountCents: number };
type Plan = { _id: string; name: string; active: boolean; isDefault: boolean; dueDay?: number; tiers: Tier[] };
type TierForm = { min: string; max: string; amount: string };
type PlanForm = { name: string; active: boolean; isDefault: boolean; tiers: TierForm[] };

const cents = (value: string) => Math.round((Number(value.replace(',', '.')) || 0) * 100);
const reais = (value?: number | null) => value == null ? '' : (value / 100).toFixed(2).replace('.', ',');
const initialForm: PlanForm = {
  name: 'Menu Flow por faturamento',
  active: true,
  isDefault: true,
  tiers: [
    { min: '0,00', max: '1000,00', amount: '49,90' },
    { min: '1000,01', max: '3500,00', amount: '69,90' },
    { min: '3500,01', max: '', amount: '129,90' },
  ],
};

const hasRevenueTiers = (plan: Plan) => plan.tiers?.some((tier) => tier.minRevenueCents !== undefined);

export default function Page() {
  const { request } = useDashboard();
  const formRef = useRef<HTMLFormElement>(null);
  const [plans, setPlans] = useState<Plan[]>();
  const [form, setForm] = useState<PlanForm>(initialForm);
  const [editing, setEditing] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await request<Plan[]>('/billing/plans', { cache: 'no-store', signal });
      if (!signal?.aborted) setPlans(result);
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
    setEditing('');
    setForm(initialForm);
  }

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
        tiers: form.tiers.map((tier) => ({
          minRevenueCents: cents(tier.min),
          maxRevenueCents: tier.max.trim() ? cents(tier.max) : null,
          amountCents: cents(tier.amount),
        })),
      };
      await request(editing ? `/billing/plans/${editing}` : '/billing/plans', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      resetForm();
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
    setForm({
      name: plan.name,
      active: plan.active,
      isDefault: plan.isDefault,
      tiers: plan.tiers.map((tier) => ({ min: reais(tier.minRevenueCents), max: reais(tier.maxRevenueCents), amount: reais(tier.amountCents) })),
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateTier(index: number, field: keyof TierForm, value: string) {
    setForm((previous) => ({ ...previous, tiers: previous.tiers.map((tier, offset) => offset === index ? { ...tier, [field]: value } : tier) }));
  }

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Faixas por faturamento" description="Configure os modelos usados no cálculo das mensalidades dos estabelecimentos." />
      <FinanceNavigation scope="admin" current="/admin/cobrancas/planos" />

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Modelos cadastrados" value={plans?.length ?? '—'} icon={<Layers3 size={19} />} />
        <MetricCard label="Modelos ativos" value={plans?.filter((plan) => plan.active && hasRevenueTiers(plan)).length ?? '—'} icon={<Check size={19} />} />
        <MetricCard label="Faixas do modelo padrão" value={activePlan?.tiers.length ?? '—'} icon={<SlidersHorizontal size={19} />} detail={activePlan?.name} />
      </div>

      {activePlan && <Panel title="Modelo padrão vigente" description={activePlan.name}>
        <DataTable caption="Faixas do modelo padrão">
          <thead><tr><th scope="col">Faturamento elegível</th><th scope="col" className="text-right">Mensalidade</th></tr></thead>
          <tbody>{activePlan.tiers.map((tier) => <tr key={tier.minRevenueCents}><td>{tierLabel(tier)}</td><td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(tier.amountCents)}</td></tr>)}</tbody>
        </DataTable>
        {activePlan.dueDay && <p className="mt-3 text-sm text-text-secondary">Vencimento padrão no dia {activePlan.dueDay}.</p>}
      </Panel>}

      <Panel
        title={editing ? 'Editar modelo' : 'Novo modelo de cobrança'}
        description="Preencha faixas contínuas de faturamento e deixe o último limite vazio para uma faixa ilimitada."
        actions={editing && <button type="button" onClick={resetForm} className="mf-button">Cancelar edição</button>}
      >
        <form ref={formRef} onSubmit={save} className="scroll-m-28 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 basis-full text-sm font-semibold sm:basis-64">Nome<input required className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label className="flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} /> Modelo ativo</label>
            <label className="flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold"><input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} /> Modelo padrão</label>
          </div>

          {form.tiers.map((tier, index) => (
            <fieldset key={index} className="grid gap-3 rounded-xl border border-border bg-background p-4 sm:grid-cols-3">
              <legend className="px-1 text-sm font-semibold">Faixa {index + 1}</legend>
              <label className="text-sm font-semibold">Faturamento mínimo (R$)<input className="field" inputMode="decimal" value={tier.min} onChange={(event) => updateTier(index, 'min', event.target.value)} /></label>
              <label className="text-sm font-semibold">Faturamento máximo (R$)<input className="field" inputMode="decimal" placeholder="Sem limite" value={tier.max} onChange={(event) => updateTier(index, 'max', event.target.value)} /></label>
              <label className="text-sm font-semibold">Mensalidade (R$)<input className="field" inputMode="decimal" value={tier.amount} onChange={(event) => updateTier(index, 'amount', event.target.value)} /></label>
            </fieldset>
          ))}

          <p className="text-sm text-text-secondary">A base da mensalidade é o valor dos produtos vendidos menos descontos, considerando vendas concluídas.</p>
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
          {notice && <p role="status" className="text-sm font-semibold text-success">{notice}</p>}
          <div className="flex justify-end"><button type="submit" disabled={busy} className="mf-button mf-button--primary"><Save size={17} aria-hidden="true" /> {busy ? 'Salvando…' : 'Salvar faixas'}</button></div>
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
