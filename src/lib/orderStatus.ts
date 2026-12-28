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

/** The buyer can cancel only while every farm still has the order as reserved. */
export function canCancelReservation(status: string, itemStatuses: string[]): boolean {
  if (status !== 'reservado') return false;
  return itemStatuses.every(itemStatus => itemStatus === 'reservado');
}

/** Why a cancellation that was just tried could not go through. */
export function lateCancelNote(status: string): string {
  if (status === 'recogido') return 'No cancelamos la reserva porque ya se recogió.';
  if (status === 'empacado') return 'No cancelamos la reserva porque la finca ya la empacó.';
  return 'No cancelamos la reserva porque una finca ya empezó a prepararla.';
}

/** The app does not charge yet. Cancelled orders omit the note. */
export function orderChargeNote(status: string): string {
  return status === 'cancelado' ? '' : 'Sin cobro todavía';
}

export function formatOrderDate(value: string, withYear = false): string {
  return new Date(value).toLocaleDateString('es-PR', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' as const } : {}),
    timeZone: 'America/Puerto_Rico',
  });
}
