-- =====================================================================
-- Esquema inicial (fase 1): perfiles, cuentas, categorías, movimientos
-- y presupuestos. Cada usuario solo puede ver y modificar sus datos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilidad: mantener updated_at al día
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Perfiles (uno por usuario, se crea automáticamente al registrarse)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 80),
  currency    char(3) not null default 'COP',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Cuentas: efectivo, bancos, billeteras digitales, tarjetas, ahorros
-- ---------------------------------------------------------------------
create table public.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(trim(name)) between 1 and 60),
  type             text not null check (type in ('cash', 'bank', 'digital_wallet', 'credit_card', 'savings')),
  currency         char(3) not null default 'COP',
  initial_balance  numeric(14, 2) not null default 0,
  color            text not null default '#22C55E',
  icon             text not null default 'wallet',
  is_archived      boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- Permite que otras tablas exijan que la cuenta sea del mismo usuario
  unique (id, user_id)
);

-- ---------------------------------------------------------------------
-- Categorías de gasto o de ingreso
-- ---------------------------------------------------------------------
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(trim(name)) between 1 and 40),
  kind         text not null check (kind in ('expense', 'income')),
  icon         text not null default 'pricetag',
  color        text not null default '#94A3B8',
  is_archived  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id)
);

-- No repetir el mismo nombre de categoría (sin importar mayúsculas)
create unique index categories_user_kind_name_key
  on public.categories (user_id, kind, lower(name));

-- ---------------------------------------------------------------------
-- Movimientos: gastos, ingresos y transferencias entre cuentas
-- ---------------------------------------------------------------------
create table public.transactions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type           text not null check (type in ('expense', 'income', 'transfer')),
  amount         numeric(14, 2) not null check (amount > 0),
  account_id     uuid not null,
  to_account_id  uuid,
  category_id    uuid,
  occurred_on    date not null default current_date,
  note           text check (char_length(note) <= 280),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  -- Las cuentas y la categoría deben pertenecer al mismo usuario
  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (to_account_id, user_id) references public.accounts (id, user_id),
  -- Si se borra una categoría, el movimiento queda "sin categoría"
  foreign key (category_id, user_id) references public.categories (id, user_id)
    on delete set null (category_id),

  -- Una transferencia va de una cuenta a otra distinta y no tiene categoría;
  -- un gasto o ingreso no tiene cuenta destino
  constraint transactions_shape check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id and category_id is null)
    or (type <> 'transfer' and to_account_id is null)
  )
);

-- ---------------------------------------------------------------------
-- Presupuestos mensuales por categoría de gasto
-- ---------------------------------------------------------------------
create table public.budgets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id      uuid not null,
  amount           numeric(14, 2) not null check (amount > 0),
  alert_threshold  smallint not null default 80 check (alert_threshold between 1 and 100),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  unique (user_id, category_id)
);

-- ---------------------------------------------------------------------
-- Índices para las consultas más comunes y las llaves foráneas
-- ---------------------------------------------------------------------
create index accounts_user_id_idx            on public.accounts (user_id);
create index transactions_user_date_idx      on public.transactions (user_id, occurred_on desc);
create index transactions_account_idx        on public.transactions (account_id, user_id);
create index transactions_to_account_idx     on public.transactions (to_account_id, user_id) where to_account_id is not null;
create index transactions_category_idx       on public.transactions (category_id, user_id) where category_id is not null;
create index budgets_category_idx            on public.budgets (category_id, user_id);

-- ---------------------------------------------------------------------
-- Validaciones que dependen de otras tablas
-- ---------------------------------------------------------------------
create or replace function public.check_transaction_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.kind = new.type
  ) then
    raise exception 'La categoría no corresponde al tipo de movimiento (%).', new.type;
  end if;
  return new;
end;
$$;

create or replace function public.check_budget_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.kind = 'expense'
  ) then
    raise exception 'Solo se pueden crear presupuestos para categorías de gasto.';
  end if;
  return new;
end;
$$;

create trigger transactions_check_category
  before insert or update of category_id, type on public.transactions
  for each row execute function public.check_transaction_category();

create trigger budgets_check_category
  before insert or update of category_id on public.budgets
  for each row execute function public.check_budget_category();

