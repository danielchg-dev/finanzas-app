import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { DateField } from '@/components/ui/date-field';
import { toIconName } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { useAccounts } from '@/hooks/use-accounts';
import { useCategories } from '@/hooks/use-categories';
import { addDays, parseISODate, todayISO } from '@/lib/dates';
import { describeSchedule, FREQUENCY_OPTIONS, toFrequencyOption, type FrequencyOption } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';
import type { CategoryKind, RecurringTransaction } from '@/types/finance';

const TYPE_SEGMENTS = [
  { value: 'expense', label: 'Gasto', color: colors.danger, softColor: colors.dangerSoft },
  { value: 'income', label: 'Ingreso', color: colors.success, softColor: colors.successSoft },
] as const;

type FieldErrors = Partial<Record<'name' | 'amount' | 'category' | 'account', string>>;

type RecurringFormProps = {
  /** Pago a editar. Si no se pasa, se crea uno nuevo. */
  recurring?: RecurringTransaction;
};

/** Vuelve a la pantalla anterior, o a la lista de pagos recurrentes si se abrió directo. */
export function goBackToRecurring() {
  if (router.canGoBack()) router.back();
  else router.replace('/recurring');
}

export function RecurringForm({ recurring }: RecurringFormProps) {
  const isEditing = !!recurring;
  const { accounts, isLoading: loadingAccounts } = useAccounts();
  const { categories, isLoading: loadingCategories } = useCategories();

  const [type, setType] = useState<CategoryKind>(recurring?.type ?? 'expense');
  const [name, setName] = useState(recurring?.name ?? '');
  const [amount, setAmount] = useState<number | null>(recurring ? Math.round(recurring.amount) : null);
  const [categoryId, setCategoryId] = useState<string | null>(recurring?.category_id ?? null);
  const [accountId, setAccountId] = useState<string | null>(recurring?.account_id ?? null);
  const [frequency, setFrequency] = useState<FrequencyOption>(
    recurring ? toFrequencyOption(recurring.frequency, recurring.interval_count) : 'monthly-1'
  );
  const [nextDue, setNextDue] = useState(recurring?.next_due ?? addDays(todayISO(), 1));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const accountOptions = accounts.filter((a) => !a.is_archived || a.id === accountId);
  // Sin cuenta elegida, se propone la primera activa
  const selectedAccountId = accountId ?? accountOptions[0]?.id ?? null;
  const categoryOptions = categories
    .filter((c) => c.kind === type && (!c.is_archived || c.id === categoryId))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const option = FREQUENCY_OPTIONS.find((o) => o.value === frequency) ?? FREQUENCY_OPTIONS[2];
  const schedule = {
    frequency: option.frequency,
    interval_count: option.interval,
    anchor_day: parseISODate(nextDue).getDate(),
    next_due: nextDue,
  };

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function changeType(next: CategoryKind) {
    setType(next);
    setCategoryId(null);
    setErrors({});
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    const trimmed = name.trim();
    if (!trimmed) nextErrors.name = 'Escribe un nombre, por ejemplo "Arriendo".';
    if (!amount) nextErrors.amount = 'Escribe el monto.';
    if (!categoryId) nextErrors.category = 'Elige una categoría.';
    if (!selectedAccountId) nextErrors.account = 'Elige una cuenta.';
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !amount || !selectedAccountId) return;

    setSaving(true);
    const values = {
      name: trimmed,
      type,
      amount,
      category_id: categoryId,
      account_id: selectedAccountId,
      frequency: schedule.frequency,
      interval_count: schedule.interval_count,
      anchor_day: schedule.anchor_day,
      next_due: nextDue,
    };
    const { error: saveError } = isEditing
      ? await supabase.from('recurring_transactions').update(values).eq('id', recurring.id)
      : await supabase.from('recurring_transactions').insert(values);
    setSaving(false);

    if (saveError) setError('No pudimos guardar el pago recurrente. Revisa tu conexión e intenta de nuevo.');
    else goBackToRecurring();
  }

  if (loadingAccounts || loadingCategories) {
    return <ActivityIndicator color={colors.primary} />;
  }

  if (!accountOptions.length) {
    return (
      <>
        <Notice tone="info" message="Primero crea una cuenta (efectivo, banco, Nequi…) para programar pagos." />
        <Button title="Crear una cuenta" onPress={() => router.replace('/accounts/new')} />
      </>
    );
  }

  const isIncome = type === 'income';

  return (
    <>
      <SegmentedControl
        segments={TYPE_SEGMENTS}
        value={type}
        onChange={changeType}
        accessibilityLabel="Tipo de pago recurrente"
      />

      <TextField
        label="Nombre"
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearError('name');
        }}
        error={errors.name}
        placeholder={isIncome ? 'Ej: Salario' : 'Ej: Arriendo, Netflix, Internet'}
        maxLength={60}
        autoCapitalize="sentences"
      />

      <AmountField
        label="Monto"
        value={amount}
        onChange={(value) => {
          setAmount(value);
          clearError('amount');
        }}
        error={errors.amount}
        hint="Si cambia cada vez (como los servicios), pon un valor aproximado: lo ajustas al registrarlo."
      />

      <CategoryPicker
        categories={categoryOptions}
        value={categoryId}
        onChange={(id) => {
          setCategoryId(id);
          clearError('category');
          // Si aún no tiene nombre, se propone el de la categoría
          if (!name.trim()) setName(categories.find((c) => c.id === id)?.name ?? '');
        }}
        error={errors.category}
        onCreate={() => router.push({ pathname: '/categories/new', params: { kind: type } })}
      />

      <ChipGroup
        label={isIncome ? 'Llega a' : 'Se paga desde'}
        options={accountOptions.map((a) => ({ value: a.id, label: a.name, icon: toIconName(a.icon, 'wallet') }))}
        value={selectedAccountId}
        onChange={(id) => {
          setAccountId(id);
          clearError('account');
        }}
        error={errors.account}
      />

      <ChipGroup label="Se repite" options={FREQUENCY_OPTIONS} value={frequency} onChange={setFrequency} />

      <DateField
        label={isIncome ? 'Próximo ingreso' : 'Próximo pago'}
        value={nextDue}
        onChange={setNextDue}
        shortcuts="future"
        hint={`${describeSchedule(schedule)}.`}
      />

      {!!error && <Notice message={error} />}

      <Button
        title={isEditing ? 'Guardar cambios' : isIncome ? 'Crear ingreso recurrente' : 'Crear pago recurrente'}
        onPress={handleSave}
        loading={saving}
      />
    </>
  );
}
