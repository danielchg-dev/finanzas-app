import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { toISODate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { BudgetStatus } from '@/types/finance';

/** Presupuestos con lo gastado en el mes indicado, ordenados por nombre de categoría. */
export function useBudgets(month: Date) {
  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Si se cambia de mes rápido, solo cuenta la última consulta
  const requestId = useRef(0);

  const monthISO = toISODate(month);

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setIsLoading(true);
    const { data, error: loadError } = await supabase.rpc('budget_status', { p_month: monthISO });

    if (id !== requestId.current) return;
    if (loadError) {
      setError('No pudimos cargar tus presupuestos. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setBudgets(
        data.map((budget) => ({
          ...budget,
          budget_amount: Number(budget.budget_amount),
          spent: Number(budget.spent),
        }))
      );
      setError(null);
    }
    setIsLoading(false);
  }, [monthISO]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const totalBudget = budgets.reduce((sum, budget) => sum + budget.budget_amount, 0);
  const totalSpent = budgets.reduce((sum, budget) => sum + budget.spent, 0);

  return { budgets, totalBudget, totalSpent, isLoading, error, reload };
}
