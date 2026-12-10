-- Customer delivery / unboxing videos shown on the storefront (owner,
-- 2026-12-10). Public read; files are added with the service role by
-- scripts/upload-delivery-videos.ts (compressed MP4 + a JPEG poster each).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery_videos', 'delivery_videos', true, 31457280, array['video/mp4', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "delivery_videos_select_public" on storage.objects;
create policy "delivery_videos_select_public"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'delivery_videos');
