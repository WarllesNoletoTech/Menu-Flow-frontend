'use client';
import { deliveryDisplay } from '../../../lib/order-channels';
import {CourierProgress} from '../../../components/couriers/Progress';

import Link from 'next/link';
import { ArrowUpRight, Check, CircleAlert, CircleCheck, MapPin, Package, ReceiptText, RefreshCw, Store, Truck, WalletCards } from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DevelopmentFeeRow } from '../../../components/DevelopmentFeeRow';
import { useOrderSocket } from '../../../lib/order-socket';
import { apiUrl } from '../../../lib/api';
import { paymentMethodLabel } from '../../../lib/payment-methods';
import { BackgroundRefresh } from '../../../lib/background-refresh';

type Order = {
  orderNumber: string;
  courierStage?:string; deliveryCode?:string;
  status: string;
  statusHistory?: Array<{ status: string; changedAt: string }>;
  rejectionReason?: string;
  cancellationReason?: string;
  fulfillment: string;
  paymentMethod: string;
  needsChange: boolean;
  changeForCents?: number;
  expectedChangeCents?: number;
  subtotalCents: number;
  deliveryFeeCents?: number;
  customerServiceFeeCents?: number;
  developmentFeeCents?: number;
  discountCents?: number;
  totalCents: number;
  items: Array<{
    productName: string;
    quantity: number;
    addons: Array<{ name: string }>;
  }>;
  restaurantId: {
    name: string;
    tradeName?: string;
    slug?: string;
    address?: string;
    mapUrl?: string;
  };
  address?: Record<string, string>;
  rappidexDeliveryId?: string;
  rappidexStatus?: string;
  rappidexStatusLabel?: string;
  rappidexMotoboyName?: string;
  rappidexMotoboyPhone?: string;
};

const label: Record<string, string> = {
  PENDING_TABLE_APPROVAL: 'Aguardando aprovação da equipe',
  PENDING: 'Aguardando aceitação',
  ACCEPTED: 'Aceito',
  PREPARING: 'Em preparo',
  READY: 'Pronto',
  DELIVERED_TO_TABLE: 'Entregue à mesa',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  COMPLETED: 'Concluído',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado',
};

const rappidexFallbackLabel: Record<string, string> = {
  AGUARDANDO_LIBERACAO: 'Aguardando liberação',
  PENDENTE: 'Aguardando motoboy',
  ACAMINHO: 'Motoboy indo até o estabelecimento',
  CHEGOU_ESTABELECIMENTO: 'Motoboy chegou ao estabelecimento',
  COLETADO: 'Motoboy a caminho do cliente',
  CHEGOU_DESTINO: 'Motoboy chegou ao destino',
  AGUARDANDO_CODIGO: 'Aguardando código de entrega',
  FINALIZADO: 'Entrega concluída',
  CANCELADO: 'Entrega cancelada',
};

const assignedRappidexStatuses = new Set([
  'ACAMINHO',
  'CHEGOU_ESTABELECIMENTO',
  'COLETADO',
  'CHEGOU_DESTINO',
  'AGUARDANDO_CODIGO',
]);
const visibleRappidexStatuses = new Set([
  ...assignedRappidexStatuses,
  'FINALIZADO',
  'CANCELADO',
]);

