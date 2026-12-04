-- Deudas y préstamos: lo que debo (créditos, tarjetas, préstamos de alguien) y lo que me deben.
-- El saldo es el monto inicial + cargos (intereses, más préstamo) − abonos.
-- Un abono puede registrarse también como movimiento en una cuenta, para que los saldos cuadren.

create table public.debts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  direction     text not null check (direction in ('owe', 'owed')),
  name          text not null check (char_length(name) between 1 and 60),
  counterparty  text check (char_length(counterparty) <= 60),
  amount        numeric(14, 2) not null check (amount > 0),
  start_date    date not null default current_date,
  -- Tasa en %, mensual o efectiva anual (E.A.), como la dan los bancos en Colombia
  interest_rate numeric(6, 3) check (interest_rate >= 0 and interest_rate <= 100),
  rate_period   text check (rate_period in ('monthly', 'annual')),
  installment   numeric(14, 2) check (installment > 0),
  payment_day   smallint check (payment_day between 1 and 31),
  is_archived   boolean not null default false,
  note          text check (char_length(note) <= 280),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  constraint debts_rate_shape check ((interest_rate is null) = (rate_period is null))
);

create index debts_user_idx on public.debts (user_id);

create trigger debts_updated_at
  before update on public.debts
  for each row execute function public.set_updated_at();

-- payment = abono (baja el saldo); charge = cargo (intereses, mora o más préstamo: sube el saldo)
create table public.debt_payments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  debt_id     uuid not null,
  kind        text not null default 'payment' check (kind in ('payment', 'charge')),
  amount      numeric(14, 2) not null check (amount > 0),
  occurred_on date not null default current_date,
  note        text check (char_length(note) <= 280),
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (debt_id, user_id) references public.debts (id, user_id) on delete cascade
);

create index debt_payments_debt_idx on public.debt_payments (debt_id, user_id, occurred_on desc);

-- El movimiento de la cuenta sabe de qué abono salió. Si se borra la deuda, el movimiento se queda
-- (la plata sí salió de la cuenta); si se borra un abono, la app borra también su movimiento.
alter table public.transactions add column debt_payment_id uuid;
alter table public.transactions
  add constraint transactions_debt_payment_id_user_id_fkey
  foreign key (debt_payment_id, user_id) references public.debt_payments (id, user_id)
  on delete set null (debt_payment_id);
create index transactions_debt_payment_idx on public.transactions (debt_payment_id, user_id)
  where debt_payment_id is not null;

-- El saldo de una deuda nunca queda negativo (abonar de más, o borrar un cargo ya abonado)
create or replace function public.check_debt_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_debt_id uuid;
  v_balance numeric;
begin
  -- Se dispara al cambiar abonos o al cambiar el monto inicial de la deuda
  if tg_table_name = 'debts' then
    v_debt_id := new.id;
  else
    v_debt_id := coalesce(new.debt_id, old.debt_id);
  end if;

  -- Si la deuda se está borrando (cascada), no hay nada que validar
  if not exists (select 1 from public.debts where id = v_debt_id) then
    return null;
  end if;

  select d.amount + coalesce(sum(case when p.kind = 'charge' then p.amount else -p.amount end), 0)
    into v_balance
  from public.debts d
  left join public.debt_payments p on p.debt_id = d.id
  where d.id = v_debt_id
  group by d.amount;

  if v_balance < 0 then
    raise exception 'Lo abonado no puede ser mayor que la deuda.'
      using errcode = 'P0001', hint = 'debt_negative_balance';
  end if;
  return null;
end;
$$;

create trigger debt_payments_check_balance
  after insert or update or delete on public.debt_payments
  for each row execute function public.check_debt_balance();

-- Bajar el monto inicial por debajo de lo ya abonado también dejaría el saldo negativo
create trigger debts_check_balance
  after update of amount on public.debts
  for each row execute function public.check_debt_balance();

alter table public.debts enable row level security;
alter table public.debt_payments enable row level security;

