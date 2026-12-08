-- =====================================================================
-- Smart Oylik — 5/5: Rasm saqlash (Storage) va Realtime
-- =====================================================================

-- Profil rasmlari uchun ochiq bucket (5 MB gacha, faqat rasm)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Yo'l qoidasi:
--   employees/<employee_id>/<fayl>  — faqat admin yuklaydi
--   users/<auth.uid()>/<fayl>       — foydalanuvchi o'z rasmini yuklaydi
create policy "avatars read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars');

create policy "avatars insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars' and (
      (public.is_admin() and (storage.foldername(name))[1] in ('employees', 'users'))
      or ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

create policy "avatars update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars' and (
      public.is_admin()
      or ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

create policy "avatars delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars' and (
      public.is_admin()
      or ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

-- Realtime: daromad o'zgarganda ekranlar avtomatik yangilanadi (RLS hisobga olinadi)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.tasks,
      public.task_completions,
      public.bonuses,
      public.salary_transactions,
      public.salary_payments,
      public.employees,
      public.activity_logs;
  end if;
end;
$$;
