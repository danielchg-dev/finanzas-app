-- Importación de movimientos desde el extracto del banco (CSV).
-- Cada importación queda registrada para poder deshacerla: al borrarla se borran sus movimientos.

create table public.imports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id  uuid not null,
  file_name   text check (char_length(file_name) <= 200),
  row_count   integer not null default 0 check (row_count >= 0),
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  -- Si se borra la cuenta, sus importaciones dejan de tener sentido
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

create index imports_user_idx on public.imports (user_id, created_at desc);
create index imports_account_idx on public.imports (account_id, user_id);

alter table public.transactions add column import_id uuid;
alter table public.transactions
  add constraint transactions_import_id_user_id_fkey
  foreign key (import_id, user_id) references public.imports (id, user_id)
  on delete cascade;
create index transactions_import_idx on public.transactions (import_id, user_id)
  where import_id is not null;

alter table public.imports enable row level security;

create policy "Ver mis importaciones"    on public.imports for select to authenticated using ((select auth.uid()) = user_id);
create policy "Crear mis importaciones"  on public.imports for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Borrar mis importaciones" on public.imports for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.imports from anon;

-- Crea la importación y todos sus movimientos (gastos e ingresos) en una sola operación: todo o nada.
-- p_rows: [{ "type": "expense" | "income", "amount": 12345, "occurred_on": "2026-12-01",
--            "note": "...", "category_id": "uuid" | null }]
create or replace function public.import_transactions(
  p_account_id uuid,
  p_file_name  text,
  p_rows       jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_import_id uuid;
  v_count     integer;
begin
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Las filas deben ser una lista.' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_rows);
  if v_count = 0 or v_count > 2000 then
    raise exception 'Se pueden importar entre 1 y 2000 movimientos a la vez.'
      using errcode = '22023', hint = 'import_too_many';
  end if;

  insert into public.imports (account_id, file_name, row_count)
  values (p_account_id, left(nullif(trim(p_file_name), ''), 200), v_count)
  returning id into v_import_id;

  insert into public.transactions (type, amount, account_id, category_id, occurred_on, note, import_id)
  select r.type, r.amount, p_account_id, r.category_id, r.occurred_on, left(nullif(trim(r.note), ''), 280), v_import_id
  from jsonb_to_recordset(p_rows) as r(type text, amount numeric, occurred_on date, note text, category_id uuid);

  return v_import_id;
end;
$$;

revoke execute on function public.import_transactions(uuid, text, jsonb) from public, anon;
grant execute on function public.import_transactions(uuid, text, jsonb) to authenticated;
