-- Fase 4: inteligencia artificial.
-- Cupo diario de usos de IA por usuario (hora de Colombia). Solo la función de IA (service_role) lo cambia.
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "Ver mi uso de IA" on public.ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);
grant select on public.ai_usage to authenticated;

-- Suma un uso si queda cupo. Devuelve cuántos usos le quedan hoy, o -1 si ya no tiene.
create or replace function public.consume_ai_quota(p_user_id uuid, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_count integer;
begin
  insert into public.ai_usage (user_id, day, count) values (p_user_id, v_today, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
    where public.ai_usage.count < p_limit
  returning count into v_count;
  if v_count is null then
    return -1;
  end if;
  return p_limit - v_count;
end;
$$;

-- Devuelve un uso cuando la IA no pudo responder (no fue culpa del usuario).
create or replace function public.release_ai_quota(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_usage set count = greatest(count - 1, 0)
  where user_id = p_user_id and day = (now() at time zone 'America/Bogota')::date;
$$;

revoke all on function public.consume_ai_quota(uuid, integer) from public, anon, authenticated;
revoke all on function public.release_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, integer) to service_role;
grant execute on function public.release_ai_quota(uuid) to service_role;

-- Resúmenes de la semana y del mes con consejos. Se guarda uno por día para no gastar cupo.
create table public.ai_summaries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period        text not null check (period in ('week', 'month')),
  generated_on  date not null,
  content       jsonb not null,
  created_at    timestamptz not null default now(),
  unique (user_id, period, generated_on)
);
alter table public.ai_summaries enable row level security;
create policy "Ver mis resúmenes" on public.ai_summaries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Guardar mis resúmenes" on public.ai_summaries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Borrar mis resúmenes" on public.ai_summaries for delete to authenticated
  using ((select auth.uid()) = user_id);
grant select, insert, delete on public.ai_summaries to authenticated;
