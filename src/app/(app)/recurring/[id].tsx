import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { goBackToRecurring, RecurringForm } from '@/components/recurring-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { toRecurring } from '@/hooks/use-recurring';
import { confirmAction } from '@/lib/confirm';
import { daysBetween, formatDayLabel, formatShortDate, todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { describeDue, getDueStatus, nextDueDate } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';
import type { RecurringTransaction } from '@/types/finance';

type HistoryItem = { id: string; amount: number; occurred_on: string };

export default function EditRecurringScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [recurring, setRecurring] = useState<RecurringTransaction | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'skip' | 'pause' | 'delete' | null>(null);
  // Cambia al volver de registrar un pago, para recargar el formulario con la nueva fecha
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    const [{ data, error: loadError }, { data: payments }] = await Promise.all([
      supabase.from('recurring_transactions').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('transactions')
        .select('id, amount, occurred_on')
        .eq('recurring_id', id)
        .order('occurred_on', { ascending: false })
        .limit(5),
    ]);
    if (data) {
      setRecurring(toRecurring(data));
      setVersion((v) => v + 1);
    } else {
      setError(loadError ? 'No pudimos cargar el pago recurrente.' : 'Este pago recurrente no existe.');
    }
    setHistory((payments ?? []).map((p) => ({ ...p, amount: Number(p.amount) })));
    setIsLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleSkip() {
    if (!recurring) return;
    const next = nextDueDate(recurring.next_due, recurring);
    const confirmed = await confirmAction({
      title: 'Saltar este pago',
      message: `No se registrará el pago del ${formatShortDate(recurring.next_due)}. El siguiente será el ${formatShortDate(next)}.`,
      confirmText: 'Saltar',
    });
    if (!confirmed) return;
    await update('skip', { next_due: next });
  }

  async function handleTogglePause() {
    if (!recurring) return;
    await update('pause', { is_active: !recurring.is_active });
  }

  async function update(action: 'skip' | 'pause', values: Partial<RecurringTransaction>) {
    if (!recurring) return;
    setError(null);
    setBusy(action);
    const { error: updateError } = await supabase.from('recurring_transactions').update(values).eq('id', recurring.id);
    setBusy(null);
    if (updateError) setError('No pudimos actualizar el pago recurrente. Intenta de nuevo.');
    else await load();
  }

  async function handleDelete() {
    if (!recurring) return;
    const confirmed = await confirmAction({
      title: 'Eliminar pago recurrente',
      message: `Se eliminará "${recurring.name}". Los movimientos que ya registraste no se borran. Esto no se puede deshacer.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy('delete');
    const { error: deleteError } = await supabase.from('recurring_transactions').delete().eq('id', recurring.id);
    setBusy(null);
    if (deleteError) setError('No pudimos eliminar el pago recurrente. Intenta de nuevo.');
    else goBackToRecurring();
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!recurring) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Este pago recurrente no existe.'} />
        <Button title="Volver a pagos recurrentes" variant="secondary" onPress={goBackToRecurring} />
      </Screen>
    );
  }

  const today = todayISO();
  const isIncome = recurring.type === 'income';

  return (
    <Screen edges={HEADER_EDGES}>
      {recurring.is_active ? (
        <Card style={styles.next}>
          <Text style={styles.label}>{isIncome ? 'Próximo ingreso' : 'Próximo pago'}</Text>
          <Text style={styles.nextDate}>{formatShortDate(recurring.next_due)}</Text>
          <Text style={styles.caption}>
            {getDueStatus(recurring.next_due, today) === 'later'
              ? `Faltan ${daysBetween(today, recurring.next_due)} días`
              : describeDue(recurring.next_due, today)}
          </Text>
          <View style={styles.nextActions}>
            <View style={styles.flex}>
              <Button
                title="Registrar"
                onPress={() => router.push({ pathname: '/transactions/new', params: { recurringId: recurring.id } })}
                disabled={!!busy}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title="Saltar"
                variant="secondary"
                onPress={handleSkip}
                loading={busy === 'skip'}
                disabled={!!busy}
              />
            </View>
          </View>
        </Card>
      ) : (
        <Notice tone="info" message="Este pago está pausado: no aparecerá en tus próximos pagos." />
      )}

      <RecurringForm key={version} recurring={recurring} />

      {history.length > 0 && (
        <View style={styles.history}>
          <Text style={styles.sectionTitle}>Últimos registros</Text>
          <Card flush>
            {history.map((item, index) => (
              <View key={item.id} style={[styles.historyRow, index > 0 && styles.divider]}>
                <Text style={styles.historyDate}>{formatDayLabel(item.occurred_on)}</Text>
                <Text style={styles.historyAmount}>{formatMoney(item.amount)}</Text>
              </View>
            ))}
          </Card>
        </View>
      )}

      <View style={styles.dangerZone}>
        {!!error && <Notice message={error} />}
        <Button
          title={recurring.is_active ? 'Pausar' : 'Reanudar'}
          variant="secondary"
          onPress={handleTogglePause}
          loading={busy === 'pause'}
          disabled={!!busy}
        />
        <Button
          title="Eliminar pago recurrente"
          variant="danger"
          onPress={handleDelete}
          loading={busy === 'delete'}
          disabled={!!busy}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  next: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  nextDate: {
    color: colors.text,
    fontSize: fontSize.title - 4,
    fontWeight: '700',
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
  },
  nextActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  history: {
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  historyDate: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
  },
  historyAmount: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
