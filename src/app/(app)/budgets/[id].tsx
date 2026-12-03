import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BudgetForm, goBackToBudgets } from '@/components/budget-form';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme';
import type { Budget } from '@/types/finance';

export default function EditBudgetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [budget, setBudget] = useState<Budget | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    supabase
      .from('budgets')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (data) setBudget(data);
        else setError(loadError ? 'No pudimos cargar el presupuesto.' : 'Este presupuesto no existe.');
        setIsLoading(false);
      });
  }, [id]);

  async function handleDelete() {
    if (!budget) return;
    const confirmed = await confirmAction({
      title: 'Eliminar presupuesto',
      message: 'Dejarás de ver el avance de esta categoría. Tus movimientos no se borran.',
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    setError(null);
    setDeleting(true);
    const { error: deleteError } = await supabase.from('budgets').delete().eq('id', budget.id);
    setDeleting(false);
    if (deleteError) setError('No pudimos eliminar el presupuesto. Intenta de nuevo.');
    else goBackToBudgets();
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!budget) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Este presupuesto no existe.'} />
        <Button title="Volver a presupuestos" variant="secondary" onPress={goBackToBudgets} />
      </Screen>
    );
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <BudgetForm budget={budget} />

      <View style={styles.dangerZone}>
        {!!error && <Notice message={error} />}
        <Button title="Eliminar presupuesto" variant="danger" onPress={handleDelete} loading={deleting} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
