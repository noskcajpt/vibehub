-- Owners must be able to read their own expired Stories so the private-media
-- migration can update the row. Other viewers still only see active Stories
-- allowed by the profile privacy rules.
drop policy if exists "Active stories visible according to account privacy" on public.stories;

create policy "Active stories visible according to account privacy"
on public.stories
for select
to authenticated
using (
  (expires_at > now() and private.vh_can_view_profile_content(user_id))
  or user_id = (select auth.uid())
);
