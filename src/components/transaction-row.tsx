import { Pressable, StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import type { Account, Category, Transaction } from '@/types/finance';

type TransactionRowProps = {
  transaction: Transaction;
  category?: Category;
  account?: Account;
  toAccount?: Account;
  onPress: () => void;
  divider?: boolean;
};

export function TransactionRow({
  transaction,
  category,
  account,
  toAccount,
  onPress,
  divider = false,
}: TransactionRowProps) {
  const amount = Number(transaction.amount);
  const isTransfer = transaction.type === 'transfer';

  const title = isTransfer ? 'Transferencia' : (category?.name ?? 'Sin categoría');
  const accountText = isTransfer
    ? `${account?.name ?? '—'} → ${toAccount?.name ?? '—'}`
    : (account?.name ?? '—');
  const subtitle = transaction.note ? `${accountText} · ${transaction.note}` : accountText;

  const icon = isTransfer ? 'swap-horizontal' : toIconName(category?.icon, 'help');
  const iconColor = isTransfer ? colors.info : (category?.color ?? colors.textSubtle);

  const amountText =
    transaction.type === 'expense'
      ? formatMoney(-amount)
      : transaction.type === 'income'
        ? formatMoney(amount, { showPlus: true })
        : formatMoney(amount);
  const amountStyle =
    transaction.type === 'expense' ? styles.expense : transaction.type === 'income' ? styles.income : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}, ${amountText}`}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}>
      <IconBadge icon={icon} color={iconColor} />
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.amount, amountStyle]}>{amountText}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 4,
    minHeight: 60,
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
  title: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
  amount: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  expense: {
    color: colors.danger,
  },
  income: {
    color: colors.success,
  },
});
