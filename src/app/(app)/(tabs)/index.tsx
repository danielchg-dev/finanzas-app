import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BudgetRow } from '@/components/budget-row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { useAccounts } from '@/hooks/use-accounts';
import { useBudgets } from '@/hooks/use-budgets';
import { getBudgetLevel } from '@/lib/budgets';
import { startOfMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';

// Inicio provisional: el resumen del mes con gráficas llega en el paso 9.
export default function HomeScreen() {
  const { active, totalBalance, isLoading, error, reload } = useAccounts();
  const [name, setName] = useState<string | null>(null);
  const [month] = useState(() => startOfMonth(new Date()));
  const { budgets, reload: reloadBudgets } = useBudgets(month);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name')
      .maybeSingle()
      .then(({ data }) => setName(data?.full_name ?? null));
  }, []);

  const firstName = name?.split(' ')[0];
  // Presupuestos que ya llegaron al % de aviso o se pasaron, del más gastado al menos
  const budgetAlerts = budgets
    .filter((b) => getBudgetLevel(b.spent, b.budget_amount, b.alert_threshold) !== 'ok')
    .sort((a, b) => b.spent / b.budget_amount - a.spent / a.budget_amount);

  return (
    <Screen edges={TAB_EDGES} onRefresh={() => Promise.all([reload(), reloadBudgets()])}>
      <PageHeader title={`Hola${firstName ? `, ${firstName}` : ''} 👋`} subtitle="Así van tus finanzas" />

      {!!error && <Notice message={error} />}

      <Card>
        <Text style={styles.label}>Saldo total</Text>
        <Text style={[styles.total, totalBalance < 0 && styles.negative]}>
          {isLoading ? '—' : formatMoney(totalBalance)}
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

      <Notice tone="info" message="Pronto verás aquí el resumen del mes con gráficas." />
    </Screen>
  );
}

function SectionHeader({ title, onPress }: { title: string; onPress: () => void }) {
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
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.xs,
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
});
