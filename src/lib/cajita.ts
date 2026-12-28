const sizeLabel: Record<string, string> = {
  pareja: 'Pareja',
  familia: 'Familia',
  comunidad: 'Comunidad',
};

const statusLabel: Record<string, string> = {
  reservada: 'Reservada',
  pausada: 'Pausada',
  cancelada: 'Cancelada',
};

export type CajitaSize = 'pareja' | 'familia' | 'comunidad';

/** The cajita size chosen before signing in, carried in the address. */
export function readCajitaSize(value: string | null | undefined): CajitaSize | null {
  return value === 'pareja' || value === 'familia' || value === 'comunidad' ? value : null;
}

export function labelCajitaSize(size: string): string {
  return sizeLabel[size] ?? size;
}

export function labelCajitaStatus(status: string): string {
  return statusLabel[status] ?? status;
}
