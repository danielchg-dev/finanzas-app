import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { LAST_ACCOUNT_KEY } from '@/components/transaction-form';
import { goBackToTrips } from '@/components/trip-form';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { DateField } from '@/components/ui/date-field';
import { toIconName } from '@/components/ui/icon';
import { MultiChipGroup } from '@/components/ui/multi-chip-group';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { useAccounts } from '@/hooks/use-accounts';
import { loadTripDetail, type TripDetail } from '@/hooks/use-trips';
import { confirmAction } from '@/lib/confirm';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import {
  currencyDecimals,
  formatCurrency,
  formatDecimalInput,
  parseDecimalInput,
  splitEqually,
  toCop,
  TRIP_CATEGORIES,
  type TripCategory,
} from '@/lib/trips';
import { colors, fontSize, spacing } from '@/theme';
import type { TripExpense } from '@/types/finance';

/** Opción para no crear el movimiento en ninguna cuenta. */
const NO_ACCOUNT = 'none';

type SplitMode = 'equal' | 'custom';
type FieldErrors = Partial<Record<'description' | 'category' | 'amount' | 'rate' | 'split', string>>;

/** Vuelve al viaje (o a la lista si se abrió directo). */
function goBackToTrip(tripId: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/trips/[id]', params: { id: tripId } });
}

export default function TripExpenseScreen() {
  const { tripId, expenseId } = useLocalSearchParams<{ tripId: string; expenseId?: string }>();
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [linkedAccountId, setLinkedAccountId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadTripDetail(tripId).then(async (loaded) => {
      const expense = loaded?.expenses.find((e) => e.id === expenseId);
      if (expense?.transaction_id) {
        const { data } = await supabase.from('transactions').select('account_id').eq('id', expense.transaction_id).maybeSingle();
        setLinkedAccountId(data?.account_id ?? null);
      }
      setDetail(loaded);
      setIsLoading(false);
    });
  }, [tripId, expenseId]);

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const expense = expenseId ? detail?.expenses.find((e) => e.id === expenseId) : undefined;
  if (!detail || (expenseId && !expense)) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={detail ? 'Este gasto ya no existe.' : 'No pudimos cargar el viaje. Revisa tu conexión.'} />
        <Button title="Volver a viajes" variant="secondary" onPress={goBackToTrips} />
      </Screen>
    );
  }

  return <ExpenseForm detail={detail} expense={expense} linkedAccountId={linkedAccountId} />;
}

/** Cómo estaba dividido un gasto guardado: en partes iguales o con montos distintos. */
function initialSplit(detail: TripDetail, expense: TripExpense | undefined) {
  const allIds = detail.members.map((m) => m.id);
  if (!expense) return { mode: 'equal' as SplitMode, members: allIds, custom: {} as Record<string, string> };
  const shares = detail.shares.filter((s) => s.expense_id === expense.id);
  const ids = allIds.filter((id) => shares.some((s) => s.member_id === id));
  const equal = splitEqually(expense.amount_cop, ids, 'COP');
  const isEqual = equal.every((e) => {
    const share = shares.find((s) => s.member_id === e.member_id);
    return share && Math.abs(share.amount - e.amount) <= ids.length;
  });
  const factor = 10 ** currencyDecimals(expense.currency);
  const custom = Object.fromEntries(
    shares.map((s) => [s.member_id, formatDecimalInput(Math.round((s.amount / expense.exchange_rate) * factor) / factor)])
  );
  return { mode: (isEqual ? 'equal' : 'custom') as SplitMode, members: ids, custom };
}

type ExpenseFormProps = {
  detail: TripDetail;
  expense?: TripExpense;
  linkedAccountId: string | null;
};

