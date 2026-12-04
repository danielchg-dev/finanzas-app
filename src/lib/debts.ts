import { daysBetween, formatMonthName, formatShortDate, parseISODate, toISODate } from '@/lib/dates';
import { formatMoney } from '@/lib/format';

export type DebtDirection = 'owe' | 'owed';
export type RatePeriod = 'monthly' | 'annual';

type DebtBalance = {
  direction: DebtDirection;
  balance: number;
  installment: number | null;
  interest_rate: number | null;
  rate_period: RatePeriod | null;
};

type DebtSchedule = {
  direction: DebtDirection;
  payment_day: number | null;
  last_payment_on: string | null;
  start_date: string;
};

export type InstallmentStatus =
  | { kind: 'paid'; next: string }
  | { kind: 'overdue'; date: string }
  | { kind: 'due'; date: string; days: number };

/** Tasa mensual (fracción) a partir de la tasa en %: mensual o efectiva anual (E.A.). */
export function monthlyRate(rate: number | null, period: RatePeriod | null) {
  if (rate === null || !period || rate <= 0) return 0;
  if (period === 'monthly') return rate / 100;
  return Math.pow(1 + rate / 100, 1 / 12) - 1;
}

/**
 * Simula el pago mes a mes con una cuota fija: cuántas cuotas faltan y cuánto se paga de intereses.
 * Devuelve null si la cuota no alcanza ni para los intereses (la deuda nunca baja).
 */
export function simulatePayoff(balance: number, installment: number, rate: number, maxMonths = 600) {
  if (balance <= 0) return { months: 0, totalInterest: 0 };
  if (installment <= 0 || installment <= balance * rate) return null;

  let remaining = balance;
  let totalInterest = 0;
  let months = 0;
  while (remaining > 0.5) {
    const interest = remaining * rate;
    totalInterest += interest;
    remaining += interest;
    remaining -= Math.min(installment, remaining);
    months += 1;
    if (months > maxMonths) return null;
  }
  return { months, totalInterest: Math.round(totalInterest) };
}

/** Qué tanto se ha pagado del total (monto inicial + cargos). */
export function paidPercent(paid: number, amount: number, charged: number) {
  const total = amount + charged;
  return total > 0 ? (paid / total) * 100 : 0;
}

/** El día de pago dentro del mes de `ref` (en meses cortos, el último día). */
export function dayInMonth(ref: string, day: number) {
  const date = parseISODate(ref);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return toISODate(new Date(date.getFullYear(), date.getMonth(), Math.min(day, lastDay)));
}

function nextMonth(iso: string) {
  const date = parseISODate(iso);
  return toISODate(new Date(date.getFullYear(), date.getMonth() + 1, 1));
}

/** "mayo de 2027" */
function monthAndYear(iso: string) {
  const date = parseISODate(iso);
  return `${formatMonthName(date)} de ${date.getFullYear()}`;
}

/** Cómo va la cuota del mes: ya se abonó, está pendiente (se pasó el día) o cuándo vence. */
export function getInstallmentStatus(debt: DebtSchedule, today: string): InstallmentStatus | null {
  if (!debt.payment_day) return null;
  const thisMonth = dayInMonth(today, debt.payment_day);
  const paidThisMonth = !!debt.last_payment_on && debt.last_payment_on.slice(0, 7) === today.slice(0, 7);

  if (paidThisMonth) return { kind: 'paid', next: dayInMonth(nextMonth(today), debt.payment_day) };
  if (thisMonth < today && debt.start_date <= thisMonth) return { kind: 'overdue', date: thisMonth };

  const date = thisMonth >= today ? thisMonth : dayInMonth(nextMonth(today), debt.payment_day);
  return { kind: 'due', date, days: daysBetween(today, date) };
}

export function describeInstallment(status: InstallmentStatus, direction: DebtDirection) {
  const noun = direction === 'owe' ? 'La cuota' : 'El pago';
  if (status.kind === 'paid') {
    const done = direction === 'owe' ? 'Ya abonaste este mes' : 'Ya te pagaron este mes';
    return `${done} · el próximo, ${formatShortDate(status.next)}`;
  }
  if (status.kind === 'overdue') {
    return direction === 'owe'
      ? `Cuota pendiente del ${formatShortDate(status.date)}`
      : `Pago pendiente del ${formatShortDate(status.date)}`;
  }
  if (status.days === 0) return `${noun} vence hoy`;
  if (status.days === 1) return `${noun} vence mañana`;
  if (status.days <= 7) return `${noun} vence en ${status.days} días`;
  return `${direction === 'owe' ? 'Próxima cuota' : 'Próximo pago'}: ${formatShortDate(status.date)}`;
}

/**
 * Una frase con lo que falta y, si hay cuota, cuándo se termina de pagar y cuánto cuestan los intereses.
 * `firstMonth` es una fecha del mes de la próxima cuota (el siguiente si la de este mes ya se pagó).
 */
export function describeDebtPlan(debt: DebtBalance, firstMonth: string) {
  if (debt.balance <= 0) return debt.direction === 'owe' ? '¡Deuda saldada!' : 'Ya te pagaron todo';
  if (debt.direction === 'owed') return `Te faltan por recibir ${formatMoney(debt.balance)}`;

  const rate = monthlyRate(debt.interest_rate, debt.rate_period);
  if (!debt.installment) {
    return rate > 0
      ? `Te quedan ${formatMoney(debt.balance)}: cerca de ${formatMoney(Math.round(debt.balance * rate))} de intereses al mes`
      : `Te quedan ${formatMoney(debt.balance)} por pagar`;
  }

  const plan = simulatePayoff(debt.balance, debt.installment, rate);
  if (!plan) {
    return `Con cuotas de ${formatMoney(debt.installment)} no alcanzas a cubrir los intereses (cerca de ${formatMoney(Math.round(debt.balance * rate))} al mes)`;
  }

  const lastMonth = parseISODate(firstMonth);
  lastMonth.setDate(1);
  lastMonth.setMonth(lastMonth.getMonth() + plan.months - 1);
  const cuotas = plan.months === 1 ? '1 cuota' : `${plan.months} cuotas`;
  const interest = plan.totalInterest > 0 ? ` y pagas cerca de ${formatMoney(plan.totalInterest)} de intereses` : '';
  return `Con cuotas de ${formatMoney(debt.installment)} terminas en ${cuotas} (${monthAndYear(toISODate(lastMonth))})${interest}`;
}
