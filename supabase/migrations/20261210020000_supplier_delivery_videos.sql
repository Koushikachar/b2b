-- Delivery videos (owner, 2026-12-10). Suppliers upload full-length customer
-- delivery videos; a worker on the app server (scripts/delivery-video-worker.mjs)
-- edits each into a 1-minute highlight clip with music and publishes it.
-- Rows with company_id null are Direct2Hub's own (scripts/upload-delivery-videos.ts).

create table if not exists public.delivery_videos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  -- Original in the private inbox bucket; removed once edited.
  source_path text,
  -- Edited clip and poster in the public delivery_videos bucket.
  video_path text,
  poster_path text,
  status text not null default 'queued'
    constraint delivery_videos_status check (status in ('queued', 'processing', 'ready', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists delivery_videos_ready_idx on public.delivery_videos (created_at desc) where status = 'ready';
create index if not exists delivery_videos_company_idx on public.delivery_videos (company_id, created_at desc);

alter table public.delivery_videos enable row level security;
revoke all on public.delivery_videos from anon, authenticated;
grant select on public.delivery_videos to anon, authenticated;
grant insert, delete on public.delivery_videos to authenticated;

-- Everyone sees finished clips; a company's members also see their own queue.
create policy delivery_videos_select on public.delivery_videos for select to anon, authenticated
  using (status = 'ready' or (company_id is not null and internal.is_company_member(company_id)));

-- Members queue their own company's uploads (the worker does the rest).
create policy delivery_videos_insert on public.delivery_videos for insert to authenticated
  with check (
    company_id is not null
    and internal.is_company_member(company_id)
    and uploaded_by = (select auth.uid())
    and status = 'queued'
    and video_path is null and poster_path is null and error is null
    and source_path like company_id::text || '/%'
  );

create policy delivery_videos_delete on public.delivery_videos for delete to authenticated
  using (company_id is not null and internal.is_company_member(company_id));

-- Private inbox for the originals: up to 1 GB, videos only. Members may only
-- write into their own company's folder; only the worker (service role) reads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery_video_inbox', 'delivery_video_inbox', false, 1073741824,
        array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/3gpp', 'video/x-m4v'])
on conflict (id) do nothing;

drop policy if exists "delivery_video_inbox_insert_member" on storage.objects;
create policy "delivery_video_inbox_insert_member"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'delivery_video_inbox'
    and exists (
      select 1 from public.companies c
      where c.id::text = (storage.foldername(name))[1]
        and internal.is_company_member(c.id)
    )
  );
