import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { todayISO } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { CategoryKind, MonthlySummaryRow, MonthlyTotals, Transaction, TransactionType } from '@/types/finance';

/** Cuántos meses muestra la gráfica de tendencia. */
const TREND_MONTHS = 6;
const RECENT_COUNT = 5;

/** Datos del Inicio: gastos por categoría del mes, tendencia de meses y últimos movimientos. */
export function useHomeSummary() {
  const [categories, setCategories] = useState<MonthlySummaryRow[]>([]);
  const [trend, setTrend] = useState<MonthlyTotals[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const today = todayISO();
    const [summary, totals, latest] = await Promise.all([
      supabase.rpc('monthly_summary', { p_month: today }),
      supabase.rpc('monthly_totals', { p_today: today, p_months: TREND_MONTHS }),
      supabase
        .from('transactions')
        .select('*')
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(RECENT_COUNT),
    ]);

    if (summary.error || totals.error || latest.error) {
      setError('No pudimos cargar tu resumen. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setCategories(
        summary.data.map((row) => ({ ...row, kind: row.kind as CategoryKind, total: Number(row.total) }))
      );
      setTrend(
        totals.data.map((row) => ({
          ...row,
          income: Number(row.income),
          expense: Number(row.expense),
          expense_to_day: Number(row.expense_to_day),
        }))
      );
      setRecent(latest.data.map((t) => ({ ...t, type: t.type as TransactionType })));
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const expenses = categories.filter((row) => row.kind === 'expense');
  const current = trend[trend.length - 1];
  const previous = trend[trend.length - 2];

  return {
    expenses,
    trend,
    recent,
    income: current?.income ?? 0,
    expense: current?.expense ?? 0,
    /** Gasto del mes pasado hasta el mismo día de hoy. */
    previousExpenseToDay: previous?.expense_to_day ?? 0,
    isLoading,
    error,
    reload,
  };
}
