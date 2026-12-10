-- P2P Social feature locks.
-- Global rules apply to everyone; a user-specific row overrides the global row.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create table if not exists public.admin_feature_locks (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null,
  scope text not null,
  user_id uuid references auth.users(id) on delete cascade,
  is_locked boolean not null,
  reason text,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_feature_locks
  drop constraint if exists admin_feature_locks_feature_key_check;
alter table public.admin_feature_locks
  add constraint admin_feature_locks_feature_key_check
  check (feature_key in (
    'ton_wallet','usdt_wallet','ton_p2p_market','usdt_p2p_market',
    'message_text','message_photo','post_text','post_photo','id_verification'
  ));
alter table public.admin_feature_locks
  drop constraint if exists admin_feature_locks_scope_check;
alter table public.admin_feature_locks
  add constraint admin_feature_locks_scope_check check (scope in ('global','user'));
alter table public.admin_feature_locks
  drop constraint if exists admin_feature_locks_scope_user_check;
alter table public.admin_feature_locks
  add constraint admin_feature_locks_scope_user_check
  check ((scope = 'global' and user_id is null) or (scope = 'user' and user_id is not null));
alter table public.admin_feature_locks
  drop constraint if exists admin_feature_locks_scope_feature_user_key;
alter table public.admin_feature_locks
  add constraint admin_feature_locks_scope_feature_user_key
  unique nulls not distinct (feature_key, scope, user_id);

alter table public.admin_feature_locks enable row level security;
revoke all on public.admin_feature_locks from public, anon, authenticated;
grant all on public.admin_feature_locks to service_role;

create or replace function private.is_feature_locked(p_feature_key text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select l.is_locked
       from public.admin_feature_locks l
      where l.feature_key = case p_feature_key
        when 'wallet_ton' then 'ton_wallet'
        when 'wallet_usdt' then 'usdt_wallet'
        when 'market_ton' then 'ton_p2p_market'
        when 'market_usdt' then 'usdt_p2p_market'
        else p_feature_key end
        and l.scope = 'user' and l.user_id = p_user_id
      limit 1),
    (select l.is_locked
       from public.admin_feature_locks l
      where l.feature_key = case p_feature_key
        when 'wallet_ton' then 'ton_wallet'
        when 'wallet_usdt' then 'usdt_wallet'
        when 'market_ton' then 'ton_p2p_market'
        when 'market_usdt' then 'usdt_p2p_market'
        else p_feature_key end
        and l.scope = 'global' and l.user_id is null
      limit 1),
    false
  );
$$;
revoke all on function private.is_feature_locked(text, uuid) from public;
grant execute on function private.is_feature_locked(text, uuid) to anon, authenticated, service_role;

