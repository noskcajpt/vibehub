-- VibeHub social/privacy foundation
-- Applied to Supabase project nxurfosepxatjsbfqnks on 2026-12-13.

create table if not exists public.account_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_private boolean not null default false,
  dm_permission text not null default 'following' check (dm_permission in ('everyone','following','nobody')),
  comment_permission text not null default 'everyone' check (comment_permission in ('everyone','followers','nobody')),
  notification_preferences jsonb not null default '{"likes":true,"comments":true,"follows":true,"messages":true,"mentions":true,"reports":true}'::jsonb,
  age_confirmed_at timestamptz,
  accepted_terms_version text,
  accepted_privacy_version text,
  updated_at timestamptz not null default now()
);
alter table public.account_settings enable row level security;
create policy "Users manage own account settings" on public.account_settings
 for all to authenticated
 using ((select auth.uid()) = user_id)
 with check ((select auth.uid()) = user_id);
grant select,insert,update,delete on public.account_settings to authenticated;

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
create policy "Users view own blocks" on public.user_blocks for select to authenticated using ((select auth.uid()) = blocker_id);
create policy "Users create own blocks" on public.user_blocks for insert to authenticated with check ((select auth.uid()) = blocker_id);
create policy "Users remove own blocks" on public.user_blocks for delete to authenticated using ((select auth.uid()) = blocker_id);
grant select,insert,delete on public.user_blocks to authenticated;

create table if not exists public.user_mutes (
  muter_id uuid not null references auth.users(id) on delete cascade,
  muted_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  check (muter_id <> muted_id)
);
alter table public.user_mutes enable row level security;
create policy "Users view own mutes" on public.user_mutes for select to authenticated using ((select auth.uid()) = muter_id);
create policy "Users create own mutes" on public.user_mutes for insert to authenticated with check ((select auth.uid()) = muter_id);
create policy "Users remove own mutes" on public.user_mutes for delete to authenticated using ((select auth.uid()) = muter_id);
grant select,insert,delete on public.user_mutes to authenticated;

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.bookmarks enable row level security;
create policy "Users view own bookmarks" on public.bookmarks for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users save own bookmarks" on public.bookmarks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users remove own bookmarks" on public.bookmarks for delete to authenticated using ((select auth.uid()) = user_id);
grant select,insert,delete on public.bookmarks to authenticated;

create table if not exists public.post_reposts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, post_id)
);
alter table public.post_reposts enable row level security;
create policy "Reposts visible to authenticated" on public.post_reposts for select to authenticated using (true);
create policy "Users create own reposts" on public.post_reposts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users remove own reposts" on public.post_reposts for delete to authenticated using ((select auth.uid()) = user_id);
grant select,insert,delete on public.post_reposts to authenticated;

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment','profile','message')),
  target_id uuid not null,
  reason text not null check (reason in ('spam','harassment','hate','nudity','violence','fraud','underage','other')),
  details text check (details is null or char_length(details) <= 1500),
  status text not null default 'open' check (status in ('open','reviewing','actioned','dismissed')),
  created_at timestamptz not null default now()
);
alter table public.content_reports enable row level security;
create policy "Users submit own reports" on public.content_reports for insert to authenticated with check ((select auth.uid()) = reporter_id);
create policy "Reporters view own reports" on public.content_reports for select to authenticated using ((select auth.uid()) = reporter_id);
grant insert,select on public.content_reports to authenticated;

alter table public.comments add column if not exists parent_id uuid references public.comments(id) on delete cascade;
create index if not exists comments_parent_id_idx on public.comments(parent_id);
alter table public.follows add column if not exists status text not null default 'accepted' check (status in ('pending','accepted'));
drop policy if exists "Follows are visible to everyone" on public.follows;
create policy "Users see accepted follows and own requests" on public.follows for select to anon,authenticated
 using (status = 'accepted' or (select auth.uid()) = follower_id or (select auth.uid()) = following_id);
alter table public.messages add column if not exists read_at timestamptz;
alter table public.profiles add column if not exists cover_url text;
alter table public.profiles add column if not exists website_url text;
create index if not exists follows_following_status_idx on public.follows(following_id,status);
create index if not exists content_reports_status_created_idx on public.content_reports(status,created_at);
