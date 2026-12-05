-- Verification submissions: identity and merchant review
create table if not exists public.verification_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  verification_type text not null check (verification_type in ('identity','merchant')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  legal_name text,
  country text,
  document_type text,
  business_name text,
  business_category text,
  business_registration text,
  image_paths text[] not null,
  applicant_note text,
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists verification_submissions_status_created_idx
  on public.verification_submissions(status, created_at desc);
create index if not exists verification_submissions_user_type_idx
  on public.verification_submissions(user_id, verification_type, created_at desc);
create unique index if not exists verification_submissions_one_pending_per_type
  on public.verification_submissions(user_id, verification_type) where status = 'pending';

alter table public.profiles
  add column if not exists merchant_verification_status text not null default 'unverified',
  add column if not exists merchant_verified boolean not null default false;

alter table public.verification_submissions enable row level security;
grant select, insert on public.verification_submissions to authenticated;
drop policy if exists verification_submissions_insert_own on public.verification_submissions;
create policy verification_submissions_insert_own on public.verification_submissions
for insert to authenticated with check (auth.uid() = user_id and status = 'pending' and reviewed_by is null);
drop policy if exists verification_submissions_read_own on public.verification_submissions;
create policy verification_submissions_read_own on public.verification_submissions
for select to authenticated using (auth.uid() = user_id);
drop policy if exists verification_submissions_deny_update on public.verification_submissions;
create policy verification_submissions_deny_update on public.verification_submissions
for update to authenticated using (false) with check (false);
drop policy if exists verification_submissions_deny_delete on public.verification_submissions;
create policy verification_submissions_deny_delete on public.verification_submissions
for delete to authenticated using (false);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('verification-documents','verification-documents',false,5242880,array['image/jpeg'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg'];

drop policy if exists verification_documents_upload_own on storage.objects;
create policy verification_documents_upload_own on storage.objects
for insert to authenticated with check (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and lower(storage.extension(name)) = 'jpg'
);
drop policy if exists verification_documents_read_own on storage.objects;
create policy verification_documents_read_own on storage.objects
for select to authenticated using (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists verification_documents_no_update on storage.objects;
create policy verification_documents_no_update on storage.objects
for update to authenticated using (false) with check (false);
drop policy if exists verification_documents_no_delete on storage.objects;
create policy verification_documents_no_delete on storage.objects
for delete to authenticated using (false);

comment on table public.verification_submissions is 'Private identity and merchant verification requests; admin decisions are made by the admin-verification-review Edge Function.';
