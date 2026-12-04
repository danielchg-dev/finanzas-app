-- Índice para la llave foránea compuesta (expense_id, trip_id) de las partes de cada gasto
create index if not exists trip_expense_shares_expense_trip_idx on public.trip_expense_shares (expense_id, trip_id);
