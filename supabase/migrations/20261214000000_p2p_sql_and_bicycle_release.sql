
alter table public.create_order_fee_payments
  add column if not exists currency text not null default 'USDT',
  add column if not exists used_order_id bigint,
  add column if not exists used_at timestamptz;

create table if not exists public.p2p_release_requests (
  id uuid primary key default gen_random_uuid(),
  trade_id bigint not null unique references public.p2p_trades(id),
  seller_id uuid not null,
  buyer_id uuid not null,
  currency text not null check (currency in ('TON','USDT')),
  amount numeric(30,9) not null check (amount > 0),
  fee_percent numeric(12,6) not null default 0,
  fee_amount numeric(30,9) not null default 0,
  payout_amount numeric(30,9) not null check (payout_amount > 0),
  seller_source_address text not null,
  buyer_destination_address text not null,
  stage1_query_id text not null unique,
  stage1_status text not null default 'not_started',
  stage1_message_hash text,
  stage1_response jsonb,
  stage1_error text,
  stage1_at timestamptz,
  stage2_query_id text not null unique,
  stage2_status text not null default 'not_started',
  stage2_message_hash text,
  stage2_response jsonb,
  stage2_error text,
  stage2_at timestamptz,
  status text not null default 'created',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists p2p_release_requests_seller_created_idx on public.p2p_release_requests (seller_id, created_at desc);
create index if not exists p2p_release_requests_buyer_created_idx on public.p2p_release_requests (buyer_id, created_at desc);
alter table public.p2p_release_requests enable row level security;
revoke all on public.p2p_release_requests from anon, authenticated;
grant all on public.p2p_release_requests to service_role;

create or replace function public.create_p2p_market_order(
  p_order_type text, p_currency text, p_amount numeric, p_price numeric,
  p_payment_method text, p_trading_pair text,
  p_payment_time_limit integer default null, p_min_amount numeric default null,
  p_max_amount numeric default null, p_eligibility text default null,
  p_fee_transaction_hash text default null
)
returns public.p2p_orders
language plpgsql security definer set search_path = public
as $function$
declare
  v_uid uuid := auth.uid();
  v_order public.p2p_orders;
  v_username text;
  v_type text := lower(trim(coalesce(p_order_type,'')));
  v_currency text := upper(trim(coalesce(p_currency,'')));
  v_pair text := upper(trim(coalesce(p_trading_pair,'')));
  v_balance numeric := 0;
  v_locked numeric := 0;
  v_available numeric := 0;
  v_checked_at timestamptz;
  v_global public.admin_wallet_policy%rowtype;
  v_user public.admin_user_wallet_policy%rowtype;
  v_fee_percent numeric := 0;
  v_fixed_fee numeric := 0;
  v_fee_amount numeric := 0;
  v_fee_precision integer := 6;
  v_fee_payment public.create_order_fee_payments%rowtype;
begin
  if v_uid is null then raise exception 'You must be logged in.'; end if;
  if v_type not in ('buy','sell') then raise exception 'Order type must be buy or sell.'; end if;
  if v_currency not in ('TON','USDT') then raise exception 'Currency must be TON or USDT.'; end if;
  if p_amount is null or p_amount <= 0.3 then raise exception 'Minimum order amount must be greater than 0.3 TON or USDT.'; end if;
  if p_price is null or p_price <= 0 then raise exception 'Enter a valid order price.'; end if;
  if p_payment_method is null or trim(p_payment_method) = '' then raise exception 'Payment method is required.'; end if;
  if array_length(regexp_split_to_array(trim(p_payment_method), '\s*,\s*'), 1) > 10 then raise exception 'You can select up to 10 payment methods.'; end if;
  if v_pair !~ '^(TON|USDT)_[A-Z]{3,5}$' or split_part(v_pair,'_',1) <> v_currency then raise exception 'Trading pair does not match the selected currency.'; end if;
  if p_payment_time_limit is not null and p_payment_time_limit not between 1 and 4320 then raise exception 'Invalid payment time limit.'; end if;
  if p_min_amount is not null and p_min_amount < 0 then raise exception 'Invalid minimum order limit.'; end if;
  if p_max_amount is not null and p_max_amount <= 0 then raise exception 'Invalid maximum order limit.'; end if;
  if p_min_amount is not null and p_max_amount is not null and p_min_amount > p_max_amount then raise exception 'Minimum order limit cannot exceed maximum order limit.'; end if;
  if p_min_amount is not null and p_min_amount > p_amount * p_price then raise exception 'Minimum order limit cannot exceed this order total.'; end if;
  if p_max_amount is not null and p_max_amount > p_amount * p_price then raise exception 'Maximum order limit cannot exceed this order total.'; end if;

  select username into v_username from public.profiles where id = v_uid limit 1;
  if coalesce(trim(v_username),'') = '' then raise exception 'Create a P2P Social username before creating an order.'; end if;

  select * into v_global from public.admin_wallet_policy where id = true;
  select * into v_user from public.admin_user_wallet_policy where user_id = v_uid;
  if v_currency = 'TON' then
    v_fee_precision := 9;
    v_fee_percent := coalesce(v_user.p2p_create_fee_percent, v_global.p2p_create_fee_percent, 0);
    v_fixed_fee := coalesce(v_user.p2p_create_fixed_ton, v_global.p2p_create_fixed_ton, 0);
  else
    v_fee_precision := 6;
    v_fee_percent := coalesce(v_user.p2p_create_fee_percent, v_global.p2p_create_fee_percent, 0);
    v_fixed_fee := coalesce(v_user.p2p_create_fixed_usdt, v_global.p2p_create_fixed_usdt, 0);
  end if;
  if v_fee_percent < 0 or v_fee_percent > 100 or v_fixed_fee < 0 then raise exception 'Invalid P2P creation fee configuration.'; end if;
  v_fee_amount := round((p_amount * v_fee_percent / 100 + v_fixed_fee), v_fee_precision);

  if v_type = 'sell' then
    select balance, checked_at into v_balance, v_checked_at
    from public.bicycle_balance_snapshots
    where user_id = v_uid and currency = v_currency
    order by checked_at desc limit 1 for update;
    if v_checked_at is null or v_checked_at < now() - interval '10 minutes' then
      raise exception 'Blockchain balance snapshot is missing or older than 10 minutes. Refresh your balance and try again.';
    end if;
    select public.get_p2p_locked_balance(v_uid, v_currency) into v_locked;
    v_available := greatest(0, coalesce(v_balance,0) - coalesce(v_locked,0));
    if p_amount > v_available then raise exception 'Insufficient available % balance after P2P reservations. Available: %', v_currency, v_available; end if;
  end if;

  if v_fee_amount > 0 then
    if coalesce(trim(p_fee_transaction_hash),'') = '' then raise exception 'P2P creation fee payment is required before creating this order.'; end if;
    select * into v_fee_payment from public.create_order_fee_payments
    where user_id = v_uid and transaction_hash = trim(p_fee_transaction_hash)
      and currency = v_currency and status = 'verified' and used_order_id is null
      and order_amount = p_amount and fee_amount = v_fee_amount
    for update;
    if not found then raise exception 'Verified P2P creation fee was not found or has already been used.'; end if;
  end if;

  insert into public.p2p_orders (
    user_id, username, order_type, pair, amount, remaining_amount, price,
    payment_method, status, payment_time_limit, min_amount, max_amount, eligibility,
    creation_fee_percent, creation_fee_amount, creation_fee_fixed, creation_fee_status, creation_fee_tx_hash
  ) values (
    v_uid, v_username, v_type, v_pair, p_amount, p_amount, p_price,
    trim(p_payment_method), 'open', p_payment_time_limit, p_min_amount, p_max_amount,
    nullif(trim(coalesce(p_eligibility,'')),''),
    v_fee_percent, v_fee_amount, v_fixed_fee,
    case when v_fee_amount > 0 then 'verified' else 'not_charged' end,
    case when v_fee_amount > 0 then trim(p_fee_transaction_hash) else null end
  ) returning * into v_order;

  if v_fee_amount > 0 then
    update public.create_order_fee_payments set used_order_id = v_order.id, used_at = now() where id = v_fee_payment.id;
  end if;
  return v_order;
end;
$function$;
revoke all on function public.create_p2p_market_order(text,text,numeric,numeric,text,text,integer,numeric,numeric,text,text) from public, anon;
grant execute on function public.create_p2p_market_order(text,text,numeric,numeric,text,text,integer,numeric,numeric,text,text) to authenticated;
revoke execute on function public.record_create_order_fee(text,text,numeric,numeric) from public, anon, authenticated;
revoke all on function public.p2p_release_trade(bigint,uuid) from public, anon, authenticated;
create or replace function public.p2p_release_trade(p_trade_id bigint, p_seller_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $function$
begin
  raise exception 'P2P release must be submitted through the p2p-release Edge Function. No database balance credit was made.';
end;
$function$;
revoke all on function public.p2p_release_trade(bigint,uuid) from public, anon, authenticated;
