import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { CategoryKind, RecurringFrequency, RecurringTransaction } from '@/types/finance';

export function toRecurring(row: Omit<RecurringTransaction, 'type' | 'frequency'> & { type: string; frequency: string }) {
  return {
    ...row,
    amount: Number(row.amount),
    type: row.type as CategoryKind,
    frequency: row.frequency as RecurringFrequency,
  } satisfies RecurringTransaction;
}

/** Pagos recurrentes del usuario, del vencimiento más cercano al más lejano. */
export function useRecurring() {
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('recurring_transactions')
      .select('*')
      .order('next_due')
      .order('name');
    if (loadError) {
      setError('No pudimos cargar tus pagos recurrentes. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setRecurring(data.map(toRecurring));
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { recurring, isLoading, error, reload };
}