create or replace function public.get_my_feature_locks()
returns table(feature_key text, is_locked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select keys.feature_key, private.is_feature_locked(keys.feature_key, auth.uid())
  from (values
    ('ton_wallet'),('usdt_wallet'),('ton_p2p_market'),('usdt_p2p_market'),
    ('message_text'),('message_photo'),('post_text'),('post_photo'),('id_verification')
  ) as keys(feature_key);
$$;
revoke all on function public.get_my_feature_locks() from public, anon;
grant execute on function public.get_my_feature_locks() to authenticated;

create or replace function private.guard_feature_locked_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid;
begin
  if tg_table_name = 'messages' then
    v_uid := coalesce(auth.uid(), new.sender_id);
    if lower(coalesce(new.message_type, 'text')) = 'text'
       and private.is_feature_locked('message_text', v_uid) then
      raise exception 'Text messaging is temporarily locked for this account.' using errcode = '42501';
    end if;
    if lower(coalesce(new.message_type, 'text')) = 'photo'
       and private.is_feature_locked('message_photo', v_uid) then
      raise exception 'Photo messaging is temporarily locked for this account.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'posts' then
    v_uid := coalesce(auth.uid(), new.user_id);
    if nullif(btrim(coalesce(new.content, '')), '') is not null
       and private.is_feature_locked('post_text', v_uid) then
      raise exception 'Text posts are temporarily locked for this account.' using errcode = '42501';
    end if;
    if nullif(btrim(coalesce(new.media_url, '')), '') is not null
       and lower(coalesce(new.media_type, '')) in ('photo','image','picture')
       and private.is_feature_locked('post_photo', v_uid) then
      raise exception 'Photo posts are temporarily locked for this account.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_feature_locked_content() from public;

drop trigger if exists messages_feature_lock_guard on public.messages;
create trigger messages_feature_lock_guard before insert on public.messages
for each row execute function private.guard_feature_locked_content();
drop trigger if exists posts_feature_lock_guard on public.posts;
create trigger posts_feature_lock_guard before insert or update of content, media_type, media_url on public.posts
for each row execute function private.guard_feature_locked_content();

create or replace function private.guard_p2p_market_feature_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_feature text; v_pair text;
begin
  if tg_table_name = 'p2p_orders' then
    if tg_op = 'UPDATE'
       and lower(coalesce(new.status, '')) in ('cancelled','canceled','closed','completed','expired')
       and new.pair is not distinct from old.pair
       and new.amount is not distinct from old.amount
       and new.price is not distinct from old.price then
      return new;
    end if;
    v_pair := upper(coalesce(new.pair, ''));
    v_feature := case when v_pair like '%USDT%' then 'market_usdt'
                      when v_pair like '%TON%' then 'market_ton' else null end;
    if v_feature is null then
      raise exception 'Unsupported P2P market pair.' using errcode = '22023';
    end if;
    if private.is_feature_locked(v_feature, new.user_id) then
      raise exception 'This P2P market is temporarily locked for this account.' using errcode = '42501';
    end if;
    return new;
  end if;

  select upper(coalesce(o.pair, '')) into v_pair
  from public.p2p_orders o where o.id = new.order_id;
  v_feature := case when v_pair like '%USDT%' then 'market_usdt'
                    when v_pair like '%TON%' then 'market_ton' else null end;
  if v_feature is null then
    raise exception 'P2P market could not be identified for this trade.' using errcode = '22023';
  end if;
  if private.is_feature_locked(v_feature, new.buyer_id)
     or private.is_feature_locked(v_feature, new.seller_id) then
    raise exception 'This P2P market is temporarily locked for one of the trade participants.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_p2p_market_feature_lock() from public;
drop trigger if exists p2p_orders_feature_lock_guard on public.p2p_orders;
create trigger p2p_orders_feature_lock_guard before insert or update of pair, amount, price, status on public.p2p_orders
for each row execute function private.guard_p2p_market_feature_lock();
drop trigger if exists p2p_trades_feature_lock_guard on public.p2p_trades;
create trigger p2p_trades_feature_lock_guard before insert on public.p2p_trades
for each row execute function private.guard_p2p_market_feature_lock();

drop policy if exists messages_insert_own on public.messages;
create policy messages_insert_own on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (select 1 from public.conversations c
    where c.id = messages.conversation_id and (c.user_one = auth.uid() or c.user_two = auth.uid()))
  and (
    (lower(coalesce(message_type, 'text')) = 'text' and not private.is_feature_locked('message_text', auth.uid()))
    or (lower(coalesce(message_type, 'text')) = 'photo' and not private.is_feature_locked('message_photo', auth.uid()))
    or lower(coalesce(message_type, 'text')) not in ('text','photo')
  )
);

drop policy if exists "Authenticated users can create posts" on public.posts;
drop policy if exists authenticated_can_create_posts on public.posts;
create policy authenticated_can_create_posts on public.posts for insert to authenticated
with check (
  user_id = auth.uid()
  and (nullif(btrim(coalesce(content, '')), '') is null or not private.is_feature_locked('post_text', auth.uid()))
  and (nullif(btrim(coalesce(media_url, '')), '') is null
       or lower(coalesce(media_type, '')) not in ('photo','image','picture')
       or not private.is_feature_locked('post_photo', auth.uid()))
);

drop policy if exists "Create own P2P orders" on public.p2p_orders;
create policy "Create own P2P orders" on public.p2p_orders for insert to authenticated
with check (
  user_id = auth.uid()
  and not private.is_feature_locked(
    case when upper(coalesce(pair, '')) like '%USDT%' then 'market_usdt' else 'market_ton' end,
    auth.uid()
  )
);

drop policy if exists "View P2P orders" on public.p2p_orders;
drop policy if exists p2p_orders_select on public.p2p_orders;
drop policy if exists p2p_orders_select_market on public.p2p_orders;
create policy p2p_orders_select_market on public.p2p_orders for select to anon, authenticated
using (
  user_id = auth.uid()
  or (status = any (array['active','open','pending']::text[])
      and not private.is_feature_locked(
        case when upper(coalesce(pair, '')) like '%USDT%' then 'market_usdt' else 'market_ton' end,
        auth.uid()
      )
      and not private.is_feature_locked(
        case when upper(coalesce(pair, '')) like '%USDT%' then 'market_usdt' else 'market_ton' end,
        user_id
      ))
);

drop policy if exists p2p_feature_post_photo_upload on storage.objects;
create policy p2p_feature_post_photo_upload on storage.objects for insert to authenticated
with check (bucket_id = 'post-images' and not private.is_feature_locked('post_photo', auth.uid()));

drop policy if exists p2p_feature_message_photo_upload on storage.objects;
create policy p2p_feature_message_photo_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'message-media'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (
    lower(name) ~ '\\.(ogg|m4a|mp3|wav|webm)$'
    or not private.is_feature_locked('message_photo', auth.uid())
  )
);

-- Compatibility RPC used by the current frontend and P2P Edge Function.
-- Keep the response shape stable while the canonical function returns is_locked.
create or replace function public.get_my_feature_access()
returns table(feature_key text, locked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select access.feature_key, access.is_locked as locked
  from public.get_my_feature_locks() as access;
$$;
revoke all on function public.get_my_feature_access() from public, anon;
grant execute on function public.get_my_feature_access() to authenticated;
