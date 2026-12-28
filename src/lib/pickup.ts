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

function rawPickupHours(schedule: string): string {
  return schedule.split('·')[1]?.trim() ?? '';
}

function clockLabel(minutes: number): string {
  const hour24 = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const meridiem = hour24 >= 12 ? 'pm' : 'am';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return minute ? `${hour12}:${String(minute).padStart(2, '0')}${meridiem}` : `${hour12}${meridiem}`;
}

/** Hours as the shopper reads them. A start without am or pm takes the end of the window. */
export function pickupHours(schedule: string): string {
  const window = pickupWindow(schedule);
  if (!window) return rawPickupHours(schedule);
  return `${clockLabel(window.start)}–${clockLabel(window.end)}`;
}

/** Day and hours, with both ends of the window marked am or pm. */
export function formatSchedule(schedule: string): string {
  const day = scheduleDay(schedule);
  const hours = pickupHours(schedule);
  if (!day) return schedule;
  return hours ? `${day} · ${hours}` : day;
}

function puertoRicoParts(from: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Puerto_Rico',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(from);
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    weekday: value('weekday'),
    minutes: Number(value('hour')) * 60 + Number(value('minute')),
  };
}

type Meridiem = 'am' | 'pm';

function parseClock(token: string, fallback?: Meridiem): number | null {
  const match = token.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const meridiem = (match[3] as Meridiem | undefined) ?? fallback;
  if (!meridiem || hour < 1 || hour > 12 || minute > 59) return null;
  if (meridiem === 'am') hour = hour === 12 ? 0 : hour;
  else hour = hour === 12 ? 12 : hour + 12;
  return hour * 60 + minute;
}

/** Opening window in minutes after midnight, Puerto Rico time. */
function pickupWindow(schedule: string): { start: number; end: number } | null {
  const hours = rawPickupHours(schedule);
  const parts = hours.split(/[–-]/);
  if (parts.length !== 2) return null;
  const endToken = parts[1].trim().toLowerCase();
  const endMeridiem: Meridiem | undefined = endToken.includes('pm') ? 'pm' : endToken.includes('am') ? 'am' : undefined;
  const startHasMeridiem = /am|pm/i.test(parts[0]);
  const start = parseClock(parts[0], startHasMeridiem ? undefined : endMeridiem);
  const end = parseClock(parts[1]);
  if (start == null || end == null || end <= start) return null;
  return { start, end };
}

export type PickupMoment = 'later' | 'soon' | 'open' | 'done';

/** Where the pickup window sits right now, in Puerto Rico time. */
export function pickupMoment(schedule: string, from = new Date()): PickupMoment {
  const wanted = WEEKDAYS[scheduleDay(schedule).toLowerCase()];
  if (!wanted) return 'later';
  const { weekday, minutes } = puertoRicoParts(from);
  if (weekday !== wanted) return 'later';
  const window = pickupWindow(schedule);
  if (!window) return 'open';
  if (minutes < window.start) return 'soon';
  if (minutes < window.end) return 'open';
  return 'done';
}

/** True while today's pickup has not ended. */
export function pickupStillToday(schedule: string, from = new Date()): boolean {
  const moment = pickupMoment(schedule, from);
  return moment === 'soon' || moment === 'open';
}

/** Next scheduled pickup day in Puerto Rico. Today counts until the window ends. */
export function nextPickupDate(schedule: string, from = new Date()): Date | null {
  const wanted = WEEKDAYS[scheduleDay(schedule).toLowerCase()];
  if (!wanted) return null;
  const { year, month, day, weekday } = puertoRicoParts(from);
  const todayIndex = WEEKDAY_INDEX[weekday];
  const wantedIndex = WEEKDAY_INDEX[wanted];
  if (todayIndex == null || wantedIndex == null) return null;
  let add = (wantedIndex - todayIndex + 7) % 7;
  if (add === 0 && !pickupStillToday(schedule, from)) add = 7;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + add, 16, 0, 0));
}

/** When the next pickup window opens, for sorting. Unknown schedules go last. */
export function nextPickupStart(schedule: string, from = new Date()): number {
  const date = nextPickupDate(schedule, from);
  if (!date) return Number.POSITIVE_INFINITY;
  return date.getTime() + (pickupWindow(schedule)?.start ?? 0) * 60000;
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
  return pickupMoment(schedule, from) === 'open';
}

export function pickupTodayLabel(schedule: string, from = new Date()): string {
  const moment = pickupMoment(schedule, from);
  if (moment === 'open') return 'Abierto hoy';
  if (moment === 'soon') return 'Abre hoy';
  if (moment === 'done') return 'Cerrado hoy';
  const day = scheduleDay(schedule);
  return day ? `Abre el ${day.toLowerCase()}` : 'Cerrado hoy';
}

export function labelPickupType(type: string): string {
  return TYPE_LABEL[type] ?? type;
}

export function pickupDirectionsHref(point: { name: string; street: string; town: string }): string {
  const query = [point.name, point.street, point.town, 'Puerto Rico']
    .map(part => part.trim())
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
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

export function clearPickupChoice() {
  try {
    window.sessionStorage.removeItem(PICKUP_CHOICE_KEY);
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
