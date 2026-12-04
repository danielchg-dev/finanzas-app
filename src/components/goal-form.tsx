import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { ColorPicker } from '@/components/ui/color-picker';
import { DateField } from '@/components/ui/date-field';
import { toIconName, type IconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { GOAL_ICONS, IconPicker } from '@/components/ui/icon-picker';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { formatShortDate, todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { goalRemaining, monthlyNeeded, monthsLeft, targetDateIn } from '@/lib/goals';
import { supabase } from '@/lib/supabase';
import { accentColors, colors, fontSize, spacing } from '@/theme';
import type { SavingsGoal } from '@/types/finance';

type DateMode = 'none' | '3' | '6' | '12' | 'custom';

const DATE_OPTIONS = [
  { value: 'none', label: 'Sin fecha' },
  { value: '3', label: 'En 3 meses' },
  { value: '6', label: 'En 6 meses' },
  { value: '12', label: 'En 1 año' },
  { value: 'custom', label: 'Otra fecha', icon: 'calendar-outline' },
] as const;

type FieldErrors = Partial<Record<'name' | 'target' | 'initial', string>>;

type GoalFormProps = {
  /** Meta a editar. Si no se pasa, se crea una nueva. */
  goal?: SavingsGoal;
  /** Al terminar de editar (en la pantalla de la meta). */
  onSaved?: () => void;
};

/** Vuelve a la pantalla anterior, o a la lista de metas si se abrió directo. */
export function goBackToGoals() {
  if (router.canGoBack()) router.back();
  else router.replace('/goals');
}

export function GoalForm({ goal, onSaved }: GoalFormProps) {
  const isEditing = !!goal;
  const today = todayISO();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState<number | null>(goal ? Math.round(goal.target_amount) : null);
  const [initial, setInitial] = useState<number | null>(null);
  const [dateMode, setDateMode] = useState<DateMode>(goal ? (goal.target_date ? 'custom' : 'none') : '6');
  const [customDate, setCustomDate] = useState(goal?.target_date ?? targetDateIn(today, 12));
  const [icon, setIcon] = useState<IconName>(toIconName(goal?.icon, 'trophy'));
  const [color, setColor] = useState(goal?.color ?? accentColors[0]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const targetDate =
    dateMode === 'none' ? null : dateMode === 'custom' ? customDate : targetDateIn(today, Number(dateMode));
  const saved = goal?.saved ?? initial ?? 0;
  const remaining = target ? goalRemaining(saved, target) : 0;

  // Cuánto tocaría ahorrar al mes con lo que lleva escrito, para decidir la fecha
  let dateHint: string | undefined;
  if (targetDate && targetDate <= today) {
    dateHint = 'Elige una fecha que aún no haya pasado.';
  } else if (targetDate && remaining > 0) {
    const months = monthsLeft(today, targetDate);
    dateHint = `Hasta el ${formatShortDate(targetDate)}: tendrías que ahorrar ${formatMoney(monthlyNeeded(remaining, today, targetDate))} al mes${months > 1 ? ` durante ${months} meses` : ''}.`;
  } else if (targetDate) {
    dateHint = `Hasta el ${formatShortDate(targetDate)}.`;
  }

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    const trimmed = name.trim();
    if (!trimmed) nextErrors.name = 'Ponle un nombre, por ejemplo "Viaje a Cartagena".';
    if (!target) nextErrors.target = 'Escribe cuánto quieres ahorrar.';
    if (!isEditing && initial && target && initial > target) {
      nextErrors.initial = 'Es más de lo que quieres ahorrar: ajusta la meta o este monto.';
    }
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !target) return;
    if (targetDate && targetDate <= today && targetDate !== goal?.target_date) {
      setError('La fecha de la meta debe ser futura.');
      return;
    }

    setSaving(true);
    const values = { name: trimmed, target_amount: target, target_date: targetDate, icon, color };

    if (isEditing) {
      const { error: saveError } = await supabase.from('savings_goals').update(values).eq('id', goal.id);
      setSaving(false);
      if (saveError) setError('No pudimos guardar los cambios. Revisa tu conexión e intenta de nuevo.');
      else onSaved?.();
      return;
    }

    const { data, error: saveError } = await supabase.from('savings_goals').insert(values).select('id').single();
    if (!saveError && initial) {
      // Lo que ya tenía ahorrado entra como primer aporte
      const { error: contributionError } = await supabase
        .from('goal_contributions')
        .insert({ goal_id: data.id, amount: initial, occurred_on: today, note: 'Lo que ya tenía ahorrado' });
      if (contributionError) {
        setSaving(false);
        setError('Creamos la meta, pero no pudimos guardar lo que ya tenías ahorrado. Agrégalo como un aporte.');
        router.replace({ pathname: '/goals/[id]', params: { id: data.id } });
        return;
      }
    }
    setSaving(false);

    if (saveError) setError('No pudimos crear la meta. Revisa tu conexión e intenta de nuevo.');
    else router.replace({ pathname: '/goals/[id]', params: { id: data.id } });
  }

  return (
    <>
      {!isEditing && (
        <View style={styles.preview}>
          <IconBadge icon={icon} color={color} size={56} />
          <Text style={styles.previewName} numberOfLines={1}>
            {name.trim() || 'Nueva meta'}
          </Text>
        </View>
      )}

      <TextField
        label="¿Para qué ahorras?"
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearError('name');
        }}
        error={errors.name}
        placeholder="Ej: Viaje, fondo de emergencia, moto"
        maxLength={60}
        autoCapitalize="sentences"
      />

      <AmountField
        label="¿Cuánto necesitas?"
        value={target}
        onChange={(value) => {
          setTarget(value);
          clearError('target');
        }}
        error={errors.target}
      />

      {!isEditing && (
        <AmountField
          label="¿Ya tienes algo ahorrado? (opcional)"
          value={initial}
          onChange={(value) => {
            setInitial(value);
            clearError('initial');
          }}
          error={errors.initial}
          hint="Lo sumamos como tu primer aporte."
        />
      )}

      <ChipGroup
        label="¿Para cuándo?"
        options={DATE_OPTIONS}
        value={dateMode}
        onChange={setDateMode}
        hint={dateMode === 'custom' ? undefined : dateHint}
      />
      {dateMode === 'custom' && (
        <DateField label="Fecha de la meta" value={customDate} onChange={setCustomDate} shortcuts="none" hint={dateHint} />
      )}

      <ColorPicker label="Color" value={color} onChange={setColor} />
      <IconPicker label="Ícono" value={icon} color={color} onChange={setIcon} icons={GOAL_ICONS} />

      {/* Junto al botón, porque la cuadrícula de íconos deja los campos fuera de la vista */}
      {!!error && <Notice message={error} />}
      {!error && Object.values(errors).some(Boolean) && <Notice message="Revisa los campos marcados arriba." />}

      <Button title={isEditing ? 'Guardar cambios' : 'Crear meta'} onPress={handleSave} loading={saving} />
    </>
  );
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
