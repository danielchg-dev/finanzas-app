import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { budgetColor, tripStatusColor } from '@/components/trip-card';
import { goBackToTrips, TripForm } from '@/components/trip-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconBadge } from '@/components/ui/icon-badge';
import { Notice } from '@/components/ui/notice';
import { ProgressBar } from '@/components/ui/progress-bar';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { loadTripDetail, type TripDetail } from '@/hooks/use-trips';
import { confirmAction } from '@/lib/confirm';
import { formatDayLabel, todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import {
  budgetPlan,
  describeBudgetPlan,
  describeTripStatus,
  formatCurrency,
  formatTripDates,
  getTripStatus,
  memberBalances,
  simplifyDebts,
  spentByCategory,
  tripCategory,
  type Transfer,
} from '@/lib/trips';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { TripExpense, TripMember, TripSettlement } from '@/types/finance';

type Busy = 'archive' | 'delete' | 'member' | `member-${string}` | `settlement-${string}` | null;
type Scope = 'mine' | 'group';

/** Cómo se dice una transferencia, hablándole al usuario de tú. */
function describeTransfer(from: TripMember | undefined, to: TripMember | undefined, past = false) {
  const fromName = from?.name ?? 'Alguien';
  const toName = to?.name ?? 'alguien';
  if (from?.is_me) return past ? `Le pagaste a ${toName}` : `Le pagas a ${toName}`;
  if (to?.is_me) return past ? `${fromName} te pagó` : `${fromName} te paga`;
  return past ? `${fromName} le pagó a ${toName}` : `${fromName} le paga a ${toName}`;
}

function describeBalance(member: TripMember, balance: number) {
  const value = Math.round(balance);
  if (Math.abs(value) < 1) return { text: 'A paz y salvo', color: colors.textMuted };
  if (value > 0) return { text: `${member.is_me ? 'Te deben' : 'Le deben'} ${formatMoney(value)}`, color: colors.success };
  return { text: `${member.is_me ? 'Debes' : 'Debe'} ${formatMoney(-value)}`, color: colors.danger };
}

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [editing, setEditing] = useState(false);
  const [scope, setScope] = useState<Scope>('mine');
  const [memberName, setMemberName] = useState('');
  const [memberError, setMemberError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const loaded = await loadTripDetail(id);
    if (loaded) {
      setDetail(loaded);
      setError(null);
    } else {
      setError('No pudimos cargar el viaje. Revisa tu conexión e intenta de nuevo.');
    }
    setIsLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!detail) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Este viaje no existe.'} />
        <Button title="Volver a viajes" variant="secondary" onPress={goBackToTrips} />
      </Screen>
    );
  }

  const { trip, members, expenses, shares, settlements } = detail;
  const today = todayISO();
  const status = getTripStatus(trip, today);
  const plan = budgetPlan(trip, trip.my_spent, today);
  const me = members.find((m) => m.is_me);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const isGroup = members.length > 1;
  const balances = memberBalances(
    members.map((m) => m.id),
    expenses,
    shares,
    settlements
  );
  const transfers = simplifyDebts(balances);
  const byCategory = spentByCategory(expenses, shares, scope === 'mine' && me ? me.id : null);
  const categoryTotal = byCategory.reduce((sum, c) => sum + c.total, 0);
  const myShareOf = new Map(shares.filter((s) => s.member_id === me?.id).map((s) => [s.expense_id, s.amount]));
  const usedMembers = new Set([
    ...expenses.map((e) => e.paid_by),
    ...shares.map((s) => s.member_id),
    ...settlements.flatMap((s) => [s.from_member, s.to_member]),
  ]);

  // Gastos agrupados por día, del más reciente al más antiguo
  const days: { day: string; items: TripExpense[] }[] = [];
  for (const expense of expenses) {
    const last = days[days.length - 1];
    if (last?.day === expense.occurred_on) last.items.push(expense);
    else days.push({ day: expense.occurred_on, items: [expense] });
  }

  const addExpense = () => router.push({ pathname: '/trips/expense', params: { tripId: trip.id } });
  const settle = (transfer?: Transfer) =>
    router.push({
      pathname: '/trips/settle',
      params: transfer
        ? { tripId: trip.id, from: transfer.from, to: transfer.to, amount: String(transfer.amount) }
        : { tripId: trip.id },
    });

  async function handleAddMember() {
    const clean = memberName.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setMemberError('Escribe el nombre.');
      return;
    }
    setMemberError(null);
    setBusy('member');
    const { error: insertError } = await supabase.from('trip_members').insert({ trip_id: trip.id, name: clean.slice(0, 40) });
    setBusy(null);
    if (insertError?.code === '23505') setMemberError('Ya hay alguien con ese nombre en el viaje.');
    else if (insertError) setMemberError('No pudimos agregarlo. Intenta de nuevo.');
    else {
      setMemberName('');
      await load();
    }
  }

  async function handleRemoveMember(member: TripMember) {
    if (usedMembers.has(member.id)) {
      setError(`No puedes quitar a ${member.name}: tiene gastos o pagos en el viaje. Cámbialos o elimínalos primero.`);
      return;
    }
    const confirmed = await confirmAction({
      title: 'Quitar del viaje',
      message: `¿Quitar a ${member.name} del viaje?`,
      confirmText: 'Quitar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy(`member-${member.id}`);
    const { error: deleteError } = await supabase.from('trip_members').delete().eq('id', member.id);
    setBusy(null);
    if (deleteError?.code === '23503') {
      setError(`No puedes quitar a ${member.name}: tiene gastos o pagos en el viaje.`);
    } else if (deleteError) {
      setError('No pudimos quitarlo. Intenta de nuevo.');
    } else {
      await load();
    }
  }

  async function handleDeleteSettlement(settlement: TripSettlement) {
    const label = describeTransfer(memberById.get(settlement.from_member), memberById.get(settlement.to_member), true);
    const confirmed = await confirmAction({
      title: 'Eliminar pago',
      message: `Se eliminará "${label} ${formatMoney(settlement.amount)}" (${formatDayLabel(settlement.occurred_on).toLowerCase()}).${
        settlement.transaction_id ? ' También se borra el movimiento que creó en tu cuenta.' : ''
      }`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy(`settlement-${settlement.id}`);
    const { error: deleteError } = await supabase.rpc('delete_trip_settlement', { p_settlement_id: settlement.id });
    setBusy(null);
    if (deleteError) setError('No pudimos eliminar el pago. Intenta de nuevo.');
    else await load();
  }

  async function handleToggleArchive() {
    setError(null);
    setBusy('archive');
    const { error: updateError } = await supabase.from('trips').update({ is_archived: !trip.is_archived }).eq('id', trip.id);
    setBusy(null);
    if (updateError) setError('No pudimos actualizar el viaje. Intenta de nuevo.');
    else await load();
  }

  async function handleDelete() {
    const confirmed = await confirmAction({
      title: 'Eliminar viaje',
      message: `Se eliminará "${trip.name}" con sus gastos y las cuentas entre amigos. Los movimientos que se registraron en tus cuentas se conservan. Esto no se puede deshacer.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy('delete');
    const { error: deleteError } = await supabase.from('trips').delete().eq('id', trip.id);
    setBusy(null);
    if (deleteError) setError('No pudimos eliminar el viaje. Intenta de nuevo.');
    else goBackToTrips();
  }

  const subtitle = [trip.destination, formatTripDates(trip)].filter(Boolean).join(' · ');

  return (
    <Screen edges={HEADER_EDGES} onRefresh={load}>
      <Card style={styles.hero}>
        <View style={styles.heroHeader}>
          <IconBadge icon="airplane" color={tripStatusColor(status)} size={48} />
          <View style={styles.heroTitles}>
            <Text style={styles.name} numberOfLines={2}>
              {trip.name}
            </Text>
            <Text style={styles.caption}>{subtitle}</Text>
          </View>
        </View>

        <Text style={[styles.status, { color: tripStatusColor(status) }]}>
          {trip.is_archived ? 'Archivado' : describeTripStatus(status)}
        </Text>

        <Text style={styles.label}>{isGroup ? 'Tu parte de los gastos' : 'Llevas gastado'}</Text>
        <View style={styles.amounts}>
          <Text style={styles.balance}>{formatMoney(trip.my_spent)}</Text>
          {!!trip.budget && <Text style={styles.total}>de {formatMoney(trip.budget)}</Text>}
        </View>
        {plan && (
          <>
            <ProgressBar
              percent={Math.min(plan.percent, 100)}
              color={budgetColor(plan.percent)}
              height={10}
              accessibilityLabel={`Presupuesto usado: ${Math.round(plan.percent)} %`}
            />
            <Text style={[styles.plan, plan.remaining < 0 && { color: colors.danger }]}>{describeBudgetPlan(plan)}.</Text>
          </>
        )}
        {isGroup && (
          <Text style={styles.caption}>{`Entre todos llevan ${formatMoney(trip.group_spent)} · ${members.length} personas`}</Text>
        )}
        {trip.currency !== 'COP' && (
          <Text style={styles.caption}>{`Tasa del viaje: 1 ${trip.currency} = ${formatMoney(trip.exchange_rate)}`}</Text>
        )}

        {!trip.is_archived && (
          <View style={styles.actions}>
            <Button title="Agregar gasto" onPress={addExpense} disabled={!!busy} />
            {isGroup && (
              <Button title="Registrar pago entre ustedes" variant="secondary" onPress={() => settle()} disabled={!!busy} />
            )}
          </View>
        )}
      </Card>

      <Notice
        tone="info"
        message="Lo de este viaje no cuenta en tus presupuestos del mes. Los gastos que pagas tú con una cuenta sí bajan su saldo."
      />

      {!!error && <Notice message={error} />}

      {isGroup && expenses.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Cuentas entre ustedes</Text>
          <Card flush>
            {members.map((member, index) => {
              const info = describeBalance(member, balances.get(member.id) ?? 0);
              return (
                <View key={member.id} style={[styles.row, index > 0 && styles.divider]}>
                  <Text style={styles.rowTitle}>{member.is_me ? 'Tú' : member.name}</Text>
                  <Text style={[styles.rowValue, { color: info.color }]}>{info.text}</Text>
                </View>
              );
            })}
          </Card>

          {transfers.length === 0 ? (
            <Text style={styles.hint}>Todos están a paz y salvo. 🎉</Text>
          ) : (
            <>
              <Text style={styles.subTitle}>Para quedar a paz y salvo</Text>
              <Card flush>
                {transfers.map((transfer, index) => (
                  <Pressable
                    key={`${transfer.from}-${transfer.to}`}
                    onPress={() => settle(transfer)}
                    disabled={!!busy || trip.is_archived}
                    accessibilityRole="button"
                    accessibilityLabel={`${describeTransfer(memberById.get(transfer.from), memberById.get(transfer.to))} ${formatMoney(transfer.amount)}. Toca para registrar el pago.`}
                    style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                    <Ionicons name="swap-horizontal" size={20} color={colors.info} />
                    <Text style={[styles.rowTitle, styles.flex]}>
                      {describeTransfer(memberById.get(transfer.from), memberById.get(transfer.to))}
                    </Text>
                    <Text style={styles.rowAmount}>{formatMoney(transfer.amount)}</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
                  </Pressable>
                ))}
              </Card>
              <Text style={styles.hint}>Cuando alguien pague, tócalo para registrarlo.</Text>
            </>
          )}
        </View>
      )}

      {settlements.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pagos entre ustedes</Text>
          <Card flush>
            {settlements.map((settlement, index) => {
              const label = describeTransfer(
                memberById.get(settlement.from_member),
                memberById.get(settlement.to_member),
                true
              );
              return (
                <Pressable
                  key={settlement.id}
                  onPress={() => handleDeleteSettlement(settlement)}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} ${formatMoney(settlement.amount)}, ${formatDayLabel(settlement.occurred_on)}. Toca para eliminar.`}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                  <View style={styles.rowTexts}>
                    <Text style={styles.rowTitle}>{label}</Text>
                    <Text style={styles.rowNote}>{formatDayLabel(settlement.occurred_on)}</Text>
                  </View>
                  {busy === `settlement-${settlement.id}` ? (
                    <ActivityIndicator color={colors.textMuted} />
                  ) : (
                    <Text style={styles.rowAmount}>{formatMoney(settlement.amount)}</Text>
                  )}
                </Pressable>
              );
            })}
          </Card>
          <Text style={styles.hint}>Toca un pago para eliminarlo.</Text>
        </View>
      )}

      {expenses.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>En qué se fue la plata</Text>
          {isGroup && (
            <SegmentedControl
              accessibilityLabel="Ver gastos"
              segments={[
                { value: 'mine', label: 'Tu parte', color: colors.primary, softColor: colors.successSoft },
                { value: 'group', label: 'Todo el grupo', color: colors.info, softColor: colors.infoSoft },
              ]}
              value={scope}
              onChange={setScope}
            />
          )}
          <Card style={styles.categories}>
            {byCategory.length === 0 ? (
              <Text style={styles.empty}>Aún no tienes parte en ningún gasto.</Text>
            ) : (
              byCategory.map((item) => {
                const category = tripCategory(item.category);
                const percent = categoryTotal ? (item.total / categoryTotal) * 100 : 0;
                return (
                  <View key={item.category} style={styles.categoryRow}>
                    <View style={styles.categoryHeader}>
                      <Ionicons name={category.icon} size={16} color={colors.textMuted} />
                      <Text style={[styles.rowTitle, styles.flex]}>{category.label}</Text>
                      <Text style={styles.rowAmount}>{formatMoney(item.total)}</Text>
                    </View>
                    <ProgressBar percent={percent} color={scope === 'mine' ? colors.primary : colors.info} height={6} />
                  </View>
                );
              })
            )}
          </Card>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Gastos</Text>
        {expenses.length === 0 ? (
          <Card>
            <Text style={styles.empty}>
              {isGroup
                ? 'Anota cada gasto con quién lo pagó y entre quiénes se divide. Al final te decimos quién le debe a quién.'
                : 'Anota tiquetes, hotel, comida y planes para ver cuánto llevas frente a tu presupuesto.'}
            </Text>
          </Card>
        ) : (
          days.map(({ day, items }) => (
            <View key={day} style={styles.day}>
              <Text style={styles.dayTitle}>{formatDayLabel(day)}</Text>
              <Card flush>
                {items.map((expense, index) => {
                  const category = tripCategory(expense.category);
                  const payer = memberById.get(expense.paid_by);
                  const myShare = myShareOf.get(expense.id) ?? 0;
                  const details = [
                    isGroup ? (payer?.is_me ? 'Pagaste tú' : `Pagó ${payer?.name ?? '—'}`) : null,
                    expense.currency !== 'COP' ? formatCurrency(expense.amount, expense.currency) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <Pressable
                      key={expense.id}
                      onPress={() =>
                        router.push({ pathname: '/trips/expense', params: { tripId: trip.id, expenseId: expense.id } })
                      }
                      disabled={!!busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${expense.description}, ${formatMoney(expense.amount_cop)}. ${details}. Toca para editar.`}
                      style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                      <IconBadge icon={category.icon} color={colors.info} size={36} />
                      <View style={styles.rowTexts}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {expense.description}
                        </Text>
                        <Text style={styles.rowNote} numberOfLines={1}>
                          {details || category.label}
                        </Text>
                      </View>
                      <View style={styles.rowEnd}>
                        <Text style={styles.rowAmount}>{formatMoney(expense.amount_cop)}</Text>
                        {isGroup && (
                          <Text style={styles.rowNote}>{myShare > 0 ? `Tu parte ${formatMoney(myShare)}` : 'Sin parte tuya'}</Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </Card>
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Quiénes viajan</Text>
        <View style={styles.members}>
          {members.map((member) =>
            member.is_me ? (
              <View key={member.id} style={styles.member}>
                <Text style={styles.memberText}>Tú</Text>
              </View>
            ) : (
              <Pressable
                key={member.id}
                onPress={() => handleRemoveMember(member)}
                disabled={!!busy}
                accessibilityRole="button"
                accessibilityLabel={`Quitar a ${member.name}`}
                style={({ pressed }) => [styles.member, pressed && styles.pressed]}>
                <Text style={styles.memberText}>{member.name}</Text>
                {busy === `member-${member.id}` ? (
                  <ActivityIndicator size="small" color={colors.textMuted} />
                ) : (
                  <Ionicons name="close" size={16} color={colors.textMuted} />
                )}
              </Pressable>
            )
          )}
        </View>
        {!trip.is_archived && (
          <View style={styles.addMember}>
            <View style={styles.flex}>
              <TextField
                label="Agregar a alguien"
                value={memberName}
                onChangeText={(text) => {
                  setMemberName(text);
                  setMemberError(null);
                }}
                error={memberError}
                placeholder="Ej: Ana"
                maxLength={40}
                autoCapitalize="words"
                onSubmitEditing={handleAddMember}
                returnKeyType="done"
              />
            </View>
            <Pressable
              onPress={handleAddMember}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel="Agregar a esta persona al viaje"
              style={({ pressed }) => [styles.addButton, pressed && styles.addPressed]}>
              {busy === 'member' ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Ionicons name="person-add" size={20} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>
        )}
        <Text style={styles.hint}>No necesitan tener la app. Toca un nombre para quitarlo del viaje.</Text>
      </View>

      {editing ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Editar viaje</Text>
          <TripForm
            trip={trip}
            onSaved={() => {
              setEditing(false);
              load();
            }}
          />
          <Button title="Cancelar" variant="ghost" onPress={() => setEditing(false)} />
        </View>
      ) : (
        <View style={styles.dangerZone}>
          <Button title="Editar viaje" variant="secondary" onPress={() => setEditing(true)} disabled={!!busy} />
          <Button
            title={trip.is_archived ? 'Desarchivar' : 'Archivar'}
            variant="secondary"
            onPress={handleToggleArchive}
            loading={busy === 'archive'}
            disabled={!!busy}
          />
          <Button title="Eliminar viaje" variant="danger" onPress={handleDelete} loading={busy === 'delete'} disabled={!!busy} />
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
    fontSize: fontSize.caption + 1,
    fontWeight: '700',
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  amounts: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  balance: {
    color: colors.text,
    fontSize: fontSize.title - 2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  total: {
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
  subTitle: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '700',
    marginLeft: spacing.xs,
    marginTop: spacing.xs,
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
  rowValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: fontSize.caption + 1,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowNote: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  rowEnd: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowAmount: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    marginLeft: spacing.xs,
    lineHeight: 18,
  },
  categories: {
    gap: spacing.md,
  },
  categoryRow: {
    gap: 6,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  day: {
    gap: spacing.xs,
  },
  dayTitle: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    fontWeight: '600',
    marginLeft: spacing.xs,
  },
  members: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  memberText: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
  addMember: {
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
  addPressed: {
    opacity: 0.7,
  },
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
