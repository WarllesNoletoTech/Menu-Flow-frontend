const labels: Record<string, string> = {
  WAITING: 'Aguardando liberação',
  FREE: 'Buscando entregador',
  ASSIGNED: 'Entregador a caminho da loja',
  PICKED: 'Retirado na loja',
  OUT: 'Saiu para entrega',
  ARRIVED: 'O entregador chegou',
  DONE: 'Entregue',
};
export function CourierProgress({
  order,
}: {
  order: { courierStage?: string; deliveryCode?: string; status: string };
}) {
  if (!order.courierStage || ['CANCELLED', 'REJECTED', 'COMPLETED'].includes(order.status)) return null;
  return (
    <div className="rounded-xl bg-success/10 p-3 text-sm font-semibold text-success">
      {labels[order.courierStage]}
      {order.deliveryCode && (
        <p className="mt-1 text-text-primary">
          Código <strong className="tracking-widest">{order.deliveryCode}</strong> · Informe só quando receber o
          pedido.
        </p>
      )}
    </div>
  );
}
