import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { todayISO } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';
import type { Trip, TripExpense, TripMember, TripSettlement, TripShare } from '@/types/finance';

/** Convierte una fila de la vista trip_summaries (todo opcional por ser vista) en un viaje. */
export function toTrip(row: Tables<'trip_summaries'>): Trip {
  return {
    id: row.id ?? '',
    name: row.name ?? '',
    destination: row.destination,
    start_date: row.start_date ?? todayISO(),
    end_date: row.end_date ?? row.start_date ?? todayISO(),
    budget: row.budget === null ? null : Number(row.budget),
    currency: row.currency ?? 'COP',
    exchange_rate: Number(row.exchange_rate ?? 1),
    is_archived: row.is_archived ?? false,
    note: row.note,
    created_at: row.created_at ?? new Date().toISOString(),
    group_spent: Number(row.group_spent ?? 0),
    my_spent: Number(row.my_spent ?? 0),
    member_count: row.member_count ?? 1,
    expense_count: row.expense_count ?? 0,
  };
}

/** Viajes del usuario, del más reciente al más antiguo. */
export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('trip_summaries')
      .select('*')
      .order('start_date', { ascending: false });
    if (loadError) {
      setError('No pudimos cargar tus viajes. Revisa tu conexión y desliza hacia abajo para reintentar.');
    } else {
      setTrips(data.map(toTrip));
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { trips, isLoading, error, reload };
}

export type TripDetail = {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  shares: TripShare[];
  settlements: TripSettlement[];
};

/** Todo lo de un viaje: integrantes, gastos, partes y pagos entre amigos. */
export async function loadTripDetail(tripId: string): Promise<TripDetail | null> {
  const [trip, members, expenses, shares, settlements] = await Promise.all([
    supabase.from('trip_summaries').select('*').eq('id', tripId).maybeSingle(),
    supabase.from('trip_members').select('id, name, is_me').eq('trip_id', tripId).order('is_me', { ascending: false }).order('created_at'),
    supabase
      .from('trip_expenses')
      .select('id, description, category, occurred_on, amount, currency, exchange_rate, amount_cop, paid_by, transaction_id, note')
      .eq('trip_id', tripId)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase.from('trip_expense_shares').select('expense_id, member_id, amount').eq('trip_id', tripId),
    supabase
      .from('trip_settlements')
      .select('id, from_member, to_member, amount, occurred_on, transaction_id')
      .eq('trip_id', tripId)
      .order('occurred_on', { ascending: false }),
  ]);
  if (!trip.data || members.error || expenses.error || shares.error || settlements.error) return null;
  return {
    trip: toTrip(trip.data),
    members: members.data ?? [],
    expenses: (expenses.data ?? []).map((e) => ({
      ...e,
      amount: Number(e.amount),
      exchange_rate: Number(e.exchange_rate),
      amount_cop: Number(e.amount_cop),
    })),
    shares: (shares.data ?? []).map((s) => ({ ...s, amount: Number(s.amount) })),
    settlements: (settlements.data ?? []).map((s) => ({ ...s, amount: Number(s.amount) })),
  };
}
