import { AccountForm } from '@/components/account-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewAccountScreen() {
  return (
    <Screen edges={HEADER_EDGES}>
      <AccountForm />
    </Screen>
  );
}
