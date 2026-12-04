import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { ReceiptReader } from '@/components/receipt-reader';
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
import { categorizeWithAI, describeRemaining, type ReceiptData } from '@/lib/ai';
import { getCrossingMessage } from '@/lib/budgets';
import { showMessage } from '@/lib/confirm';
import { formatShortDate, todayISO } from '@/lib/dates';
import { nextDueDate, suggestedPaymentDate } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';
import type { RecurringTransaction, Transaction, TransactionType } from '@/types/finance';

/** Última cuenta usada, para proponerla en el próximo movimiento. */
export const LAST_ACCOUNT_KEY = 'last-account-id';

const TYPE_SEGMENTS = [
  { value: 'expense', label: 'Gasto', color: colors.danger, softColor: colors.dangerSoft },
  { value: 'income', label: 'Ingreso', color: colors.success, softColor: colors.successSoft },
  { value: 'transfer', label: 'Transferencia', color: colors.info, softColor: colors.infoSoft },
] as const;

type FieldErrors = Partial<Record<'amount' | 'account' | 'toAccount' | 'category', string>>;

type TransactionFormProps = {
  /** Movimiento a editar. Si no se pasa, se crea uno nuevo. */
  transaction?: Transaction;
  initialType?: TransactionType;
  /** Pago recurrente que se está registrando: llena el formulario y, al guardar, avanza su fecha. */
  recurring?: RecurringTransaction;
};

/** Vuelve a la pantalla anterior, o a Movimientos si se abrió directo (por ejemplo, en la web). */
export function goBackToTransactions() {
  if (router.canGoBack()) router.back();
  else router.replace('/transactions');
}

