import {
  addDays,
  daysBetween,
  formatMonthName,
  formatShortDate,
  formatWeekday,
  parseISODate,
  toISODate,
} from '@/lib/dates';
import type { RecurringFrequency, RecurringTransaction } from '@/types/finance';

/** Opciones del formulario: cada una es una frecuencia y cada cuántas unidades. */
export const FREQUENCY_OPTIONS = [
  { value: 'weekly-1', label: 'Cada semana', frequency: 'weekly', interval: 1 },
  { value: 'weekly-2', label: 'Cada 2 semanas', frequency: 'weekly', interval: 2 },
  { value: 'monthly-1', label: 'Cada mes', frequency: 'monthly', interval: 1 },
  { value: 'monthly-2', label: 'Cada 2 meses', frequency: 'monthly', interval: 2 },
  { value: 'monthly-3', label: 'Cada 3 meses', frequency: 'monthly', interval: 3 },
  { value: 'monthly-6', label: 'Cada 6 meses', frequency: 'monthly', interval: 6 },
  { value: 'yearly-1', label: 'Cada año', frequency: 'yearly', interval: 1 },
] as const satisfies readonly { value: string; label: string; frequency: RecurringFrequency; interval: number }[];

export type FrequencyOption = (typeof FREQUENCY_OPTIONS)[number]['value'];

type Schedule = Pick<RecurringTransaction, 'frequency' | 'interval_count' | 'anchor_day'>;

export function toFrequencyOption(frequency: RecurringFrequency, interval: number): FrequencyOption {
  return (
    FREQUENCY_OPTIONS.find((o) => o.frequency === frequency && o.interval === interval)?.value ?? 'monthly-1'
  );
}

/**
 * Fecha del pago siguiente a `currentDue`.
 * En pagos mensuales y anuales se respeta el día elegido (`anchor_day`): un pago "el 31"
 * cae el 28/29 en febrero y vuelve al 31 en marzo, en vez de quedarse en el 28.
 */
export function nextDueDate(currentDue: string, { frequency, interval_count, anchor_day }: Schedule) {
  if (frequency === 'weekly') return addDays(currentDue, 7 * interval_count);

  const months = frequency === 'yearly' ? 12 * interval_count : interval_count;
  const current = parseISODate(currentDue);
  const target = new Date(current.getFullYear(), current.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(anchor_day, lastDay));
  return toISODate(target);
}

/** "Cada mes, el día 5", "Cada 2 semanas, los viernes", "Cada año, el 15 de marzo". */
export function describeSchedule(recurring: Schedule & Pick<RecurringTransaction, 'next_due'>) {
  const label =
    FREQUENCY_OPTIONS.find((o) => o.frequency === recurring.frequency && o.interval === recurring.interval_count)
      ?.label ?? 'Cada mes';
  if (recurring.frequency === 'weekly') return `${label}, los ${formatWeekday(recurring.next_due)}`;
  if (recurring.frequency === 'yearly') {
    return `${label}, el ${recurring.anchor_day} de ${formatMonthName(parseISODate(recurring.next_due))}`;
  }
  return `${label}, el día ${recurring.anchor_day}`;
}

export type DueStatus = 'overdue' | 'today' | 'soon' | 'later';

/** Días que se consideran "próximos". */
export const SOON_DAYS = 7;

export function getDueStatus(nextDue: string, today: string): DueStatus {
  const days = daysBetween(today, nextDue);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= SOON_DAYS) return 'soon';
  return 'later';
}

/** "Venció hace 3 días", "Vence hoy", "Vence mañana", "En 5 días", "15 de diciembre". */
export function describeDue(nextDue: string, today: string) {
  const days = daysBetween(today, nextDue);
  if (days < -1) return `Venció hace ${-days} días`;
  if (days === -1) return 'Venció ayer';
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Vence mañana';
  if (days <= SOON_DAYS) return `En ${days} días`;
  return formatShortDate(nextDue);
}

/** Cuánto pesa al mes, para sumar pagos de distintas frecuencias. */
export function monthlyEquivalent(amount: number, { frequency, interval_count }: Pick<Schedule, 'frequency' | 'interval_count'>) {
  if (frequency === 'weekly') return (amount * 52) / 12 / interval_count;
  if (frequency === 'yearly') return amount / (12 * interval_count);
  return amount / interval_count;
}

/** Fecha que se propone al registrar: la del vencimiento si ya pasó, o hoy si se paga antes. */
export function suggestedPaymentDate(nextDue: string, today: string) {
  return nextDue < today ? nextDue : today;
}
