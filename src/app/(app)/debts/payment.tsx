import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { goBackToDebts } from '@/components/debt-form';
import { LAST_ACCOUNT_KEY } from '@/components/transaction-form';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { DateField } from '@/components/ui/date-field';
import { toIconName } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useAccounts } from '@/hooks/use-accounts';
import { useCategories } from '@/hooks/use-categories';
import { toDebt } from '@/hooks/use-debts';
import { showMessage } from '@/lib/confirm';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';
import type { Debt } from '@/types/finance';

/** Opción para no crear el movimiento en ninguna cuenta. */
const NO_ACCOUNT = 'none';

/** Categoría que se propone para el movimiento, según si debo o me deben. */
const DEFAULT_CATEGORY = { owe: 'Deudas y créditos', owed: 'Otros ingresos' } as const;

type FieldErrors = Partial<Record<'amount' | 'category', string>>;

export default function DebtPaymentScreen() {
  const { debtId, kind } = useLocalSearchParams<{ debtId: string; kind?: string }>();
  const isCharge = kind === 'charge';
  const { accounts, isLoading: loadingAccounts } = useAccounts();
  const { categories, isLoading: loadingCategories } = useCategories();

  const [debt, setDebt] = useState<Debt | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [pickedCategoryId, setCategoryId] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('debt_summaries')
      .select('*')
      .eq('id', debtId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const loaded = toDebt(data);
          setDebt(loaded);
          // Para un abono, proponer la cuota (o lo que falte, si es menos)
          if (!isCharge && loaded.installment && loaded.balance > 0) {
            setAmount(Math.round(Math.min(loaded.installment, loaded.balance)));
          }
        } else {
          setError('No encontramos esta deuda.');
        }
        setIsLoading(false);
      });
  }, [debtId, isCharge]);

  const activeAccounts = accounts.filter((account) => !account.is_archived);
  const categoryKind = debt?.direction === 'owed' ? 'income' : 'expense';
  const categoryOptions = categories.filter((category) => category.kind === categoryKind && !category.is_archived);

  // Proponer la última cuenta usada (o la primera activa)
  useEffect(() => {
    if (isCharge || accountId || !activeAccounts.length) return;
    AsyncStorage.getItem(LAST_ACCOUNT_KEY).then((saved) => {
      setAccountId((current) => current ?? (activeAccounts.find((a) => a.id === saved) ?? activeAccounts[0]).id);
    });
  }, [activeAccounts, accountId, isCharge]);

  // Si no ha elegido, se propone la categoría de deudas (o la de otros ingresos)
  const categoryId =
    pickedCategoryId ??
    (debt ? categoryOptions.find((category) => category.name === DEFAULT_CATEGORY[debt.direction])?.id : null) ??
    null;

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  if (isLoading || loadingAccounts || loadingCategories) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!debt) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'No encontramos esta deuda.'} />
        <Button title="Volver a deudas" variant="secondary" onPress={goBackToDebts} />
      </Screen>
    );
  }

  const isOwe = debt.direction === 'owe';
  const balance = Math.max(debt.balance, 0);
  const withAccount = !isCharge && !!accountId && accountId !== NO_ACCOUNT;

  const title = isCharge ? (isOwe ? 'Agregar cargo' : 'Prestar más') : isOwe ? 'Abonar' : 'Registrar pago';
  const info = isCharge
    ? isOwe
      ? `Suma a "${debt.name}" intereses, comisiones o compras nuevas. Hoy debes ${formatMoney(balance)}.`
      : `Suma a "${debt.name}" lo que le vuelves a prestar. Hoy te deben ${formatMoney(balance)}.`
    : isOwe
      ? `Debes ${formatMoney(balance)} de "${debt.name}".`
      : `Te deben ${formatMoney(balance)} de "${debt.name}".`;

  async function handleSave() {
    if (!debt) return;
    const nextErrors: FieldErrors = {};
    if (!amount) nextErrors.amount = 'Escribe el monto.';
    else if (!isCharge && amount > balance) {
      nextErrors.amount = isOwe
        ? `Solo debes ${formatMoney(balance)}. Si te cobraron intereses, agrégalos primero como cargo.`
        : `Solo te deben ${formatMoney(balance)}.`;
    }
    if (withAccount && !categoryId) nextErrors.category = 'Elige una categoría.';
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !amount) return;

    setSaving(true);
    const { error: saveError } = await supabase.rpc('register_debt_payment', {
      p_debt_id: debt.id,
      p_kind: isCharge ? 'charge' : 'payment',
      p_amount: amount,
      p_occurred_on: date,
      p_note: note.trim() || null,
      p_account_id: withAccount ? accountId : null,
      p_category_id: withAccount ? categoryId : null,
    });
    setSaving(false);

    if (saveError?.hint === 'debt_negative_balance') {
      setErrors({ amount: 'Es más de lo que queda. Puede que la hayas cambiado desde otro dispositivo.' });
      return;
    }
    if (saveError) {
      setError('No pudimos guardarlo. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    if (withAccount && accountId) AsyncStorage.setItem(LAST_ACCOUNT_KEY, accountId);
    if (!isCharge && amount >= balance) {
      await showMessage(
        isOwe ? '¡Deuda saldada! 🎉' : '¡Te pagaron todo! 🎉',
        isOwe ? `Terminaste de pagar "${debt.name}".` : `Ya recibiste todo lo de "${debt.name}".`
      );
    }
    goBackToDebts();
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <Stack.Screen options={{ title }} />

      <Notice tone="info" message={info} />

      <AmountField
        label={isCharge ? '¿Cuánto se suma?' : isOwe ? '¿Cuánto abonas?' : '¿Cuánto te pagaron?'}
        value={amount}
        onChange={(value) => {
          setAmount(value);
          clearError('amount');
        }}
        error={errors.amount}
        hint={!isCharge && amount && amount === balance ? 'Con esto queda saldada.' : undefined}
      />
      {!isCharge && balance > 0 && amount !== balance && (
        <Button
          title={`${isOwe ? 'Pagar todo' : 'Me pagó todo'}: ${formatMoney(balance)}`}
          variant="ghost"
          onPress={() => {
            setAmount(Math.round(balance));
            clearError('amount');
          }}
        />
      )}

      <DateField label="Fecha" value={date} onChange={setDate} shortcuts="past" />

      {!isCharge && (
        <>
          <ChipGroup
            label={isOwe ? '¿De qué cuenta salió?' : '¿A qué cuenta llegó?'}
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
                ? `Se registra también como ${isOwe ? 'gasto' : 'ingreso'} en esa cuenta.`
                : 'Solo se descuenta de la deuda; tus cuentas no cambian.'
            }
          />
          {withAccount && (
            <CategoryPicker
              categories={categoryOptions}
              value={categoryId}
              onChange={(id) => {
                setCategoryId(id);
                clearError('category');
              }}
              error={errors.category}
              onCreate={() => router.push({ pathname: '/categories/new', params: { kind: categoryKind } })}
            />
          )}
        </>
      )}

      <TextField
        label="Nota (opcional)"
        value={note}
        onChangeText={setNote}
        placeholder={isCharge ? 'Ej: Intereses de diciembre' : isOwe ? `Ej: Cuota de diciembre` : 'Ej: Me pagó en efectivo'}
        maxLength={280}
        autoCapitalize="sentences"
      />

      {!!error && <Notice message={error} />}

      <Button title={isCharge ? 'Guardar cargo' : 'Guardar'} onPress={handleSave} loading={saving} />
    </Screen>
  );
}
