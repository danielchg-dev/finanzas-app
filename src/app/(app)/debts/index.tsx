import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { DebtCard } from '@/components/debt-card';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { useDebts } from '@/hooks/use-debts';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import type { Debt } from '@/types/finance';

export default function DebtsScreen() {
  const { debts, isLoading, error, reload } = useDebts();
  const today = todayISO();

  const open = debts.filter((d) => !d.is_archived && d.balance > 0);
  const owe = open.filter((d) => d.direction === 'owe');
  const owed = open.filter((d) => d.direction === 'owed');
  const settled = debts.filter((d) => !d.is_archived && d.balance <= 0);
  const archived = debts.filter((d) => d.is_archived);
  const totalOwe = owe.reduce((sum, d) => sum + d.balance, 0);
  const totalOwed = owed.reduce((sum, d) => sum + d.balance, 0);
  const monthlyInstallments = owe.reduce((sum, d) => sum + (d.installment ?? 0), 0);

  const section = (title: string, items: Debt[]) =>
    items.length > 0 && (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {items.map((debt) => (
          <DebtCard
            key={debt.id}
            debt={debt}
            today={today}
            onPress={() => router.push({ pathname: '/debts/[id]', params: { id: debt.id } })}
          />
        ))}
      </View>
    );

  return (
    <View style={styles.flex}>
      <Screen edges={HEADER_EDGES} onRefresh={reload}>
        {!!error && <Notice message={error} />}

        {isLoading && !debts.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : debts.length === 0 ? (
          <Card>
            <EmptyState
              icon="card"
              title="Sin deudas registradas"
              message="Anota tus créditos, tarjetas o lo que le debes a alguien, y también lo que te deben. Te decimos cuánto queda y cuándo terminas de pagar."
            />
          </Card>
        ) : (
          <>
            {open.length > 0 && (
              <Card style={styles.summary}>
                <View style={styles.figures}>
                  <View style={styles.figure}>
                    <Text style={styles.figureLabel}>Debes</Text>
                    <Text style={[styles.figureValue, { color: colors.danger }]}>{formatMoney(totalOwe)}</Text>
                  </View>
                  <View style={styles.figure}>
                    <Text style={styles.figureLabel}>Te deben</Text>
                    <Text style={[styles.figureValue, { color: colors.info }]}>{formatMoney(totalOwed)}</Text>
                  </View>
                </View>
                {monthlyInstallments > 0 && (
                  <Text style={styles.caption}>
                    {`Pagas ${formatMoney(monthlyInstallments)} al mes en cuotas.`}
                  </Text>
                )}
              </Card>
            )}

            {section('Lo que debes', owe)}
            {section('Lo que te deben', owed)}
            {section('Saldadas', settled)}
            {section('Archivadas', archived)}
          </>
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      <Fab label="Nueva deuda" onPress={() => router.push('/debts/new')} />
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
    gap: spacing.sm,
  },
  figures: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  figureLabel: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
  figureValue: {
    fontSize: 20,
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
