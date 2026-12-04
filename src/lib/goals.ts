import { daysBetween, formatShortDate, parseISODate, toISODate } from '@/lib/dates';
import { formatMoney } from '@/lib/format';

export type GoalStatus = 'completed' | 'overdue' | 'behind' | 'on_track' | 'no_date';

type GoalProgress = {
  saved: number;
  target_amount: number;
  target_date: string | null;
  /** Fecha y hora de creación (timestamptz). */
  created_at: string;
};

/** Qué tanto se lleva ahorrado (puede pasar de 100). */
export function goalPercent(saved: number, target: number) {
  return target > 0 ? (saved / target) * 100 : 0;
}

/** Lo que falta para la meta (0 si ya se cumplió). */
export function goalRemaining(saved: number, target: number) {
  return Math.max(0, target - saved);
}

/**
 * Meses en los que todavía se puede aportar: el actual y los que faltan hasta el de la fecha meta.
 * Del 3 de diciembre al 30 de junio son 7 (diciembre a junio). Nunca menos de 1.
 */
export function monthsLeft(today: string, targetDate: string) {
  const from = parseISODate(today);
  const to = parseISODate(targetDate);
  const diff = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  return Math.max(1, diff + 1);
}

/** Redondea hacia arriba a un valor fácil de recordar ($183.334 → $184.000). */
export function roundUpFriendly(value: number) {
  if (value <= 0) return 0;
  const step = value >= 100_000 ? 1000 : 100;
  return Math.ceil(value / step) * step;
}

/** Cuánto hay que ahorrar cada mes para llegar a tiempo. */
export function monthlyNeeded(remaining: number, today: string, targetDate: string) {
  return roundUpFriendly(remaining / monthsLeft(today, targetDate));
}

/**
 * Cómo va la meta. Para saber si va al día se compara lo ahorrado con lo que "debería" llevar
 * si ahorrara parejo desde que la creó hasta la fecha meta (con un 5 % de margen).
 */
export function getGoalStatus(goal: GoalProgress, today: string): GoalStatus {
  if (goal.saved >= goal.target_amount) return 'completed';
  if (!goal.target_date) return 'no_date';
  if (goal.target_date < today) return 'overdue';

  const start = toISODate(new Date(goal.created_at));
  const total = daysBetween(start, goal.target_date);
  if (total <= 0) return 'on_track';
  const elapsed = Math.min(Math.max(daysBetween(start, today), 0), total);
  const expected = (goal.target_amount * elapsed) / total;
  return goal.saved >= expected - goal.target_amount * 0.05 ? 'on_track' : 'behind';
}

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  completed: 'Cumplida',
  overdue: 'Se pasó la fecha',
  behind: 'Vas atrasado',
  on_track: 'Vas al día',
  no_date: 'Sin fecha',
};

/** Una frase con lo que hay que hacer para cumplir la meta. */
export function describeGoalPlan(goal: GoalProgress, today: string) {
  const remaining = goalRemaining(goal.saved, goal.target_amount);
  const status = getGoalStatus(goal, today);
  if (status === 'completed') return '¡Meta cumplida!';
  if (status === 'no_date') return `Te faltan ${formatMoney(remaining)}`;
  if (status === 'overdue') return `La fecha ya pasó: te faltan ${formatMoney(remaining)}`;

  const targetDate = goal.target_date as string;
  if (monthsLeft(today, targetDate) === 1) {
    return `Te faltan ${formatMoney(remaining)} para el ${formatShortDate(targetDate)}`;
  }
  return `Ahorra ${formatMoney(monthlyNeeded(remaining, today, targetDate))} al mes hasta el ${formatShortDate(targetDate)}`;
}

/**
 * Fecha meta para "en N meses": el último día del mes N contando el actual,
 * así "en 3 meses" desde diciembre son diciembre, enero y febrero (28 de febrero).
 */
export function targetDateIn(today: string, months: number) {
  const date = parseISODate(today);
  return toISODate(new Date(date.getFullYear(), date.getMonth() + months, 0));
}
