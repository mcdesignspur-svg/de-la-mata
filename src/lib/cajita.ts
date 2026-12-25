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

export function labelCajitaSize(size: string): string {
  return sizeLabel[size] ?? size;
}

export function labelCajitaStatus(status: string): string {
  return statusLabel[status] ?? status;
}
