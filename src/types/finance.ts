import type { Database, Tables } from './database';

// Valores permitidos por la base de datos (ver las restricciones CHECK de la migración)
export type AccountType = 'cash' | 'bank' | 'digital_wallet' | 'credit_card' | 'savings';
export type CategoryKind = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'transfer';

export type Account = Omit<Tables<'accounts'>, 'type'> & { type: AccountType };
export type Category = Omit<Tables<'categories'>, 'kind'> & { kind: CategoryKind };
export type Transaction = Omit<Tables<'transactions'>, 'type'> & { type: TransactionType };
export type Budget = Tables<'budgets'>;
export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';
export type RecurringTransaction = Omit<Tables<'recurring_transactions'>, 'type' | 'frequency'> & {
  type: CategoryKind;
  frequency: RecurringFrequency;
};
export type Profile = Tables<'profiles'>;
export type GoalContribution = Tables<'goal_contributions'>;
export type DebtPaymentKind = 'payment' | 'charge';
export type DebtPayment = Omit<Tables<'debt_payments'>, 'kind'> & { kind: DebtPaymentKind };

/** Deuda con lo abonado, los cargos y el saldo (vista debt_summaries). */
export type Debt = {
  id: string;
  direction: 'owe' | 'owed';
  name: string;
  counterparty: string | null;
  amount: number;
  start_date: string;
  interest_rate: number | null;
  rate_period: 'monthly' | 'annual' | null;
  installment: number | null;
  payment_day: number | null;
  is_archived: boolean;
  created_at: string;
  paid: number;
  charged: number;
  balance: number;
  last_payment_on: string | null;
};

/** Meta de ahorro con lo que lleva ahorrado (vista goal_summaries). */
export type SavingsGoal = {
  id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  icon: string;
  color: string;
  is_archived: boolean;
  created_at: string;
  saved: number;
  last_contribution_on: string | null;
};

export type BudgetStatus = Database['public']['Functions']['budget_status']['Returns'][number];
export type MonthlyTotals = Database['public']['Functions']['monthly_totals']['Returns'][number];
export type MonthlySummaryRow = Omit<
  Database['public']['Functions']['monthly_summary']['Returns'][number],
  'kind'
> & { kind: CategoryKind };

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Efectivo',
  bank: 'Cuenta bancaria',
  digital_wallet: 'Billetera digital',
  credit_card: 'Tarjeta de crédito',
  savings: 'Ahorros',
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
};

/** Ícono (Ionicons) de cada tipo de cuenta. */
export const ACCOUNT_TYPE_ICONS = {
  cash: 'cash',
  bank: 'business',
  digital_wallet: 'phone-portrait',
  credit_card: 'card',
  savings: 'wallet',
} as const satisfies Record<AccountType, string>;

/** Cuenta con su saldo actual (saldo inicial + movimientos). */
export type AccountWithBalance = Account & { balance: number };

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
};
