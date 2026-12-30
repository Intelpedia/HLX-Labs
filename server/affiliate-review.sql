create table public.hlx_affiliates (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique references public.cleffo_discount_codes(code),
  commission_basis_points integer not null check (commission_basis_points between 0 and 10000),
  starts_at timestamptz not null default now(),
  active boolean not null default true
);

alter table public.hlx_affiliates enable row level security;
revoke all on table public.hlx_affiliates from public, anon, authenticated;
grant select, insert, update, delete on table public.hlx_affiliates to service_role;

create or replace function public.hlx_affiliate_review(affiliate_user_id uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'code', affiliate.code,
    'starts_at', affiliate.starts_at,
    'commission_basis_points', affiliate.commission_basis_points,
    'paid_orders', history.paid_orders,
    'product_sales_cents', history.product_sales_cents,
    'estimated_commission_cents', round(history.product_sales_cents * affiliate.commission_basis_points::numeric / 10000),
    'monthly', history.monthly
  )
  from public.hlx_affiliates affiliate
  cross join lateral (
    with monthly_sales as (
      select date_trunc('month', payment.created_at at time zone 'America/New_York') as month_start,
        count(*) as paid_orders,
        sum(payment.subtotal_cents - coalesce(payment.discount_cents, 0)) as product_sales_cents
      from public.cleffo_sessions payment
      where payment.discount_code = affiliate.code
        and payment.created_at >= affiliate.starts_at
        and payment.created_at <= statement_timestamp()
        and payment.payment_state = 'completed'
        and payment.currency = 'USD'
        and not payment.is_test
      group by 1
    ), months as (
      select calendar.month_start,
        coalesce(sales.paid_orders, 0) as paid_orders,
        coalesce(sales.product_sales_cents, 0) as product_sales_cents
      from generate_series(
        date_trunc('month', least(affiliate.starts_at, statement_timestamp()) at time zone 'America/New_York'),
        date_trunc('month', statement_timestamp() at time zone 'America/New_York'),
        interval '1 month'
      ) as calendar(month_start)
      left join monthly_sales sales using (month_start)
    )
    select sum(months.paid_orders) as paid_orders,
      sum(months.product_sales_cents) as product_sales_cents,
      jsonb_agg(jsonb_build_object(
        'month', to_char(months.month_start, 'YYYY-MM'),
        'paid_orders', months.paid_orders,
        'product_sales_cents', months.product_sales_cents,
        'estimated_commission_cents', round(months.product_sales_cents * affiliate.commission_basis_points::numeric / 10000)
      ) order by months.month_start desc) as monthly
    from months
  ) history
  where affiliate.user_id = affiliate_user_id and affiliate.active;
$$;

revoke all on function public.hlx_affiliate_review(uuid) from public, anon, authenticated;
grant execute on function public.hlx_affiliate_review(uuid) to service_role;
