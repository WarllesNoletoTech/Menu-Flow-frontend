"use client";

import { ArrowDownToLine, BadgePercent, Banknote, ChartNoAxesCombined, Clock, CreditCard, Package, Printer, Receipt, ShoppingBag, Table2, Truck, Users, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from 'react-dom';
import { useEmpresa } from "../../../components/empresa/EmpresaContext";
import { FinanceNavigation } from "../../../components/finance/FinanceNavigation";
import { ChartCard } from "../../../components/ui/charts";
import { DataTable, EmptyState, LoadingState, MetricCard, PageHeader, Pagination, Panel, StatusBadge } from "../../../components/ui/dashboard";
import { currentTuesdayMondayRange, type DateRange } from "../../../lib/date-range";
import { downloadFinancePdf, money, saveFinanceFile } from "../../../lib/finance-display";
import { useOrderSocket } from "../../../lib/order-socket";
import { paymentMethodLabel } from "../../../lib/payment-methods";

type Report = {
  _id: string;
  reportNumber: string;
  periodStart: string;
  periodEnd: string;
  orderCount: number;
  serviceFeeTotalCents: number;
  includeMonthlyFee: boolean;
  monthlyFeeCents: number;
  totalCents: number;
  status: string;
  generatedAt: string;
  paidAt?: string;
  merchantViewedAt?: string;
};

type SalesReport = {
  periodStart: string;
  periodEnd: string;
  timezone: string;
  restaurantSnapshot?: { name?: string; tradeName?: string; cnpj?: string; city?: string; state?: string };
  salesMetrics: {
    completedOrders: number;
    orderTickets: number;
    tableSessions: number;
    grossRevenueCents: number;
    grossOrderVolumeCents: number;
    totalReceivedCents?: number;
    developmentFeeTotalCents?: number;
    averageTicketCents: number;
    cancelledOrders: number;
    serviceFeeTotalCents: number;
  };
  details: {
    subtotalCents: number;
    deliveryFeesCents: number;
    serviceFeeTotalCents: number;
    discountsCents: number;
    products: Array<{ productName: string; quantity: number; productRevenueCents: number }>;
    categories: Array<{ categoryName: string; quantity: number; salesCents: number }>;
    paymentMethods: Array<{ method: string; transactions: number; salesCents: number; totalReceivedCents?: number; developmentFeeCents?: number }>;
    fulfillments: Array<{ fulfillment: string; orders: number; salesCents: number }>;
    daily: Array<{ date: string; orders: number; salesCents: number }>;
    hourly: Array<{ hour: number; orders: number; salesCents: number }>;
    waiters: Array<{ waiterId: string; waiterName: string; tables: number; orders: number; subtotalCents: number; serviceFeeCents: number; discountCents: number; salesCents: number }>;
    cancellations: Array<{ orderNumber: string; fulfillment: string; amountCents: number; reason: string; date: string }>;
    cash: {
      summary: {
        openingCents: number;
        suppliesCents: number;
        withdrawalsCents: number;
        salesCents: number;
        cashSalesCents: number;
        pixSalesCents: number;
        creditSalesCents: number;
        debitSalesCents: number;
        expectedCashCents: number;
        declaredCashCents: number;
        differenceCents: number;
      };
      shifts: Array<{ id: string; status: string; openedAt: string; openedByName: string; openingAmountCents: number; closedAt?: string; closedByName?: string; expectedCashCents: number; declaredCashCents: number; differenceCents: number }>;
      operations: Array<{ id: string; type: string; amountCents: number; method?: string; recordedAt: string; recordedByName: string; note?: string }>;
    };
  };
};

const reportTabs = [
  { key: "OVERVIEW", label: "Visão geral", Icon: ChartNoAxesCombined },
  { key: "PRODUCTS", label: "Produtos", Icon: Package },
  { key: "PAYMENTS", label: "Pagamentos", Icon: CreditCard },
  { key: "WAITERS", label: "Garçons", Icon: Users },
  { key: "CASH", label: "Caixa", Icon: Banknote },
  { key: "CANCELLATIONS", label: "Cancelamentos", Icon: XCircle },
] as const;
type Tab = typeof reportTabs[number]["key"];
const PrintingReport = createContext(false);

const number = (value = 0) => new Intl.NumberFormat("pt-BR").format(value);

export default function Page() {
  const { request } = useEmpresa();
  const [range, setRange] = useState<DateRange>(currentTuesdayMondayRange);
  const [draftRange, setDraftRange] = useState<DateRange>(range);
  const [salesReport, setSalesReport] = useState<SalesReport>();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState("");
  const [periodError, setPeriodError] = useState("");
  const [tab, setTab] = useState<Tab>("OVERVIEW");
  const [waiterFilter, setWaiterFilter] = useState("ALL");
  const [previousSales, setPreviousSales] = useState<{ report: SalesReport; range: DateRange }>();
  const sequence = useRef(0);

  const load = useCallback(async (selectedRange: DateRange) => {
    const requestId = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ start: selectedRange.start, end: selectedRange.end });
      const [sales, billingReports] = await Promise.all([
        request<SalesReport>(`/billing/me/sales-report?${params.toString()}`, { cache: "no-store" }),
        request<Report[]>("/billing/me/reports", { cache: "no-store" }).catch(() => []),
      ]);
      if (requestId !== sequence.current) return;
      setSalesReport(sales);
      setReports(billingReports);
      void request<{ updated: number }>("/billing/me/reports/viewed", { method: "PATCH" }).catch(() => undefined);
    } catch (cause) {
      if (requestId === sequence.current) setError(cause instanceof Error ? cause.message : "Não foi possível carregar os relatórios.");
    } finally {
      if (requestId === sequence.current) setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    void load(range);
    const controller = new AbortController();
    setPreviousSales(undefined);
    const previous = previousEquivalentRange(range);
    if (previous) {
      const params = new URLSearchParams(previous);
      request<SalesReport>(`/billing/me/sales-report?${params}`, { cache: "no-store", signal: controller.signal })
        .then((report) => { if (!controller.signal.aborted) setPreviousSales({ report, range: previous }); })
        .catch(() => undefined);
    }
    return () => {
      controller.abort();
      sequence.current += 1;
    };
  }, [load, range, request]);
  useEffect(() => {
    const focus = () => void load(range);
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [load, range]);

  useOrderSocket(useCallback((event, value) => {
    if (event === "updated" && (value as { status?: string })?.status === "COMPLETED") void load(range);
  }, [load, range]));

  const sales = salesReport?.salesMetrics;
  const details = salesReport?.details;
  const selectedWaiters = useMemo(() => details?.waiters.filter((item) => waiterFilter === "ALL" || item.waiterId === waiterFilter) ?? [], [details?.waiters, waiterFilter]);

  function applyPeriod(next = draftRange) {
    if (!next.start || !next.end) return setPeriodError("Informe a data inicial e a data final.");
    if (next.start > next.end) return setPeriodError("A data inicial não pode ser maior que a data final.");
    setPeriodError("");
    if (next.start !== range.start || next.end !== range.end) setSalesReport(undefined);
    setDraftRange(next);
    setRange(next);
  }

  function useQuickRange(kind: "TODAY" | "YESTERDAY" | "WEEK" | "MONTH" | "TUE_MON") {
    const now = new Date();
    const today = iso(now);
    let next: DateRange;
    if (kind === "TODAY") next = { start: today, end: today };
    else if (kind === "YESTERDAY") { const d = new Date(now); d.setDate(d.getDate() - 1); const value = iso(d); next = { start: value, end: value }; }
    else if (kind === "WEEK") { const d = new Date(now); const day = d.getDay(); const offset = day === 0 ? -6 : 1 - day; d.setDate(d.getDate() + offset); next = { start: iso(d), end: today }; }
    else if (kind === "MONTH") next = { start: `${today.slice(0, 7)}-01`, end: today };
    else next = currentTuesdayMondayRange();
    applyPeriod(next);
  }

  function printReport() {
    document.body.classList.add("print-sales-report");
    flushSync(() => setPrinting(true));
    const cleanup = () => {
      setPrinting(false);
      document.body.classList.remove("print-sales-report");
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1500);
  }

  async function downloadPdf() {
    setPdfLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ start: range.start, end: range.end });
      await downloadFinancePdf(`/billing/me/sales-report/pdf?${params}`, `relatorio-${range.start}-a-${range.end}.pdf`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível gerar o PDF.");
    } finally { setPdfLoading(false); }
  }

  function exportCsv() {
    if (!salesReport) return;
    const rows: string[][] = [["RELATÓRIO MENU FLOW"], ["Período", range.start, range.end], []];
    rows.push(
      ["RESUMO"],
      ["Total vendido", cents(salesReport.salesMetrics.grossRevenueCents)],
      ["Total com taxas", cents(salesReport.salesMetrics.totalReceivedCents ?? salesReport.salesMetrics.grossOrderVolumeCents)],
      ["Vendas finalizadas", String(salesReport.salesMetrics.completedOrders)],
      ["Ticket médio", cents(salesReport.salesMetrics.averageTicketCents)],
      ["Taxa de serviço", cents(salesReport.salesMetrics.serviceFeeTotalCents)],
      ["Taxa de desenvolvimento", cents(salesReport.salesMetrics.developmentFeeTotalCents ?? 0)],
      ["Descontos", cents(salesReport.details.discountsCents)],
      [],
    );
    rows.push(["PRODUTOS", "Quantidade", "Valor"], ...salesReport.details.products.map((item) => [item.productName, String(item.quantity), cents(item.productRevenueCents)]), []);
    rows.push(
      ["FORMAS DE PAGAMENTO", "Transações", "Vendas", "Taxa de desenvolvimento", "Total com taxas"],
      ...salesReport.details.paymentMethods.map((item) => [paymentMethodLabel(item.method), String(item.transactions), cents(item.salesCents), cents(item.developmentFeeCents ?? 0), cents(item.totalReceivedCents ?? item.salesCents)]),
      [],
    );
    rows.push(["GARÇONS", "Mesas", "Pedidos", "Vendas", "Taxa de serviço"], ...salesReport.details.waiters.map((item) => [item.waiterName, String(item.tables), String(item.orders), cents(item.salesCents), cents(item.serviceFeeCents)]));
    const csv = rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
    saveFinanceFile(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), `relatorio-${range.start}-a-${range.end}.csv`);
  }

  const previousValue = previousSales?.report.salesMetrics.grossRevenueCents;
  const salesDelta = previousValue !== undefined && previousValue > 0 && sales
    ? new Intl.NumberFormat('pt-BR', { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 }).format((sales.grossRevenueCents - previousValue) / previousValue)
    : undefined;

  return (
    <section className="sales-page mx-auto max-w-7xl space-y-6">
      <style jsx global>{`
        @media print {
          body.print-sales-report aside, body.print-sales-report header.sticky, body.print-sales-report .report-no-print { display:none!important; }
          body.print-sales-report main { padding:0!important; }
          body.print-sales-report .sales-page > * { display:none!important; }
          body.print-sales-report .sales-page > .report-print-area { display:block!important; padding:7mm!important; color:#0f141a!important; background:white!important; }
          body.print-sales-report .report-print-area * { box-shadow:none!important; color:#0f141a!important; background:white!important; }
          body.print-sales-report .report-print-area section { break-inside:avoid; }
        }
      `}</style>

      <PageHeader
        title="Faturamento e relatórios"
        description="Analise vendas, pagamentos, produtos, atendimento e caixa no período selecionado."
        actions={<div className="report-no-print flex flex-wrap gap-2">
          <button type="button" className="mf-button" disabled={!salesReport} onClick={printReport}><Printer size={16} aria-hidden="true" /> Imprimir</button>
          <button type="button" className="mf-button" disabled={pdfLoading || !salesReport} onClick={() => void downloadPdf()}><ArrowDownToLine size={16} aria-hidden="true" /> {pdfLoading ? 'Gerando…' : 'PDF'}</button>
          <button type="button" className="mf-button" disabled={!salesReport} onClick={exportCsv}><ArrowDownToLine size={16} aria-hidden="true" /> CSV</button>
        </div>}
      />
      <FinanceNavigation scope="merchant" current="/empresa/faturamento" />

      <Panel title="Período de análise" className="report-no-print">
        <div className="flex flex-wrap gap-2">
          {[['TODAY', 'Hoje'], ['YESTERDAY', 'Ontem'], ['WEEK', 'Esta semana'], ['MONTH', 'Este mês'], ['TUE_MON', 'Terça a segunda']].map(([key, label]) => (
            <button type="button" className="mf-button" key={key} onClick={() => useQuickRange(key as Parameters<typeof useQuickRange>[0])}>{label}</button>
          ))}
        </div>
        <form className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => { event.preventDefault(); applyPeriod(); }}>
          <label className="text-sm font-semibold">Data inicial<input type="date" className="field" required value={draftRange.start} onChange={(event) => setDraftRange({ ...draftRange, start: event.target.value })} /></label>
          <label className="text-sm font-semibold">Data final<input type="date" className="field" required value={draftRange.end} onChange={(event) => setDraftRange({ ...draftRange, end: event.target.value })} /></label>
          <button type="submit" className="mf-button mf-button--primary">Atualizar relatório</button>
        </form>
        {periodError && <p role="alert" className="mt-2 text-sm text-danger">{periodError}</p>}
      </Panel>

      {error && <p role="alert" className="rounded-xl border border-danger/30 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
      {loading && !salesReport && <LoadingState label="Atualizando relatórios" />}

      {salesReport && details && sales && <PrintingReport.Provider value={printing}><div className="report-print-area min-w-0 space-y-5">
        <div className="hidden print:block">
          <h1 className="text-xl font-bold">Menu Flow · Relatório de faturamento</h1>
          <p>{salesReport.restaurantSnapshot?.tradeName || salesReport.restaurantSnapshot?.name}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Total vendido" value={money(sales.grossRevenueCents)} icon={<ChartNoAxesCombined size={19} />} detail={salesDelta ? `${salesDelta} ante o período anterior` : undefined} />
          <MetricCard label="Vendas finalizadas" value={number(sales.completedOrders)} icon={<ShoppingBag size={19} />} />
          <MetricCard label="Ticket médio" value={money(sales.averageTicketCents)} icon={<Receipt size={19} />} />
          <MetricCard label="Taxa de desenvolvimento" value={money(sales.developmentFeeTotalCents ?? 0)} icon={<BadgePercent size={19} />} detail="Registrada nos pedidos concluídos" />
        </div>

        <nav aria-label="Seções do relatório" className="report-no-print flex flex-wrap gap-2 border-b border-border pb-3">
          {reportTabs.map(({ key, label, Icon }) => (
            <button type="button" key={key} aria-pressed={tab === key} className={`mf-button ${tab === key ? 'mf-button--primary' : ''}`} onClick={() => setTab(key)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>
        <p className="text-sm text-text-secondary">{dateInput(range.start)} a {dateInput(range.end)} · Valores das mesas incluem serviço e descontos aplicados.</p>

        <section className={reportSection(tab === 'OVERVIEW')}>
          <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
            <ChartCard variant="line" title="Faturamento por dia" description="Vendas concluídas no período." format={money} data={details.daily.map((item) => ({ label: dateInput(item.date).slice(0, 5), value: item.salesCents }))} />
            <Panel title="Comparação de vendas" description={previousSales ? dateInput(previousSales.range.start) + ' a ' + dateInput(previousSales.range.end) : 'Período anterior equivalente'}>
              <dl className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3"><dt className="text-sm text-text-secondary">Período atual</dt><dd className="font-bold tabular-nums">{money(sales.grossRevenueCents)}</dd></div>
                <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-sm text-text-secondary">Período anterior</dt><dd className="font-bold tabular-nums">{previousValue === undefined ? 'Indisponível' : money(previousValue)}</dd></div>
              </dl>
            </Panel>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Total com taxas" value={money(sales.totalReceivedCents ?? sales.grossOrderVolumeCents)} icon={<CreditCard size={18} />} />
            <MetricCard label="Pedidos internos" value={number(sales.orderTickets)} icon={<Receipt size={18} />} />
            <MetricCard label="Mesas fechadas" value={number(sales.tableSessions)} icon={<Table2 size={18} />} />
            <MetricCard label="Taxas de entrega" value={money(details.deliveryFeesCents)} icon={<Truck size={18} />} />
            <MetricCard label="Descontos" value={money(details.discountsCents)} icon={<BadgePercent size={18} />} />
            <MetricCard label="Taxa de serviço" value={money(details.serviceFeeTotalCents)} icon={<Users size={18} />} />
            <MetricCard label="Cancelamentos" value={number(sales.cancelledOrders)} icon={<XCircle size={18} />} />
            <MetricCard label="Subtotal de produtos" value={money(details.subtotalCents)} icon={<Package size={18} />} />
          </div>
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <ReportTable title="Canais de venda" headers={["Canal", "Vendas", "Valor"]} rows={details.fulfillments.map((item) => [fulfillmentLabel(item.fulfillment), number(item.orders), money(item.salesCents)])} />
            <ReportTable title="Categorias" headers={["Categoria", "Itens", "Valor"]} rows={details.categories.map((item) => [item.categoryName, number(item.quantity), money(item.salesCents)])} />
            <ReportTable title="Vendas por dia" headers={["Data", "Vendas", "Valor"]} rows={details.daily.map((item) => [dateInput(item.date), number(item.orders), money(item.salesCents)])} />
            <ReportTable title="Vendas por horário" headers={["Horário", "Vendas", "Valor"]} rows={details.hourly.map((item) => [`${String(item.hour).padStart(2, "0")}:00`, number(item.orders), money(item.salesCents)])} />
          </div>
        </section>

        <section className={reportSection(tab === 'PRODUCTS')}>
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <ChartCard title="Produtos mais vendidos" description="Os dez primeiros por quantidade." data={details.products.slice(0, 10).map((item) => ({ label: item.productName, value: item.quantity }))} />
            <ChartCard title="Faturamento por categoria" description="As dez primeiras categorias por vendas." format={money} data={details.categories.slice(0, 10).map((item) => ({ label: item.categoryName, value: item.salesCents }))} />
            <ReportTable title="Produtos" headers={["Produto", "Quantidade", "Valor"]} rows={details.products.map((item) => [item.productName, number(item.quantity), money(item.productRevenueCents)])} />
            <ReportTable title="Categorias" headers={["Categoria", "Itens", "Valor"]} rows={details.categories.map((item) => [item.categoryName, number(item.quantity), money(item.salesCents)])} />
          </div>
        </section>

        <section className={reportSection(tab === 'PAYMENTS')}>
          <ChartCard title="Vendas por forma de pagamento" description="Pagamentos mistos de mesas são separados por forma." data={details.paymentMethods.map((item) => ({ label: paymentMethodLabel(item.method), value: item.salesCents }))} format={money} />
          <ReportTable title="Detalhamento dos pagamentos" headers={["Forma", "Transações", "Vendas", "Taxa de desenvolvimento", "Total com taxas"]} rows={details.paymentMethods.map((item) => [paymentMethodLabel(item.method), number(item.transactions), money(item.salesCents), money(item.developmentFeeCents ?? 0), money(item.totalReceivedCents ?? item.salesCents)])} />
        </section>

        <section className={reportSection(tab === 'WAITERS')}>
          <Panel title="Garçons e taxa de serviço" actions={<label className="report-no-print text-sm font-semibold">Garçom<select className="field !mt-1" value={waiterFilter} onChange={(event) => setWaiterFilter(event.target.value)}><option value="ALL">Todos os garçons</option>{details.waiters.map((item) => <option key={item.waiterId} value={item.waiterId}>{item.waiterName}</option>)}</select></label>}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Taxa de serviço" value={money(selectedWaiters.reduce((sum, item) => sum + item.serviceFeeCents, 0))} icon={<Users size={18} />} />
              <MetricCard label="Mesas atendidas" value={number(selectedWaiters.reduce((sum, item) => sum + item.tables, 0))} icon={<Table2 size={18} />} />
              <MetricCard label="Pedidos lançados" value={number(selectedWaiters.reduce((sum, item) => sum + item.orders, 0))} icon={<Receipt size={18} />} />
              <MetricCard label="Vendas das mesas" value={money(selectedWaiters.reduce((sum, item) => sum + item.salesCents, 0))} icon={<ShoppingBag size={18} />} />
            </div>
          </Panel>
          <ChartCard title="Vendas por garçom" description="Até dez resultados do filtro selecionado." format={money} data={[...selectedWaiters].sort((a, b) => b.salesCents - a.salesCents).slice(0, 10).map((item) => ({ label: item.waiterName, value: item.salesCents }))} />
          <ReportTable title="Relatório por garçom" headers={["Garçom", "Mesas", "Pedidos", "Vendas", "Taxa de serviço", "Descontos"]} rows={selectedWaiters.map((item) => [item.waiterName, number(item.tables), number(item.orders), money(item.salesCents), money(item.serviceFeeCents), money(item.discountCents)])} />
        </section>

        <section className={reportSection(tab === 'CASH')}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Vendas em dinheiro" value={money(details.cash.summary.cashSalesCents)} icon={<Banknote size={18} />} />
            <MetricCard label="Suprimentos" value={money(details.cash.summary.suppliesCents)} icon={<ShoppingBag size={18} />} />
            <MetricCard label="Sangrias" value={money(details.cash.summary.withdrawalsCents)} icon={<Receipt size={18} />} />
            <MetricCard label="Diferença em fechamentos" value={money(details.cash.summary.differenceCents)} icon={<Clock size={18} />} />
          </div>
          <ChartCard title="Vendas registradas no caixa" format={money} data={[
            { label: "Dinheiro", value: details.cash.summary.cashSalesCents },
            { label: "PIX", value: details.cash.summary.pixSalesCents },
            { label: "Crédito", value: details.cash.summary.creditSalesCents },
            { label: "Débito", value: details.cash.summary.debitSalesCents },
          ]} />
          <ReportTable title="Turnos de caixa" headers={["Abertura", "Operador", "Status", "Fundo", "Esperado", "Informado", "Diferença"]} rows={details.cash.shifts.map((item) => [dateTime(item.openedAt), item.openedByName, item.status === "OPEN" ? "Aberto" : "Fechado", money(item.openingAmountCents), money(item.expectedCashCents ?? 0), money(item.declaredCashCents ?? 0), money(item.differenceCents ?? 0)])} />
          <ReportTable title="Operações do caixa" headers={["Data", "Operação", "Forma", "Operador", "Valor", "Observação"]} rows={details.cash.operations.map((item) => [dateTime(item.recordedAt), cashOperationLabel(item.type), item.method ? paymentMethodLabel(item.method) : "—", item.recordedByName, money(item.amountCents), item.note || "—"])} />
        </section>

        <section className={reportSection(tab === 'CANCELLATIONS')}>
          <ReportTable title="Cancelamentos e recusas" headers={["Pedido", "Data", "Canal", "Valor", "Motivo"]} rows={details.cancellations.map((item) => [item.orderNumber, dateTime(item.date), fulfillmentLabel(item.fulfillment), money(item.amountCents), item.reason])} />
        </section>
      </div></PrintingReport.Provider>}

      {reports.some((item) => item.monthlyFeeCents > 0) && <Panel title="Documentos de cobrança da plataforma" description="Histórico de mensalidades emitidas pelo Menu Flow." className="report-no-print">
        <div className="divide-y divide-border">
          {reports.filter((item) => item.monthlyFeeCents > 0).slice(0, 6).map((item) => (
            <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><b>{item.reportNumber}</b><p className="text-xs text-text-secondary">{dateInput(item.periodStart)} a {dateInput(item.periodEnd)}</p></div>
              <div className="flex flex-wrap items-center gap-3"><strong className="tabular-nums">{money(item.monthlyFeeCents)}</strong><StatusBadge tone={item.status === "PAID" ? "success" : "neutral"}>{item.status === "PAID" ? "Pago" : "Emitido"}</StatusBadge></div>
            </div>
          ))}
        </div>
      </Panel>}
    </section>
  );
}

function reportSection(active: boolean) {
  return `min-w-0 space-y-4 ${active ? '' : 'hidden print:block'}`;
}

function ReportTable({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  const pageSize = 15;
  const [page, setPage] = useState(1);
  const printing = useContext(PrintingReport);
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.min(page, Math.max(1, pages));
  const visible = printing ? rows : rows.slice((current - 1) * pageSize, current * pageSize);
  return (
    <Panel title={title}>
      {rows.length ? <>
        <DataTable caption={title}>
          <thead className="bg-background text-text-secondary"><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>{visible.map((row, index) => (
            <tr key={index}>
              {row.map((cell, position) => <td key={position} className={position === 0 ? "font-semibold" : undefined}>{cell}</td>)}
            </tr>
          ))}</tbody>
        </DataTable>
        {pages > 1 && <div className="report-no-print mt-3"><Pagination page={current} pages={pages} onPageChange={setPage} label={`Páginas de ${title.toLocaleLowerCase('pt-BR')}`} /></div>}
      </> : <EmptyState title="Sem dados no período" />}
    </Panel>
  );
}

function previousEquivalentRange(range: DateRange): DateRange | undefined {
  const end = range.end < iso(new Date()) ? range.end : iso(new Date());
  if (range.start > end) return;
  const day = 86400000;
  const startMs = Date.parse(range.start + 'T00:00:00Z');
  const endMs = Date.parse(end + 'T00:00:00Z');
  const previousEnd = startMs - day;
  const previousStart = previousEnd - (endMs - startMs);
  return { start: new Date(previousStart).toISOString().slice(0, 10), end: new Date(previousEnd).toISOString().slice(0, 10) };
}

function fulfillmentLabel(value: string) { return value === "DELIVERY" ? "Entrega" : value === "TABLE" ? "Mesa / salão" : value === "PICKUP" ? "Retirada" : value; }
function cashOperationLabel(value: string) { return value === "OPENING" ? "Abertura" : value === "SUPPLY" ? "Suprimento" : value === "WITHDRAWAL" ? "Sangria" : value === "SALE" ? "Venda" : value; }
function dateInput(value: string) { const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value); return match ? `${match[3]}/${match[2]}/${match[1]}` : value; }
function dateTime(value?: string) { if (!value) return "—"; return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }); }
function iso(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function cents(value: number) { return (value / 100).toFixed(2).replace(".", ","); }
function csvCell(value: string) { const escaped = String(value).replace(/"/g, '""'); return /[;"\n]/.test(escaped) ? `"${escaped}"` : escaped; }
