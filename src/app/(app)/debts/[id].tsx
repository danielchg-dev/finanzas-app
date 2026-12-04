import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { DEBT_COLORS, firstInstallmentMonth, installmentColor } from '@/components/debt-card';
import { DebtForm, goBackToDebts } from '@/components/debt-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconBadge } from '@/components/ui/icon-badge';
import { Notice } from '@/components/ui/notice';
import { ProgressBar } from '@/components/ui/progress-bar';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { toDebt } from '@/hooks/use-debts';
import { confirmAction } from '@/lib/confirm';
import { formatDayLabel, todayISO } from '@/lib/dates';
import { describeDebtPlan, describeInstallment, getInstallmentStatus, paidPercent } from '@/lib/debts';
import { formatMoney, formatPercent } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';
import type { Debt, DebtPayment, DebtPaymentKind } from '@/types/finance';

type Busy = 'archive' | 'delete' | `payment-${string}` | null;

export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [debt, setDebt] = useState<Debt | null>(null);
  const [payments, setPayments] = useState<DebtPayment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const [{ data, error: loadError }, { data: rows }] = await Promise.all([
      supabase.from('debt_summaries').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('debt_payments')
        .select('*')
        .eq('debt_id', id)
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);
    if (data) setDebt(toDebt(data));
    else setError(loadError ? 'No pudimos cargar la deuda.' : 'Esta deuda no existe.');
    setPayments(
      (rows ?? []).map((row) => ({
        ...row,
        amount: Number(row.amount),
        kind: row.kind === 'charge' ? 'charge' : 'payment',
      }))
    );
    setIsLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleDeletePayment(payment: DebtPayment) {
    const isPayment = payment.kind === 'payment';
    const label = isPayment ? (debt?.direction === 'owed' ? 'pago' : 'abono') : 'cargo';
    const confirmed = await confirmAction({
      title: `Eliminar ${label}`,
      message: `Se eliminará el ${label} de ${formatMoney(payment.amount)} (${formatDayLabel(payment.occurred_on).toLowerCase()}).${
        isPayment ? ' Si lo registraste en una cuenta, también se borra ese movimiento.' : ''
      }`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy(`payment-${payment.id}`);
    const { error: deleteError } = await supabase.rpc('delete_debt_payment', { p_payment_id: payment.id });
    setBusy(null);
    if (deleteError?.hint === 'debt_negative_balance') {
      setError('No puedes eliminar este cargo: lo abonado quedaría mayor que la deuda. Elimina primero algún abono.');
    } else if (deleteError) {
      setError('No pudimos eliminarlo. Intenta de nuevo.');
    } else {
      await load();
    }
  }

  async function handleToggleArchive() {
    if (!debt) return;
    setError(null);
    setBusy('archive');
    const { error: updateError } = await supabase.from('debts').update({ is_archived: !debt.is_archived }).eq('id', debt.id);
    setBusy(null);
    if (updateError) setError('No pudimos actualizar la deuda. Intenta de nuevo.');
    else await load();
  }

  async function handleDelete() {
    if (!debt) return;
    const confirmed = await confirmAction({
      title: 'Eliminar deuda',
      message: `Se eliminará "${debt.name}" con sus abonos y cargos. Los movimientos que registraste en tus cuentas se conservan. Esto no se puede deshacer.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy('delete');
    const { error: deleteError } = await supabase.from('debts').delete().eq('id', debt.id);
    setBusy(null);
    if (deleteError) setError('No pudimos eliminar la deuda. Intenta de nuevo.');
    else goBackToDebts();
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!debt) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Esta deuda no existe.'} />
        <Button title="Volver a deudas" variant="secondary" onPress={goBackToDebts} />
      </Screen>
    );
  }

  const today = todayISO();
  const isOwe = debt.direction === 'owe';
  const settled = debt.balance <= 0;
  const status = settled || debt.is_archived ? null : getInstallmentStatus(debt, today);
  const percent = paidPercent(debt.paid, debt.amount, debt.charged);
  const total = debt.amount + debt.charged;
  const register = (kind: DebtPaymentKind) =>
    router.push({ pathname: '/debts/payment', params: { debtId: debt.id, kind } });
  const rateLabel =
    debt.interest_rate !== null
      ? `Tasa: ${String(debt.interest_rate).replace('.', ',')} % ${debt.rate_period === 'annual' ? 'E.A.' : 'mensual'}`
      : null;

  return (
    <Screen edges={HEADER_EDGES}>
      <Card style={styles.hero}>
        <View style={styles.heroHeader}>
          <IconBadge icon={isOwe ? 'card' : 'people'} color={DEBT_COLORS[debt.direction]} size={48} />
          <View style={styles.heroTitles}>
            <Text style={styles.name} numberOfLines={2}>
              {debt.name}
            </Text>
            {!!debt.counterparty && <Text style={styles.caption}>{debt.counterparty}</Text>}
          </View>
        </View>

        <Text style={styles.label}>{settled ? (isOwe ? 'Deuda saldada' : 'Ya te pagaron todo') : isOwe ? 'Debes' : 'Te deben'}</Text>
        <View style={styles.amounts}>
          <Text style={styles.balance}>{formatMoney(Math.max(debt.balance, 0))}</Text>
          <Text style={styles.total}>de {formatMoney(total)}</Text>
        </View>
        <ProgressBar
          percent={percent}
          color={colors.success}
          height={10}
          accessibilityLabel={`Pagado: ${formatPercent(percent)}`}
        />
        <Text style={styles.caption}>
          {`${isOwe ? 'Has abonado' : 'Te han pagado'} ${formatMoney(debt.paid)} · ${formatPercent(percent)}`}
          {debt.charged > 0 ? ` · cargos ${formatMoney(debt.charged)}` : ''}
        </Text>

        {!!status && (
          <Text style={[styles.status, { color: installmentColor(status) }]}>
            {describeInstallment(status, debt.direction)}
          </Text>
        )}
        {!settled && <Text style={styles.plan}>{describeDebtPlan(debt, firstInstallmentMonth(status, today))}.</Text>}
        {!!rateLabel && <Text style={styles.caption}>{rateLabel}</Text>}

        {!debt.is_archived && (
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button
                title={isOwe ? 'Abonar' : 'Registrar pago'}
                onPress={() => register('payment')}
                disabled={!!busy || settled}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title={isOwe ? 'Agregar cargo' : 'Prestar más'}
                variant="secondary"
                onPress={() => register('charge')}
                disabled={!!busy}
              />
            </View>
          </View>
        )}
      </Card>

      {!!error && <Notice message={error} />}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{isOwe ? 'Abonos y cargos' : 'Pagos y préstamos'}</Text>
        {payments.length === 0 ? (
          <Card>
            <Text style={styles.empty}>
              {isOwe
                ? 'Aún no has registrado abonos. Cada vez que pagues, regístralo aquí para ver cuánto te queda.'
                : 'Aún no te han pagado. Registra cada pago para saber cuánto te falta por recibir.'}
            </Text>
          </Card>
        ) : (
          <Card flush>
            {payments.map((p, index) => {
              const isPayment = p.kind === 'payment';
              const title = isPayment ? (isOwe ? 'Abono' : 'Pago recibido') : isOwe ? 'Cargo' : 'Préstamo adicional';
              return (
                <Pressable
                  key={p.id}
                  onPress={() => handleDeletePayment(p)}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`${title} de ${formatMoney(p.amount)}, ${formatDayLabel(p.occurred_on)}. Toca para eliminar.`}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                  <View style={styles.rowTexts}>
                    <Text style={styles.rowTitle}>{title}</Text>
                    <Text style={styles.rowNote} numberOfLines={1}>
                      {formatDayLabel(p.occurred_on)}
                      {p.note ? ` · ${p.note}` : ''}
                    </Text>
                  </View>
                  {busy === `payment-${p.id}` ? (
                    <ActivityIndicator color={colors.textMuted} />
                  ) : (
                    <Text style={[styles.rowAmount, { color: isPayment ? colors.success : colors.danger }]}>
                      {isPayment ? '-' : '+'}
                      {formatMoney(p.amount)}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </Card>
        )}
        {payments.length > 0 && <Text style={styles.hint}>Toca un registro para eliminarlo.</Text>}
      </View>

      {editing ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Editar deuda</Text>
          <DebtForm
            debt={debt}
            onSaved={() => {
              setEditing(false);
              load();
            }}
          />
          <Button title="Cancelar" variant="ghost" onPress={() => setEditing(false)} />
        </View>
      ) : (
        <View style={styles.dangerZone}>
          <Button title="Editar deuda" variant="secondary" onPress={() => setEditing(true)} disabled={!!busy} />
          <Button
            title={debt.is_archived ? 'Desarchivar' : 'Archivar'}
            variant="secondary"
            onPress={handleToggleArchive}
            loading={busy === 'archive'}
            disabled={!!busy}
          />
          <Button title="Eliminar deuda" variant="danger" onPress={handleDelete} loading={busy === 'delete'} disabled={!!busy} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  hero: {
    gap: spacing.sm,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  heroTitles: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  amounts: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  balance: {
    color: colors.text,
    fontSize: fontSize.title - 2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  total: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
  status: {
    fontSize: fontSize.caption + 1,
    fontWeight: '700',
  },
  plan: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  section: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  empty: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
  rowNote: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  rowAmount: {
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    marginLeft: spacing.xs,
  },
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
