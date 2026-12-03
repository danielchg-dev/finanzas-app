import { formatMoney } from '@/lib/format';
import { colors } from '@/theme';

/** Cómo va un presupuesto: bien, cerca del tope (llegó al % de aviso) o pasado. */
export type BudgetLevel = 'ok' | 'warning' | 'over';

/** Porcentajes de aviso que se pueden elegir. */
export const ALERT_THRESHOLDS = ['50', '70', '80', '90', '100'] as const;

export const BUDGET_LEVEL_COLORS: Record<BudgetLevel, string> = {
  ok: colors.primary,
  warning: colors.warning,
  over: colors.danger,
};

/** Porcentaje gastado, redondeado (puede pasar de 100). */
export function budgetPercent(spent: number, amount: number) {
  return amount > 0 ? Math.round((spent / amount) * 100) : 0;
}

export function getBudgetLevel(spent: number, amount: number, threshold: number): BudgetLevel {
  if (spent > amount) return 'over';
  if (spent >= (amount * threshold) / 100) return 'warning';
  return 'ok';
}

/** "Te quedan $50.000" o "Te pasaste por $20.000". */
export function describeRemaining(spent: number, amount: number) {
  const remaining = amount - spent;
  return remaining >= 0 ? `Te quedan ${formatMoney(remaining)}` : `Te pasaste por ${formatMoney(-remaining)}`;
}

/**
 * Aviso para mostrar justo después de registrar un gasto, solo si ese gasto hizo
 * que el presupuesto cruzara el % de aviso o el tope (para no repetirlo en cada gasto).
 */
export function getCrossingMessage(
  budget: { category_name: string; budget_amount: number; spent: number; alert_threshold: number },
  addedAmount: number
): { title: string; message: string } | null {
  const amount = Number(budget.budget_amount);
  const spent = Number(budget.spent);
  const before = spent - addedAmount;
  const levelBefore = getBudgetLevel(before, amount, budget.alert_threshold);
  const levelNow = getBudgetLevel(spent, amount, budget.alert_threshold);
  if (levelNow === levelBefore || levelNow === 'ok') return null;

  const progress = `Llevas ${formatMoney(spent)} de ${formatMoney(amount)} este mes.`;
  if (levelNow === 'over') {
    return {
      title: `Te pasaste del presupuesto de ${budget.category_name}`,
      message: `${progress} ${describeRemaining(spent, amount)}.`,
    };
  }
  return {
    title: `Vas en el ${budgetPercent(spent, amount)} % de ${budget.category_name}`,
    message: `${progress} ${describeRemaining(spent, amount)}.`,
  };
}
