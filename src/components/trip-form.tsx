import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { DateField } from '@/components/ui/date-field';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { addDays, todayISO } from '@/lib/dates';
import { EXCHANGE_SOURCE, fetchRateToCop } from '@/lib/exchange';
import { CURRENCIES, formatDecimalInput, parseDecimalInput } from '@/lib/trips';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Trip } from '@/types/finance';

type FieldErrors = Partial<Record<'name' | 'dates' | 'rate' | 'member', string>>;

type TripFormProps = {
  /** Viaje a editar. Si no se pasa, se crea uno nuevo. */
  trip?: Trip;
  onSaved?: () => void;
};

/** Vuelve a la pantalla anterior, o a la lista de viajes si se abrió directo. */
export function goBackToTrips() {
  if (router.canGoBack()) router.back();
  else router.replace('/trips');
}

export const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c.code, label: c.code === 'COP' ? 'Pesos' : `${c.code}` }));

export function TripForm({ trip, onSaved }: TripFormProps) {
  const isEditing = !!trip;
  const [name, setName] = useState(trip?.name ?? '');
  const [destination, setDestination] = useState(trip?.destination ?? '');
  const [startDate, setStartDate] = useState(trip?.start_date ?? todayISO());
  const [endDate, setEndDate] = useState(trip?.end_date ?? addDays(todayISO(), 3));
  const [budget, setBudget] = useState<number | null>(trip?.budget ? Math.round(trip.budget) : null);
  const [currency, setCurrency] = useState(trip?.currency ?? 'COP');
  const [rateText, setRateText] = useState(trip && trip.currency !== 'COP' ? formatDecimalInput(trip.exchange_rate) : '');
  const [friendName, setFriendName] = useState('');
  const [friends, setFriends] = useState<string[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingRate, setLoadingRate] = useState(false);
  const [rateSource, setRateSource] = useState<string | null>(null);

  const isForeign = currency !== 'COP';
  const rate = isForeign ? parseDecimalInput(rateText, 4) : 1;

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function loadTodayRate(code = currency) {
    setLoadingRate(true);
    const value = await fetchRateToCop(code);
    setLoadingRate(false);
    if (value) {
      setRateText(formatDecimalInput(value));
      setRateSource(EXCHANGE_SOURCE);
      clearError('rate');
    } else {
      setErrors((prev) => ({ ...prev, rate: 'No pudimos traer la tasa de hoy. Escríbela tú (la del banco o la casa de cambio).' }));
    }
  }

  function addFriend() {
    const clean = friendName.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    const taken = [...friends, 'Yo'].some((f) => f.toLowerCase() === clean.toLowerCase());
    if (taken) {
      setErrors((prev) => ({ ...prev, member: 'Ese nombre ya está en el viaje.' }));
      return;
    }
    setFriends((prev) => [...prev, clean.slice(0, 40)]);
    setFriendName('');
    clearError('member');
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    if (!name.trim()) nextErrors.name = 'Ponle un nombre, por ejemplo "Cartagena con amigos".';
    if (endDate < startDate) nextErrors.dates = 'El regreso no puede ser antes de la salida.';
    if (isForeign && !rate) nextErrors.rate = 'Escribe cuántos pesos vale 1 ' + currency + ', por ejemplo 4100.';
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !rate) return;

    setSaving(true);
    const values = {
      name: name.trim(),
      destination: destination.trim() || null,
      start_date: startDate,
      end_date: endDate,
      budget,
      currency,
      exchange_rate: rate,
    };

    if (isEditing) {
      const { error: saveError } = await supabase.from('trips').update(values).eq('id', trip.id);
      setSaving(false);
      if (saveError) setError('No pudimos guardar los cambios. Revisa tu conexión e intenta de nuevo.');
      else onSaved?.();
      return;
    }

    const { data, error: saveError } = await supabase.from('trips').insert(values).select('id').single();
    if (saveError) {
      setSaving(false);
      setError('No pudimos crear el viaje. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    if (friends.length) {
      const { error: membersError } = await supabase
        .from('trip_members')
        .insert(friends.map((friend) => ({ trip_id: data.id, name: friend })));
      if (membersError) setError('El viaje quedó creado, pero no pudimos agregar a tus amigos. Agrégalos desde el viaje.');
    }
    setSaving(false);
    router.replace({ pathname: '/trips/[id]', params: { id: data.id } });
  }

  return (
    <>
      <TextField
        label="Nombre del viaje"
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearError('name');
        }}
        error={errors.name}
        placeholder="Ej: Cartagena con amigos"
        maxLength={60}
        autoCapitalize="sentences"
      />

      <TextField
        label="Destino (opcional)"
        value={destination}
        onChangeText={setDestination}
        placeholder="Ej: Cartagena, Colombia"
        maxLength={80}
        autoCapitalize="words"
      />

      <DateField
        label="Salida"
        value={startDate}
        onChange={(value) => {
          setStartDate(value);
          if (endDate < value) setEndDate(value);
          clearError('dates');
        }}
        shortcuts="future"
      />
      <DateField
        label="Regreso"
        value={endDate}
        onChange={(value) => {
          setEndDate(value);
          clearError('dates');
        }}
        shortcuts="none"
      />
      {!!errors.dates && <Text style={styles.error}>{errors.dates}</Text>}

      <AmountField
        label="Tu presupuesto para el viaje (opcional)"
        value={budget}
        onChange={setBudget}
        hint="Lo que piensas gastar tú, en pesos: tiquetes, hotel, comida, planes. Lo de tus amigos no cuenta."
      />

      <ChipGroup
        label="¿En qué moneda vas a gastar?"
        options={CURRENCY_OPTIONS}
        value={currency}
        onChange={(code) => {
          setCurrency(code);
          setRateSource(null);
          clearError('rate');
          if (code === 'COP') setRateText('');
          else loadTodayRate(code);
        }}
        hint={isEditing ? 'Los gastos que ya registraste conservan la tasa con la que los guardaste.' : undefined}
      />

      {isForeign && (
        <View style={styles.rateGroup}>
          <TextField
            label={`¿Cuántos pesos vale 1 ${currency}?`}
            value={rateText}
            onChangeText={(text) => {
              setRateText(text.replace(/[^\d,.]/g, ''));
              setRateSource(null);
              clearError('rate');
            }}
            error={errors.rate}
            placeholder="Ej: 4100"
            keyboardType="decimal-pad"
            inputMode="decimal"
            maxLength={12}
            hint={
              rateSource
                ? `${rateSource}. Cámbiala si tu banco o la casa de cambio te da otra.`
                : 'Usa la tasa que te dio tu banco o la casa de cambio.'
            }
          />
          <Button
            title={loadingRate ? 'Buscando la tasa…' : 'Usar la tasa de hoy'}
            variant="ghost"
            onPress={() => loadTodayRate()}
            disabled={loadingRate}
          />
          {!!rate && !!budget && (
            <Text style={styles.caption}>
              {`Tu presupuesto equivale a unos ${Math.floor(budget / rate).toLocaleString('es-CO')} ${currency}.`}
            </Text>
          )}
        </View>
      )}

      {!isEditing && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>¿Con quién viajas? (opcional)</Text>
          <Text style={styles.groupHint}>
            Si dividen gastos, agrégalos y te decimos al final quién le debe a quién. No necesitan tener la app.
          </Text>
          <View style={styles.friendRow}>
            <View style={styles.flex}>
              <TextField
                label="Nombre"
                value={friendName}
                onChangeText={(text) => {
                  setFriendName(text);
                  clearError('member');
                }}
                error={errors.member}
                placeholder="Ej: Ana"
                maxLength={40}
                autoCapitalize="words"
                onSubmitEditing={addFriend}
                returnKeyType="done"
              />
            </View>
            <Pressable
              onPress={addFriend}
              accessibilityRole="button"
              accessibilityLabel="Agregar a esta persona"
              style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
              <Ionicons name="person-add" size={20} color={colors.onPrimary} />
            </Pressable>
          </View>
          {friends.length > 0 && (
            <View style={styles.friends}>
              {friends.map((friend) => (
                <Pressable
                  key={friend}
                  onPress={() => setFriends((prev) => prev.filter((f) => f !== friend))}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar a ${friend}`}
                  style={({ pressed }) => [styles.friend, pressed && styles.pressed]}>
                  <Text style={styles.friendText}>{friend}</Text>
                  <Ionicons name="close" size={16} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      {!!error && <Notice message={error} />}

      <Button title={isEditing ? 'Guardar cambios' : 'Crear viaje'} onPress={handleSave} loading={saving} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.caption,
    marginTop: -spacing.sm,
  },
  rateGroup: {
    gap: spacing.xs,
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
  group: {
    gap: spacing.sm,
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
    marginTop: -spacing.xs,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  addButton: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  pressed: {
    opacity: 0.7,
  },
  friends: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  friend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  friendText: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
});