function ExpenseForm({ detail, expense, linkedAccountId }: ExpenseFormProps) {
  const { trip, members } = detail;
  const me = members.find((m) => m.is_me) ?? members[0];
  const isGroup = members.length > 1;
  const { accounts } = useAccounts();
  const split = initialSplit(detail, expense);

  const [description, setDescription] = useState(expense?.description ?? '');
  const [category, setCategory] = useState<TripCategory | null>(
    (TRIP_CATEGORIES.find((c) => c.value === expense?.category)?.value as TripCategory | undefined) ?? null
  );
  const [currency, setCurrency] = useState(expense?.currency ?? trip.currency);
  const [amountText, setAmountText] = useState(expense ? formatDecimalInput(expense.amount) : '');
  const [rateText, setRateText] = useState(
    expense
      ? formatDecimalInput(expense.exchange_rate)
      : trip.currency === 'COP'
        ? ''
        : formatDecimalInput(trip.exchange_rate)
  );
  const [date, setDate] = useState(expense?.occurred_on ?? todayISO());
  const [paidBy, setPaidBy] = useState(expense?.paid_by ?? me.id);
  const [splitMode, setSplitMode] = useState<SplitMode>(split.mode);
  const [splitMembers, setSplitMembers] = useState<string[]>(split.members);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(split.custom);
  const [accountId, setAccountId] = useState<string | null>(
    expense ? (linkedAccountId ?? (expense.paid_by === me.id ? NO_ACCOUNT : null)) : null
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const activeAccounts = accounts.filter((account) => !account.is_archived || account.id === linkedAccountId);
  const paidByMe = paidBy === me.id;

  // Proponer la última cuenta usada (o la primera activa)
  useEffect(() => {
    if (accountId || !activeAccounts.length) return;
    AsyncStorage.getItem(LAST_ACCOUNT_KEY).then((saved) => {
      setAccountId((current) => current ?? (activeAccounts.find((a) => a.id === saved) ?? activeAccounts[0]).id);
    });
  }, [activeAccounts, accountId]);

  const decimals = currencyDecimals(currency);
  const factor = 10 ** decimals;
  const amount = parseDecimalInput(amountText, decimals);
  const rate = currency === 'COP' ? 1 : parseDecimalInput(rateText, 4);
  const amountCop = amount && rate ? toCop(amount, rate) : null;
  const withAccount = paidByMe && !!accountId && accountId !== NO_ACCOUNT;

  const currencyOptions = [...new Set([trip.currency, 'COP', expense?.currency ?? 'COP'])].map((code) => ({
    value: code,
    label: code === 'COP' ? 'Pesos' : code,
  }));

  // Partes con montos distintos: lo que va sumado frente al total
  const customUnits = members.map((m) => Math.round((parseDecimalInput(customAmounts[m.id] ?? '', decimals) ?? 0) * factor));
  const customSum = customUnits.reduce((sum, v) => sum + v, 0) / factor;

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function memberLabel(id: string) {
    const member = members.find((m) => m.id === id);
    return member?.is_me ? 'Tú' : (member?.name ?? '');
  }

  function buildShares(total: number) {
    if (!isGroup) return [{ member_id: me.id, amount: total }];
    if (splitMode === 'equal') return splitEqually(total, splitMembers, currency);
    return members
      .map((m, index) => ({ member_id: m.id, amount: customUnits[index] / factor }))
      .filter((s) => s.amount > 0);
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    if (!description.trim()) nextErrors.description = 'Escribe qué fue, por ejemplo "Almuerzo en la playa".';
    if (!category) nextErrors.category = 'Elige una categoría.';
    if (!amount) {
      nextErrors.amount = decimals ? 'Escribe el valor, por ejemplo 25,50.' : 'Escribe el valor.';
    }
    if (currency !== 'COP' && !rate) nextErrors.rate = `Escribe cuántos pesos vale 1 ${currency}.`;
    if (isGroup && amount) {
      if (splitMode === 'equal' && splitMembers.length === 0) nextErrors.split = 'Elige al menos a una persona.';
      if (splitMode === 'custom' && Math.round(customSum * factor) !== Math.round(amount * factor)) {
        const diff = amount - customSum;
        nextErrors.split =
          diff > 0
            ? `Faltan ${formatCurrency(diff, currency)} por repartir.`
            : `Te pasaste por ${formatCurrency(-diff, currency)}.`;
      }
    }
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !amount || !rate || !category) return;

    setSaving(true);
    const { error: saveError } = await supabase.rpc('save_trip_expense', {
      p_expense_id: expense?.id ?? null,
      p_trip_id: trip.id,
      p_description: description.trim(),
      p_category: category,
      p_occurred_on: date,
      p_amount: amount,
      p_currency: currency,
      p_exchange_rate: rate,
      p_paid_by: paidBy,
      p_shares: buildShares(amount),
      p_account_id: withAccount ? accountId : null,
      p_note: expense?.note ?? null,
    });
    setSaving(false);

    if (saveError?.hint === 'trip_shares_mismatch') {
      setErrors({ split: 'Las partes no suman el valor del gasto. Revísalas.' });
      return;
    }
    if (saveError) {
      setError('No pudimos guardar el gasto. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    if (withAccount && accountId) AsyncStorage.setItem(LAST_ACCOUNT_KEY, accountId);
    goBackToTrip(trip.id);
  }

  async function handleDelete() {
    if (!expense) return;
    const confirmed = await confirmAction({
      title: 'Eliminar gasto',
      message: `Se eliminará "${expense.description}" (${formatMoney(expense.amount_cop)}).${
        expense.transaction_id ? ' También se borra el movimiento que creó en tu cuenta.' : ''
      }`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setDeleting(true);
    const { error: deleteError } = await supabase.rpc('delete_trip_expense', { p_expense_id: expense.id });
    setDeleting(false);
    if (deleteError) setError('No pudimos eliminar el gasto. Intenta de nuevo.');
    else goBackToTrip(trip.id);
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <Stack.Screen options={{ title: expense ? 'Editar gasto' : 'Gasto del viaje' }} />

      <TextField
        label="¿Qué fue?"
        value={description}
        onChangeText={(text) => {
          setDescription(text);
          clearError('description');
        }}
        error={errors.description}
        placeholder="Ej: Almuerzo en la playa"
        maxLength={80}
        autoCapitalize="sentences"
      />

      <ChipGroup
        label="Categoría"
        options={TRIP_CATEGORIES}
        value={category}
        onChange={(value) => {
          setCategory(value);
          clearError('category');
        }}
        error={errors.category}
      />

      {currencyOptions.length > 1 && (
        <ChipGroup
          label="Moneda"
          options={currencyOptions}
          value={currency}
          onChange={(code) => {
            setCurrency(code);
            clearError('rate');
            clearError('split');
            setRateText(code === 'COP' ? '' : code === trip.currency ? formatDecimalInput(trip.exchange_rate) : '');
          }}
        />
      )}

      <TextField
        label={currency === 'COP' ? 'Valor en pesos' : `Valor en ${currency}`}
        value={amountText}
        onChangeText={(text) => {
          setAmountText(text.replace(/[^\d,.]/g, ''));
          clearError('amount');
          clearError('split');
        }}
        error={errors.amount}
        prefix={currency === 'COP' ? '$' : undefined}
        placeholder={decimals ? '0,00' : '0'}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
        inputMode={decimals ? 'decimal' : 'numeric'}
        maxLength={14}
        hint={currency !== 'COP' && amountCop ? `≈ ${formatMoney(amountCop)} en pesos.` : undefined}
      />

      {currency !== 'COP' && (
        <TextField
          label={`¿A cuánto te salió 1 ${currency}?`}
          value={rateText}
          onChangeText={(text) => {
            setRateText(text.replace(/[^\d,.]/g, ''));
            clearError('rate');
          }}
          error={errors.rate}
          prefix="$"
          placeholder="Ej: 4100"
          keyboardType="decimal-pad"
          inputMode="decimal"
          maxLength={12}
          hint="Viene la tasa del viaje. Si pagaste con tarjeta, usa la que te cobró el banco."
        />
      )}

      <DateField label="Fecha" value={date} onChange={setDate} shortcuts="past" />

      {isGroup && (
        <>
          <ChipGroup
            label="¿Quién pagó?"
            options={members.map((m) => ({ value: m.id, label: m.is_me ? 'Tú' : m.name }))}
            value={paidBy}
            onChange={setPaidBy}
          />

          <View style={styles.group}>
            <Text style={styles.groupLabel}>¿Entre quiénes se divide?</Text>
            <SegmentedControl
              accessibilityLabel="Cómo se divide"
              segments={[
                { value: 'equal', label: 'Partes iguales', color: colors.primary, softColor: colors.successSoft },
                { value: 'custom', label: 'Montos distintos', color: colors.info, softColor: colors.infoSoft },
              ]}
              value={splitMode}
              onChange={(mode) => {
                setSplitMode(mode);
                clearError('split');
              }}
            />
          </View>

          {splitMode === 'equal' ? (
            <MultiChipGroup
              label="Personas"
              options={members.map((m) => ({ value: m.id, label: m.is_me ? 'Tú' : m.name }))}
              values={splitMembers}
              onChange={(values) => {
                setSplitMembers(members.map((m) => m.id).filter((id) => values.includes(id)));
                clearError('split');
              }}
              error={errors.split}
              hint={
                amount && splitMembers.length
                  ? `Cada uno: ${formatCurrency(splitEqually(amount, splitMembers, currency)[splitMembers.length - 1].amount, currency)}${
                      currency !== 'COP' && rate
                        ? ` (≈ ${formatMoney(toCop(amount / splitMembers.length, rate))})`
                        : ''
                    }`
                  : undefined
              }
            />
          ) : (
            <View style={styles.group}>
              {members.map((m) => (
                <TextField
                  key={m.id}
                  label={memberLabel(m.id)}
                  value={customAmounts[m.id] ?? ''}
                  onChangeText={(text) => {
                    setCustomAmounts((prev) => ({ ...prev, [m.id]: text.replace(/[^\d,.]/g, '') }));
                    clearError('split');
                  }}
                  prefix={currency === 'COP' ? '$' : undefined}
                  placeholder={decimals ? '0,00' : '0'}
                  keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
                  inputMode={decimals ? 'decimal' : 'numeric'}
                  maxLength={14}
                />
              ))}
              <Text style={[styles.caption, !!errors.split && styles.error]}>
                {errors.split ??
                  `Repartido: ${formatCurrency(customSum, currency)}${amount ? ` de ${formatCurrency(amount, currency)}` : ''}. Deja vacío a quien no le toca.`}
              </Text>
            </View>
          )}
        </>
      )}

      {paidByMe && (
        <ChipGroup
          label="¿Con qué cuenta pagaste?"
          options={[
            ...activeAccounts.map((account) => ({
              value: account.id,
              label: account.name,
              icon: toIconName(account.icon, 'wallet'),
            })),
            { value: NO_ACCOUNT, label: 'No registrar en cuentas', icon: 'close-circle-outline' as const },
          ]}
          value={accountId}
          onChange={setAccountId}
          hint={
            withAccount
              ? `Se registra como gasto en esa cuenta${amountCop ? ` por ${formatMoney(amountCop)}` : ''}, en la categoría Viajes. No cuenta en tus presupuestos del mes.`
              : 'Solo queda en el viaje; tus cuentas no cambian.'
          }
        />
      )}

      {!!error && <Notice message={error} />}

      <Button title={expense ? 'Guardar cambios' : 'Guardar gasto'} onPress={handleSave} loading={saving} disabled={deleting} />
      {expense && (
        <Button title="Eliminar gasto" variant="danger" onPress={handleDelete} loading={deleting} disabled={saving} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.sm,
  },
  groupLabel: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    lineHeight: 18,
  },
  error: {
    color: colors.danger,
  },
});
