import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { goBackToTransactions, TransactionForm } from '@/components/transaction-form';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme';
import type { Transaction, TransactionType } from '@/types/finance';

export default function EditTransactionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (data) setTransaction({ ...data, type: data.type as TransactionType });
        else setError(loadError ? 'No pudimos cargar el movimiento.' : 'Este movimiento no existe.');
        setIsLoading(false);
      });
  }, [id]);

  async function handleDelete() {
    if (!transaction) return;
    const confirmed = await confirmAction({
      title: 'Eliminar movimiento',
      message: 'Se eliminará este movimiento y el saldo de la cuenta se recalculará. No se puede deshacer.',
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    setError(null);
    setDeleting(true);
    const { error: deleteError } = await supabase.from('transactions').delete().eq('id', transaction.id);
    setDeleting(false);
    if (deleteError) setError('No pudimos eliminar el movimiento. Intenta de nuevo.');
    else goBackToTransactions();
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!transaction) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Este movimiento no existe.'} />
        <Button title="Volver a movimientos" variant="secondary" onPress={goBackToTransactions} />
      </Screen>
    );
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <TransactionForm transaction={transaction} />

      <View style={styles.dangerZone}>
        {!!error && <Notice message={error} />}
        <Button title="Eliminar movimiento" variant="danger" onPress={handleDelete} loading={deleting} />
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
