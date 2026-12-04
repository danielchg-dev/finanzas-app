import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { LAST_ACCOUNT_KEY } from '@/components/transaction-form';
import { goBackToTrips } from '@/components/trip-form';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { DateField } from '@/components/ui/date-field';
import { toIconName } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { useAccounts } from '@/hooks/use-accounts';
import { loadTripDetail, type TripDetail } from '@/hooks/use-trips';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** Opción para no crear el movimiento en ninguna cuenta. */
const NO_ACCOUNT = 'none';

type FieldErrors = Partial<Record<'members' | 'amount', string>>;

export default function TripSettleScreen() {
  const params = useLocalSearchParams<{ tripId: string; from?: string; to?: string; amount?: string }>();
  const { accounts, isLoading: loadingAccounts } = useAccounts();
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [from, setFrom] = useState<string | null>(params.from ?? null);
  const [to, setTo] = useState<string | null>(params.to ?? null);
  const [amount, setAmount] = useState<number | null>(params.amount ? Math.round(Number(params.amount)) || null : null);
  const [date, setDate] = useState(todayISO());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadTripDetail(params.tripId).then((loaded) => {
      setDetail(loaded);
      setIsLoading(false);
    });
  }, [params.tripId]);

  const activeAccounts = accounts.filter((account) => !account.is_archived);

  // Proponer la última cuenta usada (o la primera activa)
  useEffect(() => {
    if (accountId || !activeAccounts.length) return;
    AsyncStorage.getItem(LAST_ACCOUNT_KEY).then((saved) => {
      setAccountId((current) => current ?? (activeAccounts.find((a) => a.id === saved) ?? activeAccounts[0]).id);
    });
  }, [activeAccounts, accountId]);

  if (isLoading || loadingAccounts) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!detail) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message="No pudimos cargar el viaje. Revisa tu conexión e intenta de nuevo." />
        <Button title="Volver a viajes" variant="secondary" onPress={goBackToTrips} />
      </Screen>
    );
  }

  const { trip, members } = detail;
  const memberOptions = members.map((m) => ({ value: m.id, label: m.is_me ? 'Tú' : m.name }));
  const fromMember = members.find((m) => m.id === from);
  const toMember = members.find((m) => m.id === to);
  const involvesMe = !!fromMember?.is_me || !!toMember?.is_me;
  const withAccount = involvesMe && !!accountId && accountId !== NO_ACCOUNT;

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function handleSave() {
    const nextErrors: FieldErrors = {};
    if (!from || !to) nextErrors.members = 'Elige quién pagó y a quién.';
    else if (from === to) nextErrors.members = 'Quien paga y quien recibe deben ser personas distintas.';
    if (!amount) nextErrors.amount = 'Escribe el monto.';
    setErrors(nextErrors);
    setError(null);
    if (Object.keys(nextErrors).length || !from || !to || !amount) return;

    setSaving(true);
    const { error: saveError } = await supabase.rpc('save_trip_settlement', {
      p_trip_id: trip.id,
      p_from: from,
      p_to: to,
      p_amount: amount,
      p_occurred_on: date,
      p_account_id: withAccount ? accountId : null,
    });
    setSaving(false);
    if (saveError) {
      setError('No pudimos registrar el pago. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    if (withAccount && accountId) AsyncStorage.setItem(LAST_ACCOUNT_KEY, accountId);
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/trips/[id]', params: { id: trip.id } });
  }

  const summary =
    fromMember && toMember && fromMember.id !== toMember.id
      ? fromMember.is_me
        ? `Registra lo que le pagaste a ${toMember.name} para quedar a paz y salvo en "${trip.name}".`
        : toMember.is_me
          ? `Registra lo que ${fromMember.name} te pagó para quedar a paz y salvo en "${trip.name}".`
          : `Registra lo que ${fromMember.name} le pagó a ${toMember.name} en "${trip.name}".`
      : `Registra un pago entre las personas de "${trip.name}".`;

  return (
    <Screen edges={HEADER_EDGES}>
      <Notice tone="info" message={summary} />

      <ChipGroup
        label="¿Quién pagó?"
        options={memberOptions}
        value={from}
        onChange={(value) => {
          setFrom(value);
          clearError('members');
        }}
        error={errors.members}
      />
      <ChipGroup
        label="¿A quién le pagó?"
        options={memberOptions.filter((o) => o.value !== from)}
        value={to}
        onChange={(value) => {
          setTo(value);
          clearError('members');
        }}
      />

      <AmountField
        label="Monto"
        value={amount}
        onChange={(value) => {
          setAmount(value);
          clearError('amount');
        }}
        error={errors.amount}
        hint={params.amount ? `Para quedar a paz y salvo: ${formatMoney(Number(params.amount))}.` : undefined}
      />

      <DateField label="Fecha" value={date} onChange={setDate} shortcuts="past" />

      {involvesMe && (
        <ChipGroup
          label={fromMember?.is_me ? '¿De qué cuenta salió?' : '¿A qué cuenta llegó?'}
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
              ? `Se registra también como ${fromMember?.is_me ? 'gasto' : 'ingreso'} en esa cuenta.`
              : 'Solo queda en las cuentas del viaje; tus cuentas no cambian.'
          }
        />
      )}

      {!!error && <Notice message={error} />}

      <Button title="Registrar pago" onPress={handleSave} loading={saving} />
    </Screen>
  );
}
