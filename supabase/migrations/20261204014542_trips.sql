-- Viajes: presupuesto total, gastos en otra moneda convertidos a pesos, gastos compartidos con amigos
-- (quién pagó, cuánto le toca a cada uno y quién le debe a quién) y separados del mes normal:
-- lo que se registra en las cuentas va a la categoría "Viajes" y no cuenta en los presupuestos mensuales.

create table public.trips (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  destination   text check (char_length(destination) <= 80),
  start_date    date not null,
  end_date      date not null,
  -- Lo que quiero gastar yo en el viaje, en pesos
  budget        numeric(14, 2) check (budget > 0),
  -- Moneda principal del viaje y cuántos pesos vale una unidad
  currency      text not null default 'COP' check (currency ~ '^[A-Z]{3}$'),
  exchange_rate numeric(14, 4) not null default 1 check (exchange_rate > 0),
  is_archived   boolean not null default false,
  note          text check (char_length(note) <= 280),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  constraint trips_dates check (end_date >= start_date),
  constraint trips_cop_rate check (currency <> 'COP' or exchange_rate = 1)
);

create index trips_user_idx on public.trips (user_id, start_date desc);

create trigger trips_updated_at
  before update on public.trips
  for each row execute function public.set_updated_at();

-- Quienes viajan. No necesitan cuenta en la app: son nombres. "Yo" se crea solo con el viaje.
create table public.trip_members (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id     uuid not null,
  name        text not null check (char_length(trim(name)) between 1 and 40),
  is_me       boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (id, trip_id),
  foreign key (trip_id, user_id) references public.trips (id, user_id) on delete cascade
);

create unique index trip_members_me_key on public.trip_members (trip_id) where is_me;
create unique index trip_members_name_key on public.trip_members (trip_id, lower(trim(name)));
create index trip_members_user_idx on public.trip_members (user_id);
create index trip_members_trip_user_idx on public.trip_members (trip_id, user_id);

-- Los movimientos de las cuentas pueden ser de un viaje (y así no cuentan en los presupuestos del mes)
alter table public.transactions add constraint transactions_id_user_id_key unique (id, user_id);
alter table public.transactions add column trip_id uuid;

