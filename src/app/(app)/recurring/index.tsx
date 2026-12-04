import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { RecurringRow } from '@/components/recurring-row';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { useCategories } from '@/hooks/use-categories';
import { useRecurring } from '@/hooks/use-recurring';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { getDueStatus, monthlyEquivalent } from '@/lib/recurring';
import { colors, fontSize, spacing } from '@/theme';
import type { RecurringTransaction } from '@/types/finance';

export default function RecurringScreen() {
  const { recurring, isLoading, error, reload } = useRecurring();
  const { categories, reload: reloadCategories } = useCategories();
  const today = todayISO();
  const categoriesById = new Map(categories.map((c) => [c.id, c]));

  const active = recurring.filter((r) => r.is_active);
  const paused = recurring.filter((r) => !r.is_active);
  const pending = active.filter((r) => ['overdue', 'today'].includes(getDueStatus(r.next_due, today)));
  const soon = active.filter((r) => getDueStatus(r.next_due, today) === 'soon');
  const later = active.filter((r) => getDueStatus(r.next_due, today) === 'later');

  const monthlyTotal = (type: RecurringTransaction['type']) =>
    active.filter((r) => r.type === type).reduce((sum, r) => sum + monthlyEquivalent(r.amount, r), 0);
  const fixedExpenses = monthlyTotal('expense');
  const fixedIncome = monthlyTotal('income');

  const open = (r: RecurringTransaction) => router.push({ pathname: '/recurring/[id]', params: { id: r.id } });
  const register = (r: RecurringTransaction) =>
    router.push({ pathname: '/transactions/new', params: { recurringId: r.id } });

  const section = (title: string, items: RecurringTransaction[], withRegister: boolean) =>
    items.length > 0 && (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Card flush>
          {items.map((r, index) => (
            <RecurringRow
              key={r.id}
              recurring={r}
              category={r.category_id ? categoriesById.get(r.category_id) : undefined}
              today={today}
              divider={index > 0}
              onPress={() => open(r)}
              onRegister={withRegister ? () => register(r) : undefined}
            />
          ))}
        </Card>
      </View>
    );

  return (
    <View style={styles.flex}>
      <Screen edges={HEADER_EDGES} onRefresh={() => Promise.all([reload(), reloadCategories()])}>
        {!!error && <Notice message={error} />}

        {isLoading && !recurring.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : recurring.length === 0 ? (
          <Card>
            <EmptyState
              icon="repeat"
              title="Sin pagos recurrentes"
              message="Agrega lo que pagas o recibes siempre (arriendo, servicios, suscripciones, salario) y te recordaremos cuándo toca."
            />
          </Card>
        ) : (
          <>
            {active.length > 0 && (
              <Card style={styles.summary}>
                <Text style={styles.label}>Lo fijo de cada mes</Text>
                <View style={styles.figures}>
                  <View style={styles.figure}>
                    <Text style={styles.figureLabel}>Gastos fijos</Text>
                    <Text style={[styles.figureValue, { color: colors.danger }]}>{formatMoney(fixedExpenses)}</Text>
                  </View>
                  <View style={styles.figure}>
                    <Text style={styles.figureLabel}>Ingresos fijos</Text>
                    <Text style={[styles.figureValue, { color: colors.success }]}>{formatMoney(fixedIncome)}</Text>
                  </View>
                </View>
                {fixedIncome > 0 && (
                  <Text style={styles.caption}>
                    {fixedExpenses <= fixedIncome
                      ? `Después de lo fijo te quedan ${formatMoney(fixedIncome - fixedExpenses)} al mes.`
                      : `Lo fijo supera tus ingresos fijos por ${formatMoney(fixedExpenses - fixedIncome)}.`}
                  </Text>
                )}
              </Card>
            )}

            {section('Pendientes', pending, true)}
            {section('Próximos 7 días', soon, true)}
            {section('Más adelante', later, false)}
            {section('Pausados', paused, false)}
          </>
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      <Fab label="Nuevo pago recurrente" onPress={() => router.push('/recurring/new')} />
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
  section: {
    gap: spacing.xs,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  summary: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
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
});
