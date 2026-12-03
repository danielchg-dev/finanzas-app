import { Pressable, StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import { ACCOUNT_TYPE_LABELS, type AccountWithBalance } from '@/types/finance';

type AccountRowProps = {
  account: AccountWithBalance;
  onPress: () => void;
  /** Dibuja la línea divisoria superior (todas menos la primera fila). */
  divider?: boolean;
};

export function AccountRow({ account, onPress, divider = false }: AccountRowProps) {
  const isDebt = account.balance < 0;
  const subtitle = account.is_archived
    ? `${ACCOUNT_TYPE_LABELS[account.type]} · Archivada`
    : ACCOUNT_TYPE_LABELS[account.type];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, ${subtitle}, saldo ${formatMoney(account.balance)}`}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}>
      <IconBadge icon={toIconName(account.icon, 'wallet')} color={account.color} />
      <View style={styles.texts}>
        <Text style={[styles.name, account.is_archived && styles.muted]} numberOfLines={1}>
          {account.name}
        </Text>
        <Text style={styles.type} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.balance, isDebt && styles.debt]}>{formatMoney(account.balance)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 2,
    minHeight: 64,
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
  type: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
  balance: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  debt: {
    color: colors.danger,
  },
});