create table public.trip_expenses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id        uuid not null,
  description    text not null check (char_length(description) between 1 and 80),
  category       text not null default 'other'
                 check (category in ('lodging', 'flights', 'transport', 'food', 'activities', 'shopping', 'other')),
  occurred_on    date not null default current_date,
  -- En la moneda en que se pagó; amount_cop es lo mismo en pesos
  amount         numeric(14, 2) not null check (amount > 0),
  currency       text not null default 'COP' check (currency ~ '^[A-Z]{3}$'),
  exchange_rate  numeric(14, 4) not null default 1 check (exchange_rate > 0),
  amount_cop     numeric(14, 2) generated always as (round(amount * exchange_rate)) stored,
  paid_by        uuid not null,
  -- Si lo pagué yo desde una cuenta, el movimiento que salió de ella
  transaction_id uuid,
  note           text check (char_length(note) <= 280),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, trip_id),
  constraint trip_expenses_cop_rate check (currency <> 'COP' or exchange_rate = 1),
  foreign key (trip_id, user_id) references public.trips (id, user_id) on delete cascade,
  foreign key (paid_by, trip_id) references public.trip_members (id, trip_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index trip_expenses_trip_idx on public.trip_expenses (trip_id, user_id, occurred_on desc);
create index trip_expenses_user_idx on public.trip_expenses (user_id);
create index trip_expenses_paid_by_idx on public.trip_expenses (paid_by, trip_id);
create index trip_expenses_transaction_idx on public.trip_expenses (transaction_id, user_id) where transaction_id is not null;

create trigger trip_expenses_updated_at
  before update on public.trip_expenses
  for each row execute function public.set_updated_at();

-- Cuánto le toca a cada uno de un gasto, en pesos
create table public.trip_expense_shares (
  expense_id  uuid not null,
  member_id   uuid not null,
  trip_id     uuid not null,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount      numeric(14, 2) not null check (amount >= 0),
  primary key (expense_id, member_id),
  foreign key (expense_id, trip_id) references public.trip_expenses (id, trip_id) on delete cascade,
  foreign key (member_id, trip_id) references public.trip_members (id, trip_id),
  foreign key (trip_id, user_id) references public.trips (id, user_id) on delete cascade
);

create index trip_expense_shares_member_idx on public.trip_expense_shares (member_id, trip_id);
create index trip_expense_shares_trip_idx on public.trip_expense_shares (trip_id, user_id);
create index trip_expense_shares_user_idx on public.trip_expense_shares (user_id);

-- Pagos entre integrantes para quedar a paz y salvo
create table public.trip_settlements (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id        uuid not null,
  from_member    uuid not null,
  to_member      uuid not null,
  amount         numeric(14, 2) not null check (amount > 0),
  occurred_on    date not null default current_date,
  transaction_id uuid,
  created_at     timestamptz not null default now(),
  constraint trip_settlements_distinct check (from_member <> to_member),
  foreign key (trip_id, user_id) references public.trips (id, user_id) on delete cascade,
  foreign key (from_member, trip_id) references public.trip_members (id, trip_id),
  foreign key (to_member, trip_id) references public.trip_members (id, trip_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index trip_settlements_trip_idx on public.trip_settlements (trip_id, user_id);
create index trip_settlements_user_idx on public.trip_settlements (user_id);
create index trip_settlements_from_idx on public.trip_settlements (from_member, trip_id);
create index trip_settlements_to_idx on public.trip_settlements (to_member, trip_id);
create index trip_settlements_transaction_idx on public.trip_settlements (transaction_id, user_id) where transaction_id is not null;

-- Si se borra el viaje, los movimientos de las cuentas se quedan (la plata sí salió), sin viaje
alter table public.transactions
  add constraint transactions_trip_id_user_id_fkey
  foreign key (trip_id, user_id) references public.trips (id, user_id)
  on delete set null (trip_id);
create index transactions_trip_idx on public.transactions (trip_id, user_id) where trip_id is not null;

-- ---------------------------------------------------------------------
-- "Yo" en cada viaje
-- ---------------------------------------------------------------------
create or replace function public.add_trip_owner_member()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.trip_members (user_id, trip_id, name, is_me)
  values (new.user_id, new.id, 'Yo', true);
  return new;
end;
$$;

create trigger trips_add_owner_member
  after insert on public.trips
  for each row execute function public.add_trip_owner_member();

-- "Yo" no se puede borrar (salvo al borrar el viaje) ni dejar de ser yo
create or replace function public.protect_trip_owner_member()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_me and exists (select 1 from public.trips where id = old.trip_id) then
      raise exception 'No puedes quitarte del viaje.' using errcode = 'P0001', hint = 'trip_me_member';
    end if;
    return old;
  end if;
  new.is_me := old.is_me;
  new.trip_id := old.trip_id;
  return new;
end;
$$;

create trigger trip_members_protect_owner
  before update or delete on public.trip_members
  for each row execute function public.protect_trip_owner_member();

-- ---------------------------------------------------------------------
-- Seguridad
-- ---------------------------------------------------------------------
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_expenses enable row level security;
alter table public.trip_expense_shares enable row level security;
alter table public.trip_settlements enable row level security;

create policy "Ver mis viajes"    on public.trips for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis viajes"  on public.trips for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis viajes" on public.trips for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis viajes" on public.trips for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver integrantes"    on public.trip_members for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear integrantes"  on public.trip_members for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar integrantes" on public.trip_members for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar integrantes" on public.trip_members for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver gastos de viaje"    on public.trip_expenses for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear gastos de viaje"  on public.trip_expenses for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar gastos de viaje" on public.trip_expenses for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar gastos de viaje" on public.trip_expenses for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver partes"    on public.trip_expense_shares for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear partes"  on public.trip_expense_shares for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar partes" on public.trip_expense_shares for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar partes" on public.trip_expense_shares for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver pagos entre amigos"    on public.trip_settlements for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear pagos entre amigos"  on public.trip_settlements for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Borrar pagos entre amigos" on public.trip_settlements for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- Resumen de cada viaje (respeta RLS: security_invoker)
-- ---------------------------------------------------------------------
create view public.trip_summaries
with (security_invoker = true)
as
select
  t.id,
  t.user_id,
  t.name,
  t.destination,
  t.start_date,
  t.end_date,
  t.budget,
  t.currency,
  t.exchange_rate,
  t.is_archived,
  t.note,
  t.created_at,
  coalesce((select sum(e.amount_cop) from public.trip_expenses e where e.trip_id = t.id), 0)::numeric(14, 2) as group_spent,
  coalesce((
    select sum(s.amount)
    from public.trip_expense_shares s
    join public.trip_members m on m.id = s.member_id
    where s.trip_id = t.id and m.is_me
  ), 0)::numeric(14, 2) as my_spent,
  (select count(*) from public.trip_members m where m.trip_id = t.id)::integer as member_count,
  (select count(*) from public.trip_expenses e where e.trip_id = t.id)::integer as expense_count
from public.trips t;

-- ---------------------------------------------------------------------
-- Guardar un gasto (nuevo o editado) con las partes de cada uno y, si lo pagué yo
-- desde una cuenta, el movimiento en esa cuenta. Todo o nada.
-- p_shares: [{ "member_id": "uuid", "amount": 12.5 }] en la moneda del gasto.
-- ---------------------------------------------------------------------
create or replace function public.save_trip_expense(
  p_expense_id    uuid,
  p_trip_id       uuid,
  p_description   text,
  p_category      text,
  p_occurred_on   date,
  p_amount        numeric,
  p_currency      text,
  p_exchange_rate numeric,
  p_paid_by       uuid,
  p_shares        jsonb,
  p_account_id    uuid,
  p_note          text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id          uuid;
  v_amount_cop  numeric;
  v_tx          uuid;
  v_shares_orig numeric;
  v_shares_cop  numeric;
  v_count       integer;
  v_paid_by_me  boolean;
  v_trip_name   text;
  v_category_id uuid;
  v_note        text;
begin
  if jsonb_typeof(p_shares) <> 'array' or jsonb_array_length(p_shares) = 0 then
    raise exception 'Elige al menos a una persona para dividir el gasto.'
      using errcode = '22023', hint = 'trip_shares_mismatch';
  end if;

  if p_expense_id is null then
    insert into public.trip_expenses
      (trip_id, description, category, occurred_on, amount, currency, exchange_rate, paid_by, note)
    values
      (p_trip_id, trim(p_description), p_category, p_occurred_on, p_amount, p_currency, p_exchange_rate, p_paid_by, nullif(trim(p_note), ''))
    returning id, amount_cop, transaction_id into v_id, v_amount_cop, v_tx;
  else
    update public.trip_expenses
    set description = trim(p_description), category = p_category, occurred_on = p_occurred_on,
        amount = p_amount, currency = p_currency, exchange_rate = p_exchange_rate,
        paid_by = p_paid_by, note = nullif(trim(p_note), '')
    where id = p_expense_id and trip_id = p_trip_id
    returning id, amount_cop, transaction_id into v_id, v_amount_cop, v_tx;
    if v_id is null then
      raise exception 'Este gasto ya no existe.' using errcode = 'P0002';
    end if;
    delete from public.trip_expense_shares where expense_id = v_id;
  end if;

  -- Las partes llegan en la moneda del gasto: deben sumar el total
  select coalesce(sum((x ->> 'amount')::numeric), 0), count(*)
    into v_shares_orig, v_count
  from jsonb_array_elements(p_shares) x;
  if abs(v_shares_orig - p_amount) > 0.01 * v_count then
    raise exception 'Las partes no suman el valor del gasto.' using errcode = '22023', hint = 'trip_shares_mismatch';
  end if;

  insert into public.trip_expense_shares (expense_id, member_id, trip_id, amount)
  select v_id, (x ->> 'member_id')::uuid, p_trip_id, round((x ->> 'amount')::numeric * p_exchange_rate)
  from jsonb_array_elements(p_shares) x;

  -- Lo que se pierda o sobre al redondear a pesos se ajusta en la parte más grande
  select sum(amount) into v_shares_cop from public.trip_expense_shares where expense_id = v_id;
  if v_shares_cop <> v_amount_cop then
    update public.trip_expense_shares
    set amount = amount + (v_amount_cop - v_shares_cop)
    where expense_id = v_id
      and member_id = (
        select member_id from public.trip_expense_shares
        where expense_id = v_id order by amount desc, member_id limit 1
      );
  end if;

  -- El movimiento en la cuenta: solo si pagué yo y elegí una cuenta
  select is_me into v_paid_by_me from public.trip_members where id = p_paid_by and trip_id = p_trip_id;
  if coalesce(v_paid_by_me, false) and p_account_id is not null then
    select name into v_trip_name from public.trips where id = p_trip_id;
    v_note := left(trim(p_description) || ' · ' || v_trip_name, 280);
    if v_tx is null then
      select id into v_category_id from public.categories
      where kind = 'expense' and name = 'Viajes' and user_id = (select auth.uid())
      limit 1;
      insert into public.transactions (type, amount, account_id, category_id, occurred_on, note, trip_id)
      values ('expense', v_amount_cop, p_account_id, v_category_id, p_occurred_on, v_note, p_trip_id)
      returning id into v_tx;
    else
      update public.transactions
      set amount = v_amount_cop, account_id = p_account_id, occurred_on = p_occurred_on, note = v_note, trip_id = p_trip_id
      where id = v_tx;
    end if;
  elsif v_tx is not null then
    update public.trip_expenses set transaction_id = null where id = v_id;
    delete from public.transactions where id = v_tx;
    v_tx := null;
  end if;

  update public.trip_expenses set transaction_id = v_tx where id = v_id and transaction_id is distinct from v_tx;
  return v_id;
end;
$$;

-- Borra un gasto del viaje y, si tenía, su movimiento en la cuenta
create or replace function public.delete_trip_expense(p_expense_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_tx uuid;
begin
  delete from public.trip_expenses where id = p_expense_id returning transaction_id into v_tx;
  if v_tx is not null then
    delete from public.transactions where id = v_tx;
  end if;
end;
$$;

-- Un pago entre integrantes. Si yo pago o me pagan y elijo una cuenta, queda el movimiento:
-- gasto en "Viajes" si pagué, ingreso en "Otros ingresos" si me pagaron.
create or replace function public.save_trip_settlement(
  p_trip_id     uuid,
  p_from        uuid,
  p_to          uuid,
  p_amount      numeric,
  p_occurred_on date,
  p_account_id  uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id        uuid;
  v_tx        uuid;
  v_from_me   boolean;
  v_to_me     boolean;
  v_from_name text;
  v_to_name   text;
  v_trip_name text;
  v_category  uuid;
begin
  insert into public.trip_settlements (trip_id, from_member, to_member, amount, occurred_on)
  values (p_trip_id, p_from, p_to, p_amount, p_occurred_on)
  returning id into v_id;

  if p_account_id is not null then
    select is_me, name into v_from_me, v_from_name from public.trip_members where id = p_from and trip_id = p_trip_id;
    select is_me, name into v_to_me, v_to_name from public.trip_members where id = p_to and trip_id = p_trip_id;
    select name into v_trip_name from public.trips where id = p_trip_id;

    if v_from_me then
      select id into v_category from public.categories
      where kind = 'expense' and name = 'Viajes' and user_id = (select auth.uid()) limit 1;
      insert into public.transactions (type, amount, account_id, category_id, occurred_on, note, trip_id)
      values ('expense', p_amount, p_account_id, v_category, p_occurred_on, left('Pago a ' || v_to_name || ' · ' || v_trip_name, 280), p_trip_id)
      returning id into v_tx;
    elsif v_to_me then
      select id into v_category from public.categories
      where kind = 'income' and name = 'Otros ingresos' and user_id = (select auth.uid()) limit 1;
      insert into public.transactions (type, amount, account_id, category_id, occurred_on, note, trip_id)
      values ('income', p_amount, p_account_id, v_category, p_occurred_on, left('Pago de ' || v_from_name || ' · ' || v_trip_name, 280), p_trip_id)
      returning id into v_tx;
    end if;

    if v_tx is not null then
      update public.trip_settlements set transaction_id = v_tx where id = v_id;
    end if;
  end if;

  return v_id;
end;
$$;

create or replace function public.delete_trip_settlement(p_settlement_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_tx uuid;
begin
  delete from public.trip_settlements where id = p_settlement_id returning transaction_id into v_tx;
  if v_tx is not null then
    delete from public.transactions where id = v_tx;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Separado del mes normal: los movimientos de un viaje no cuentan en los presupuestos
-- ---------------------------------------------------------------------
create or replace function public.budget_status(p_month date default current_date)
returns table (
  budget_id        uuid,
  category_id      uuid,
  category_name    text,
  icon             text,
  color            text,
  budget_amount    numeric,
  spent            numeric,
  alert_threshold  smallint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    b.id,
    c.id,
    c.name,
    c.icon,
    c.color,
    b.amount,
    coalesce((
      select sum(t.amount)
      from public.transactions t
      where t.category_id = b.category_id
        and t.type = 'expense'
        and t.trip_id is null
        and t.occurred_on >= date_trunc('month', p_month)::date
        and t.occurred_on <  (date_trunc('month', p_month) + interval '1 month')::date
    ), 0),
    b.alert_threshold
  from public.budgets b
  join public.categories c on c.id = b.category_id
  order by c.name;
$$;

-- Categoría "Viajes": a los usuarios actuales y a los nuevos
insert into public.categories (user_id, name, kind, icon, color)
select id, 'Viajes', 'expense', 'airplane', '#0891B2' from auth.users
on conflict do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 80)
  );

  insert into public.accounts (user_id, name, type, icon, color)
  values (new.id, 'Efectivo', 'cash', 'cash', '#22C55E');

  insert into public.categories (user_id, name, kind, icon, color) values
    (new.id, 'Mercado',                'expense', 'cart',                '#F97316'),
    (new.id, 'Restaurantes y domicilios', 'expense', 'restaurant',       '#EF4444'),
    (new.id, 'Transporte',             'expense', 'bus',                 '#3B82F6'),
    (new.id, 'Arriendo',               'expense', 'home',                '#8B5CF6'),
    (new.id, 'Servicios',              'expense', 'flash',               '#EAB308'),
    (new.id, 'Salud',                  'expense', 'medkit',              '#14B8A6'),
    (new.id, 'Educación',              'expense', 'school',              '#6366F1'),
    (new.id, 'Entretenimiento',        'expense', 'game-controller',     '#EC4899'),
    (new.id, 'Ropa',                   'expense', 'shirt',               '#F43F5E'),
    (new.id, 'Suscripciones',          'expense', 'repeat',              '#A855F7'),
    (new.id, 'Mascotas',               'expense', 'paw',                 '#D97706'),
    (new.id, 'Regalos',                'expense', 'gift',                '#DB2777'),
    (new.id, 'Deudas y créditos',      'expense', 'card',                '#0EA5E9'),
    (new.id, 'Viajes',                 'expense', 'airplane',            '#0891B2'),
    (new.id, 'Otros gastos',           'expense', 'ellipsis-horizontal', '#64748B'),
    (new.id, 'Salario',                'income',  'briefcase',           '#22C55E'),
    (new.id, 'Negocio y ventas',       'income',  'storefront',          '#10B981'),
    (new.id, 'Trabajos independientes','income', 'laptop',              '#06B6D4'),
    (new.id, 'Intereses',              'income',  'trending-up',         '#84CC16'),
    (new.id, 'Regalos recibidos',      'income',  'gift',                '#F59E0B'),
    (new.id, 'Otros ingresos',         'income',  'add-circle',          '#64748B');

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke all on public.trips, public.trip_members, public.trip_expenses, public.trip_expense_shares,
  public.trip_settlements, public.trip_summaries from anon;
grant select, insert, update, delete on public.trips               to authenticated;
grant select, insert, update, delete on public.trip_members        to authenticated;
grant select, insert, update, delete on public.trip_expenses       to authenticated;
grant select, insert, update, delete on public.trip_expense_shares to authenticated;
grant select, insert, delete         on public.trip_settlements    to authenticated;
grant select                         on public.trip_summaries      to authenticated;

revoke execute on function public.add_trip_owner_member() from public, anon, authenticated;
revoke execute on function public.protect_trip_owner_member() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.save_trip_expense(uuid, uuid, text, text, date, numeric, text, numeric, uuid, jsonb, uuid, text) from public, anon;
revoke execute on function public.delete_trip_expense(uuid) from public, anon;
revoke execute on function public.save_trip_settlement(uuid, uuid, uuid, numeric, date, uuid) from public, anon;
revoke execute on function public.delete_trip_settlement(uuid) from public, anon;
revoke execute on function public.budget_status(date) from public, anon;
grant execute on function public.save_trip_expense(uuid, uuid, text, text, date, numeric, text, numeric, uuid, jsonb, uuid, text) to authenticated;
grant execute on function public.delete_trip_expense(uuid) to authenticated;
grant execute on function public.save_trip_settlement(uuid, uuid, uuid, numeric, date, uuid) to authenticated;
grant execute on function public.delete_trip_settlement(uuid) to authenticated;
grant execute on function public.budget_status(date) to authenticated;
