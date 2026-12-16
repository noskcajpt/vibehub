-- VibeHub: align story expiry and private media storage with the live app.
-- Safe to run repeatedly; does not delete or rewrite existing stories or files.

alter table public.stories
  alter column expires_at set default (now() + interval '30 days');

-- Keep story likes consistent with the MFA requirement used by other social writes.
drop policy if exists "Users like visible stories as themselves" on public.story_likes;
create policy "Users like visible stories as themselves"
on public.story_likes
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select private.vh_mfa_satisfied())
  and exists (
    select 1
    from public.stories s
    where s.id = story_likes.story_id
      and s.expires_at > now()
      and private.vh_can_view_profile_content(s.user_id)
  )
);

drop policy if exists "Users can remove their own story likes" on public.story_likes;
create policy "Users can remove their own story likes"
on public.story_likes
for delete to authenticated
using (
  (select auth.uid()) = user_id
  and (select private.vh_mfa_satisfied())
);

-- Private-profile story media must remain in a private bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'private-media',
  'private-media',
  false,
  52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
