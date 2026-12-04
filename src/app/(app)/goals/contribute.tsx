import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { goBackToGoals } from '@/components/goal-form';
import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { toGoal } from '@/hooks/use-goals';
import { showMessage } from '@/lib/confirm';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { getGoalStatus, goalRemaining, monthlyNeeded } from '@/lib/goals';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';
import type { SavingsGoal } from '@/types/finance';

export default function ContributeScreen() {
  const { goalId, kind } = useLocalSearchParams<{ goalId: string; kind?: string }>();
  const isWithdraw = kind === 'withdraw';
  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('goal_summaries')
      .select('*')
      .eq('id', goalId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setGoal(toGoal(data));
        else setError('No encontramos esta meta.');
        setIsLoading(false);
      });
  }, [goalId]);

  async function handleSave() {
    if (!goal) return;
    if (!amount) {
      setAmountError('Escribe el monto.');
      return;
    }
    if (isWithdraw && amount > goal.saved) {
      setAmountError(`Solo tienes ${formatMoney(goal.saved)} en esta meta.`);
      return;
    }
    setAmountError(null);
    setError(null);
    setSaving(true);
    const { error: saveError } = await supabase.from('goal_contributions').insert({
      goal_id: goal.id,
      amount: isWithdraw ? -amount : amount,
      occurred_on: date,
      note: note.trim() || null,
    });
    setSaving(false);

    if (saveError?.hint === 'goal_negative_balance') {
      setAmountError('Es más de lo que tienes en esta meta. Puede que la hayas cambiado desde otro dispositivo.');
      return;
    }
    if (saveError) {
      setError('No pudimos guardarlo. Revisa tu conexión e intenta de nuevo.');
      return;
    }

    const justCompleted = !isWithdraw && goal.saved < goal.target_amount && goal.saved + amount >= goal.target_amount;
    if (justCompleted) {
      await showMessage('¡Cumpliste tu meta! 🎉', `Ya tienes ${formatMoney(goal.saved + amount)} para "${goal.name}".`);
    }
    goBackToGoals();
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!goal) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'No encontramos esta meta.'} />
        <Button title="Volver a metas" variant="secondary" onPress={goBackToGoals} />
      </Screen>
    );
  }

  const today = todayISO();
  const remaining = goalRemaining(goal.saved, goal.target_amount);
  const status = getGoalStatus(goal, today);
  let info = `Llevas ${formatMoney(goal.saved)} de ${formatMoney(goal.target_amount)} para "${goal.name}".`;
  if (isWithdraw) {
    info = `Tienes ${formatMoney(goal.saved)} apartados para "${goal.name}".`;
  } else if (goal.target_date && (status === 'on_track' || status === 'behind')) {
    info += ` Para llegar a tiempo, aparta ${formatMoney(monthlyNeeded(remaining, today, goal.target_date))} al mes.`;
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <Stack.Screen options={{ title: isWithdraw ? 'Retirar de la meta' : 'Aportar a la meta' }} />

      <Notice tone="info" message={info} />

      <AmountField
        label={isWithdraw ? '¿Cuánto sacas?' : '¿Cuánto apartas?'}
        value={amount}
        onChange={(value) => {
          setAmount(value);
          if (amountError) setAmountError(null);
        }}
        error={amountError}
        hint={
          !isWithdraw && remaining > 0 && amount && amount >= remaining
            ? 'Con esto cumples la meta.'
            : undefined
        }
      />

      <DateField label="Fecha" value={date} onChange={setDate} />

      <TextField
        label="Nota (opcional)"
        value={note}
        onChangeText={setNote}
        placeholder={isWithdraw ? 'Ej: Pagué los tiquetes' : 'Ej: Prima de diciembre'}
        maxLength={280}
        autoCapitalize="sentences"
      />

      {!!error && <Notice message={error} />}

      <Button title={isWithdraw ? 'Retirar' : 'Guardar aporte'} onPress={handleSave} loading={saving} />
    </Screen>
  );
}
