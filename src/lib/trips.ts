import type { IconName } from '@/components/ui/icon';
import { daysBetween, formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/format';

export const TRIP_CATEGORIES = [
  { value: 'lodging', label: 'Alojamiento', icon: 'bed' },
  { value: 'flights', label: 'Vuelos y tiquetes', icon: 'airplane' },
  { value: 'transport', label: 'Transporte', icon: 'car' },
  { value: 'food', label: 'Comida', icon: 'restaurant' },
  { value: 'activities', label: 'Planes y tours', icon: 'ticket' },
  { value: 'shopping', label: 'Compras', icon: 'bag-handle' },
  { value: 'other', label: 'Otros', icon: 'ellipsis-horizontal' },
] as const satisfies readonly { value: string; label: string; icon: IconName }[];

export type TripCategory = (typeof TRIP_CATEGORIES)[number]['value'];

export function tripCategory(value: string) {
  return TRIP_CATEGORIES.find((c) => c.value === value) ?? TRIP_CATEGORIES[TRIP_CATEGORIES.length - 1];
}

/** Monedas más comunes para viajar desde Colombia. */
export const CURRENCIES = [
  { code: 'COP', label: 'Pesos' },
  { code: 'USD', label: 'Dólares' },
  { code: 'EUR', label: 'Euros' },
  { code: 'MXN', label: 'Pesos mexicanos' },
  { code: 'BRL', label: 'Reales' },
  { code: 'PEN', label: 'Soles' },
  { code: 'CLP', label: 'Pesos chilenos' },
  { code: 'ARS', label: 'Pesos argentinos' },
  { code: 'GBP', label: 'Libras' },
  { code: 'CAD', label: 'Dólares canadienses' },
] as const;

/** Monedas que no usan centavos en la práctica. */
const NO_DECIMALS = new Set(['COP', 'CLP']);

export function currencyDecimals(currency: string) {
  return NO_DECIMALS.has(currency) ? 0 : 2;
}

/** "$45.000" en pesos; "12,50 USD" en otra moneda (para no confundirla con pesos). */
export function formatCurrency(value: number, currency: string) {
  if (currency === 'COP') return formatMoney(value);
  return `${formatMoney(value, { currency: currency === 'CLP' ? 'COP' : currency }).replace('$', '')} ${currency}`;
}

/** Lo que el usuario escribe con coma o punto decimal → número. "12,5" → 12.5. Vacío o inválido → null. */
export function parseDecimalInput(text: string, maxDecimals = 2): number | null {
  const clean = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!clean) return null;
  const pattern = new RegExp(`^\\d{1,12}(\\.\\d{1,${maxDecimals}})?$`);
  if (!pattern.test(clean)) return null;
  const value = Number(clean);
  return value > 0 ? value : null;
}

/** 12.5 → "12,5" para mostrar en un campo de texto. */
export function formatDecimalInput(value: number | null) {
  return value === null ? '' : String(value).replace('.', ',');
}

/** Valor en pesos (igual que lo calcula la base de datos: redondeado al peso). */
export function toCop(amount: number, rate: number) {
  return Math.round(amount * rate);
}

/**
 * Divide un valor en partes iguales en la moneda del gasto. Lo que no se puede dividir exacto
 * (un peso, un centavo) se reparte entre los primeros, así la suma da justo el total.
 */
export function splitEqually(amount: number, memberIds: string[], currency: string) {
  if (!memberIds.length) return [];
  const factor = 10 ** currencyDecimals(currency);
  const units = Math.round(amount * factor);
  const base = Math.floor(units / memberIds.length);
  const remainder = units - base * memberIds.length;
  return memberIds.map((member_id, index) => ({
    member_id,
    amount: (base + (index < remainder ? 1 : 0)) / factor,
  }));
}

/* ------------------------------------------------------------------ */
/* Fechas y presupuesto                                                */
/* ------------------------------------------------------------------ */

type TripDates = { start_date: string; end_date: string };

export type TripStatus =
  | { kind: 'upcoming'; days: number }
  | { kind: 'ongoing'; day: number; totalDays: number }
  | { kind: 'finished' };

export function tripLength(trip: TripDates) {
  return daysBetween(trip.start_date, trip.end_date) + 1;
}

export function getTripStatus(trip: TripDates, today: string): TripStatus {
  if (today < trip.start_date) return { kind: 'upcoming', days: daysBetween(today, trip.start_date) };
  if (today > trip.end_date) return { kind: 'finished' };
  return { kind: 'ongoing', day: daysBetween(trip.start_date, today) + 1, totalDays: tripLength(trip) };
}

export function describeTripStatus(status: TripStatus) {
  if (status.kind === 'finished') return 'Terminó';
  if (status.kind === 'ongoing') return `Día ${status.day} de ${status.totalDays}`;
  if (status.days === 1) return 'Empieza mañana';
  return `Empieza en ${status.days} días`;
}

