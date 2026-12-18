export type OrderCounts = { pending: number; inProgress: number; completed: number; cancelled: number };
export type IfoodAction = 'confirm' | 'startPreparation' | 'readyToPickup' | 'dispatch' | 'requestCancellation';
export type IfoodSummary = {
  logisticsOwner?: 'OWN'|'MANUAL'|'RAPPIDEX'|'IFOOD'|'UNRESOLVED'|'NONE';
  preparation?: {customer?:string; address?:string; neighborhood?:string; complement?:string; notes?:string; payment?:string; map?:string; minutes?:number; start?:string};
  courierJobId?:string; release?:{id:string;version:number};driverName?:string;deliveryError?:string;createdAt?:string;
  logisticsError?: string; courierStage?:string; rappidexStatus?: string; restaurantName?: string; eventId?: string; actions: IfoodAction[]; manageable?: boolean; waiting: boolean; orderType?: string; deliveredBy?: string;
  identity?:string; orderId: string; displayId: string; status: string; totalCents?: number; placedAt: string; test?: boolean; homologation?: boolean;
  subtotalCents?: number; deliveryFeeCents?: number; benefitsCents?: number;
  items: { observations?:string; name: string; quantity: number; options?: {
    name: string; quantity?: number; customizations?: { name: string; quantity?: number }[];
  }[] }[];
};

// Presentation only. Dispatch and transition permissions remain server decisions.
export function deliveryDisplay(order: {
  fulfillment?: string; logisticsOwner?: string; courierStage?: string;
  rappidexSyncStatus?: string; rappidexStatus?: string; rappidexDeliveryId?: string;
}) {
  if (order.fulfillment !== 'DELIVERY') return 'NONE';
  const sync = order.rappidexSyncStatus;
  if (order.logisticsOwner === 'OWN' || sync === 'OWN') return 'OWN';
  if (order.logisticsOwner === 'MANUAL' || sync === 'MANUAL') return 'MANUAL';
  if (order.logisticsOwner === 'NONE') return 'NONE';
  if (order.courierStage) return 'OWN';
  if (order.logisticsOwner === 'UNRESOLVED' || order.rappidexStatus === 'DESVINCULADO' ||
      ['OWN_PENDING', 'DETACHED', 'NOT_LINKED', 'INTEGRATION_DISABLED', 'REFUSED'].includes(sync ?? '')) return 'UNRESOLVED';
  if (order.rappidexDeliveryId || order.rappidexStatus || sync === 'SYNCED') return 'RAPPIDEX';
  if (sync === 'WAITING_ACCEPTANCE') return 'NONE';
  return 'UNRESOLVED';
}

export function orderOrigin(order: { checkoutSource?: string; fulfillment: string }) {
  if (order.fulfillment === 'TABLE') return 'Mesa / salão';
  if (order.checkoutSource === 'POS') return 'Pedido manual';
  if (order.checkoutSource === 'AI') return 'IA do WhatsApp';
  if (order.checkoutSource === 'WEB') return 'Cardápio digital';
  return 'Origem não informada';
}

export function combinedCounts(own: OrderCounts, external?: OrderCounts): OrderCounts {
  if (!external) return own;
  return {
    pending: own.pending + external.pending, inProgress: own.inProgress + external.inProgress,
    completed: own.completed + external.completed, cancelled: own.cancelled + external.cancelled,
  };
}

// A display number may be shared by unrelated channels. Keep their identities and actions separate.
export function mergeOrders<T extends { createdAt: string }>(own: T[], external: IfoodSummary[]) {
  const rows = own.map(order => ({ kind: 'native' as const, order, time: Date.parse(order.createdAt) }));
  if (!external.length) return rows;
  const unique = new Map(external.map(order => [order.identity??order.orderId, order]));
  return [...rows, ...Array.from(unique.values(), order => ({
    kind: 'ifood' as const, order, time: Date.parse(order.placedAt),
  }))].sort((a, b) => b.time - a.time);
}

export const rappidexStatusLabel:Record<string,string>={
  DESVINCULADO:'Desvinculado · sem corrida',AGUARDANDO_LIBERACAO:'Aguardando liberação',PENDENTE:'Aguardando motoboy',
  ACAMINHO:'Motoboy indo até o estabelecimento',
  CHEGOU_ESTABELECIMENTO:'Motoboy chegou ao estabelecimento',
  COLETADO:'Motoboy a caminho do cliente',
  CHEGOU_DESTINO:'Motoboy chegou ao destino',
  AGUARDANDO_CODIGO:'Aguardando código de entrega',FINALIZADO:'Entrega concluída',CANCELADO:'Entrega cancelada',
};
