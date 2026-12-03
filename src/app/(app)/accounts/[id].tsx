import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AccountForm, goBackToAccounts } from '@/components/account-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { confirmAction } from '@/lib/confirm';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';
import type { AccountType, AccountWithBalance } from '@/types/finance';

export default function EditAccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [account, setAccount] = useState<AccountWithBalance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'archive' | 'delete' | null>(null);

  useEffect(() => {
    (async () => {
      const [accountResult, balanceResult] = await Promise.all([
        supabase.from('accounts').select('*').eq('id', id).maybeSingle(),
        supabase.from('account_balances').select('balance').eq('account_id', id).maybeSingle(),
      ]);
      if (accountResult.data) {
        setAccount({
          ...accountResult.data,
          type: accountResult.data.type as AccountType,
          balance: Number(balanceResult.data?.balance ?? accountResult.data.initial_balance),
        });
      } else {
        setError(accountResult.error ? 'No pudimos cargar la cuenta.' : 'Esta cuenta no existe.');
      }
      setIsLoading(false);
    })();
  }, [id]);

  async function toggleArchived() {
    if (!account) return;
    const archiving = !account.is_archived;
    if (archiving) {
      const confirmed = await confirmAction({
        title: 'Archivar cuenta',
        message: 'La cuenta se ocultará de tus listas y del saldo total, pero sus movimientos se conservan.',
        confirmText: 'Archivar',
      });
      if (!confirmed) return;
    }
    setError(null);
    setBusy('archive');
    const { error: updateError } = await supabase
      .from('accounts')
      .update({ is_archived: archiving })
      .eq('id', account.id);
    setBusy(null);
    if (updateError) setError('No pudimos actualizar la cuenta. Intenta de nuevo.');
    else goBackToAccounts();
  }

  async function handleDelete() {
    if (!account) return;
    const confirmed = await confirmAction({
      title: 'Eliminar cuenta',
      message: `Se eliminará "${account.name}" para siempre. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    setError(null);
    setBusy('delete');
    const { error: deleteError } = await supabase.from('accounts').delete().eq('id', account.id);
    setBusy(null);
    if (!deleteError) {
      goBackToAccounts();
    } else if (deleteError.code === '23503') {
      // La base de datos no deja borrar cuentas con movimientos
      setError('Esta cuenta tiene movimientos. Archívala para ocultarla sin perder tu historial.');
    } else {
      setError('No pudimos eliminar la cuenta. Intenta de nuevo.');
    }
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!account) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Esta cuenta no existe.'} />
        <Button title="Volver a cuentas" variant="secondary" onPress={goBackToAccounts} />
      </Screen>
    );
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <Card style={styles.summary}>
        <IconBadge icon={toIconName(account.icon, 'wallet')} color={account.color} size={48} />
        <View style={styles.summaryText}>
          <Text style={styles.label}>Saldo actual</Text>
          <Text style={[styles.balance, account.balance < 0 && styles.negative]}>
            {formatMoney(account.balance)}
          </Text>
        </View>
      </Card>

      <AccountForm account={account} />

      <View style={styles.dangerZone}>
        {/* Junto a los botones, para que se vea aunque la pantalla esté desplazada */}
        {!!error && <Notice message={error} />}
        <Button
          title={account.is_archived ? 'Restaurar cuenta' : 'Archivar cuenta'}
          variant="secondary"
          onPress={toggleArchived}
          loading={busy === 'archive'}
          disabled={!!busy}
        />
        <Button
          title="Eliminar cuenta"
          variant="danger"
          onPress={handleDelete}
          loading={busy === 'delete'}
          disabled={!!busy}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  summaryText: {
    gap: 2,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  balance: {
    color: colors.text,
    fontSize: fontSize.title,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  negative: {
    color: colors.danger,
  },
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
