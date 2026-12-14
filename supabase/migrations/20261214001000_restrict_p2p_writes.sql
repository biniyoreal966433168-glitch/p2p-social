
drop policy if exists "Create own P2P orders" on public.p2p_orders;
drop policy if exists p2p_orders_feature_insert on public.p2p_orders;
drop policy if exists "Update own P2P orders" on public.p2p_orders;
revoke insert, update, delete, truncate, references, trigger on table public.p2p_orders from anon, authenticated;
grant select on table public.p2p_orders to anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on table public.create_order_fee_payments from anon, authenticated;
grant select on table public.create_order_fee_payments to authenticated;
revoke all on function public.create_p2p_order(text,text,numeric,numeric,text) from public, anon, authenticated;
revoke all on function public.create_p2p_ton_buy_order(numeric,text,numeric,text) from public, anon, authenticated;
revoke all on function public.create_p2p_ton_buy_order(numeric,text,numeric,text,integer,numeric,numeric,text) from public, anon, authenticated;
revoke all on function public.create_p2p_ton_sell_order(numeric,text,numeric,text) from public, anon, authenticated;
revoke all on function public.create_p2p_usdt_buy_order(numeric,text,numeric,text) from public, anon, authenticated;
revoke all on function public.create_p2p_usdt_buy_order(numeric,text,numeric,text,integer,numeric,numeric,text) from public, anon, authenticated;
revoke all on function public.create_p2p_usdt_sell_order(numeric,text,numeric,text) from public, anon, authenticated;
revoke all on function public.complete_p2p_trade(bigint) from public, anon, authenticated;
