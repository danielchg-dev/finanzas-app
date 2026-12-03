import { BudgetForm } from '@/components/budget-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewBudgetScreen() {
  return (
    <Screen edges={HEADER_EDGES}>
      <BudgetForm />
    </Screen>
  );
}
