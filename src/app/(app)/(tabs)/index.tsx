import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { useAccounts } from '@/hooks/use-accounts';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';

// Inicio provisional: el resumen del mes con gráficas llega en el paso 9.
export default function HomeScreen() {
  const { active, totalBalance, isLoading, error, reload } = useAccounts();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name')
      .maybeSingle()
      .then(({ data }) => setName(data?.full_name ?? null));
  }, []);

  const firstName = name?.split(' ')[0];

  return (
    <Screen edges={TAB_EDGES} onRefresh={reload}>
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

      <Notice tone="info" message="Pronto verás aquí tus gastos del mes, presupuestos y gráficas." />
    </Screen>
  );
}

const styles = StyleSheet.create({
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
