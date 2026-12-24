const WEEKDAYS: Record<string, string> = {
  domingo: 'Sun',
  lunes: 'Mon',
  martes: 'Tue',
  miércoles: 'Wed',
  miercoles: 'Wed',
  jueves: 'Thu',
  viernes: 'Fri',
  sábado: 'Sat',
  sabado: 'Sat',
};

const TYPE_LABEL: Record<string, string> = {
  iglesia: 'Iglesia',
  centro: 'Centro',
  mercado: 'Mercado',
  finca: 'Finca',
};

function scheduleDay(schedule: string): string {
  return schedule.split('·')[0]?.trim() ?? '';
}

export function pickupOpenToday(schedule: string, from = new Date()): boolean {
  const wanted = WEEKDAYS[scheduleDay(schedule).toLowerCase()];
  if (!wanted) return false;
  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'America/Puerto_Rico',
  }).format(from);
  return today === wanted;
}

export function pickupTodayLabel(schedule: string, from = new Date()): string {
  if (pickupOpenToday(schedule, from)) return 'Abierto hoy';
  const day = scheduleDay(schedule);
  return day ? `Abre el ${day.toLowerCase()}` : 'Cerrado hoy';
}

export function labelPickupType(type: string): string {
  return TYPE_LABEL[type] ?? type;
}
