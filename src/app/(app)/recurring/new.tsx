import { RecurringForm } from '@/components/recurring-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewRecurringScreen() {
  return (
    <Screen edges={HEADER_EDGES}>
      <RecurringForm />
    </Screen>
  );
}
