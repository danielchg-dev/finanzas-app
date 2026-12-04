-- Pagos recurrentes (arriendo, servicios, suscripciones, salario…).
-- Cada uno guarda la fecha del próximo pago; al registrarlo se crea el movimiento
-- y la fecha avanza al siguiente periodo (lo calcula la app y lo envía).

create table public.recurring_transactions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 60),
  type           text not null check (type in ('expense', 'income')),
  amount         numeric(14, 2) not null check (amount > 0),
  account_id     uuid not null,
  category_id    uuid,
  frequency      text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  interval_count smallint not null default 1 check (interval_count between 1 and 12),
  -- Día del mes que se quiere (ej. 31): en meses cortos se usa el último día sin "correr" la fecha
  anchor_day     smallint not null check (anchor_day between 1 and 31),
  next_due       date not null,
  is_active      boolean not null default true,
  note           text check (char_length(note) <= 280),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);

create index recurring_transactions_user_due_idx on public.recurring_transactions (user_id, next_due);
create index recurring_transactions_account_idx on public.recurring_transactions (account_id, user_id);
create index recurring_transactions_category_idx on public.recurring_transactions (category_id, user_id)
  where category_id is not null;

-- La categoría debe ser del mismo tipo (gasto o ingreso): misma validación que los movimientos
create trigger recurring_transactions_check_category
  before insert or update of category_id, type on public.recurring_transactions
  for each row execute function public.check_transaction_category();

create trigger recurring_transactions_updated_at
  before update on public.recurring_transactions
  for each row execute function public.set_updated_at();

alter table public.recurring_transactions enable row level security;

create policy "Ver mis pagos recurrentes"    on public.recurring_transactions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis pagos recurrentes"  on public.recurring_transactions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Editar mis pagos recurrentes" on public.recurring_transactions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Borrar mis pagos recurrentes" on public.recurring_transactions for delete to authenticated using ((select auth.uid()) = user_id);

-- Cada movimiento sabe de qué pago recurrente salió (si se borra el pago, el movimiento queda)
alter table public.transactions add column recurring_id uuid;
alter table public.transactions
  add constraint transactions_recurring_id_user_id_fkey
  foreign key (recurring_id, user_id) references public.recurring_transactions (id, user_id)
  on delete set null (recurring_id);
create index transactions_recurring_idx on public.transactions (recurring_id, user_id)
  where recurring_id is not null;

-- Registra un pago recurrente: crea el movimiento y avanza la fecha, todo o nada.
create or replace function public.register_recurring(
  p_recurring_id uuid,
  p_amount       numeric,
  p_account_id   uuid,
  p_category_id  uuid,
  p_occurred_on  date,
  p_note         text,
  p_next_due     date
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_transaction_id uuid;
begin
  insert into public.transactions (type, amount, account_id, category_id, occurred_on, note, recurring_id)
  select r.type, p_amount, p_account_id, p_category_id, p_occurred_on, p_note, r.id
  from public.recurring_transactions r
  where r.id = p_recurring_id
  returning id into v_transaction_id;

  if v_transaction_id is null then
    raise exception 'Pago recurrente no encontrado.';
  end if;

  update public.recurring_transactions set next_due = p_next_due where id = p_recurring_id;
  return v_transaction_id;
end;
$$;

revoke execute on function public.register_recurring(uuid, numeric, uuid, uuid, date, text, date) from public, anon;
grant execute on function public.register_recurring(uuid, numeric, uuid, uuid, date, text, date) to authenticated;
