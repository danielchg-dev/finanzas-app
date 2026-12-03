import { useLocalSearchParams } from 'expo-router';

import { CategoryForm } from '@/components/category-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewCategoryScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();

  return (
    <Screen edges={HEADER_EDGES}>
      <CategoryForm initialKind={kind === 'income' ? 'income' : 'expense'} />
    </Screen>
  );
}
