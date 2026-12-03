import { useLocalSearchParams } from 'expo-router';

import { TransactionForm } from '@/components/transaction-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import type { TransactionType } from '@/types/finance';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];

export default function NewTransactionScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const initialType = TYPES.find((t) => t === type) ?? 'expense';

  return (
    <Screen edges={HEADER_EDGES}>
      <TransactionForm initialType={initialType} />
    </Screen>
  );
}
