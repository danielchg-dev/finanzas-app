import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconBadge } from '@/components/ui/icon-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import {
  describeDebtPlan,
  describeInstallment,
  getInstallmentStatus,
  paidPercent,
  type InstallmentStatus,
} from '@/lib/debts';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Debt } from '@/types/finance';

type DebtCardProps = {
  debt: Debt;
  today: string;
  onPress: () => void;
};

export const DEBT_COLORS = {
  owe: colors.danger,
  owed: colors.info,
} as const;

export function installmentColor(status: InstallmentStatus) {
  if (status.kind === 'paid') return colors.success;
  if (status.kind === 'overdue') return colors.danger;
  return status.days <= 7 ? colors.warning : colors.textMuted;
}

/** Fecha del mes en que cae la próxima cuota, para proyectar hasta cuándo se paga. */
export function firstInstallmentMonth(status: InstallmentStatus | null, today: string) {
  return status?.kind === 'paid' ? status.next : today;
}

/** Una deuda: con quién, cuánto queda, cuánto se ha pagado y cómo va la cuota. */
export function DebtCard({ debt, today, onPress }: DebtCardProps) {
  const isOwe = debt.direction === 'owe';
  const settled = debt.balance <= 0;
  const status = settled || debt.is_archived ? null : getInstallmentStatus(debt, today);
  const percent = paidPercent(debt.paid, debt.amount, debt.charged);
  const detail = status
    ? describeInstallment(status, debt.direction)
    : describeDebtPlan(debt, firstInstallmentMonth(status, today));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${debt.name}: ${isOwe ? 'debes' : 'te deben'} ${formatMoney(debt.balance)}. ${detail}.`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.header}>
        <IconBadge icon={isOwe ? 'card' : 'people'} color={DEBT_COLORS[debt.direction]} size={40} />
        <View style={styles.titles}>
          <Text style={[styles.name, (debt.is_archived || settled) && styles.muted]} numberOfLines={1}>
            {debt.name}
          </Text>
          {!!debt.counterparty && (
            <Text style={styles.counterparty} numberOfLines={1}>
              {debt.counterparty}
            </Text>
          )}
        </View>
        <View style={styles.end}>
          <Text style={styles.endLabel}>{settled ? 'Saldada' : isOwe ? 'Debes' : 'Te deben'}</Text>
          <Text style={[styles.balance, settled && styles.muted]}>{formatMoney(Math.max(debt.balance, 0))}</Text>
        </View>
      </View>

      <ProgressBar percent={percent} color={colors.success} height={6} />

      <Text
        style={[styles.detail, status ? { color: installmentColor(status), fontWeight: '600' } : null]}
        numberOfLines={2}>
        {debt.is_archived ? 'Archivada' : detail}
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
  counterparty: {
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
  balance: {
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
