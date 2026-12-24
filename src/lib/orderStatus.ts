export type OrderStatus = 'reservado' | 'empacado' | 'recogido' | 'cancelado';

export const orderStatusLabel: Record<OrderStatus, string> = {
  reservado: 'Reservado',
  empacado: 'Empacado',
  recogido: 'Recogido',
  cancelado: 'Cancelado',
};

export function labelOrderStatus(status: string): string {
  return status in orderStatusLabel ? orderStatusLabel[status as OrderStatus] : status;
}

export const orderSteps: OrderStatus[] = ['reservado', 'empacado', 'recogido'];
