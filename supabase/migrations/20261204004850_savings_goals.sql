-- Metas de ahorro: un objetivo (monto y, si se quiere, fecha) y los aportes o retiros que se le hacen.
-- Funcionan como "bolsillos": apartan plata para algo sin moverla entre cuentas.

create table public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  target_date   date,
  icon          text not null default 'trophy',
  color         text not null default '#22C55E',
  is_archived   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id)
);

create index savings_goals_user_idx on public.savings_goals (user_id);

create trigger savings_goals_updated_at
  before update on public.savings_goals
  for each row execute function public.set_updated_at();

-- Positivo = aporte, negativo = retiro
create table public.goal_contributions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id     uuid not null,
  amount      numeric(14, 2) not null check (amount <> 0),
  occurred_on date not null default current_date,
  note        text check (char_length(note) <= 280),
  created_at  timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);

create index goal_contributions_goal_idx on public.goal_contributions (goal_id, user_id, occurred_on desc);

-- Lo ahorrado en una meta nunca queda negativo (retirar de más, o borrar un aporte ya retirado)
create or replace function public.check_goal_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_goal_id uuid := coalesce(new.goal_id, old.goal_id);
  v_saved   numeric;
begin
  -- Si la meta se está borrando (cascada), no hay nada que validar
  if not exists (select 1 from public.savings_goals where id = v_goal_id) then
    return null;
  end if;

  select coalesce(sum(amount), 0) into v_saved from public.goal_contributions where goal_id = v_goal_id;
  if v_saved < 0 then
    raise exception 'No puedes retirar más de lo que llevas ahorrado en esta meta.'
      using errcode = 'P0001', hint = 'goal_negative_balance';
  end if;
  return null;
end;
$$;

create trigger goal_contributions_check_balance
  after insert or update or delete on public.goal_contributions
  for each row execute function public.check_goal_balance();

alter table public.savings_goals enable row level security;
alter table public.goal_contributions enable row level security;

create policy "Ver mis metas"    on public.savings_goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis metas"  on public.savings_goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis metas" on public.savings_goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis metas" on public.savings_goals for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver mis aportes"    on public.goal_contributions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis aportes"  on public.goal_contributions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis aportes" on public.goal_contributions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis aportes" on public.goal_contributions for delete to authenticated using ((select auth.uid()) = user_id);

-- Cada meta con lo que lleva ahorrado (respeta RLS: security_invoker)
create view public.goal_summaries
with (security_invoker = true)
as
select
  g.id,
  g.user_id,
  g.name,
  g.target_amount,
  g.target_date,
  g.icon,
  g.color,
  g.is_archived,
  g.created_at,
  coalesce(sum(c.amount), 0)::numeric(14, 2) as saved,
  max(c.occurred_on)                          as last_contribution_on
from public.savings_goals g
left join public.goal_contributions c on c.goal_id = g.id and c.user_id = g.user_id
group by g.id;

revoke all on public.savings_goals, public.goal_contributions, public.goal_summaries from anon;
revoke all on public.recurring_transactions from anon;
grant select, insert, update, delete on public.savings_goals      to authenticated;
grant select, insert, update, delete on public.goal_contributions to authenticated;
grant select                         on public.goal_summaries     to authenticated;

revoke execute on function public.check_goal_balance() from public, anon, authenticated;
