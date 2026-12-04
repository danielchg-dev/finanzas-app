import { Pressable, StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { formatMoney } from '@/lib/format';
import { describeDue, describeSchedule, getDueStatus } from '@/lib/recurring';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Category, RecurringTransaction } from '@/types/finance';

type RecurringRowProps = {
  recurring: RecurringTransaction;
  category?: Category;
  today: string;
  divider?: boolean;
  onPress: () => void;
  /** Muestra el botón "Registrar" (para pagos vencidos o próximos). */
  onRegister?: () => void;
};

const DUE_COLORS = {
  overdue: colors.danger,
  today: colors.warning,
  soon: colors.textMuted,
  later: colors.textSubtle,
} as const;

/** Un pago recurrente: qué es, cuánto, cada cuánto y cuándo vence. */
export function RecurringRow({ recurring, category, today, divider, onPress, onRegister }: RecurringRowProps) {
  const isIncome = recurring.type === 'income';
  const status = getDueStatus(recurring.next_due, today);
  const dueText = recurring.is_active ? describeDue(recurring.next_due, today) : 'Pausado';

  const amount = (
    <Text style={[styles.amount, { color: isIncome ? colors.success : colors.text }]}>
      {formatMoney(Number(recurring.amount), { showPlus: isIncome })}
    </Text>
  );

  // El botón "Registrar" va al lado (no dentro) de la fila: en web un botón no puede contener otro
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${recurring.name}, ${formatMoney(Number(recurring.amount))}, ${describeSchedule(recurring)}. ${dueText}.`}
        style={({ pressed }) => [styles.main, !onRegister && styles.mainFull, pressed && styles.pressed]}>
        <IconBadge
          icon={toIconName(category?.icon, isIncome ? 'arrow-down' : 'repeat')}
          color={category?.color ?? (isIncome ? colors.success : colors.textSubtle)}
          size={40}
        />
        <View style={styles.texts}>
          <Text style={[styles.name, !recurring.is_active && styles.muted]} numberOfLines={1}>
            {recurring.name}
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            {describeSchedule(recurring)}
          </Text>
          <Text
            style={[styles.due, { color: recurring.is_active ? DUE_COLORS[status] : colors.textSubtle }]}
            numberOfLines={1}>
            {dueText}
          </Text>
        </View>
        {!onRegister && amount}
      </Pressable>
      {onRegister && (
        <View style={styles.end}>
          {amount}
          <Pressable
            onPress={onRegister}
            accessibilityRole="button"
            accessibilityLabel={`Registrar ${recurring.name}`}
            hitSlop={6}
            style={({ pressed }) => [styles.register, pressed && styles.registerPressed]}>
            <Text style={styles.registerText}>Registrar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm + 4,
  },
  mainFull: {
    paddingRight: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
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
  muted: {
    color: colors.textMuted,
  },
  detail: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  due: {
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  end: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingRight: spacing.md,
  },
  amount: {
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  register: {
    paddingHorizontal: spacing.md - 4,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.successSoft,
  },
  registerPressed: {
    opacity: 0.7,
  },
  registerText: {
    color: colors.primary,
    fontSize: fontSize.caption,
    fontWeight: '700',
  },
});
