import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { describeDebtPlan, type DebtDirection, type RatePeriod } from '@/lib/debts';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';
import type { Debt } from '@/types/finance';

const DIRECTION_SEGMENTS = [
  { value: 'owe', label: 'Yo debo', color: colors.danger, softColor: colors.dangerSoft },
  { value: 'owed', label: 'Me deben', color: colors.info, softColor: colors.infoSoft },
] as const;

const RATE_SEGMENTS = [
  { value: 'monthly', label: 'Mensual', color: colors.text, softColor: colors.surfaceRaised },
  { value: 'annual', label: 'Efectiva anual (E.A.)', color: colors.text, softColor: colors.surfaceRaised },
] as const;

type FieldErrors = Partial<Record<'name' | 'amount' | 'day' | 'rate', string>>;

type DebtFormProps = {
  /** Deuda a editar. Si no se pasa, se crea una nueva. */
  debt?: Debt;
  /** Al terminar de editar (en la pantalla de la deuda). */
  onSaved?: () => void;
};

/** Vuelve a la pantalla anterior, o a la lista de deudas si se abrió directo. */
export function goBackToDebts() {
  if (router.canGoBack()) router.back();
  else router.replace('/debts');
}

/** "1,9" → 1.9. Vacío es null; lo que no sea un número válido es NaN. */
function parseDecimal(text: string) {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

function formatDecimal(value: number | null) {
  return value === null ? '' : String(value).replace('.', ',');
}

export function DebtForm({ debt, onSaved }: DebtFormProps) {
  const isEditing = !!debt;
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? 'owe');
  const [name, setName] = useState(debt?.name ?? '');
  const [counterparty, setCounterparty] = useState(debt?.counterparty ?? '');
  const [amount, setAmount] = useState<number | null>(debt ? Math.round(debt.amount) : null);
  const [installment, setInstallment] = useState<number | null>(
    debt?.installment ? Math.round(debt.installment) : null
  );
  const [dayText, setDayText] = useState(debt?.payment_day ? String(debt.payment_day) : '');
  const [rateText, setRateText] = useState(formatDecimal(debt?.interest_rate ?? null));
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>(debt?.rate_period ?? 'monthly');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isOwe = direction === 'owe';
  const rate = parseDecimal(rateText);
  const validRate = rate !== null && !Number.isNaN(rate) && rate <= 100 ? rate : null;
  // Al editar, el saldo cambia igual que el monto inicial (los abonos y cargos se mantienen)
  const balance = amount ? amount + (debt ? debt.charged - debt.paid : 0) : 0;
  const preview =
    balance > 0
      ? describeDebtPlan(
          {
            direction,
            balance,
            installment,
            interest_rate: isOwe ? validRate : null,
            rate_period: isOwe && validRate !== null ? ratePeriod : null,
          },
          todayISO()
        )
      : null;

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    const trimmed = name.trim();
    const day = dayText.trim() ? Number(dayText) : null;
    if (!trimmed) nextErrors.name = isOwe ? 'Ponle un nombre, por ejemplo "Tarjeta Visa".' : 'Ponle un nombre, por ejemplo "Préstamo a Carlos".';
    if (!amount) nextErrors.amount = 'Escribe el monto.';
    if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= 31)) nextErrors.day = 'Escribe un día entre 1 y 31.';
    if (isOwe && rate !== null && (Number.isNaN(rate) || rate > 100)) {
      nextErrors.rate = 'Escribe la tasa como número, por ejemplo 1,9.';
    }
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !amount) return;

    setSaving(true);
    const hasRate = isOwe && rate !== null && rate > 0;
    const values = {
      name: trimmed,
      counterparty: counterparty.trim() || null,
      amount,
      installment,
      payment_day: day,
      interest_rate: hasRate ? rate : null,
      rate_period: hasRate ? ratePeriod : null,
    };

    if (isEditing) {
      const { error: saveError } = await supabase.from('debts').update(values).eq('id', debt.id);
      setSaving(false);
      if (saveError?.hint === 'debt_negative_balance') {
        setErrors({ amount: `No puede ser menor que lo que ya se ha abonado (${formatMoney(debt.paid - debt.charged)}).` });
      } else if (saveError) {
        setError('No pudimos guardar los cambios. Revisa tu conexión e intenta de nuevo.');
      } else {
        onSaved?.();
      }
      return;
    }

    const { data, error: saveError } = await supabase
      .from('debts')
      .insert({ ...values, direction })
      .select('id')
      .single();
    setSaving(false);
    if (saveError) setError('No pudimos guardar la deuda. Revisa tu conexión e intenta de nuevo.');
    else router.replace({ pathname: '/debts/[id]', params: { id: data.id } });
  }

  return (
    <>
      {!isEditing && (
        <SegmentedControl
          segments={DIRECTION_SEGMENTS}
          value={direction}
          onChange={(value) => {
            setDirection(value);
            setErrors({});
          }}
          accessibilityLabel="¿Debes o te deben?"
        />
      )}

      <TextField
        label="Nombre"
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearError('name');
        }}
        error={errors.name}
        placeholder={isOwe ? 'Ej: Tarjeta Visa, crédito de la moto' : 'Ej: Préstamo a Carlos'}
        maxLength={60}
        autoCapitalize="sentences"
      />

      <TextField
        label={isOwe ? '¿A quién le debes? (opcional)' : '¿Quién te debe? (opcional)'}
        value={counterparty}
        onChangeText={setCounterparty}
        placeholder={isOwe ? 'Ej: Bancolombia, mi hermana' : 'Ej: Carlos'}
        maxLength={60}
        autoCapitalize="words"
      />

      <AmountField
        label={isEditing ? 'Monto inicial' : isOwe ? '¿Cuánto debes hoy?' : '¿Cuánto te deben?'}
        value={amount}
        onChange={(value) => {
          setAmount(value);
          clearError('amount');
        }}
        error={errors.amount}
        hint={
          isEditing
            ? 'Los abonos y cargos que registraste se suman o restan de este monto.'
            : isOwe
              ? 'Si ya llevas cuotas pagadas, pon el saldo que te aparece hoy en el extracto.'
              : undefined
        }
      />

      <View style={styles.group}>
        <Text style={styles.groupTitle}>{isOwe ? 'Cuotas e intereses (opcional)' : 'Pagos (opcional)'}</Text>
        <Text style={styles.groupHint}>
          {isOwe
            ? 'Con la cuota y la tasa te decimos cuándo terminas de pagar y cuánto te cuestan los intereses.'
            : 'Si acordaron pagos mensuales, te recordamos cuándo toca.'}
        </Text>
      </View>

      <AmountField
        label={isOwe ? 'Cuota mensual' : '¿Cuánto te paga al mes?'}
        value={installment}
        onChange={setInstallment}
      />

      <TextField
        label="Día de pago"
        value={dayText}
        onChangeText={(text) => {
          setDayText(text.replace(/\D/g, '').slice(0, 2));
          clearError('day');
        }}
        error={errors.day}
        placeholder="Ej: 15"
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={2}
      />

      {isOwe && (
        <>
          <TextField
            label="Tasa de interés (%)"
            value={rateText}
            onChangeText={(text) => {
              setRateText(text.replace(/[^\d,.]/g, ''));
              clearError('rate');
            }}
            error={errors.rate}
            placeholder="Ej: 1,9"
            keyboardType="decimal-pad"
            inputMode="decimal"
            maxLength={7}
            hint="Aparece en tu extracto o en el contrato del crédito."
          />
          <SegmentedControl
            segments={RATE_SEGMENTS}
            value={ratePeriod}
            onChange={setRatePeriod}
            accessibilityLabel="Tipo de tasa"
          />
        </>
      )}

      {!!preview && <Notice tone="info" message={`${preview}.`} />}
      {!!error && <Notice message={error} />}

      <Button
        title={isEditing ? 'Guardar cambios' : isOwe ? 'Guardar deuda' : 'Guardar préstamo'}
        onPress={handleSave}
        loading={saving}
      />
    </>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 2,
    marginTop: spacing.sm,
  },
  groupTitle: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
  },
  groupHint: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
});
