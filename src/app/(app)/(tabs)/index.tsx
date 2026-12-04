import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BudgetRow } from '@/components/budget-row';
import { installmentColor } from '@/components/debt-card';
import { GoalCard } from '@/components/goal-card';
import { RecurringRow } from '@/components/recurring-row';
import { CategoryBreakdown } from '@/components/charts/category-breakdown';
import { MonthlyTrend } from '@/components/charts/monthly-trend';
import { TransactionRow } from '@/components/transaction-row';
import { TripCard } from '@/components/trip-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { useAccounts } from '@/hooks/use-accounts';
import { useBudgets } from '@/hooks/use-budgets';
import { useCategories } from '@/hooks/use-categories';
import { useDebts } from '@/hooks/use-debts';
import { useGoals } from '@/hooks/use-goals';
import { useHomeSummary } from '@/hooks/use-home-summary';
import { useRecurring } from '@/hooks/use-recurring';
import { useTrips } from '@/hooks/use-trips';
import { getBudgetLevel } from '@/lib/budgets';
import { addMonths, formatMonthLabel, formatMonthName, startOfMonth, todayISO } from '@/lib/dates';
import { describeInstallment, getInstallmentStatus } from '@/lib/debts';
import { formatMoney, formatPercent } from '@/lib/format';
import { getDueStatus } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';
import { getTripStatus } from '@/lib/trips';
import { colors, fontSize, spacing } from '@/theme';