export function TransactionForm({ transaction, initialType = 'expense', recurring }: TransactionFormProps) {
  const isEditing = !!transaction;
  const { accounts, isLoading: loadingAccounts } = useAccounts();
  const { categories, isLoading: loadingCategories } = useCategories();

  const [type, setType] = useState<TransactionType>(transaction?.type ?? recurring?.type ?? initialType);
  const [amount, setAmount] = useState<number | null>(() => {
    const initial = transaction?.amount ?? recurring?.amount;
    return initial === undefined ? null : Math.round(Number(initial));
  });
  const [accountId, setAccountId] = useState<string | null>(
    transaction?.account_id ?? recurring?.account_id ?? null
  );
  const [toAccountId, setToAccountId] = useState<string | null>(transaction?.to_account_id ?? null);
  const [categoryId, setCategoryId] = useState<string | null>(
    transaction?.category_id ?? recurring?.category_id ?? null
  );
  const [date, setDate] = useState(
    transaction?.occurred_on ?? (recurring ? suggestedPaymentDate(recurring.next_due, todayISO()) : todayISO())
  );
  const [note, setNote] = useState(transaction?.note ?? recurring?.name ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [aiNotice, setAiNotice] = useState<{ tone: 'error' | 'info' | 'success'; message: string } | null>(null);

  // Cuentas que se pueden elegir: las activas y, al editar, la que ya tenía aunque esté archivada
  const accountOptions = accounts.filter(
    (account) => !account.is_archived || account.id === accountId || account.id === toAccountId
  );
  const toChip = (account: (typeof accounts)[number]) => ({
    value: account.id,
    label: account.name,
    icon: toIconName(account.icon, 'wallet'),
  });

  const categoryOptions = categories.filter(
    (category) => category.kind === type && (!category.is_archived || category.id === categoryId)
  );

  // Proponer la última cuenta usada (o la primera) en un movimiento nuevo
  useEffect(() => {
    if (isEditing || accountId) return;
    const active = accounts.filter((account) => !account.is_archived);
    if (!active.length) return;
    AsyncStorage.getItem(LAST_ACCOUNT_KEY).then((saved) => {
      setAccountId((current) => current ?? (active.find((a) => a.id === saved) ?? active[0]).id);
    });
  }, [accounts, accountId, isEditing]);

  function changeType(next: TransactionType) {
    setType(next);
    setErrors({});
    // La categoría de gasto no sirve para un ingreso, y las transferencias no llevan categoría
    const current = categories.find((category) => category.id === categoryId);
    if (!current || current.kind !== next) setCategoryId(null);
  }

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  /** Llena el formulario con lo que la IA leyó de un recibo (siempre es un gasto). */
  function applyReceipt(data: ReceiptData) {
    setType('expense');
    setErrors({});
    setAiNotice(null);
    if (data.amount && data.amount > 0) setAmount(Math.round(data.amount));
    if (data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) && data.date <= todayISO()) setDate(data.date);
    if (data.description) setNote(data.description.slice(0, 280));
    const category = categories.find((c) => c.id === data.category_id && c.kind === 'expense' && !c.is_archived);
    setCategoryId(category ? category.id : null);
  }

  /** Pide a la IA la categoría que mejor encaja con la nota. */
  async function suggestCategory() {
    if (type === 'transfer') return;
    setAiNotice(null);
    setSuggesting(true);
    const result = await categorizeWithAI([{ id: '1', text: note.trim(), type, amount: amount ?? 0 }]);
    setSuggesting(false);
    if (!result.ok) {
      setAiNotice({ tone: 'error', message: result.message });
      return;
    }
    const category = categoryOptions.find((c) => c.id === result.results[0]?.category_id);
    const remaining = describeRemaining(result.remaining);
    if (!category) {
      setAiNotice({ tone: 'info', message: 'La IA no encontró una categoría clara para esa nota. Elígela tú.' });
      return;
    }
    setCategoryId(category.id);
    clearError('category');
    setAiNotice({ tone: 'success', message: `Elegimos "${category.name}".${remaining ? ` ${remaining}` : ''}` });
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    if (!amount) nextErrors.amount = 'Escribe el monto.';
    if (!accountId) nextErrors.account = 'Elige una cuenta.';
    if (type === 'transfer') {
      if (!toAccountId) nextErrors.toAccount = 'Elige la cuenta que recibe el dinero.';
      else if (toAccountId === accountId) nextErrors.toAccount = 'Elige una cuenta distinta a la de origen.';
    } else if (!categoryId) {
      nextErrors.category = 'Elige una categoría.';
    }
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !amount || !accountId) return;

    setSaving(true);
    const isTransfer = type === 'transfer';
    const values = {
      type,
      amount,
      account_id: accountId,
      to_account_id: isTransfer ? toAccountId : null,
      category_id: isTransfer ? null : categoryId,
      occurred_on: date,
      note: note.trim() || null,
    };
    const { error: saveError } = isEditing
      ? await supabase.from('transactions').update(values).eq('id', transaction.id)
      : recurring
        ? await supabase.rpc('register_recurring', {
            p_recurring_id: recurring.id,
            p_amount: amount,
            p_account_id: accountId,
            p_category_id: categoryId,
            p_occurred_on: date,
            p_note: values.note,
            p_next_due: nextDueDate(recurring.next_due, recurring),
          })
        : await supabase.from('transactions').insert(values);
    setSaving(false);

    if (saveError) {
      setError('No pudimos guardar el movimiento. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    AsyncStorage.setItem(LAST_ACCOUNT_KEY, accountId);
    if (!isEditing && type === 'expense' && categoryId) await warnIfBudgetCrossed(categoryId, amount, date);
    goBackToTransactions();
  }

  if (loadingAccounts || loadingCategories) {
    return <ActivityIndicator color={colors.primary} />;
  }

  if (!accountOptions.length) {
    return (
      <>
        <Notice tone="info" message="Primero crea una cuenta (efectivo, banco, Nequi…) para registrar movimientos." />
        <Button title="Crear una cuenta" onPress={() => router.replace('/accounts/new')} />
      </>
    );
  }

  return (
    <>
      {recurring ? (
        <Notice
          tone="info"
          message={`Registras "${recurring.name}". Ajusta el monto si cambió; al guardar, el siguiente quedará para el ${formatShortDate(nextDueDate(recurring.next_due, recurring))}.`}
        />
      ) : (
        <SegmentedControl
          segments={TYPE_SEGMENTS}
          value={type}
          onChange={changeType}
          accessibilityLabel="Tipo de movimiento"
        />
      )}

      {!isEditing && !recurring && type === 'expense' && <ReceiptReader onRead={applyReceipt} />}

      {!!error && <Notice message={error} />}

      <AmountField
        label="Monto"
        value={amount}
        onChange={(value) => {
          setAmount(value);
          clearError('amount');
        }}
        error={errors.amount}
      />

      {type === 'transfer' ? (
        <>
          <ChipGroup
            label="Desde"
            options={accountOptions.map(toChip)}
            value={accountId}
            onChange={(id) => {
              setAccountId(id);
              clearError('account');
            }}
            error={errors.account}
          />
          <ChipGroup
            label="Hacia"
            options={accountOptions.filter((account) => account.id !== accountId).map(toChip)}
            value={toAccountId}
            onChange={(id) => {
              setToAccountId(id);
              clearError('toAccount');
            }}
            error={errors.toAccount}
            hint="Para pagar una tarjeta de crédito, transfiere desde tu cuenta hacia la tarjeta."
          />
        </>
      ) : (
        <>
          <CategoryPicker
            categories={categoryOptions}
            value={categoryId}
            onChange={(id) => {
              setCategoryId(id);
              clearError('category');
            }}
            error={errors.category}
            onCreate={() => router.push({ pathname: '/categories/new', params: { kind: type } })}
          />
          <ChipGroup
            label={type === 'expense' ? 'Pagado con' : 'Recibido en'}
            options={accountOptions.map(toChip)}
            value={accountId}
            onChange={(id) => {
              setAccountId(id);
              clearError('account');
            }}
            error={errors.account}
          />
        </>
      )}

      <DateField label="Fecha" value={date} onChange={setDate} />

      <TextField
        label="Nota (opcional)"
        value={note}
        onChangeText={setNote}
        placeholder={type === 'expense' ? 'Ej: Almuerzo con el equipo' : 'Ej: Pago de diciembre'}
        maxLength={280}
        autoCapitalize="sentences"
      />

      {type !== 'transfer' && note.trim().length >= 3 && (
        <Button title="✨ Sugerir categoría con IA" variant="ghost" onPress={suggestCategory} loading={suggesting} />
      )}
      {!!aiNotice && <Notice tone={aiNotice.tone} message={aiNotice.message} />}

      <Button
        title={isEditing ? 'Guardar cambios' : 'Guardar movimiento'}
        onPress={handleSave}
        loading={saving}
      />
    </>
  );
}

/** Si el gasto recién guardado hizo llegar su presupuesto al % de aviso o al tope, lo avisa. */
async function warnIfBudgetCrossed(categoryId: string, amount: number, date: string) {
  const { data } = await supabase.rpc('budget_status', { p_month: date });
  const budget = data?.find((row) => row.category_id === categoryId);
  const crossing = budget && getCrossingMessage(budget, amount);
  if (crossing) await showMessage(crossing.title, crossing.message);
}