create trigger profiles_updated_at     before update on public.profiles     for each row execute function public.set_updated_at();
create trigger accounts_updated_at     before update on public.accounts     for each row execute function public.set_updated_at();
create trigger categories_updated_at   before update on public.categories   for each row execute function public.set_updated_at();
create trigger transactions_updated_at before update on public.transactions for each row execute function public.set_updated_at();
create trigger budgets_updated_at      before update on public.budgets      for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Seguridad: cada usuario solo accede a sus propias filas (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.accounts     enable row level security;
alter table public.categories   enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets      enable row level security;

create policy "Ver mi perfil"        on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Editar mi perfil"     on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Ver mis cuentas"      on public.accounts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis cuentas"    on public.accounts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis cuentas"   on public.accounts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis cuentas"   on public.accounts for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver mis categorías"     on public.categories for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis categorías"   on public.categories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis categorías"  on public.categories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis categorías"  on public.categories for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver mis movimientos"     on public.transactions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis movimientos"   on public.transactions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis movimientos"  on public.transactions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis movimientos"  on public.transactions for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Ver mis presupuestos"     on public.budgets for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis presupuestos"   on public.budgets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis presupuestos"  on public.budgets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis presupuestos"  on public.budgets for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- Saldo actual de cada cuenta (respeta RLS: security_invoker)
-- ---------------------------------------------------------------------
create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  a.initial_balance + coalesce(sum(
    case
      when t.account_id = a.id and t.type = 'income' then t.amount
      when t.account_id = a.id then -t.amount          -- gasto o transferencia que sale
      when t.to_account_id = a.id then t.amount        -- transferencia que entra
    end
  ), 0)::numeric(14, 2) as balance
from public.accounts a
left join public.transactions t
  on t.account_id = a.id or t.to_account_id = a.id
group by a.id;

-- ---------------------------------------------------------------------
-- Estado de los presupuestos en un mes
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
        and t.occurred_on >= date_trunc('month', p_month)::date
        and t.occurred_on <  (date_trunc('month', p_month) + interval '1 month')::date
    ), 0),
    b.alert_threshold
  from public.budgets b
  join public.categories c on c.id = b.category_id
  order by c.name;
$$;

-- ---------------------------------------------------------------------
-- Totales por categoría en un mes (para el resumen y las gráficas)
-- ---------------------------------------------------------------------
create or replace function public.monthly_summary(p_month date default current_date)
returns table (
  kind           text,
  category_id    uuid,
  category_name  text,
  icon           text,
  color          text,
  total          numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    t.type,
    c.id,
    coalesce(c.name, 'Sin categoría'),
    coalesce(c.icon, 'help-circle'),
    coalesce(c.color, '#64748B'),
    sum(t.amount)
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  where t.type in ('expense', 'income')
    and t.occurred_on >= date_trunc('month', p_month)::date
    and t.occurred_on <  (date_trunc('month', p_month) + interval '1 month')::date
  group by t.type, c.id, c.name, c.icon, c.color
  order by t.type, sum(t.amount) desc;
$$;

-- ---------------------------------------------------------------------
-- Al registrarse: crear perfil, cuenta "Efectivo" y categorías base
-- ---------------------------------------------------------------------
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Permisos: solo usuarios con sesión iniciada
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.accounts, public.categories, public.transactions, public.budgets from anon;
revoke all on public.account_balances from anon;

grant select, update                 on public.profiles     to authenticated;
grant select, insert, update, delete on public.accounts     to authenticated;
grant select, insert, update, delete on public.categories   to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.budgets      to authenticated;
grant select                         on public.account_balances to authenticated;

revoke execute on function public.handle_new_user()             from public, anon, authenticated;
revoke execute on function public.set_updated_at()              from public, anon, authenticated;
revoke execute on function public.check_transaction_category()  from public, anon, authenticated;
revoke execute on function public.check_budget_category()       from public, anon, authenticated;
revoke execute on function public.budget_status(date)           from public, anon;
revoke execute on function public.monthly_summary(date)         from public, anon;
grant  execute on function public.budget_status(date)           to authenticated;
grant  execute on function public.monthly_summary(date)         to authenticated;
