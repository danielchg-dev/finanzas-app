import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { monthRange } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { Transaction, TransactionType } from '@/types/finance';

/** Movimientos de un mes, del más reciente al más antiguo. */
export function useTransactions(month: Date) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Si se cambia de mes rápido, solo cuenta la última consulta
  const requestId = useRef(0);

  const { start, end } = monthRange(month);

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setIsLoading(true);
    const { data, error: loadError } = await supabase
      .from('transactions')
      .select('*')
      .gte('occurred_on', start)
      .lte('occurred_on', end)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false });

    if (id !== requestId.current) return;
    if (loadError) {
      setError('No pudimos cargar tus movimientos. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setTransactions(
        data.map((transaction) => ({ ...transaction, type: transaction.type as TransactionType }))
      );
      setError(null);
    }
    setIsLoading(false);
  }, [start, end]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { transactions, isLoading, error, reload };
}
