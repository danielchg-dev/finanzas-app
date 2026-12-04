import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { todayISO } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';
import type { Debt } from '@/types/finance';

const toNumber = (value: number | null) => (value === null ? null : Number(value));

/** Convierte una fila de la vista debt_summaries (todo opcional por ser vista) en una deuda. */
export function toDebt(row: Tables<'debt_summaries'>): Debt {
  return {
    id: row.id ?? '',
    direction: row.direction === 'owed' ? 'owed' : 'owe',
    name: row.name ?? '',
    counterparty: row.counterparty,
    amount: Number(row.amount ?? 0),
    start_date: row.start_date ?? todayISO(),
    interest_rate: toNumber(row.interest_rate),
    rate_period: row.rate_period === 'monthly' || row.rate_period === 'annual' ? row.rate_period : null,
    installment: toNumber(row.installment),
    payment_day: row.payment_day,
    is_archived: row.is_archived ?? false,
    created_at: row.created_at ?? new Date().toISOString(),
    paid: Number(row.paid ?? 0),
    charged: Number(row.charged ?? 0),
    balance: Number(row.balance ?? 0),
    last_payment_on: row.last_payment_on,
  };
}

/** Deudas del usuario (lo que debe y lo que le deben) con su saldo. */
export function useDebts() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('debt_summaries')
      .select('*')
      .order('balance', { ascending: false })
      .order('created_at');
    if (loadError) {
      setError('No pudimos cargar tus deudas. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setDebts(data.map(toDebt));
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { debts, isLoading, error, reload };
}
