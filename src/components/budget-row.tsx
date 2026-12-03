import { Pressable, StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { BUDGET_LEVEL_COLORS, budgetPercent, describeRemaining, getBudgetLevel } from '@/lib/budgets';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import type { BudgetStatus } from '@/types/finance';

type BudgetRowProps = {
  budget: BudgetStatus;
  divider?: boolean;
  onPress?: () => void;
};

/** Un presupuesto: categoría, cuánto va gastado del tope y cuánto queda. */
export function BudgetRow({ budget, divider, onPress }: BudgetRowProps) {
  const amount = Number(budget.budget_amount);
  const spent = Number(budget.spent);
  const percent = budgetPercent(spent, amount);
  const level = getBudgetLevel(spent, amount, budget.alert_threshold);
  const color = BUDGET_LEVEL_COLORS[level];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${budget.category_name}: ${formatMoney(spent)} de ${formatMoney(amount)}, ${percent} %. ${describeRemaining(spent, amount)}.`}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}>
      <View style={styles.header}>
        <IconBadge icon={toIconName(budget.icon, 'pricetag')} color={budget.color} size={36} />
        <View style={styles.texts}>
          <Text style={styles.name} numberOfLines={1}>
            {budget.category_name}
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            {formatMoney(spent)} de {formatMoney(amount)}
          </Text>
        </View>
        <Text style={[styles.percent, { color: level === 'ok' ? colors.textMuted : color }]}>{percent} %</Text>
      </View>
      <ProgressBar percent={percent} color={color} marker={budget.alert_threshold} />
      <Text style={[styles.remaining, level === 'over' && { color }]}>{describeRemaining(spent, amount)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  detail: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontVariant: ['tabular-nums'],
  },
  percent: {
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  remaining: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
});