create policy "Ver mis deudas"    on public.debts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis deudas"  on public.debts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis deudas" on public.debts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis deudas" on public.debts for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver mis abonos"    on public.debt_payments for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis abonos"  on public.debt_payments for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis abonos" on public.debt_payments for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis abonos" on public.debt_payments for delete to authenticated using ((select auth.uid()) = user_id);

-- Cada deuda con lo abonado, los cargos y el saldo (respeta RLS: security_invoker)
create view public.debt_summaries
with (security_invoker = true)
as
select
  d.id,
  d.user_id,
  d.direction,
  d.name,
  d.counterparty,
  d.amount,
  d.start_date,
  d.interest_rate,
  d.rate_period,
  d.installment,
  d.payment_day,
  d.is_archived,
  d.note,
  d.created_at,
  coalesce(sum(p.amount) filter (where p.kind = 'payment'), 0)::numeric(14, 2) as paid,
  coalesce(sum(p.amount) filter (where p.kind = 'charge'), 0)::numeric(14, 2)  as charged,
  (d.amount
    + coalesce(sum(p.amount) filter (where p.kind = 'charge'), 0)
    - coalesce(sum(p.amount) filter (where p.kind = 'payment'), 0))::numeric(14, 2) as balance,
  max(p.occurred_on) filter (where p.kind = 'payment') as last_payment_on
from public.debts d
left join public.debt_payments p on p.debt_id = d.id and p.user_id = d.user_id
group by d.id;

-- Registra un abono o un cargo y, si se indica una cuenta, el movimiento correspondiente
-- (gasto si yo debo, ingreso si me deben), todo o nada.
create or replace function public.register_debt_payment(
  p_debt_id     uuid,
  p_kind        text,
  p_amount      numeric,
  p_occurred_on date,
  p_note        text,
  p_account_id  uuid,
  p_category_id uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_debt       public.debts;
  v_payment_id uuid;
begin
  select * into v_debt from public.debts where id = p_debt_id;
  if not found then
    raise exception 'Deuda no encontrada.';
  end if;

  insert into public.debt_payments (debt_id, kind, amount, occurred_on, note)
  values (p_debt_id, p_kind, p_amount, p_occurred_on, p_note)
  returning id into v_payment_id;

  if p_account_id is not null and p_kind = 'payment' then
    insert into public.transactions (type, amount, account_id, category_id, occurred_on, note, debt_payment_id)
    values (
      case when v_debt.direction = 'owe' then 'expense' else 'income' end,
      p_amount, p_account_id, p_category_id, p_occurred_on,
      coalesce(p_note, case when v_debt.direction = 'owe' then 'Abono a ' else 'Pago de ' end || v_debt.name),
      v_payment_id
    );
  end if;

  return v_payment_id;
end;
$$;

-- Borra un abono o cargo junto con el movimiento que haya creado en una cuenta
create or replace function public.delete_debt_payment(p_payment_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.transactions where debt_payment_id = p_payment_id;
  delete from public.debt_payments where id = p_payment_id;
end;
$$;

-- Categoría para los abonos: a los usuarios actuales y a los nuevos
insert into public.categories (user_id, name, kind, icon, color)
select id, 'Deudas y créditos', 'expense', 'card', '#0EA5E9' from auth.users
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

revoke all on public.debts, public.debt_payments, public.debt_summaries from anon;
grant select, insert, update, delete on public.debts         to authenticated;
grant select, insert, update, delete on public.debt_payments to authenticated;
grant select                         on public.debt_summaries to authenticated;

revoke execute on function public.check_debt_balance() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.register_debt_payment(uuid, text, numeric, date, text, uuid, uuid) from public, anon;
revoke execute on function public.delete_debt_payment(uuid) from public, anon;
grant execute on function public.register_debt_payment(uuid, text, numeric, date, text, uuid, uuid) to authenticated;
grant execute on function public.delete_debt_payment(uuid) to authenticated;
