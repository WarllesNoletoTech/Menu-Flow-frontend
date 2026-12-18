'use client';

import Link from 'next/link';
import { CalendarDays, CreditCard, Download, Receipt, Settings2, WalletCards } from 'lucide-react';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDashboard } from '../../../../components/dashboard/DashboardContext';
import { FinanceNavigation } from '../../../../components/finance/FinanceNavigation';
import { ChartCard } from '../../../../components/ui/charts';
import { Dialog, EmptyState, MetricCard, PageHeader, Pagination, Panel, StatusBadge } from '../../../../components/ui/dashboard';
import {
  currentBillingMonth, downloadFinancePdf, financeDate, type InvoiceStatus, invoiceStatuses,
  money, monthLabel, previousBillingMonth,
} from '../../../../lib/finance-display';

type Invoice = {
  _id: string;
  period: string;
  revenueCents?: number;
  completedOrderCount: number;
  amountCents: number;
  status: InvoiceStatus;
  dueDate?: string;
  paidAt?: string;
  restaurantId?: { _id: string; name: string; tradeName?: string } | null;
};

type PaymentSettings = { pixReceiverName?: string; pixKey?: string };
type InvoiceSummary = { status: InvoiceStatus; count: number; amountCents: number };
type InvoiceList = {
  items: Invoice[];
  pagination: { page: number; pages: number; total: number };
  summary?: InvoiceSummary[];
};
type InvoiceAction = 'PAID' | 'WAIVED' | 'CANCELLED' | 'DELETE';

const statuses = Object.keys(invoiceStatuses) as InvoiceStatus[];
const actions: Record<InvoiceAction, string> = {
  PAID: 'Marcar como paga',
  WAIVED: 'Isentar',
  CANCELLED: 'Cancelar cobrança',
  DELETE: 'Excluir cobrança',
};

function restaurantName(invoice: Invoice) {
  return invoice.restaurantId?.tradeName || invoice.restaurantId?.name || 'Estabelecimento indisponível';
}

export default function Page() {
  return <Suspense fallback={<p role="status">Carregando mensalidades…</p>}><MonthlyInvoices /></Suspense>;
}

