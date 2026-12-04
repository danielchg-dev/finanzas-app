import { DebtForm } from '@/components/debt-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewDebtScreen() {
  return (
    <Screen edges={HEADER_EDGES}>
      <DebtForm />
    </Screen>
  );
}
