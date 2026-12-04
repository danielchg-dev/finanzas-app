// Fechas en la zona horaria del celular, guardadas como texto "AAAA-MM-DD"
// (así un gasto de las 11 p. m. no aparece en el día siguiente).

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Iniciales de los días de la semana, empezando en lunes. */
export const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const pad = (value: number) => String(value).padStart(2, '0');
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function toISODate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseISODate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function todayISO() {
  return toISODate(new Date());
}

export function addDays(iso: string, days: number) {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function addMonths(month: Date, months: number) {
  return new Date(month.getFullYear(), month.getMonth() + months, 1);
}

export function isSameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/** Primer y último día del mes, para consultar la base de datos. */
export function monthRange(month: Date) {
  return {
    start: toISODate(new Date(month.getFullYear(), month.getMonth(), 1)),
    end: toISODate(new Date(month.getFullYear(), month.getMonth() + 1, 0)),
  };
}

/** "Diciembre 2026" */
export function formatMonthLabel(month: Date) {
  return `${capitalize(MONTHS[month.getMonth()])} ${month.getFullYear()}`;
}

/** "Hoy", "Ayer" o "Martes 1 de diciembre" (con el año si no es el actual). */
export function formatDayLabel(iso: string) {
  const today = todayISO();
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, -1)) return 'Ayer';
  if (iso === addDays(today, 1)) return 'Mañana';
  const date = parseISODate(iso);
  const year = date.getFullYear() !== new Date().getFullYear() ? ` de ${date.getFullYear()}` : '';
  return `${capitalize(WEEKDAYS[date.getDay()])} ${date.getDate()} de ${MONTHS[date.getMonth()]}${year}`;
}

/** "diciembre" */
export function formatMonthName(month: Date) {
  return MONTHS[month.getMonth()];
}

/** "dic" (para los ejes de las gráficas). */
export function formatShortMonth(month: Date) {
  return MONTHS[month.getMonth()].slice(0, 3);
}

/** Días que hay de `from` a `to` (negativo si `to` es anterior). */
export function daysBetween(from: string, to: string) {
  const ms = parseISODate(to).getTime() - parseISODate(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** "15 de diciembre" (con el año si no es el actual). */
export function formatShortDate(iso: string) {
  const date = parseISODate(iso);
  const year = date.getFullYear() !== new Date().getFullYear() ? ` de ${date.getFullYear()}` : '';
  return `${date.getDate()} de ${MONTHS[date.getMonth()]}${year}`;
}

/** "lunes", "martes"… */
export function formatWeekday(iso: string) {
  return WEEKDAYS[parseISODate(iso).getDay()];
}