function MonthlyInvoices() {
  const { request } = useDashboard();
  const [cycle, setCycle] = useState(currentBillingMonth);
  const [scope, setScope] = useState<"all"|"cycle">("all");
  const restaurantId = useSearchParams().get("restaurantId") || "";
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<InvoiceList>();
  const [payment, setPayment] = useState<PaymentSettings>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloadId, setDownloadId] = useState('');
  const [pending, setPending] = useState<{ invoice: Invoice; action: InvoiceAction }>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const reference = previousBillingMonth(cycle);

  const loadInvoices = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const search = new URLSearchParams({ page: String(page), limit: '20' });
      if (scope === 'cycle') search.set('period', reference);
      if (restaurantId) search.set('restaurantId', restaurantId);
      if (status) search.set('status', status);
      const result = await request<InvoiceList>('/billing/invoices?' + search.toString(), { cache: 'no-store', signal });
      if (signal?.aborted) return;
      if (page > Math.max(1, result.pagination.pages)) setPage(Math.max(1, result.pagination.pages));
      setList(result);
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as mensalidades.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, reference, request, status, scope, restaurantId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadInvoices(controller.signal);
    return () => controller.abort();
  }, [loadInvoices]);

  useEffect(() => {
    const controller = new AbortController();
    request<PaymentSettings | null>('/billing/settings/payment', { cache: 'no-store', signal: controller.signal })
      .then((value) => { if (!controller.signal.aborted) setPayment(value ?? {}); })
      .catch(() => { if (!controller.signal.aborted) setPayment({}); });
    return () => controller.abort();
  }, [request]);

  async function generate() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result = await request<{ results: Array<{ created?: boolean; alreadyExists?: boolean; awaitingPeriodClose?: boolean }> }>('/billing/invoices/generate', {
        method: 'POST',
        body: JSON.stringify({ period: reference }),
      });
      const created = result.results.filter((item) => item.created).length;
      const existing = result.results.filter((item) => item.alreadyExists).length;
      const pendingClose = result.results.filter((item) => item.awaitingPeriodClose).length;
      setNotice([
        `${created} mensalidade(s) gerada(s).`,
        existing ? `${existing} já cadastrada(s).` : '',
        pendingClose ? `${pendingClose} loja(s) aguardando o fechamento do mês no fuso local.` : '',
      ].filter(Boolean).join(' '));
      await loadInvoices();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível gerar as mensalidades.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction() {
    if (!pending) return;
    const { invoice, action } = pending;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const base = `/billing/invoices/${invoice._id}`;
      if (action === 'DELETE') await request(base, { method: 'DELETE' });
      else await request(`${base}/status`, { method: 'PATCH', body: JSON.stringify({ status: action }) });
      setPending(undefined);
      setNotice(action === 'DELETE' ? 'Cobrança excluída.' : 'Cobrança atualizada.');
      await loadInvoices();
    } catch (cause) {
      setPending(undefined);
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a cobrança.');
    } finally {
      setBusy(false);
    }
  }

  async function savePaymentSettings() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await request('/billing/settings/payment', {
        method: 'PUT',
        body: JSON.stringify({ pixReceiverName: payment?.pixReceiverName || '', pixKey: payment?.pixKey || '' }),
      });
      setNotice('Dados PIX atualizados.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar os dados PIX.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadInvoice(invoice: Invoice) {
    setDownloadId(invoice._id);
    setError('');
    try {
      await downloadFinancePdf(`/billing/invoices/${invoice._id}/pdf`, `menu-flow-mensalidade-${invoice.period}.pdf`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível baixar a mensalidade.');
    } finally {
      setDownloadId('');
    }
  }

  const summary = list?.summary;
  const scopeLabel = scope === 'all' ? 'Todas as competências' : monthLabel(reference);
  const amountFor = (key: InvoiceStatus) => summary?.find((item) => item.status === key)?.amountCents ?? 0;
  const countFor = (key: InvoiceStatus) => summary?.find((item) => item.status === key)?.count ?? 0;
  const hasSummary = Boolean(summary) && !loading;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Mensalidades"
        description="Consulte todas as mensalidades, inclusive as anteriores, e confirme os pagamentos."
        actions={<Link href="/admin/cobrancas/planos" className="mf-button"><Settings2 size={17} aria-hidden="true" /> Configurar faixas</Link>}
      />
      <FinanceNavigation scope="admin" current="/admin/cobrancas/mensalidades" />

      {restaurantId && <div className="mf-panel flex flex-wrap items-center justify-between gap-2 p-3 text-sm"><strong>{list?.items[0] ? restaurantName(list.items[0]) : 'Estabelecimento selecionado'}</strong><Link href="/admin/cobrancas/mensalidades" className="mf-button">Ver todas as lojas</Link></div>}
      <Panel title="Ciclo de cobrança" description="O ciclo mensal usa o faturamento do mês anterior. Novas cobranças usam as faixas vigentes; mensalidades já emitidas mantêm o valor original.">
        <div className="flex flex-wrap items-end gap-4">
          <label className="w-full text-sm font-semibold sm:w-48">Mês da cobrança<input type="month" max={currentBillingMonth()} disabled={busy} className="field" value={cycle} onChange={(event) => { if (event.target.value) { setCycle(event.target.value); setPage(1); setList(undefined); } }} /></label>
          <div className="min-w-40 pb-2 text-sm text-text-secondary"><CalendarDays size={16} className="mr-1.5 inline" aria-hidden="true" /> Referência <strong className="ml-1 text-text-primary">{monthLabel(reference)}</strong></div>
          <button type="button" disabled={busy || cycle > currentBillingMonth()} onClick={() => void generate()} className="mf-button mf-button--primary sm:ml-auto">{busy ? 'Processando…' : 'Gerar / conferir mensalidades'}</button>
        </div>
      </Panel>

      {error && <p role="alert" className="rounded-xl border border-danger/30 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-success/30 px-4 py-3 text-sm font-semibold text-success">{notice}</p>}

      <div className="mf-panel flex flex-wrap items-center justify-between gap-3 p-3">
        <div><h2 className="font-bold text-sm">Período dos indicadores e do histórico</h2><p className="mt-1 text-xs text-text-secondary">{scope === 'all' ? 'Inclui mensalidades de todos os ciclos, mesmo quando a última já foi paga.' : 'Apenas a competência selecionada acima.'}</p></div>
        <div className="flex flex-wrap gap-2" aria-label="Período das mensalidades">
          <button type="button" aria-pressed={scope === 'all'} className={`mf-button ${scope === 'all' ? 'mf-button--primary' : ''}`} onClick={() => { setScope('all'); setPage(1); }}>Todas as competências</button>
          <button type="button" aria-pressed={scope === 'cycle'} className={`mf-button ${scope === 'cycle' ? 'mf-button--primary' : ''}`} onClick={() => { setScope('cycle'); setPage(1); }}>Competência selecionada</button>
        </div>
      </div>
      <div className="grid gap-3 mf-metric-grid">
        <MetricCard label="Mensalidades pagas" icon={<Receipt size={19} />} value={hasSummary ? money(amountFor('PAID')) : '—'} detail={hasSummary ? `${countFor('PAID')} cobranças` : undefined} />
        <MetricCard label="Mensalidades pendentes" icon={<CalendarDays size={19} />} value={hasSummary ? money(amountFor('OPEN')) : '—'} detail={hasSummary ? `${countFor('OPEN')} cobranças` : undefined} />
        <MetricCard label="Mensalidades vencidas" icon={<CreditCard size={19} />} value={hasSummary ? money(amountFor('OVERDUE')) : '—'} detail={hasSummary ? `${countFor('OVERDUE')} cobranças` : undefined} />
        <MetricCard label="A receber" icon={<WalletCards size={19} />} value={hasSummary ? money(amountFor('OPEN') + amountFor('OVERDUE')) : '—'} detail="Pendentes e vencidas" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Cobranças por situação" description={scopeLabel} variant="bars" data={hasSummary ? statuses.map((key) => ({ label: invoiceStatuses[key].label, value: amountFor(key) })) : []} format={money} />
        <Panel
          title="Dados PIX do Menu Flow"
          description="Visíveis aos estabelecimentos com mensalidade pendente."
          actions={<button type="button" disabled={busy || !payment} onClick={() => void savePaymentSettings()} className="mf-button">Salvar PIX</button>}
        >
          <div className="space-y-3">
            <label className="block text-sm font-semibold">Favorecido<input className="field" disabled={!payment} value={payment?.pixReceiverName ?? ''} onChange={(event) => setPayment({ ...payment, pixReceiverName: event.target.value })} /></label>
            <label className="block text-sm font-semibold">Chave PIX<input className="field" disabled={!payment} value={payment?.pixKey ?? ''} onChange={(event) => setPayment({ ...payment, pixKey: event.target.value })} /></label>
          </div>
        </Panel>
      </div>

      <Panel
        title="Histórico de mensalidades"
        description={`${scopeLabel} · ${list?.pagination.total ?? 0} cobranças`}
        actions={
          <label className="text-sm font-semibold">
            <span className="sr-only">Filtrar por situação</span>
            <select className="field !mt-0 min-w-40" disabled={busy} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">Todas as situações</option>
              {statuses.map((key) => <option key={key} value={key}>{invoiceStatuses[key].label}</option>)}
            </select>
          </label>
        }
      >
        {loading ? <p role="status" className="p-4 text-sm text-text-secondary">Carregando mensalidades…</p> : list?.items.length ? (
          <>
            <div className="divide-y divide-border">
              {list.items.map((invoice) => {
                const state = invoiceStatuses[invoice.status];
                const canUpdate = invoice.status === 'OPEN' || invoice.status === 'OVERDUE';
                return (
                  <article key={invoice._id} className="grid gap-4 py-4 lg:grid-cols-[minmax(160px,1fr)_minmax(120px,.8fr)_minmax(120px,.7fr)_minmax(180px,1fr)] lg:items-center">
                    <div className="min-w-0">
                      <h3 className="break-words font-bold">{restaurantName(invoice)}</h3>
                      <p className="mt-1 text-xs font-semibold text-text-secondary capitalize">{monthLabel(invoice.period)}</p>
                      <p className="mt-1 text-sm text-text-secondary">Vencimento {financeDate(invoice.dueDate)}</p>
                      {invoice.paidAt && <p className="text-sm text-text-secondary">Pagamento {financeDate(invoice.paidAt)}</p>}
                    </div>
                    <div>
                      <p className="text-xs text-text-secondary">Faturamento considerado</p>
                      <strong className="block">{invoice.revenueCents === undefined ? 'Modelo anterior' : money(invoice.revenueCents)}</strong>
                      <p className="text-xs text-text-secondary">{invoice.completedOrderCount} vendas consideradas</p>
                    </div>
                    <div>
                      <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
                      <strong className="mt-1 block text-base tabular-nums">{money(invoice.amountCents)}</strong>
                    </div>
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      <button type="button" disabled={downloadId === invoice._id} onClick={() => void downloadInvoice(invoice)} className="mf-button"><Download size={15} aria-hidden="true" /> PDF</button>
                      {canUpdate && <button type="button" disabled={busy} onClick={() => setPending({ invoice, action: 'PAID' })} className="mf-button">Marcar paga</button>}
                      <details className="min-w-28 text-sm">
                        <summary className="cursor-pointer select-none rounded-xl border border-border px-3 py-2.5 font-semibold">Mais ações</summary>
                        <div className="mt-2 grid gap-1">
                          {canUpdate && <><button type="button" onClick={() => setPending({ invoice, action: 'WAIVED' })} className="rounded-lg px-3 py-2 text-left hover:bg-background">Isentar</button><button type="button" onClick={() => setPending({ invoice, action: 'CANCELLED' })} className="rounded-lg px-3 py-2 text-left hover:bg-background">Cancelar</button></>}
                          <button type="button" onClick={() => setPending({ invoice, action: 'DELETE' })} className="rounded-lg px-3 py-2 text-left text-danger hover:bg-background">Excluir</button>
                        </div>
                      </details>
                    </div>
                  </article>
                );
              })}
            </div>
            <Pagination page={list.pagination.page} pages={list.pagination.pages} onPageChange={setPage} label="Páginas de mensalidades" />
          </>
        ) : !error && <EmptyState title="Nenhuma mensalidade encontrada" description="Selecione outra competência, situação ou use a conferência manual do ciclo." />}
      </Panel>

      {pending && <Dialog title={actions[pending.action]} onClose={() => { if (!busy) setPending(undefined); }}>
        <p className="text-sm text-text-secondary">{restaurantName(pending.invoice)} · {monthLabel(pending.invoice.period)} · {money(pending.invoice.amountCents)}</p>
        {pending.action === 'DELETE' && <p className="mt-3 text-sm text-text-secondary">Esta ação exclui o registro da mensalidade. O faturamento do período continua disponível para reprocessamento.</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="mf-button" disabled={busy} onClick={() => setPending(undefined)}>Voltar</button>
          <button type="button" className={`mf-button ${pending.action === 'DELETE' ? 'mf-button--danger' : 'mf-button--primary'}`} disabled={busy} onClick={() => void confirmAction()}>{busy ? 'Processando…' : actions[pending.action]}</button>
        </div>
      </Dialog>}
    </section>
  );
}
