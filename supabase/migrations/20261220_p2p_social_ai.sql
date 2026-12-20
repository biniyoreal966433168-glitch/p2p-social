-- P2P Social AI: private conversation history and administrator-managed knowledge.
create extension if not exists pgcrypto;

create table if not exists public.p2p_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists p2p_ai_conversations_user_updated_idx
  on public.p2p_ai_conversations(user_id, updated_at desc);
alter table public.p2p_ai_conversations enable row level security;
drop policy if exists "Users read their AI conversations" on public.p2p_ai_conversations;
create policy "Users read their AI conversations" on public.p2p_ai_conversations
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users create their AI conversations" on public.p2p_ai_conversations;
create policy "Users create their AI conversations" on public.p2p_ai_conversations
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update their AI conversations" on public.p2p_ai_conversations;
create policy "Users update their AI conversations" on public.p2p_ai_conversations
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.p2p_ai_knowledge (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  content text not null check (char_length(content) between 1 and 12000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists p2p_ai_knowledge_created_idx
  on public.p2p_ai_knowledge(created_at desc);
alter table public.p2p_ai_knowledge enable row level security;
-- No client policies: only the authenticated Edge Function's service-role client can read or write knowledge.

GRANT ALL ON TABLE public.p2p_ai_conversations TO service_role;
GRANT ALL ON TABLE public.p2p_ai_knowledge TO service_role;
