-- Consolidate equivalent read/delete policies without changing who can access rows.

drop policy if exists "Users unfollow as themselves" on public.follows;

drop policy if exists "Moderators with MFA can view content reports" on public.content_reports;
drop policy if exists "Reporters view own reports" on public.content_reports;

create policy "Reporters and moderators can view permitted reports"
on public.content_reports
for select to authenticated
using (
  (select auth.uid()) = reporter_id
  or (
    (select public.vh_is_moderator())
    and coalesce((select auth.jwt())->>'aal', 'aal1') = 'aal2'
  )
);