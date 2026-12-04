-- Índices para las llaves foráneas a auth.users (borrar un usuario no recorre toda la tabla)
create index if not exists debt_payments_user_idx on public.debt_payments (user_id);
create index if not exists goal_contributions_user_idx on public.goal_contributions (user_id);
