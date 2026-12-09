'use client';
import { WeeklyDevelopmentFee } from '../../../components/finance/WeeklyDevelopmentFee';

import { BadgeCheck, ChartNoAxesCombined, Download, Receipt, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { FinanceNavigation } from '../../../components/finance/FinanceNavigation';
import { ChartCard } from '../../../components/ui/charts';
import { Dialog, EmptyState, MetricCard, PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { currentBillingMonth, downloadFinancePdf, financeDate, type InvoiceStatus, invoiceStatuses, money, monthLabel, tierLabel } from '../../../lib/finance-display';

type Tier = { minRevenueCents: number; maxRevenueCents: number | null; amountCents: number };
type Estimate = {
  period: string;
  revenueCents: number;
  completedOrderCount: number;
  amountCents: number;
  tier: Tier;
  plan: { name: string };
  availableTiers?: Tier[];
};
type PaymentSettings = { pixReceiverName?: string; pixKey?: string };
type Invoice = {
  _id: string;
  period: string;
  revenueCents?: number;
  completedOrderCount?: number;
  amountCents: number;
  status: InvoiceStatus;
  dueDate?: string;
  paidAt?: string;
  paymentSnapshot?: PaymentSettings;
  pricingSnapshot?: { tier?: Tier };
};
type SubscriptionData = { period: string; estimate: Estimate; invoices: Invoice[]; paymentSettings?: PaymentSettings };

const isPending = (invoice: Invoice) => invoice.status === 'OPEN' || invoice.status === 'OVERDUE';

function PaymentDetails({ settings }: { settings?: PaymentSettings }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-border bg-background p-3"><dt className="text-xs text-text-secondary">Favorecido</dt><dd className="mt-1 break-words font-semibold">{settings?.pixReceiverName || 'Não informado'}</dd></div>
      <div className="rounded-xl border border-border bg-background p-3"><dt className="text-xs text-text-secondary">Chave PIX</dt><dd className="mt-1 break-all font-semibold">{settings?.pixKey || 'Não informada'}</dd></div>
    </dl>
  );
}

export default function Page() {
  const { request } = useEmpresa();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('aba') === 'taxa-desenvolvimento' ? 'development-fee' : 'monthly';
  const [data, setData] = useState<SubscriptionData>();
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Invoice>();
  const [pdfLoading, setPdfLoading] = useState('');
  const [period] = useState(currentBillingMonth);

  useEffect(() => {
    if (activeTab !== 'monthly') return;
    let controller: AbortController | undefined;
    function refresh() {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      request<SubscriptionData>(`/billing/me?period=${period}`, { cache: 'no-store', signal: current.signal })
        .then(value => { if (!current.signal.aborted) { setData(value); setError(''); } })
        .catch(cause => { if (!current.signal.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a mensalidade.'); });
    }
    function refreshVisible() { if (document.visibilityState === 'visible') refresh(); }
    refresh();
    window.addEventListener('focus', refreshVisible);
    document.addEventListener('visibilitychange', refreshVisible);
    const timer = window.setInterval(refreshVisible, 60_000);
    return () => {
      controller?.abort(); window.clearInterval(timer);
      window.removeEventListener('focus', refreshVisible);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [activeTab, period, request]);

  async function downloadInvoice(invoice: Invoice) {
    setPdfLoading(invoice._id);
    setError('');
    try {
      await downloadFinancePdf(`/billing/me/invoices/${invoice._id}/pdf`, `menu-flow-mensalidade-${invoice.period}.pdf`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível baixar o PDF.');
    } finally {
      setPdfLoading('');
    }
  }

  const estimate = data?.estimate;
  const max = estimate?.tier.maxRevenueCents;
  const progress = !estimate || max === null || max === undefined ? 0 : Math.min(100, Math.max(0, (estimate.revenueCents / Math.max(1, max)) * 100));
  const due = data?.invoices.filter(isPending) ?? [];
  const historyTrend = (data?.invoices ?? []).slice(0, 12).reverse();

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={activeTab === 'monthly' ? 'Mensalidade' : 'Taxa de desenvolvimento'}
        description={activeTab === 'monthly' ? 'Veja as faixas vigentes e as mensalidades emitidas. Os valores históricos não são recalculados.' : 'Acompanhe as taxas semanais geradas pelos pedidos concluídos. O histórico preserva o valor apurado em cada semana.'}
      />
      <FinanceNavigation scope="merchant" current={activeTab === 'monthly' ? '/empresa/assinatura?aba=mensalidade' : '/empresa/assinatura?aba=taxa-desenvolvimento'} />
      {activeTab === 'development-fee' ? (
        <WeeklyDevelopmentFee request={request} />
      ) : (
        <>
      {error && <p role="alert" className="rounded-xl border border-danger/30 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
      {!data && !error && <p role="status" className="mf-card p-5 text-sm text-text-secondary">Carregando mensalidade…</p>}

      {data && estimate && <>
        <div className="grid gap-3 mf-metric-grid">
          <MetricCard label="Faturamento elegível do mês" value={money(estimate.revenueCents)} icon={<ChartNoAxesCombined size={19} />} detail={monthLabel(period)} />
          <MetricCard label="Mensalidade estimada" value={money(estimate.amountCents)} icon={<Receipt size={19} />} detail={estimate.plan.name} />
          <MetricCard label="Vendas consideradas" value={estimate.completedOrderCount.toLocaleString('pt-BR')} icon={<ShoppingBag size={19} />} />
          <MetricCard label="Mensalidades a pagar" value={money(due.reduce((total, invoice) => total + invoice.amountCents, 0))} icon={<BadgeCheck size={19} />} detail={`${due.length} cobranças abertas ou vencidas no histórico`} />
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="Faixa atual" description="A mensalidade usa o valor dos produtos vendidos, descontadas as reduções aplicadas, no mês de referência.">
            <p className="text-lg font-bold">{tierLabel(estimate.tier)}</p>
            {max !== null && max !== undefined && <>
              <div role="progressbar" aria-label="Faturamento dentro da faixa" aria-valuenow={Math.round(progress)} className="mt-4 h-2.5 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-success" style={{ width: `${progress}%` }} /></div>
              <p className="mt-2 text-sm text-text-secondary">{money(Math.max(0, max - estimate.revenueCents + 1))} até a próxima faixa</p>
            </>}
            <dl className="mt-4 grid gap-2 sm:grid-cols-2">
              {(estimate.availableTiers?.length ? estimate.availableTiers : [estimate.tier]).map((tier) => (
                <div key={tier.minRevenueCents} className={`rounded-xl border p-3 ${tier.minRevenueCents === estimate.tier.minRevenueCents ? 'border-success' : 'border-border'}`}>
                  <dt className="text-xs text-text-secondary">{tierLabel(tier)}</dt>
                  <dd className="mt-1 font-bold tabular-nums">{money(tier.amountCents)}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <ChartCard title="Evolução das mensalidades" description="Valores registrados nas últimas 12 competências." format={money} variant="line" data={historyTrend.map((invoice) => ({ label: invoice.period.split('-').reverse().join('/'), value: invoice.amountCents }))} />
        </div>

        {due.length > 0 && <Panel title="Dados para pagamento" description="Confira o vencimento e os dados registrados no PDF de cada mensalidade."><PaymentDetails settings={data.paymentSettings} /></Panel>}

        <Panel title="Histórico de mensalidades" description="As cobranças de cada competência preservam o valor calculado na emissão.">
          {data.invoices.length ? (
            <div className="divide-y divide-border">
              {data.invoices.map((invoice) => (
                <article key={invoice._id} className="grid items-center gap-3 py-4 mf-billing-row">
                  <div>
                    <StatusBadge tone={invoiceStatuses[invoice.status].tone}>{invoiceStatuses[invoice.status].label}</StatusBadge>
                    <h3 className="mt-2 font-bold capitalize">{monthLabel(invoice.period)}</h3>
                    {invoice.paidAt && <p className="text-xs text-text-secondary">Pagamento em {financeDate(invoice.paidAt)}</p>}
                  </div>
                  <div><p className="text-xs text-text-secondary">Faturamento considerado</p><strong>{invoice.revenueCents === undefined ? 'Modelo anterior' : money(invoice.revenueCents)}</strong></div>
                  <div><p className="text-xs text-text-secondary">Valor da mensalidade</p><strong className="tabular-nums">{money(invoice.amountCents)}</strong></div>
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    <button type="button" className="mf-button" onClick={() => setSelected(invoice)}>Ver cobrança</button>
                    <button type="button" className="mf-button" disabled={pdfLoading === invoice._id} onClick={() => void downloadInvoice(invoice)}><Download size={16} aria-hidden="true" /> {pdfLoading === invoice._id ? 'Gerando…' : 'PDF'}</button>
                  </div>
                </article>
              ))}
            </div>
          ) : <EmptyState title="Nenhuma mensalidade fechada ainda" description="As cobranças aparecem aqui à medida que forem emitidas." />}
        </Panel>
      </>}

      {selected && <Dialog title={`Mensalidade de ${monthLabel(selected.period)}`} onClose={() => setSelected(undefined)}>
        <StatusBadge tone={invoiceStatuses[selected.status].tone}>{invoiceStatuses[selected.status].label}</StatusBadge>
        <dl className="my-4 grid gap-3 sm:grid-cols-2">
          <div><dt className="text-sm text-text-secondary">Faturamento considerado</dt><dd className="font-bold">{selected.revenueCents === undefined ? 'Modelo anterior' : money(selected.revenueCents)}</dd></div>
          <div><dt className="text-sm text-text-secondary">Mensalidade</dt><dd className="font-bold">{money(selected.amountCents)}</dd></div>
          <div><dt className="text-sm text-text-secondary">Vendas consideradas</dt><dd className="font-bold">{selected.completedOrderCount ?? '—'}</dd></div>
          <div><dt className="text-sm text-text-secondary">Vencimento</dt><dd className="font-bold">{financeDate(selected.dueDate)}</dd></div>
          {selected.paidAt && <div><dt className="text-sm text-text-secondary">Pagamento</dt><dd className="font-bold">{financeDate(selected.paidAt)}</dd></div>}
          {selected.pricingSnapshot?.tier && <div><dt className="text-sm text-text-secondary">Faixa aplicada</dt><dd className="font-bold">{tierLabel(selected.pricingSnapshot.tier)}</dd></div>}
        </dl>
        {isPending(selected) && <PaymentDetails settings={selected.paymentSnapshot ?? data?.paymentSettings} />}
        <button type="button" className="mf-button mt-4" disabled={pdfLoading === selected._id} onClick={() => void downloadInvoice(selected)}><Download size={16} aria-hidden="true" /> {pdfLoading === selected._id ? 'Gerando…' : 'Baixar PDF da cobrança'}</button>
      </Dialog>}
        </>
      )}
    </section>
  );
}
