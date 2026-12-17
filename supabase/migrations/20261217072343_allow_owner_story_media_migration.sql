-- Allow an account owner to update their own story row.
-- Required for moving existing private-profile Story files into private storage.
-- MFA remains enforced; the owner cannot transfer the story to another account.

drop policy if exists "Users update own stories with MFA" on public.stories;
create policy "Users update own stories with MFA"
on public.stories
for update to authenticated
using (
  user_id = (select auth.uid())
  and (select private.vh_mfa_satisfied())
)
with check (
  user_id = (select auth.uid())
  and (select private.vh_mfa_satisfied())
);