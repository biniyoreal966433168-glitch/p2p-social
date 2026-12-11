-- Independent TON / USDT wallet and P2P market access locks.
-- Run once in the Supabase SQL Editor before deploying admin-controller.
create table if not exists public.admin_asset_access_locks (
  id boolean primary key default true check (id = true),
  usdt_balance boolean not null default false,
  usdt_address boolean not null default false,
  usdt_market boolean not null default false,
  ton_balance boolean not null default false,
  ton_address boolean not null default false,
  ton_market boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.admin_asset_access_locks (id)
values (true)
on conflict (id) do nothing;

alter table public.admin_asset_access_locks enable row level security;
drop policy if exists "Public can read asset access lock state" on public.admin_asset_access_locks;
create policy "Public can read asset access lock state"
  on public.admin_asset_access_locks for select
  to anon, authenticated
  using (true);
revoke insert, update, delete on public.admin_asset_access_locks from anon, authenticated;
grant select on public.admin_asset_access_locks to anon, authenticated;
grant all on public.admin_asset_access_locks to service_role;