export default function HomeScreen() {
  const { accounts, active, totalBalance, isLoading: loadingAccounts, error, reload } = useAccounts();
  const { categories, reload: reloadCategories } = useCategories();
  const summary = useHomeSummary();
  const [month] = useState(() => startOfMonth(new Date()));
  const { budgets, reload: reloadBudgets } = useBudgets(month);
  const { recurring, reload: reloadRecurring } = useRecurring();
  const { goals, reload: reloadGoals } = useGoals();
  const { debts, reload: reloadDebts } = useDebts();
  const { trips, reload: reloadTrips } = useTrips();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name')
      .maybeSingle()
      .then(({ data }) => setName(data?.full_name ?? null));
  }, []);

  const firstName = name?.split(' ')[0];
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const categoriesById = new Map(categories.map((category) => [category.id, category]));

  // Presupuestos que ya llegaron al % de aviso o se pasaron, del más gastado al menos
  const budgetAlerts = budgets
    .filter((b) => getBudgetLevel(b.spent, b.budget_amount, b.alert_threshold) !== 'ok')
    .sort((a, b) => b.spent / b.budget_amount - a.spent / a.budget_amount);

  // Pagos recurrentes vencidos o de los próximos 7 días (ya vienen ordenados por fecha)
  const today = todayISO();
  const upcoming = recurring.filter((r) => r.is_active && getDueStatus(r.next_due, today) !== 'later').slice(0, 4);

  // Metas en curso (ya vienen ordenadas por fecha meta)
  const activeGoals = goals.filter((g) => !g.is_archived && g.saved < g.target_amount).slice(0, 3);

  // Deudas abiertas: totales y cuotas vencidas o de los próximos 7 días
  const openDebts = debts.filter((d) => !d.is_archived && d.balance > 0);
  const totalOwe = openDebts.filter((d) => d.direction === 'owe').reduce((sum, d) => sum + d.balance, 0);
  const totalOwed = openDebts.filter((d) => d.direction === 'owed').reduce((sum, d) => sum + d.balance, 0);
  const debtAlerts = openDebts
    .map((debt) => ({ debt, status: getInstallmentStatus(debt, today) }))
    .filter(
      (item): item is { debt: (typeof openDebts)[number]; status: NonNullable<typeof item.status> } =>
        item.status?.kind === 'overdue' || (item.status?.kind === 'due' && item.status.days <= 7)
    )
    .slice(0, 3);

  // Viajes en curso o que empiezan en los próximos 7 días
  const activeTrips = trips
    .filter((t) => {
      if (t.is_archived) return false;
      const status = getTripStatus(t, today);
      return status.kind === 'ongoing' || (status.kind === 'upcoming' && status.days <= 7);
    })
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 2);

  const hasAnyTransaction = summary.recent.length > 0;
  const hasTrend = summary.trend.some((m) => m.income > 0 || m.expense > 0);

  const refresh = () => Promise.all([reload(), reloadCategories(), summary.reload(), reloadBudgets(), reloadRecurring(), reloadGoals(), reloadDebts(), reloadTrips()]);

  return (
    <Screen edges={TAB_EDGES} onRefresh={refresh}>
      <PageHeader title={`Hola${firstName ? `, ${firstName}` : ''} 👋`} subtitle="Así van tus finanzas" />

      {!!(error || summary.error) && <Notice message={error ?? summary.error ?? ''} />}

      <Card>
        <Text style={styles.label}>Saldo total</Text>
        <Text style={[styles.total, totalBalance < 0 && styles.negative]}>
          {loadingAccounts ? '—' : formatMoney(totalBalance)}
        </Text>
        <Text style={styles.caption}>
          {active.length === 1 ? 'En 1 cuenta' : `En ${active.length} cuentas`}
        </Text>
      </Card>

      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            title="Gasto"
            variant="danger"
            onPress={() => router.push({ pathname: '/transactions/new', params: { type: 'expense' } })}
          />
        </View>
        <View style={styles.action}>
          <Button
            title="Ingreso"
            variant="secondary"
            onPress={() => router.push({ pathname: '/transactions/new', params: { type: 'income' } })}
          />
        </View>
      </View>

      {hasAnyTransaction && (
        <Card style={styles.aiCard}>
          <View style={styles.aiHeader}>
            <Ionicons name="sparkles" size={18} color="#A78BFA" />
            <Text style={styles.aiTitle}>Tu asistente con IA</Text>
          </View>
          <Text style={styles.caption}>Un resumen de tu semana con consejos, o pregúntale lo que quieras.</Text>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button title="Ver resumen" variant="secondary" onPress={() => router.push('/ai/summary')} />
            </View>
            <View style={styles.action}>
              <Button title="Preguntar" variant="secondary" onPress={() => router.push('/ai/assistant')} />
            </View>
          </View>
        </Card>
      )}

      {activeTrips.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title={activeTrips.length > 1 ? 'Tus viajes' : 'Tu viaje'} onPress={() => router.push('/trips')} />
          {activeTrips.map((trip) => (
            <View key={trip.id} style={styles.trip}>
              <TripCard
                trip={trip}
                today={today}
                onPress={() => router.push({ pathname: '/trips/[id]', params: { id: trip.id } })}
              />
              {getTripStatus(trip, today).kind === 'ongoing' && (
                <Button
                  title="Agregar gasto del viaje"
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/trips/expense', params: { tripId: trip.id } })}
                />
              )}
            </View>
          ))}
        </View>
      )}

      {upcoming.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title="Próximos pagos" onPress={() => router.push('/recurring')} />
          <Card flush>
            {upcoming.map((r, index) => (
              <RecurringRow
                key={r.id}
                recurring={r}
                category={r.category_id ? categoriesById.get(r.category_id) : undefined}
                today={today}
                divider={index > 0}
                onPress={() => router.push({ pathname: '/recurring/[id]', params: { id: r.id } })}
                onRegister={() => router.push({ pathname: '/transactions/new', params: { recurringId: r.id } })}
              />
            ))}
          </Card>
        </View>
      )}

      {activeGoals.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title="Tus metas" onPress={() => router.push('/goals')} />
          {activeGoals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              today={today}
              onPress={() => router.push({ pathname: '/goals/[id]', params: { id: goal.id } })}
            />
          ))}
        </View>
      )}

      {openDebts.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title="Deudas" onPress={() => router.push('/debts')} />
          <Card style={styles.monthCard}>
            <View style={styles.figures}>
              {totalOwe > 0 && (
                <View style={styles.figure}>
                  <Text style={styles.figureLabel}>Debes</Text>
                  <Text style={[styles.figureValue, { color: colors.danger }]} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(totalOwe)}
                  </Text>
                </View>
              )}
              {totalOwed > 0 && (
                <View style={styles.figure}>
                  <Text style={styles.figureLabel}>Te deben</Text>
                  <Text style={[styles.figureValue, { color: colors.info }]} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(totalOwed)}
                  </Text>
                </View>
              )}
            </View>
            {debtAlerts.map(({ debt, status }) => (
              <Pressable
                key={debt.id}
                onPress={() => router.push({ pathname: '/debts/[id]', params: { id: debt.id } })}
                accessibilityRole="button"
                style={styles.insight}>
                <Ionicons name="alert-circle-outline" size={18} color={installmentColor(status)} />
                <Text style={styles.insightText}>
                  <Text style={styles.insightStrong}>{debt.name}</Text>
                  {`: ${describeInstallment(status, debt.direction)}`}
                </Text>
              </Pressable>
            ))}
          </Card>
        </View>
      )}

      {!summary.isLoading && !hasAnyTransaction ? (
        <Card>
          <EmptyState
            icon="bar-chart-outline"
            title="Aquí verás tu resumen"
            message="Registra tus gastos e ingresos y te mostraremos en qué se va tu plata y cómo cambia mes a mes."
          />
        </Card>
      ) : (
        <>
          <MonthCard
            month={month}
            income={summary.income}
            expense={summary.expense}
            previousExpenseToDay={summary.previousExpenseToDay}
          />

          {budgetAlerts.length > 0 && (
            <View style={styles.section}>
              <SectionHeader title="Presupuestos en alerta" onPress={() => router.push('/budgets')} />
              <Card flush>
                {budgetAlerts.map((budget, index) => (
                  <BudgetRow
                    key={budget.budget_id}
                    budget={budget}
                    divider={index > 0}
                    onPress={() => router.push({ pathname: '/budgets/[id]', params: { id: budget.budget_id } })}
                  />
                ))}
              </Card>
            </View>
          )}

          <View style={styles.section}>
            <SectionHeader title="¿En qué se va tu plata?" />
            <Card>
              {summary.expense > 0 ? (
                <CategoryBreakdown rows={summary.expenses} />
              ) : (
                <Text style={styles.empty}>Aún no tienes gastos en {formatMonthName(month)}.</Text>
              )}
            </Card>
          </View>

          {hasTrend && (
            <View style={styles.section}>
              <SectionHeader title="Últimos 6 meses" />
              <Card>
                <MonthlyTrend months={summary.trend} />
              </Card>
            </View>
          )}

          <View style={styles.section}>
            <SectionHeader title="Últimos movimientos" onPress={() => router.push('/transactions')} />
            <Card flush>
              {summary.recent.map((t, index) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  category={t.category_id ? categoriesById.get(t.category_id) : undefined}
                  account={accountsById.get(t.account_id)}
                  toAccount={t.to_account_id ? accountsById.get(t.to_account_id) : undefined}
                  divider={index > 0}
                  onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: t.id } })}
                />
              ))}
            </Card>
          </View>
        </>
      )}
    </Screen>
  );
}