const money = (value = 0) =>
  (value / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

const trackingTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export default function Page() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const search = useSearchParams();
  const token = search.get('token') || '';
  const confirmed = search.get('confirmed') === '1';
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState('');
  const refresh = useRef(new BackgroundRefresh());

  const load = useCallback(
    (afterCurrent = false) => refresh.current.run(`${orderNumber}:${token}`, async ({ signal, isCurrent }) => {
      try {
        const response = await fetch(apiUrl(`/track/orders/${encodeURIComponent(orderNumber)}/${encodeURIComponent(token)}`), { cache: 'no-store', signal });
        if (!isCurrent()) return;
        if (!response.ok) {
          if ([401, 403, 404].includes(response.status)) {
            setOrder(undefined);
            throw new Error('Pedido não encontrado ou link de acompanhamento indisponível.');
          }
          throw new Error('Não foi possível atualizar o pedido agora.');
        }
        const data: Order = await response.json();
        if (!isCurrent()) return;
        setOrder(data);
        setError('');
      } catch (loadError) {
        if (isCurrent()) setError(loadError instanceof Error ? loadError.message : 'Não foi possível atualizar o pedido agora.');
      }
    }, afterCurrent),
    [orderNumber, token],
  );

  useOrderSocket(
    useCallback(() => {
      void load(true);
    }, [load]),
    'CUSTOMER',
  );

  useEffect(() => {
    setOrder(undefined);
    setError('');
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 5_000);
    const onVisible = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); refresh.current.cancel(); };
  }, [load]);

  if (!order) {
    return (
      <main className="min-h-screen bg-background text-text-primary">
        <TrackingHeader />
        <div className="mx-auto flex max-w-lg justify-center px-4 py-12">
          <section className="mf-card w-full p-6 text-center">
            {error ? (
              <>
                <CircleAlert aria-hidden="true" className="mx-auto h-8 w-8 text-danger" />
                <h1 className="mt-4 text-xl font-extrabold">Não foi possível acompanhar</h1>
                <p role="alert" className="mt-2 text-sm text-danger">{error}</p>
                <button type="button" onClick={() => void load(true)} className="mt-4 min-h-11 rounded-lg border border-border px-4 text-sm font-semibold">Tentar novamente</button>
              </>
            ) : (
              <div role="status" aria-label="Carregando pedido" className="space-y-3">
                <div className="mx-auto h-10 w-10 animate-pulse rounded-xl bg-background" />
                <p className="text-sm font-semibold text-text-secondary">Carregando pedido…</p>
              </div>
            )}
          </section>
        </div>
      </main>
    );
  }

  const steps =
    order.fulfillment === 'DELIVERY'
      ? ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED']
      : order.fulfillment === 'TABLE'
        ? [...(order.status === 'PENDING_TABLE_APPROVAL' || order.statusHistory?.some(entry => entry.status === 'PENDING_TABLE_APPROVAL') ? ['PENDING_TABLE_APPROVAL'] : []), 'PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'DELIVERED_TO_TABLE', 'COMPLETED']
        : ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'];
  const current = steps.indexOf(order.status);
  const remoteDelivery = deliveryDisplay(order) === 'RAPPIDEX';
  const rappidexLabel = remoteDelivery && order.rappidexStatus
    ? order.rappidexStatusLabel ||
      rappidexFallbackLabel[order.rappidexStatus] ||
      order.rappidexStatus
    : '';
  const showRappidexAsPrimary = Boolean(
    remoteDelivery && order.rappidexStatus && (visibleRappidexStatuses.has(order.rappidexStatus) || (order.rappidexStatus === 'PENDENTE' && order.status === 'READY')),
  );
  const visibleStatus = showRappidexAsPrimary && !['REJECTED','CANCELLED','COMPLETED'].includes(order.status)
    ? rappidexLabel
    : label[order.status] || order.status;
  const cancelled = order.status === 'CANCELLED';
  const rejected = order.status === 'REJECTED';
  const statusReason = cancelled ? order.cancellationReason : order.rejectionReason;
  const storeName = order.restaurantId.tradeName || order.restaurantId.name;
  const fulfillment = order.fulfillment === 'DELIVERY' ? 'Entrega' : order.fulfillment === 'TABLE' ? 'Mesa' : 'Retirada no local';

  return (
    <main className="min-h-screen bg-background text-text-primary">
      <TrackingHeader />
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
        {error && <section role="status" className="mf-card flex flex-wrap items-center justify-between gap-3 border-warning/40 p-4 text-sm">
          <p className="min-w-0 flex-1">A atualização está indisponível. Exibindo o último status recebido. {error}</p>
          <button type="button" className="mf-button" onClick={() => void load(true)}>Atualizar pedido</button>
        </section>}
        {confirmed && (
          <section className="mf-card flex flex-wrap items-start justify-between gap-4 border-success/30 p-4 sm:p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success"><CircleCheck aria-hidden="true" className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h2 className="font-bold">Pedido #{order.orderNumber} registrado</h2>
                <p className="mt-1 text-sm leading-5 text-text-secondary">O estabelecimento recebeu seu pedido pelo cardápio. Acompanhe a aceitação e as próximas etapas nesta página ou em Meus pedidos.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="#status" className="mf-button mf-button--primary">Acompanhar pedido</a>
              <Link href="/cliente/pedidos" className="mf-button hover:border-success"><Package aria-hidden="true" className="h-4 w-4 text-success" />Meus pedidos</Link>
            </div>
          </section>
        )}

        <CourierProgress order={order}/>
        <header id="status" className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-sidebar p-5 text-white sm:p-7">
          <div className="min-w-0">
            <Link href={order.restaurantId.slug ? `/${encodeURIComponent(order.restaurantId.slug)}` : '/#explorar'} className="inline-flex items-center gap-1.5 text-sm font-semibold text-lime hover:underline">
              <Store aria-hidden="true" className="h-4 w-4" />{storeName}
            </Link>
            <h1 className="mt-2 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">Pedido #{order.orderNumber}</h1>
            <p className="mt-2 text-sm text-slate-300">{fulfillment}</p>
          </div>
          <span aria-live="polite" className="inline-flex max-w-full items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-sm font-semibold">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${cancelled || rejected ? 'bg-red-400' : 'bg-lime'}`} />{visibleStatus}
          </span>
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,.8fr)]">
          <div className="min-w-0 space-y-5">
            {rejected || cancelled ? (
              <section className="mf-card border-danger/35 p-5">
                <div className="flex items-center gap-3 text-danger"><CircleAlert aria-hidden="true" className="h-5 w-5 shrink-0" /><h2 className="text-lg font-bold">{rejected ? 'Pedido recusado' : 'Pedido cancelado'}</h2></div>
                {statusReason && <p className="mt-3 text-sm text-text-secondary"><b>Motivo:</b> {statusReason}</p>}
              </section>
            ) : (
              <section className="mf-card p-5 sm:p-6">
                <header className="flex flex-wrap justify-between gap-2 border-b border-border pb-4">
                  <h2 className="text-lg font-extrabold">Andamento do pedido</h2>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />Atualiza automaticamente</span>
                </header>
                <ol className="pt-2">
                  {steps.map((step, index) => {
                    const past = index < current;
                    const active = index === current;
                    const event = order.statusHistory?.find((entry) => entry.status === step);
                    const date = event ? new Date(event.changedAt) : null;
                    const title = step === 'READY' && order.fulfillment === 'PICKUP'
                      ? 'Pronto para retirada'
                      : step === 'OUT_FOR_DELIVERY' && active && order.rappidexStatus && assignedRappidexStatuses.has(order.rappidexStatus) && rappidexLabel ? rappidexLabel : label[step];
                    return (
                      <li key={step} aria-current={active ? 'step' : undefined} className="relative flex items-start gap-3 py-2.5">
                        {index < steps.length - 1 && <span aria-hidden="true" className={`absolute left-4 top-11 h-5 border-l ${past ? 'border-success/60' : 'border-border'}`} />}
                        <span aria-hidden="true" className={`z-[1] grid h-8 w-8 shrink-0 place-items-center rounded-full ${active ? 'bg-lime text-[#0F141A]' : past ? 'bg-success/10 text-success' : 'border border-border bg-surface text-text-secondary'}`}>
                          {past ? <Check className="h-4 w-4" /> : active ? <span className="h-2 w-2 rounded-full bg-current" /> : <span className="h-1.5 w-1.5 rounded-full bg-current/50" />}
                        </span>
                        <div className={`flex min-h-8 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm ${active ? 'font-bold' : past ? 'font-semibold' : 'text-text-secondary'}`}>
                          <span>{title}</span>
                          {date && Number.isFinite(date.valueOf()) && <time dateTime={date.toISOString()} className="text-xs font-normal tabular-nums text-text-secondary">{trackingTime.format(date)}</time>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {remoteDelivery && (
              <section className="mf-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-base font-bold"><Truck aria-hidden="true" className="h-4 w-4 text-success" />Entrega Rappidex</h2>
                  {rappidexLabel && <span className="rounded-full bg-background px-3 py-1 text-xs font-semibold text-text-secondary">{rappidexLabel}</span>}
                </div>
                {order.rappidexMotoboyName && <p className="mt-3 text-sm text-text-secondary">Motoboy: <b className="text-text-primary">{order.rappidexMotoboyName}</b></p>}
              </section>
            )}
          </div>

          <section className="mf-card min-w-0 p-5 sm:p-6">
            <h2 className="flex items-center gap-2 border-b border-border pb-4 text-lg font-extrabold"><ReceiptText aria-hidden="true" className="h-5 w-5 text-success" />Resumo do pedido</h2>
            <ul className="divide-y divide-border">
              {order.items.map((item, index) => (
                <li key={index} className="flex gap-3 py-3 text-sm">
                  <span className="h-fit shrink-0 rounded-md bg-background px-2 py-1 text-xs font-bold tabular-nums text-text-secondary">{item.quantity}×</span>
                  <div className="min-w-0"><b className="break-words">{item.productName}</b>{item.addons.length > 0 && <p className="mt-0.5 break-words text-sm text-text-secondary">+ {item.addons.map((addon) => addon.name).join(', ')}</p>}</div>
                </li>
              ))}
            </ul>
            <div className="space-y-2 rounded-xl border border-border bg-background p-3 text-sm sm:p-4">
              <MoneyLine label="Subtotal" amount={money(order.subtotalCents)} />
              <MoneyLine label="Taxa de entrega" amount={money(order.deliveryFeeCents)} />
              {(order.customerServiceFeeCents ?? 0) > 0 && <MoneyLine label="Taxa de serviço Menu Flow" amount={money(order.customerServiceFeeCents)} />}
              <DevelopmentFeeRow amountCents={order.developmentFeeCents} />
              {Boolean(order.discountCents) && <MoneyLine label="Desconto" amount={`-${money(order.discountCents)}`} />}
              <p className="flex justify-between gap-3 border-t border-border pt-3 text-base font-extrabold tabular-nums"><span>Total do pedido</span><span>{money(order.totalCents)}</span></p>
            </div>

            <div className="mt-4 flex items-start gap-3 border-b border-border pb-4 text-sm">
              <WalletCards aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <div><p className="font-semibold">Pagamento</p><p className="mt-1 text-text-secondary">{paymentMethodLabel(order.paymentMethod)}</p>
                {order.paymentMethod === 'CASH' && <p className="mt-1 text-text-secondary">Troco: {order.needsChange ? `para ${money(order.changeForCents)} (estimado ${money(order.expectedChangeCents)})` : 'não precisa'}</p>}
              </div>
            </div>

            {order.fulfillment === 'DELIVERY' && order.address && (
              <div className="mt-4 flex items-start gap-3 text-sm">
                <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <div className="min-w-0">
                  <p className="font-semibold">Endereço de entrega</p>
                  <address className="mt-1 break-words not-italic leading-6 text-text-secondary">
                    <p>{order.address.street}, {order.address.number}</p>
                    <p>{order.address.neighborhood}</p>
                    <p>{order.address.city} - {order.address.state}{order.address.zipCode ? ` · CEP ${order.address.zipCode}` : ''}</p>
                    {order.address.complement && <p>Complemento: {order.address.complement}</p>}
                    {order.address.reference && <p>Referência: {order.address.reference}</p>}
                  </address>
                </div>
              </div>
            )}

            {order.fulfillment === 'PICKUP' && (order.restaurantId.address || order.restaurantId.mapUrl) && (
              <div className="mt-4 flex items-start gap-3 text-sm">
                <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <div>
                  <p className="font-semibold">Local da retirada</p><p className="mt-1 text-text-secondary">{order.restaurantId.address}</p>
                  {order.restaurantId.mapUrl && <a href={order.restaurantId.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-8 items-center gap-1 font-semibold text-success hover:underline">Ver localização <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></a>}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function TrackingHeader() {
  return (
    <div className="border-b border-border bg-surface">
      <nav className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link href="/#explorar" aria-label="Explorar estabelecimentos no Menu Flow"><BrandLogo variant="wordmark" className="h-8 w-auto sm:h-9 [&_img]:h-full [&_img]:w-auto" /></Link>
        <Link href="/cliente/pedidos" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:border-success"><Package aria-hidden="true" className="h-4 w-4 text-success" />Meus pedidos</Link>
      </nav>
    </div>
  );
}

function MoneyLine({ label: text, amount }: { label: string; amount: string }) {
  return <p className="flex justify-between gap-3"><span className="text-text-secondary">{text}</span><b className="whitespace-nowrap tabular-nums">{amount}</b></p>;
}
