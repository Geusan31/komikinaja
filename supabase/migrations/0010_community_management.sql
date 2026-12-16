-- ============================================================
-- KomikinAja — Migrasi 0010 (Community Management & Safety)
-- Menambah policy create/manage komunitas, moderasi post/comment,
-- dan like per-user agar tidak spam.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Policy komunitas (create/update/delete)
-- ------------------------------------------------------------
drop policy if exists "Users can create communities" on public.communities;
create policy "Users can create communities"
  on public.communities for insert
  with check (
    auth.uid() is not null
    and (creator_id = auth.uid() or creator_id is null)
  );

drop policy if exists "Owners or admins can update communities" on public.communities;
create policy "Owners or admins can update communities"
  on public.communities for update
  using (
    auth.uid() = creator_id
    or public.is_admin()
  )
  with check (
    auth.uid() = creator_id
    or public.is_admin()
  );

drop policy if exists "Owners or admins can delete communities" on public.communities;
create policy "Owners or admins can delete communities"
  on public.communities for delete
  using (
    auth.uid() = creator_id
    or public.is_admin()
  );

-- ------------------------------------------------------------
-- 2. Policy post/comment moderation (owner / pemilik komunitas / admin)
-- ------------------------------------------------------------
drop policy if exists "Owners or admins can delete posts" on public.community_posts;
create policy "Owners or admins can delete posts"
  on public.community_posts for delete
  using (
    auth.uid() = author_id
    or public.is_admin()
    or exists (select 1 from public.communities c where c.id = community_id and c.creator_id = auth.uid())
  );

drop policy if exists "Owners can update own posts" on public.community_posts;
create policy "Owners can update own posts"
  on public.community_posts for update
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "Owners or admins can delete comments" on public.community_comments;
create policy "Owners or admins can delete comments"
  on public.community_comments for delete
  using (
    auth.uid() = user_id
    or public.is_admin()
    or exists (
      select 1
      from public.community_posts cp
      join public.communities c on c.id = cp.community_id
      where cp.id = post_id and c.creator_id = auth.uid()
    )
  );

-- ------------------------------------------------------------
-- 3. Reports: admin bisa melihat & update status
-- ------------------------------------------------------------
drop policy if exists "Admins can view reports" on public.community_reports;
create policy "Admins can view reports"
  on public.community_reports for select
  using (public.is_admin());

drop policy if exists "Admins can update reports" on public.community_reports;
create policy "Admins can update reports"
  on public.community_reports for update
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------------------------------------
-- 4. Like per-user (mencegah spam like)
-- ------------------------------------------------------------
create table if not exists public.community_post_likes (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.community_posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

alter table public.community_post_likes enable row level security;

drop policy if exists "Post likes viewable by everyone" on public.community_post_likes;
create policy "Post likes viewable by everyone"
  on public.community_post_likes for select using (true);

drop policy if exists "Users can like posts" on public.community_post_likes;
create policy "Users can like posts"
  on public.community_post_likes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can unlike own likes" on public.community_post_likes;
create policy "Users can unlike own likes"
  on public.community_post_likes for delete
  using (auth.uid() = user_id);

-- Sinkronkan likes_count dengan data yang ada (best-effort).
update public.community_posts p
set likes_count = coalesce(l.count, 0)
from (
  select post_id, count(*)::int as count
  from public.community_post_likes
  group by post_id
) l
where p.id = l.post_id;
