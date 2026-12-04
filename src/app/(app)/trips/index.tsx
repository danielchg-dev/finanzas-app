import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { TripCard } from '@/components/trip-card';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { useTrips } from '@/hooks/use-trips';
import { todayISO } from '@/lib/dates';
import { colors, fontSize, spacing } from '@/theme';
import type { Trip } from '@/types/finance';

export default function TripsScreen() {
  const { trips, isLoading, error, reload } = useTrips();
  const today = todayISO();

  // Los próximos y el que está en curso primero, del más cercano al más lejano
  const current = trips
    .filter((t) => !t.is_archived && t.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const past = trips.filter((t) => !t.is_archived && t.end_date < today);
  const archived = trips.filter((t) => t.is_archived);

  const section = (title: string, items: Trip[]) =>
    items.length > 0 && (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {items.map((trip) => (
          <TripCard
            key={trip.id}
            trip={trip}
            today={today}
            onPress={() => router.push({ pathname: '/trips/[id]', params: { id: trip.id } })}
          />
        ))}
      </View>
    );

  return (
    <View style={styles.flex}>
      <Screen edges={HEADER_EDGES} onRefresh={reload}>
        {!!error && <Notice message={error} />}

        {isLoading && !trips.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : trips.length === 0 ? (
          <Card>
            <EmptyState
              icon="airplane"
              title="Sin viajes todavía"
              message="Crea un viaje con su presupuesto, anota los gastos (en pesos o en otra moneda) y, si vas con amigos, te decimos quién le debe a quién. Lo del viaje no se mezcla con tus presupuestos del mes."
            />
          </Card>
        ) : (
          <>
            {section('En curso y próximos', current)}
            {section('Anteriores', past)}
            {section('Archivados', archived)}
          </>
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      <Fab label="Nuevo viaje" onPress={() => router.push('/trips/new')} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  loader: {
    marginTop: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
});
