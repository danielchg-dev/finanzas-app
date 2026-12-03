import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { AccountRow } from '@/components/account-row';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { useAccounts } from '@/hooks/use-accounts';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import type { AccountWithBalance } from '@/types/finance';

export default function AccountsScreen() {
  const { active, archived, totalBalance, isLoading, error, reload } = useAccounts();
  const [showArchived, setShowArchived] = useState(false);

  const openAccount = (account: AccountWithBalance) =>
    router.push({ pathname: '/accounts/[id]', params: { id: account.id } });

  return (
    <Screen edges={TAB_EDGES} onRefresh={reload}>
      <PageHeader
        title="Cuentas"
        action={{ icon: 'add', label: 'Nueva cuenta', onPress: () => router.push('/accounts/new') }}
      />

      <Card>
        <Text style={styles.label}>Saldo total</Text>
        <Text style={[styles.total, totalBalance < 0 && styles.negative]}>
          {isLoading ? '—' : formatMoney(totalBalance)}
        </Text>
        <Text style={styles.caption}>Suma de tus cuentas activas. Las deudas de tarjetas restan.</Text>
      </Card>

      {!!error && <Notice message={error} />}

      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : active.length === 0 ? (
        <Card>
          <EmptyState
            icon="wallet-outline"
            title="Aún no tienes cuentas"
            message="Agrega tu efectivo, cuentas de banco, Nequi o tarjetas para ver cuánto tienes en total."
          />
        </Card>
      ) : (
        <Card flush>
          {active.map((account, index) => (
            <AccountRow key={account.id} account={account} divider={index > 0} onPress={() => openAccount(account)} />
          ))}
        </Card>
      )}

      {archived.length > 0 && (
        <>
          <Pressable
            onPress={() => setShowArchived((value) => !value)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showArchived }}
            style={styles.archivedToggle}>
            <Text style={styles.archivedText}>
              {showArchived ? 'Ocultar archivadas' : `Ver archivadas (${archived.length})`}
            </Text>
            <Ionicons name={showArchived ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </Pressable>
          {showArchived && (
            <Card flush>
              {archived.map((account, index) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  divider={index > 0}
                  onPress={() => openAccount(account)}
                />
              ))}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  total: {
    color: colors.text,
    fontSize: fontSize.display,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  negative: {
    color: colors.danger,
  },
  caption: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
  loader: {
    marginTop: spacing.xl,
  },
  archivedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  archivedText: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
});
