import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { TransactionForm } from '@/components/transaction-form';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { toRecurring } from '@/hooks/use-recurring';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';
import type { RecurringTransaction, TransactionType } from '@/types/finance';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];

export default function NewTransactionScreen() {
  const { type, recurringId } = useLocalSearchParams<{ type?: string; recurringId?: string }>();
  const initialType = TYPES.find((t) => t === type) ?? 'expense';
  const [recurring, setRecurring] = useState<RecurringTransaction | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Al registrar un pago recurrente, se carga para llenar el formulario
  useEffect(() => {
    if (!recurringId) return;
    supabase
      .from('recurring_transactions')
      .select('*')
      .eq('id', recurringId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setRecurring(toRecurring(data));
        else setError('No encontramos ese pago recurrente. Puedes registrar el movimiento a mano.');
      });
  }, [recurringId]);

  if (recurringId && !recurring && !error) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  return (
    <Screen edges={HEADER_EDGES}>
      {!!recurring && (
        <Stack.Screen options={{ title: recurring.type === 'income' ? 'Registrar ingreso' : 'Registrar pago' }} />
      )}
      {!!error && <Notice message={error} />}
      <TransactionForm initialType={initialType} recurring={recurring ?? undefined} />
    </Screen>
  );
}
