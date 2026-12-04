import { GoalForm } from '@/components/goal-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewGoalScreen() {
  return (
    <Screen edges={HEADER_EDGES}>
      <GoalForm />
    </Screen>
  );
}
