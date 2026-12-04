import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';
import type { SavingsGoal } from '@/types/finance';

/** Convierte una fila de la vista goal_summaries (todo opcional por ser vista) en una meta. */
export function toGoal(row: Tables<'goal_summaries'>): SavingsGoal {
  return {
    id: row.id ?? '',
    name: row.name ?? '',
    target_amount: Number(row.target_amount ?? 0),
    target_date: row.target_date,
    icon: row.icon ?? 'trophy',
    color: row.color ?? '#22C55E',
    is_archived: row.is_archived ?? false,
    created_at: row.created_at ?? new Date().toISOString(),
    saved: Number(row.saved ?? 0),
    last_contribution_on: row.last_contribution_on,
  };
}

/** Metas de ahorro del usuario con lo que llevan ahorrado. */
export function useGoals() {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('goal_summaries')
      .select('*')
      .order('target_date', { nullsFirst: false })
      .order('created_at');
    if (loadError) {
      setError('No pudimos cargar tus metas. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setGoals(data.map(toGoal));
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { goals, isLoading, error, reload };
}
