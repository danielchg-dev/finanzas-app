-- Ingresos y gastos de los últimos meses, para la gráfica de tendencia de Inicio.
-- expense_to_day: gasto del mes solo hasta el mismo día de p_today, para comparar
-- "a esta altura del mes pasado" de forma justa.
create or replace function public.monthly_totals(p_today date default current_date, p_months int default 6)
returns table(month date, income numeric, expense numeric, expense_to_day numeric)
language sql
stable
set search_path = ''
as $$
  with months as (
    select (date_trunc('month', p_today) - make_interval(months => g))::date as month
    from generate_series(0, least(greatest(p_months, 1), 24) - 1) as g
  )
  select
    m.month,
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0),
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0),
    coalesce(sum(t.amount) filter (
      where t.type = 'expense' and extract(day from t.occurred_on) <= extract(day from p_today)
    ), 0)
  from months m
  left join public.transactions t
    on t.user_id = (select auth.uid())
   and t.type in ('income', 'expense')
   and t.occurred_on >= m.month
   and t.occurred_on < (m.month + interval '1 month')::date
  group by m.month
  order by m.month;
$$;

revoke execute on function public.monthly_totals(date, int) from public, anon;
grant execute on function public.monthly_totals(date, int) to authenticated;