/** Ingresos, gastos y dos frases que resumen el mes. */
function MonthCard({
  month,
  income,
  expense,
  previousExpenseToDay,
}: {
  month: Date;
  income: number;
  expense: number;
  previousExpenseToDay: number;
}) {
  const balance = income - expense;
  const insights: { icon: 'trending-up' | 'trending-down' | 'wallet-outline'; text: string; color: string }[] = [];

  if (income > 0 && balance >= 0) {
    insights.push({
      icon: 'wallet-outline',
      text: `Te queda el ${formatPercent((balance / income) * 100)} de lo que ganaste.`,
      color: colors.success,
    });
  } else if (income === 0) {
    insights.push({
      icon: 'wallet-outline',
      text: `Aún no registras ingresos en ${formatMonthName(month)}.`,
      color: colors.textMuted,
    });
  } else if (balance < 0) {
    insights.push({
      icon: 'wallet-outline',
      text: `Gastaste ${formatMoney(-balance)} más de lo que ganaste.`,
      color: colors.danger,
    });
  }

  if (previousExpenseToDay > 0 && expense > 0) {
    const change = (expense / previousExpenseToDay - 1) * 100;
    const lastMonth = formatMonthName(addMonths(month, -1));
    if (Math.abs(change) < 1) {
      insights.push({
        icon: 'trending-up',
        text: `Llevas casi lo mismo que a esta altura de ${lastMonth}.`,
        color: colors.textMuted,
      });
    } else {
      const less = change < 0;
      insights.push({
        icon: less ? 'trending-down' : 'trending-up',
        text: `Llevas ${formatPercent(Math.abs(change))} ${less ? 'menos' : 'más'} gasto que a esta altura de ${lastMonth}.`,
        color: less ? colors.success : colors.warning,
      });
    }
  }

  return (
    <Card style={styles.monthCard}>
      <Text style={styles.label}>{formatMonthLabel(month)}</Text>
      <View style={styles.figures}>
        <View style={styles.figure}>
          <Text style={styles.figureLabel}>Ingresos</Text>
          <Text style={[styles.figureValue, { color: colors.success }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(income)}
          </Text>
        </View>
        <View style={styles.figure}>
          <Text style={styles.figureLabel}>Gastos</Text>
          <Text style={[styles.figureValue, { color: colors.danger }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(expense)}
          </Text>
        </View>
      </View>
      {insights.map((insight) => (
        <View key={insight.text} style={styles.insight}>
          <Ionicons name={insight.icon} size={18} color={insight.color} />
          <Text style={styles.insightText}>{insight.text}</Text>
        </View>
      ))}
    </Card>
  );
}

function SectionHeader({ title, onPress }: { title: string; onPress?: () => void }) {
  if (!onPress) {
    return (
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ver todos`}
      hitSlop={8}
      style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionLink}>Ver todos</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  aiCard: {
    gap: spacing.sm,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  aiTitle: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  trip: {
    gap: spacing.sm,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.xs,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
  },
  sectionLink: {
    color: colors.primary,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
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
  monthCard: {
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
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  insight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  insightText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
  insightStrong: {
    color: colors.text,
    fontWeight: '600',
  },
  empty: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },
});
