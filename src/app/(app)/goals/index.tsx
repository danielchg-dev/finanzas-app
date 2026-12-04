import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { GoalCard } from '@/components/goal-card';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { useGoals } from '@/hooks/use-goals';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import type { SavingsGoal } from '@/types/finance';

export default function GoalsScreen() {
  const { goals, isLoading, error, reload } = useGoals();
  const today = todayISO();

  const visible = goals.filter((g) => !g.is_archived);
  const inProgress = visible.filter((g) => g.saved < g.target_amount);
  const completed = visible.filter((g) => g.saved >= g.target_amount);
  const archived = goals.filter((g) => g.is_archived);
  const totalSaved = visible.reduce((sum, g) => sum + g.saved, 0);
  const totalTarget = inProgress.reduce((sum, g) => sum + g.target_amount, 0);
  const savedInProgress = inProgress.reduce((sum, g) => sum + g.saved, 0);

  const section = (title: string, items: SavingsGoal[]) =>
    items.length > 0 && (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {items.map((goal) => (
          <GoalCard
            key={goal.id}
            goal={goal}
            today={today}
            onPress={() => router.push({ pathname: '/goals/[id]', params: { id: goal.id } })}
          />
        ))}
      </View>
    );

  return (
    <View style={styles.flex}>
      <Screen edges={HEADER_EDGES} onRefresh={reload}>
        {!!error && <Notice message={error} />}

        {isLoading && !goals.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : goals.length === 0 ? (
          <Card>
            <EmptyState
              icon="flag"
              title="Sin metas todavía"
              message="Ponle nombre y monto a eso que quieres lograr (un viaje, un fondo de emergencia, una moto) y te decimos cuánto apartar cada mes."
            />
          </Card>
        ) : (
          <>
            {visible.length > 0 && (
              <Card style={styles.summary}>
                <Text style={styles.label}>Ahorrado en tus metas</Text>
                <Text style={styles.total}>{formatMoney(totalSaved)}</Text>
                {inProgress.length > 0 && (
                  <Text style={styles.caption}>
                    {`Te faltan ${formatMoney(Math.max(0, totalTarget - savedInProgress))} para ${
                      inProgress.length === 1 ? 'tu meta en curso' : `tus ${inProgress.length} metas en curso`
                    }.`}
                  </Text>
                )}
              </Card>
            )}

            {section('En curso', inProgress)}
            {section('Cumplidas', completed)}
            {section('Archivadas', archived)}
          </>
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      <Fab label="Nueva meta" onPress={() => router.push('/goals/new')} />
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
  summary: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  total: {
    color: colors.text,
    fontSize: fontSize.title - 4,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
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
