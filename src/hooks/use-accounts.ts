import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { AccountType, AccountWithBalance } from '@/types/finance';

const LOAD_ERROR = 'No pudimos cargar tus cuentas. Revisa tu conexión y desliza hacia abajo para reintentar.';

/** Cuentas del usuario con su saldo. Se recargan cada vez que la pantalla vuelve a verse. */
export function useAccounts() {
  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [accountsResult, balancesResult] = await Promise.all([
      supabase.from('accounts').select('*').order('created_at'),
      supabase.from('account_balances').select('account_id, balance'),
    ]);

    if (accountsResult.error || balancesResult.error) {
      setError(LOAD_ERROR);
    } else {
      const balances = new Map(balancesResult.data.map((row) => [row.account_id, Number(row.balance ?? 0)]));
      setAccounts(
        accountsResult.data.map((account) => ({
          ...account,
          type: account.type as AccountType,
          balance: balances.get(account.id) ?? Number(account.initial_balance),
        }))
      );
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const active = accounts.filter((account) => !account.is_archived);
  const archived = accounts.filter((account) => account.is_archived);
  const totalBalance = active.reduce((sum, account) => sum + account.balance, 0);

  return { accounts, active, archived, totalBalance, isLoading, error, reload };
}