/** "10 al 15 de diciembre", "28 de diciembre al 3 de enero de 2027". */
export function formatTripDates(trip: TripDates) {
  if (trip.start_date === trip.end_date) return formatShortDate(trip.start_date);
  const [sy, sm] = trip.start_date.split('-');
  const [ey, em] = trip.end_date.split('-');
  const end = formatShortDate(trip.end_date);
  if (sy === ey && sm === em) return `${Number(trip.start_date.slice(8))} al ${end}`;
  return `${formatShortDate(trip.start_date)} al ${end}`;
}

type TripBudget = TripDates & { budget: number | null };

/**
 * Cómo va el presupuesto: cuánto queda y cuánto se puede gastar por día en lo que falta del viaje.
 * `spent` es lo que me toca a mí (mi parte de los gastos).
 */
export function budgetPlan(trip: TripBudget, spent: number, today: string) {
  if (!trip.budget) return null;
  const remaining = trip.budget - spent;
  const percent = (spent / trip.budget) * 100;
  const status = getTripStatus(trip, today);
  const daysLeft =
    status.kind === 'finished' ? 0 : status.kind === 'ongoing' ? status.totalDays - status.day + 1 : tripLength(trip);
  const perDay = daysLeft > 0 && remaining > 0 ? Math.floor(remaining / daysLeft) : null;
  return { remaining, percent, daysLeft, perDay };
}

export function describeBudgetPlan(plan: NonNullable<ReturnType<typeof budgetPlan>>) {
  if (plan.remaining < 0) return `Te pasaste por ${formatMoney(-plan.remaining)}`;
  if (plan.remaining === 0) return 'Gastaste justo el presupuesto';
  if (plan.perDay !== null && plan.daysLeft > 1) {
    return `Te quedan ${formatMoney(plan.remaining)}: unos ${formatMoney(plan.perDay)} por día`;
  }
  return `Te quedan ${formatMoney(plan.remaining)}`;
}

/* ------------------------------------------------------------------ */
/* Cuentas entre amigos                                                */
/* ------------------------------------------------------------------ */

type ExpenseLike = { id: string; paid_by: string; amount_cop: number; category: string };
type ShareLike = { expense_id: string; member_id: string; amount: number };
type SettlementLike = { from_member: string; to_member: string; amount: number };

/**
 * Saldo de cada integrante en pesos: lo que pagó menos lo que le toca, más lo que devolvió menos lo
 * que le devolvieron. Positivo = le deben; negativo = debe.
 */
export function memberBalances(
  memberIds: string[],
  expenses: ExpenseLike[],
  shares: ShareLike[],
  settlements: SettlementLike[]
) {
  const balances = new Map(memberIds.map((id) => [id, 0]));
  const add = (id: string, value: number) => balances.set(id, (balances.get(id) ?? 0) + value);
  for (const e of expenses) add(e.paid_by, e.amount_cop);
  for (const s of shares) add(s.member_id, -s.amount);
  for (const s of settlements) {
    add(s.from_member, s.amount);
    add(s.to_member, -s.amount);
  }
  return balances;
}

export type Transfer = { from: string; to: string; amount: number };

/**
 * Las menos transferencias posibles para quedar a paz y salvo: el que más debe le paga al que más
 * le deben, y así hasta que todos queden en cero. Se ignoran diferencias de menos de un peso.
 */
export function simplifyDebts(balances: Map<string, number>): Transfer[] {
  const debtors = [...balances]
    .filter(([, v]) => v <= -1)
    .map(([id, v]) => ({ id, amount: Math.round(-v) }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
  const creditors = [...balances]
    .filter(([, v]) => v >= 1)
    .map(([id, v]) => ({ id, amount: Math.round(v) }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

  const transfers: Transfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = Math.min(debtors[d].amount, creditors[c].amount);
    if (amount >= 1) transfers.push({ from: debtors[d].id, to: creditors[c].id, amount });
    debtors[d].amount -= amount;
    creditors[c].amount -= amount;
    if (debtors[d].amount < 1) d += 1;
    if (creditors[c].amount < 1) c += 1;
  }
  return transfers;
}

/**
 * Gasto por categoría del viaje. Con `memberId`, solo la parte de esa persona; sin él, el total del grupo.
 */
export function spentByCategory(expenses: ExpenseLike[], shares: ShareLike[], memberId: string | null) {
  const mine = new Map<string, number>();
  if (memberId) for (const s of shares) if (s.member_id === memberId) mine.set(s.expense_id, s.amount);
  const totals = new Map<string, number>();
  for (const e of expenses) {
    const value = memberId ? (mine.get(e.id) ?? 0) : e.amount_cop;
    if (value > 0) totals.set(e.category, (totals.get(e.category) ?? 0) + value);
  }
  return [...totals]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}
