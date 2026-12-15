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

create function public.hlx_affiliate_review(affiliate_user_id uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'code', affiliate.code,
    'starts_at', affiliate.starts_at,
    'commission_basis_points', affiliate.commission_basis_points,
    'paid_orders', sales.paid_orders,
    'product_sales_cents', sales.product_sales_cents,
    'estimated_commission_cents', round(sales.product_sales_cents * affiliate.commission_basis_points::numeric / 10000)
  )
  from public.hlx_affiliates affiliate
  cross join lateral (
    select count(*) as paid_orders,
      coalesce(sum(payment.subtotal_cents - coalesce(payment.discount_cents, 0)), 0) as product_sales_cents
    from public.cleffo_sessions payment
    where payment.discount_code = affiliate.code
      and payment.created_at >= affiliate.starts_at
      and payment.payment_state = 'completed'
      and payment.currency = 'USD'
      and not payment.is_test
  ) sales
  where affiliate.user_id = affiliate_user_id and affiliate.active;
$$;

revoke all on function public.hlx_affiliate_review(uuid) from public, anon, authenticated;
grant execute on function public.hlx_affiliate_review(uuid) to service_role;
