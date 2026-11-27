-- =============================================================================
-- AgroSOL — 0002_storage.sql
-- Bucket de fotos de cosechas en Supabase Storage.
-- - Lectura pública (son fotos de catálogo; no contienen datos personales).
-- - Escritura: solo PRODUCTORES y solo dentro de su propia carpeta "<auth.uid()>/...".
-- - Máx. 4 MB, solo JPG/PNG/WebP (lo hace cumplir el propio Storage, además de Zod).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- storage.objects ya tiene RLS activa en Supabase. Políticas solo para este bucket:

-- Subir: productor, a su carpeta.
create policy listing_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.my_role() = 'producer'
  );

-- Reemplazar/borrar: solo archivos de su carpeta.
create policy listing_photos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy listing_photos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- (Sin política SELECT: el bucket es público, las fotos se sirven por su URL pública.)
