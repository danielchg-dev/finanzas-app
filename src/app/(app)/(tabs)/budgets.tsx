import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BudgetRow } from '@/components/budget-row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { MonthNav } from '@/components/ui/month-nav';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { useBudgets } from '@/hooks/use-budgets';
import { BUDGET_LEVEL_COLORS, budgetPercent, describeRemaining, getBudgetLevel } from '@/lib/budgets';
import { isSameMonth, startOfMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';
import type { BudgetStatus } from '@/types/finance';

export default function BudgetsScreen() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const { budgets, totalBudget, totalSpent, isLoading, error, reload } = useBudgets(month);

  const isCurrentMonth = isSameMonth(month, new Date());
  const alerts = budgets.filter(
    (budget) => getBudgetLevel(budget.spent, budget.budget_amount, budget.alert_threshold) !== 'ok'
  );
  const overallLevel = totalSpent > totalBudget ? 'over' : alerts.length > 0 ? 'warning' : 'ok';
  const remaining = totalBudget - totalSpent;

  // Cuánto se puede gastar por día lo que queda del mes (solo en el mes actual)
  const today = new Date();
  const daysLeft = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;
  const perDay = remaining > 0 ? Math.floor(remaining / daysLeft) : 0;

  const newBudget = () => router.push('/budgets/new');

  return (
    <View style={styles.flex}>
      <Screen edges={TAB_EDGES} onRefresh={reload}>
        <PageHeader title="Presupuestos" subtitle="Tu tope mensual por categoría" />

        <MonthNav month={month} onChange={setMonth} />

        {!!error && <Notice message={error} />}

        {isLoading && !budgets.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : budgets.length === 0 ? (
          <Card>
            <EmptyState
              icon="pie-chart-outline"
              title="Aún no tienes presupuestos"
              message="Ponle un tope mensual a lo que más gastas (mercado, restaurantes, transporte…) y te avisaremos antes de pasarte."
            />
            <Button title="Crear mi primer presupuesto" onPress={newBudget} />
          </Card>
        ) : (
          <>
            <Card style={styles.summary}>
              <Text style={styles.label}>{isCurrentMonth ? 'Gastado este mes' : 'Gastado en el mes'}</Text>
              <Text style={styles.total}>
                {formatMoney(totalSpent)}
                <Text style={styles.totalOf}> de {formatMoney(totalBudget)}</Text>
              </Text>
              <ProgressBar
                percent={budgetPercent(totalSpent, totalBudget)}
                color={BUDGET_LEVEL_COLORS[overallLevel]}
                height={10}
                accessibilityLabel="Total gastado de tus presupuestos"
              />
              <Text style={[styles.caption, overallLevel === 'over' && styles.over]}>
                {describeRemaining(totalSpent, totalBudget)}
                {isCurrentMonth && perDay > 0
                  ? ` · unos ${formatMoney(perDay)} por día ${daysLeft === 1 ? 'hoy' : `los próximos ${daysLeft} días`}`
                  : ''}
              </Text>
            </Card>

            {isCurrentMonth && alerts.length > 0 && (
              <Notice tone="warning" message={describeAlerts(alerts)} />
            )}

            <Card flush>
              {budgets.map((budget, index) => (
                <BudgetRow
                  key={budget.budget_id}
                  budget={budget}
                  divider={index > 0}
                  onPress={() => router.push({ pathname: '/budgets/[id]', params: { id: budget.budget_id } })}
                />
              ))}
            </Card>
          </>
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      {budgets.length > 0 && <Fab label="Nuevo presupuesto" onPress={newBudget} />}
    </View>
  );
}

/** "Te pasaste en Transporte. Mercado está cerca del tope." */
function describeAlerts(alerts: BudgetStatus[]) {
  const over = alerts.filter((b) => b.spent > b.budget_amount).map((b) => b.category_name);
  const near = alerts.filter((b) => b.spent <= b.budget_amount).map((b) => b.category_name);
  return [
    over.length ? `Te pasaste en ${joinNames(over)}.` : '',
    near.length ? `${joinNames(near)} ${near.length === 1 ? 'está' : 'están'} cerca del tope.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** "A", "A y B", "A, B y C" */
function joinNames(names: string[]) {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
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
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  total: {
    color: colors.text,
    fontSize: fontSize.title,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  totalOf: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    lineHeight: 18,
  },
  over: {
    color: colors.danger,
  },
});
