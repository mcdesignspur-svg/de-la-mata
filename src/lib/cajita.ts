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

/** Next Saturday in Puerto Rico. If today is Saturday, the delivery is the following Saturday. */
export function nextCajitaSaturday(from = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Puerto_Rico',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(from);
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  const weekday = value('weekday');
  const date = new Date(`${value('year')}-${value('month')}-${value('day')}T12:00:00-04:00`);
  const add = weekday === 'Sat' ? 7 : (6 - date.getDay() + 7) % 7;
  date.setDate(date.getDate() + add);
  return date;
}

export function formatCajitaSaturday(from = new Date()): string {
  return nextCajitaSaturday(from).toLocaleDateString('es-PR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Puerto_Rico',
  });
}
