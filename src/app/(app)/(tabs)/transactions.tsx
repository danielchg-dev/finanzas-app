import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TransactionRow } from '@/components/transaction-row';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { useAccounts } from '@/hooks/use-accounts';
import { useCategories } from '@/hooks/use-categories';
import { useTransactions } from '@/hooks/use-transactions';
import { addMonths, formatDayLabel, formatMonthLabel, isSameMonth, startOfMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Transaction, TransactionType } from '@/types/finance';

type TypeFilter = 'all' | TransactionType;

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Ingresos' },
  { value: 'transfer', label: 'Transferencias' },
];

export default function TransactionsScreen() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  const { transactions, isLoading, error, reload } = useTransactions(month);
  const { accounts, reload: reloadAccounts } = useAccounts();
  const { categories, reload: reloadCategories } = useCategories();

  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const categoriesById = new Map(categories.map((category) => [category.id, category]));

  const visible = transactions.filter(
    (t) =>
      (typeFilter === 'all' || t.type === typeFilter) &&
      (accountFilter === 'all' || t.account_id === accountFilter || t.to_account_id === accountFilter)
  );
  const income = visible.filter((t) => t.type === 'income').reduce((sum, t) => sum + Number(t.amount), 0);
  const expense = visible.filter((t) => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount), 0);

  // Agrupar por día (ya vienen ordenados del más reciente al más antiguo)
  const days: { date: string; items: Transaction[] }[] = [];
  for (const t of visible) {
    const last = days[days.length - 1];
    if (last?.date === t.occurred_on) last.items.push(t);
    else days.push({ date: t.occurred_on, items: [t] });
  }

  const isCurrentMonth = isSameMonth(month, new Date());
  const filterAccounts = accounts.filter(
    (account) => !account.is_archived || account.id === accountFilter
  );

  return (
    <View style={styles.flex}>
      <Screen
        edges={TAB_EDGES}
        onRefresh={() => Promise.all([reload(), reloadAccounts(), reloadCategories()])}>
        <PageHeader title="Movimientos" />

        <View style={styles.monthNav}>
          <Pressable
            onPress={() => setMonth((m) => addMonths(m, -1))}
            accessibilityRole="button"
            accessibilityLabel="Mes anterior"
            hitSlop={8}
            style={styles.monthButton}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.monthLabel} accessibilityRole="header">
            {formatMonthLabel(month)}
          </Text>
          <Pressable
            onPress={() => setMonth((m) => addMonths(m, 1))}
            accessibilityRole="button"
            accessibilityLabel="Mes siguiente"
            hitSlop={8}
            disabled={isCurrentMonth}
            style={[styles.monthButton, isCurrentMonth && styles.disabled]}>
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </Pressable>
        </View>

        <Card style={styles.totals}>
          <View style={styles.totalItem}>
            <Text style={styles.totalLabel}>Ingresos</Text>
            <Text style={[styles.totalValue, styles.income]}>{formatMoney(income)}</Text>
          </View>
          <View style={styles.totalItem}>
            <Text style={styles.totalLabel}>Gastos</Text>
            <Text style={[styles.totalValue, styles.expense]}>{formatMoney(expense)}</Text>
          </View>
          <View style={styles.totalItem}>
            <Text style={styles.totalLabel}>Balance</Text>
            <Text style={styles.totalValue}>{formatMoney(income - expense)}</Text>
          </View>
        </Card>

        <FilterRow
          options={TYPE_FILTERS}
          value={typeFilter}
          onChange={setTypeFilter}
          label="Filtrar por tipo"
        />
        {filterAccounts.length > 1 && (
          <FilterRow
            options={[
              { value: 'all', label: 'Todas las cuentas' },
              ...filterAccounts.map((account) => ({ value: account.id, label: account.name })),
            ]}
            value={accountFilter}
            onChange={setAccountFilter}
            label="Filtrar por cuenta"
          />
        )}

        {!!error && <Notice message={error} />}

        {isLoading && !transactions.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : days.length === 0 ? (
          <Card>
            <EmptyState
              icon="receipt-outline"
              title={transactions.length ? 'Nada con estos filtros' : 'Sin movimientos este mes'}
              message={
                transactions.length
                  ? 'Prueba con otro tipo o con otra cuenta.'
                  : 'Toca el botón + para registrar tu primer gasto o ingreso.'
              }
            />
          </Card>
        ) : (
          days.map((day) => (
            <View key={day.date} style={styles.day}>
              <Text style={styles.dayLabel}>{formatDayLabel(day.date)}</Text>
              <Card flush>
                {day.items.map((t, index) => (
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
          ))
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      <Fab label="Nuevo movimiento" onPress={() => router.push('/transactions/new')} />
    </View>
  );
}

function FilterRow<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filterRow}
      accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            style={[styles.filter, selected && styles.filterSelected]}>
            <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.3,
  },
  monthLabel: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
  totals: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  totalItem: {
    flex: 1,
    gap: 2,
  },
  totalLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  totalValue: {
    color: colors.text,
    fontSize: fontSize.caption + 2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  income: {
    color: colors.success,
  },
  expense: {
    color: colors.danger,
  },
  filterRow: {
    gap: spacing.sm,
  },
  filter: {
    minHeight: 34,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  filterSelected: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  filterText: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  filterTextSelected: {
    color: colors.background,
  },
  loader: {
    marginTop: spacing.xl,
  },
  day: {
    gap: spacing.xs,
  },
  dayLabel: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
});
