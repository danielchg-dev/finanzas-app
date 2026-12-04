import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { GOAL_STATUS_COLORS } from '@/components/goal-card';
import { goBackToGoals, GoalForm } from '@/components/goal-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { Notice } from '@/components/ui/notice';
import { ProgressBar } from '@/components/ui/progress-bar';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { toGoal } from '@/hooks/use-goals';
import { confirmAction } from '@/lib/confirm';
import { formatDayLabel, todayISO } from '@/lib/dates';
import { formatMoney, formatPercent } from '@/lib/format';
import { describeGoalPlan, getGoalStatus, goalPercent, goalRemaining, GOAL_STATUS_LABELS } from '@/lib/goals';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';
import type { GoalContribution, SavingsGoal } from '@/types/finance';

type Busy = 'archive' | 'delete' | `contribution-${string}` | null;

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [contributions, setContributions] = useState<GoalContribution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const [{ data, error: loadError }, { data: rows }] = await Promise.all([
      supabase.from('goal_summaries').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('goal_contributions')
        .select('*')
        .eq('goal_id', id)
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);
    if (data) setGoal(toGoal(data));
    else setError(loadError ? 'No pudimos cargar la meta.' : 'Esta meta no existe.');
    setContributions((rows ?? []).map((row) => ({ ...row, amount: Number(row.amount) })));
    setIsLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleDeleteContribution(contribution: GoalContribution) {
    const isDeposit = contribution.amount > 0;
    const confirmed = await confirmAction({
      title: isDeposit ? 'Eliminar aporte' : 'Eliminar retiro',
      message: `Se eliminará el ${isDeposit ? 'aporte' : 'retiro'} de ${formatMoney(Math.abs(contribution.amount))} del ${formatDayLabel(contribution.occurred_on).toLowerCase()}.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy(`contribution-${contribution.id}`);
    const { error: deleteError } = await supabase.from('goal_contributions').delete().eq('id', contribution.id);
    setBusy(null);
    if (deleteError?.hint === 'goal_negative_balance') {
      setError('No puedes eliminar este aporte: ya retiraste parte de esa plata. Elimina primero el retiro.');
    } else if (deleteError) {
      setError('No pudimos eliminarlo. Intenta de nuevo.');
    } else {
      await load();
    }
  }

  async function handleToggleArchive() {
    if (!goal) return;
    setError(null);
    setBusy('archive');
    const { error: updateError } = await supabase
      .from('savings_goals')
      .update({ is_archived: !goal.is_archived })
      .eq('id', goal.id);
    setBusy(null);
    if (updateError) setError('No pudimos actualizar la meta. Intenta de nuevo.');
    else await load();
  }

  async function handleDelete() {
    if (!goal) return;
    const confirmed = await confirmAction({
      title: 'Eliminar meta',
      message: `Se eliminará "${goal.name}" con todos sus aportes. Tus cuentas no cambian. Esto no se puede deshacer.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy('delete');
    const { error: deleteError } = await supabase.from('savings_goals').delete().eq('id', goal.id);
    setBusy(null);
    if (deleteError) setError('No pudimos eliminar la meta. Intenta de nuevo.');
    else goBackToGoals();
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
        <Notice message={error ?? 'Esta meta no existe.'} />
        <Button title="Volver a metas" variant="secondary" onPress={goBackToGoals} />
      </Screen>
    );
  }

  const today = todayISO();
  const status = getGoalStatus(goal, today);
  const percent = goalPercent(goal.saved, goal.target_amount);
  const remaining = goalRemaining(goal.saved, goal.target_amount);
  const thisMonth = contributions
    .filter((c) => c.occurred_on.slice(0, 7) === today.slice(0, 7))
    .reduce((sum, c) => sum + c.amount, 0);
  const contribute = (kind: 'deposit' | 'withdraw') =>
    router.push({ pathname: '/goals/contribute', params: { goalId: goal.id, kind } });

  return (
    <Screen edges={HEADER_EDGES}>
      <Card style={styles.hero}>
        <View style={styles.heroHeader}>
          <IconBadge icon={toIconName(goal.icon, 'trophy')} color={goal.color} size={48} />
          <View style={styles.heroTitles}>
            <Text style={styles.name} numberOfLines={2}>
              {goal.name}
            </Text>
            <Text style={[styles.status, { color: GOAL_STATUS_COLORS[status] }]}>
              {goal.is_archived ? 'Archivada' : GOAL_STATUS_LABELS[status]}
            </Text>
          </View>
        </View>

        <View style={styles.amounts}>
          <Text style={styles.saved}>{formatMoney(goal.saved)}</Text>
          <Text style={styles.target}>de {formatMoney(goal.target_amount)}</Text>
        </View>
        <ProgressBar
          percent={percent}
          color={status === 'completed' ? colors.success : goal.color}
          height={10}
          accessibilityLabel={`Avance de la meta: ${formatPercent(percent)}`}
        />
        <Text style={styles.caption}>
          {remaining > 0
            ? `${formatPercent(percent)} · te faltan ${formatMoney(remaining)}`
            : `${formatPercent(percent)} · ¡lo lograste!`}
        </Text>
        {/* Sin fecha (o ya cumplida) la frase repetiría lo que falta */}
        {status !== 'completed' && status !== 'no_date' && (
          <Text style={styles.plan}>{describeGoalPlan(goal, today)}.</Text>
        )}
        {thisMonth !== 0 && (
          <Text style={styles.caption}>
            {thisMonth > 0
              ? `Este mes has apartado ${formatMoney(thisMonth)}.`
              : `Este mes has sacado ${formatMoney(-thisMonth)}.`}
          </Text>
        )}

        {!goal.is_archived && (
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button title="Aportar" onPress={() => contribute('deposit')} disabled={!!busy} />
            </View>
            <View style={styles.flex}>
              <Button
                title="Retirar"
                variant="secondary"
                onPress={() => contribute('withdraw')}
                disabled={!!busy || goal.saved <= 0}
              />
            </View>
          </View>
        )}
      </Card>

      {!!error && <Notice message={error} />}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Aportes y retiros</Text>
        {contributions.length === 0 ? (
          <Card>
            <Text style={styles.empty}>Aún no has aportado a esta meta. Empieza con lo que puedas: todo suma.</Text>
          </Card>
        ) : (
          <Card flush>
            {contributions.map((c, index) => {
              const isDeposit = c.amount > 0;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => handleDeleteContribution(c)}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`${isDeposit ? 'Aporte' : 'Retiro'} de ${formatMoney(Math.abs(c.amount))}, ${formatDayLabel(c.occurred_on)}. Toca para eliminar.`}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                  <View style={styles.rowTexts}>
                    <Text style={styles.rowTitle}>{formatDayLabel(c.occurred_on)}</Text>
                    {!!c.note && (
                      <Text style={styles.rowNote} numberOfLines={1}>
                        {c.note}
                      </Text>
                    )}
                  </View>
                  {busy === `contribution-${c.id}` ? (
                    <ActivityIndicator color={colors.textMuted} />
                  ) : (
                    <Text style={[styles.rowAmount, { color: isDeposit ? colors.success : colors.danger }]}>
                      {isDeposit ? '+' : '-'}
                      {formatMoney(Math.abs(c.amount))}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </Card>
        )}
        {contributions.length > 0 && <Text style={styles.hint}>Toca un aporte o retiro para eliminarlo.</Text>}
      </View>

      {editing ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Editar meta</Text>
          <GoalForm
            goal={goal}
            onSaved={() => {
              setEditing(false);
              load();
            }}
          />
          <Button title="Cancelar" variant="ghost" onPress={() => setEditing(false)} />
        </View>
      ) : (
        <View style={styles.dangerZone}>
          <Button title="Editar meta" variant="secondary" onPress={() => setEditing(true)} disabled={!!busy} />
          <Button
            title={goal.is_archived ? 'Desarchivar' : 'Archivar'}
            variant="secondary"
            onPress={handleToggleArchive}
            loading={busy === 'archive'}
            disabled={!!busy}
          />
          <Button
            title="Eliminar meta"
            variant="danger"
            onPress={handleDelete}
            loading={busy === 'delete'}
            disabled={!!busy}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  hero: {
    gap: spacing.sm,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  heroTitles: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
  status: {
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  amounts: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  saved: {
    color: colors.text,
    fontSize: fontSize.title - 2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  target: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
  plan: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  section: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  empty: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
  rowNote: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  rowAmount: {
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    marginLeft: spacing.xs,
  },
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
