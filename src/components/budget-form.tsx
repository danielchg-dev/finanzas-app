import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { Notice } from '@/components/ui/notice';
import { useCategories } from '@/hooks/use-categories';
import { ALERT_THRESHOLDS } from '@/lib/budgets';
import { addMonths, monthRange, startOfMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';
import type { Budget } from '@/types/finance';

type Threshold = (typeof ALERT_THRESHOLDS)[number];

const THRESHOLD_OPTIONS = ALERT_THRESHOLDS.map((value) => ({ value, label: `${value} %` }));

type FieldErrors = Partial<Record<'category' | 'amount', string>>;

type BudgetFormProps = {
  /** Presupuesto a editar. Si no se pasa, se crea uno nuevo. */
  budget?: Budget;
};

/** Vuelve a la pantalla anterior, o a Presupuestos si se abrió directo. */
export function goBackToBudgets() {
  if (router.canGoBack()) router.back();
  else router.replace('/budgets');
}

export function BudgetForm({ budget }: BudgetFormProps) {
  const isEditing = !!budget;
  const { categories, isLoading: loadingCategories } = useCategories();
  const [budgetedIds, setBudgetedIds] = useState<Set<string> | null>(isEditing ? new Set() : null);

  const [categoryId, setCategoryId] = useState<string | null>(budget?.category_id ?? null);
  const [amount, setAmount] = useState<number | null>(budget ? Math.round(Number(budget.amount)) : null);
  const [threshold, setThreshold] = useState<Threshold>(toThreshold(budget?.alert_threshold));
  const [history, setHistory] = useState<{ categoryId: string; thisMonth: number; lastMonth: number } | null>(
    null
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Categorías que ya tienen presupuesto (cada categoría tiene uno solo)
  useFocusEffect(
    useCallback(() => {
      if (isEditing) return;
      supabase
        .from('budgets')
        .select('category_id')
        .then(({ data }) => setBudgetedIds(new Set((data ?? []).map((row) => row.category_id))));
    }, [isEditing])
  );

  // Cuánto se ha gastado en la categoría este mes y el anterior, para ayudar a elegir el tope
  useEffect(() => {
    if (!categoryId) return;
    let cancelled = false;
    const thisMonth = startOfMonth(new Date());
    const current = monthRange(thisMonth);
    const previous = monthRange(addMonths(thisMonth, -1));
    supabase
      .from('transactions')
      .select('amount, occurred_on')
      .eq('category_id', categoryId)
      .eq('type', 'expense')
      .gte('occurred_on', previous.start)
      .lte('occurred_on', current.end)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const sum = (from: string) =>
          data.filter((t) => t.occurred_on >= from).reduce((total, t) => total + Number(t.amount), 0);
        const now = sum(current.start);
        setHistory({ categoryId, thisMonth: now, lastMonth: sum(previous.start) - now });
      });
    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  const category = categories.find((c) => c.id === categoryId);
  const options = categories
    .filter((c) => c.kind === 'expense' && !c.is_archived && !budgetedIds?.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    if (!categoryId) nextErrors.category = 'Elige una categoría.';
    if (!amount) nextErrors.amount = 'Escribe cuánto quieres gastar como máximo al mes.';
    setErrors(nextErrors);
    setError(null);
    if (!categoryId || !amount) return;

    setSaving(true);
    const values = { amount, alert_threshold: Number(threshold) };
    const { error: saveError } = isEditing
      ? await supabase.from('budgets').update(values).eq('id', budget.id)
      : await supabase.from('budgets').insert({ ...values, category_id: categoryId });
    setSaving(false);

    if (saveError?.code === '23505') {
      setErrors({ category: 'Esa categoría ya tiene presupuesto. Búscalo en la lista para editarlo.' });
    } else if (saveError) {
      setError('No pudimos guardar el presupuesto. Revisa tu conexión e intenta de nuevo.');
    } else {
      goBackToBudgets();
    }
  }

  if (loadingCategories || !budgetedIds) {
    return <ActivityIndicator color={colors.primary} />;
  }

  // Solo sirve el historial de la categoría elegida ahora (no el de una anterior)
  const amountHint = history && history.categoryId === categoryId
    ? `Este mes llevas ${formatMoney(history.thisMonth)}. El mes pasado gastaste ${formatMoney(history.lastMonth)}.`
    : 'Lo máximo que quieres gastar en esta categoría cada mes.';
  const thresholdHint = amount
    ? `Te avisaremos al llegar a ${formatMoney(Math.round((amount * Number(threshold)) / 100))}.`
    : 'Te avisaremos cuando llegues a ese porcentaje del tope.';

  return (
    <>
      {isEditing ? (
        <View style={styles.preview}>
          <IconBadge
            icon={toIconName(category?.icon, 'pricetag')}
            color={category?.color ?? colors.textSubtle}
            size={56}
          />
          <Text style={styles.previewName} numberOfLines={1}>
            {category?.name ?? 'Categoría'}
          </Text>
        </View>
      ) : options.length === 0 ? (
        <Notice
          tone="info"
          message="Todas tus categorías de gasto ya tienen presupuesto. Crea una categoría nueva si quieres controlar otro gasto."
        />
      ) : null}

      {!isEditing && (
        <CategoryPicker
          categories={options}
          value={categoryId}
          onChange={(id) => {
            setCategoryId(id);
            if (errors.category) setErrors((prev) => ({ ...prev, category: undefined }));
          }}
          error={errors.category}
          onCreate={() => router.push({ pathname: '/categories/new', params: { kind: 'expense' } })}
        />
      )}

      <AmountField
        label="Tope mensual"
        value={amount}
        onChange={(value) => {
          setAmount(value);
          if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
        }}
        error={errors.amount}
        hint={amountHint}
      />

      <ChipGroup
        label="Avisarme al llegar al"
        options={THRESHOLD_OPTIONS}
        value={threshold}
        onChange={setThreshold}
        hint={thresholdHint}
      />

      {!!error && <Notice message={error} />}

      <Button title={isEditing ? 'Guardar cambios' : 'Crear presupuesto'} onPress={handleSave} loading={saving} />
    </>
  );
}

function toThreshold(value: number | undefined): Threshold {
  const text = String(value ?? 80);
  return (ALERT_THRESHOLDS as readonly string[]).includes(text) ? (text as Threshold) : '80';
}

const styles = StyleSheet.create({
  preview: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  previewName: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
});
