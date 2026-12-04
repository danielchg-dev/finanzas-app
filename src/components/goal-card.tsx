import { Pressable, StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { formatMoney, formatPercent } from '@/lib/format';
import { describeGoalPlan, getGoalStatus, goalPercent, GOAL_STATUS_LABELS, type GoalStatus } from '@/lib/goals';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { SavingsGoal } from '@/types/finance';

type GoalCardProps = {
  goal: SavingsGoal;
  today: string;
  onPress: () => void;
};

export const GOAL_STATUS_COLORS: Record<GoalStatus, string> = {
  completed: colors.success,
  on_track: colors.success,
  behind: colors.warning,
  overdue: colors.danger,
  no_date: colors.textMuted,
};

/** Una meta de ahorro: cuánto lleva, cuánto le falta y qué hacer para llegar. */
export function GoalCard({ goal, today, onPress }: GoalCardProps) {
  const status = getGoalStatus(goal, today);
  const percent = goalPercent(goal.saved, goal.target_amount);
  const plan = describeGoalPlan(goal, today);
  const barColor = status === 'completed' ? colors.success : goal.color;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${goal.name}: llevas ${formatMoney(goal.saved)} de ${formatMoney(goal.target_amount)}. ${plan}.`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.header}>
        <IconBadge icon={toIconName(goal.icon, 'trophy')} color={goal.color} size={40} />
        <View style={styles.titles}>
          <Text style={[styles.name, goal.is_archived && styles.muted]} numberOfLines={1}>
            {goal.name}
          </Text>
          <Text style={[styles.status, { color: GOAL_STATUS_COLORS[status] }]} numberOfLines={1}>
            {goal.is_archived ? 'Archivada' : GOAL_STATUS_LABELS[status]}
          </Text>
        </View>
        <Text style={styles.percent}>{formatPercent(Math.min(percent, 100))}</Text>
      </View>

      <ProgressBar percent={percent} color={barColor} />

      <View style={styles.amounts}>
        <Text style={styles.saved}>{formatMoney(goal.saved)}</Text>
        <Text style={styles.target}>de {formatMoney(goal.target_amount)}</Text>
      </View>
      {!goal.is_archived && (
        <Text style={styles.plan} numberOfLines={2}>
          {plan}
        </Text>
      )}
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
  status: {
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  percent: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  amounts: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  saved: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  target: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    fontVariant: ['tabular-nums'],
  },
  plan: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
});
