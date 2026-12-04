import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconBadge } from '@/components/ui/icon-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { formatMoney } from '@/lib/format';
import { budgetPlan, describeBudgetPlan, describeTripStatus, formatTripDates, getTripStatus, type TripStatus } from '@/lib/trips';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Trip } from '@/types/finance';

export function tripStatusColor(status: TripStatus) {
  if (status.kind === 'ongoing') return colors.primary;
  if (status.kind === 'upcoming') return colors.info;
  return colors.textSubtle;
}

/** Color de la barra del presupuesto: verde, amarillo cerca del límite, rojo si se pasó. */
export function budgetColor(percent: number) {
  if (percent > 100) return colors.danger;
  if (percent >= 85) return colors.warning;
  return colors.success;
}

type TripCardProps = {
  trip: Trip;
  today: string;
  onPress: () => void;
};

/** Un viaje: a dónde, cuándo, cómo va y cuánto llevo gastado frente al presupuesto. */
export function TripCard({ trip, today, onPress }: TripCardProps) {
  const status = getTripStatus(trip, today);
  const plan = budgetPlan(trip, trip.my_spent, today);
  const subtitle = [trip.destination, formatTripDates(trip)].filter(Boolean).join(' · ');
  const people = trip.member_count > 1 ? ` · ${trip.member_count} personas` : '';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${subtitle}. ${describeTripStatus(status)}. Llevas ${formatMoney(trip.my_spent)}.`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.header}>
        <IconBadge icon="airplane" color={tripStatusColor(status)} size={40} />
        <View style={styles.titles}>
          <Text style={[styles.name, trip.is_archived && styles.muted]} numberOfLines={1}>
            {trip.name}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.end}>
          <Text style={styles.endLabel}>Tu gasto</Text>
          <Text style={styles.amount}>{formatMoney(trip.my_spent)}</Text>
        </View>
      </View>

      {plan && <ProgressBar percent={Math.min(plan.percent, 100)} color={budgetColor(plan.percent)} height={6} />}

      <Text style={styles.detail} numberOfLines={2}>
        <Text style={{ color: tripStatusColor(status), fontWeight: '700' }}>
          {trip.is_archived ? 'Archivado' : describeTripStatus(status)}
        </Text>
        {plan ? ` · ${describeBudgetPlan(plan)}` : ''}
        {people}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  titles: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
  },
  muted: {
    color: colors.textMuted,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  end: {
    alignItems: 'flex-end',
    gap: 2,
  },
  endLabel: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
  amount: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  detail: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
});
