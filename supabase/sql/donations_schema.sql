create table if not exists public.donation_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 5000),
  image_url text,
  beneficiary_id uuid not null references auth.users(id) on delete restrict,
  beneficiary_name text not null check (char_length(beneficiary_name) between 1 and 120),
  currency text not null check (currency in ('TON','USDT')),
  recipient_address text not null,
  status text not null default 'active' check (status in ('active','closed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.donation_submissions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.donation_campaigns(id) on delete restrict,
  donor_id uuid not null references auth.users(id) on delete restrict,
  amount numeric(30,9) not null check (amount > 0),
  currency text not null check (currency in ('TON','USDT')),
  transaction_hash text not null unique check (char_length(transaction_hash) between 32 and 128),
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists donation_campaigns_status_created_idx on public.donation_campaigns(status, created_at desc);
create index if not exists donation_submissions_campaign_status_idx on public.donation_submissions(campaign_id, status, created_at desc);
create index if not exists donation_submissions_donor_idx on public.donation_submissions(donor_id, created_at desc);
alter table public.donation_campaigns enable row level security;
alter table public.donation_submissions enable row level security;
revoke all on public.donation_campaigns from anon, authenticated;
revoke all on public.donation_submissions from anon, authenticated;
grant all on public.donation_campaigns to service_role;
grant all on public.donation_submissions to service_role;
