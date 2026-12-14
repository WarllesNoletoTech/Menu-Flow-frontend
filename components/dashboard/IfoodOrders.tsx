'use client';

import { useEffect, useState } from 'react';
import { useEmpresa } from '../empresa/EmpresaContext';
import { Dialog, StatusBadge } from '../ui/dashboard';
import { refreshOrders } from './useOrderFeed';
import { rappidexStatusLabel, type IfoodAction, type IfoodSummary } from '../../lib/order-channels';

const price = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function IfoodOrderCard({ order }: { order: IfoodSummary }) {
  const pending = order.status === 'Recebido';
  const manageable = !!order.eventId && !order.restaurantName && (order.manageable ?? order.test === true);
  const ready = order.status === 'Pronto para retirada' && order.orderType === 'DELIVERY';
  const tone = pending ? 'warning' : order.status === 'Cancelado' ? 'danger' : order.status === 'Concluído' ? 'success' : 'info';
  return <article className="mf-card min-w-0 space-y-4 border-l-4 border-l-[#ea1d2c] p-4 sm:p-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 className="break-all font-heading text-lg font-extrabold">#{order.displayId}</h3>
        <span className="rounded-full bg-[#c81026] px-3 py-1 text-xs font-bold text-white">iFood</span>
      </div>
      <StatusBadge tone={tone}>{pending ? 'Aguardando aceitação' : ready ? 'Pronto' : order.status}</StatusBadge>
    </header>
    {order.restaurantName && <p className="break-words text-sm font-semibold">{order.restaurantName}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background p-3 text-sm">
      <time dateTime={order.placedAt}>{new Date(order.placedAt).toLocaleString('pt-BR')}</time>
      <strong>{price.format(order.totalCents / 100)}</strong>
    </div>
    {(order.subtotalCents != null || order.deliveryFeeCents != null || order.benefitsCents != null) &&
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
        {order.subtotalCents != null && <span>Produtos {price.format(order.subtotalCents / 100)}</span>}
        {order.deliveryFeeCents != null && <span>Entrega {price.format(order.deliveryFeeCents / 100)}</span>}
        {order.benefitsCents != null && <span>Benefícios {price.format(order.benefitsCents / 100)}</span>}
      </div>}
    <ul className="space-y-2 break-words text-sm font-semibold">
      {order.items.map((item, i) => <li key={i}>{item.quantity} × {item.name}
        {item.options?.map((option, j) => <div key={j} className="ml-4 mt-1 border-l border-border pl-2 font-normal">
          {option.quantity != null && `${option.quantity} × `}{option.name}
          {option.customizations?.map((extra, k) => <div key={k} className="ml-3 text-text-secondary">
            {extra.quantity != null && `${extra.quantity} × `}{extra.name}
          </div>)}
        </div>)}
      </li>)}
    </ul>
    <footer className="space-y-2 border-t border-border pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {(order.test || order.homologation) && <StatusBadge tone="warning">Pedido de homologação</StatusBadge>}
        {manageable ? <StatusBadge tone="info">Gestão pelo PDV</StatusBadge> :
          <StatusBadge tone="warning">Somente leitura</StatusBadge>}
        {order.orderType === 'TAKEOUT' && <span>Retirada</span>}
        {order.orderType === 'DELIVERY' && <span>{order.deliveredBy === 'IFOOD' ? 'Entrega iFood' :
          order.deliveredBy === 'MERCHANT' ? 'Entrega própria' : 'Entrega'}</span>}
      </div>
      {order.logisticsError&&<p className="text-sm text-danger">{order.logisticsError}</p>}
      {order.courierStage&&<StatusBadge tone="info">Entrega própria</StatusBadge>}
      {order.rappidexStatus && <div className="flex flex-wrap items-center gap-2">
        <strong>Rappidex</strong>
        <StatusBadge tone={order.rappidexStatus === 'CANCELADO' ? 'danger' : ['FINALIZADO','DESVINCULADO'].includes(order.rappidexStatus) ? 'success' : 'info'}>
          {order.rappidexStatus === 'PENDENTE' ? 'Livres · Aguardando motoboy' : rappidexStatusLabel[order.rappidexStatus] || order.rappidexStatus}
        </StatusBadge>
      </div>}
      {ready && order.deliveredBy === 'IFOOD' && <p>Acompanhe a coleta pelo iFood.</p>}
      {order.rappidexStatus === 'DESVINCULADO' && <p className="text-xs text-text-secondary">Logística Rappidex encerrada sem corrida; o pedido no iFood permanece ativo conforme seu próprio status.</p>}
      {ready && manageable && !order.waiting && !order.actions.includes('dispatch') && order.deliveredBy === 'MERCHANT' &&
        <p className="text-xs text-text-secondary">Aguardando confirmação da responsabilidade logística. O despacho direto fica bloqueado enquanto houver vínculo ativo ou não confirmado.</p>}
      {ready && manageable && order.actions.includes('dispatch') && order.deliveredBy === 'MERCHANT' &&
        <p>{order.homologation || order.test ? 'Homologação: não realize entrega física. O despacho será comunicado à API do iFood.' : 'Informe a saída somente quando o entregador retirar o pedido.'}</p>}
      {manageable ? <IfoodControls key={order.eventId} order={order} /> :
        !order.restaurantName && pending && <p>Use o Gestor do iFood para este pedido. Para liberar ações pelo PDV, peça à administração que confira a permissão em Integrações → iFood → Editar vínculo.</p>}
    </footer>
  </article>;
}

const actionLabels: Record<IfoodAction, string> = {
  confirm: 'Aceitar pedido', startPreparation: 'Iniciar preparo', readyToPickup: 'Marcar como pronto',
  dispatch: 'Saiu para entrega', requestCancellation: 'Solicitar cancelamento',
};
type Reason = { code: string; description: string };

function IfoodControls({ order }: { order: IfoodSummary }) {
  const { request } = useEmpresa();
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [reasons, setReasons] = useState<Reason[]>();
  const [code, setCode] = useState('');
  const path = '/restaurants/me/ifood-orders/' + order.orderId;
  useEffect(() => {
    if (!submitted) return;
    const timer = window.setTimeout(() => setSubmitted(false), 90000);
    return () => window.clearTimeout(timer);
  }, [submitted]);

  async function run(action: IfoodAction, cancellationCode?: string) {
    if (busy || submitted || order.waiting) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'requestCancellation' && !cancellationCode) {
        const options = await request<Reason[]>(path + '/cancellation-reasons');
        if (!options.length) throw new Error('O iFood não disponibilizou motivos de cancelamento.');
        setCode('');
        setReasons(options);
        return;
      }
      await request(path + '/actions', { method: 'POST',
        body: JSON.stringify({ eventId: order.eventId, action, cancellationCode }) });
      setSubmitted(true);
      setReasons(undefined);
      refreshOrders();
    } catch (e) {
      refreshOrders();
      setError(e instanceof Error ? e.message : 'Confira o pedido no Gestor do iFood.');
    } finally { setBusy(false); }
  }

  return <>
    {error && !reasons && <p role="alert" className="text-danger">{error}</p>}
    {order.waiting || submitted ? <p role="status">Aguardando confirmação do iFood. Confira o Gestor se demorar.</p> :
      <div className="flex flex-wrap gap-2">
        {order.actions.map(action => <button key={action} type="button" disabled={busy}
          className={`mf-button ${action === 'requestCancellation' ? 'mf-button--danger' : 'mf-button--primary'}`}
          onClick={() => void run(action)}>
          {action === 'requestCancellation' && order.status === 'Recebido' ? 'Recusar pedido' : actionLabels[action]}
        </button>)}
      </div>}
    {reasons && <Dialog title={'Cancelar pedido iFood #' + order.displayId + '?'}
      description="Escolha o motivo que será enviado ao iFood." onClose={() => { if (!busy) setReasons(undefined); }}>
      <label className="block text-sm font-semibold">Motivo do cancelamento
        <select className="field" value={code} onChange={event => setCode(event.target.value)} disabled={busy}>
          <option value="">Selecione um motivo</option>
          {reasons.map(reason => <option value={reason.code} key={reason.code}>{reason.description}</option>)}
        </select>
      </label>
      {error && <p className="mt-2 text-danger" role="alert">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="mf-button" disabled={busy} onClick={() => setReasons(undefined)}>Voltar</button>
        <button type="button" className="mf-button mf-button--danger" disabled={busy || !code}
          onClick={() => void run('requestCancellation', code)}>Solicitar cancelamento</button>
      </div>
    </Dialog>}
  </>;
}
