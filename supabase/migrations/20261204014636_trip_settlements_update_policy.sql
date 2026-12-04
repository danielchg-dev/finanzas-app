-- save_trip_settlement enlaza el pago con su movimiento: necesita poder actualizarlo
create policy "Editar pagos entre amigos" on public.trip_settlements for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant update on public.trip_settlements to authenticated;
