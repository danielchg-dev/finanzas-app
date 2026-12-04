import { TripForm } from '@/components/trip-form';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';

export default function NewTripScreen() {
  return (
    <Screen edges={HEADER_EDGES}>
      <TripForm />
    </Screen>
  );
}
