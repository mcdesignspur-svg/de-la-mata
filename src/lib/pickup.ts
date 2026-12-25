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

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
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

export function pickupHours(schedule: string): string {
  return schedule.split('·')[1]?.trim() ?? '';
}

function puertoRicoParts(from: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Puerto_Rico',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(from);
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    weekday: value('weekday'),
  };
}

/** Next scheduled pickup day in Puerto Rico. If today is that day, the next cycle is a week later. */
export function nextPickupDate(schedule: string, from = new Date()): Date | null {
  const wanted = WEEKDAYS[scheduleDay(schedule).toLowerCase()];
  if (!wanted) return null;
  const { year, month, day, weekday } = puertoRicoParts(from);
  const todayIndex = WEEKDAY_INDEX[weekday];
  const wantedIndex = WEEKDAY_INDEX[wanted];
  if (todayIndex == null || wantedIndex == null) return null;
  let add = (wantedIndex - todayIndex + 7) % 7;
  if (add === 0) add = 7;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + add, 16, 0, 0));
}

export function formatPickupDate(schedule: string, from = new Date()): string {
  const date = nextPickupDate(schedule, from);
  if (!date) {
    const day = scheduleDay(schedule);
    return day ? day.toLowerCase() : 'el próximo recogido';
  }
  return date.toLocaleDateString('es-PR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Puerto_Rico',
  });
}

export function formatPickupWhen(schedule: string, from = new Date()): string {
  const when = formatPickupDate(schedule, from);
  const hours = pickupHours(schedule);
  return hours ? `${when} · ${hours}` : when;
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

const PICKUP_CHOICE_KEY = 'dlm:pickup:v1';

export function savePickupChoice(id: string) {
  const next = id.trim();
  if (!next) return;
  try {
    window.sessionStorage.setItem(PICKUP_CHOICE_KEY, next);
  } catch {
    // sessionStorage may be unavailable
  }
}

export function readPickupChoice(): string {
  try {
    return window.sessionStorage.getItem(PICKUP_CHOICE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}
