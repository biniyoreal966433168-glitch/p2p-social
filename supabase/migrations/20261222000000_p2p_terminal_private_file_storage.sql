-- Private per-user storage for P2P Social Terminal uploads.
-- Files are stored under <auth.uid()>/<timestamp>-<filename>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'terminal-files',
  'terminal-files',
  false,
  20971520,
  array[
    'text/plain','text/html','text/css','text/markdown','text/x-log',
    'application/json','application/javascript','text/javascript',
    'application/x-sh','application/sql','application/yaml','text/yaml',
    'application/xml','application/pdf','application/zip',
    'image/jpeg','image/png','image/webp','image/svg+xml'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Terminal files: users read own files') then
    create policy "Terminal files: users read own files" on storage.objects
      for select to authenticated
      using (bucket_id='terminal-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Terminal files: users upload own files') then
    create policy "Terminal files: users upload own files" on storage.objects
      for insert to authenticated
      with check (bucket_id='terminal-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Terminal files: users update own files') then
    create policy "Terminal files: users update own files" on storage.objects
      for update to authenticated
      using (bucket_id='terminal-files' and (storage.foldername(name))[1]=(select auth.uid())::text)
      with check (bucket_id='terminal-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Terminal files: users delete own files') then
    create policy "Terminal files: users delete own files" on storage.objects
      for delete to authenticated
      using (bucket_id='terminal-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
  end if;
end $$;
