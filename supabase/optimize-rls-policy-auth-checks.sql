-- VibeHub: otimizar verificações de identidade e MFA nas políticas RLS.
-- As subconsultas escalares mantêm as regras, evitando repetir a função por linha.

alter policy "Users add own comments" on public.comments
  with check ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));

alter policy "Creators create disabled subscription plans" on public.creator_subscription_plans
  with check (creator_id = (select auth.uid()) and enabled = false and (select public.vh_mfa_satisfied()));
alter policy "Creators update disabled subscription plans" on public.creator_subscription_plans
  using (creator_id = (select auth.uid()) and enabled = false and (select public.vh_mfa_satisfied()))
  with check (creator_id = (select auth.uid()) and enabled = false and (select public.vh_mfa_satisfied()));

alter policy "Users follow as themselves" on public.follows
  with check ((select auth.uid()) = follower_id and (select public.vh_mfa_satisfied()));
alter policy "Users unfollow as themselves" on public.follows
  using ((select auth.uid()) = follower_id and (select public.vh_mfa_satisfied()));

alter policy "Users add own likes" on public.likes
  with check ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));
alter policy "Users remove own likes" on public.likes
  using ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));

alter policy "Participants read messages" on public.messages
  using (((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id) and (select public.vh_mfa_satisfied()));
alter policy "Sender sends own messages" on public.messages
  with check ((select auth.uid()) = sender_id and sender_id <> receiver_id and (select public.vh_mfa_satisfied()));

alter policy "Users mark own notifications read" on public.notifications
  using ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()))
  with check ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));
alter policy "Users read own notifications" on public.notifications
  using ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));

alter policy "Users create own posts" on public.posts
  with check ((select auth.uid()) = creator_id and (select public.vh_mfa_satisfied()));
alter policy "Users update own posts" on public.posts
  using ((select auth.uid()) = creator_id and (select public.vh_mfa_satisfied()))
  with check ((select auth.uid()) = creator_id and (select public.vh_mfa_satisfied()));

alter policy "Users create own profile" on public.profiles
  with check ((select auth.uid()) = id and (select public.vh_mfa_satisfied()));

alter policy "Users read own private profile" on public.profiles_private
  using ((select auth.uid()) = id);
alter policy "Users insert own private profile" on public.profiles_private
  with check ((select auth.uid()) = id);
alter policy "Users update own private profile" on public.profiles_private
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
alter policy "Users delete own private profile" on public.profiles_private
  using ((select auth.uid()) = id);

alter policy "Users can view own security events" on public.security_events
  using (user_id = (select auth.uid()));

alter policy "Users create their own stories" on public.stories
  with check ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));
alter policy "Users delete their own stories" on public.stories
  using ((select auth.uid()) = user_id and (select public.vh_mfa_satisfied()));

-- Otimizar também as políticas de eliminação/moderação e atualização de perfil.
-- A leitura de auth.jwt() é feita uma vez por instrução, sem alterar as regras MFA.
alter policy "Owners or moderators delete comments" on public.comments
  using (
    (
      (select auth.uid()) = user_id
      or (
        (select public.vh_is_moderator())
        and coalesce((select auth.jwt())->>'aal', 'aal1') = 'aal2'
      )
    )
    and (select public.vh_mfa_satisfied())
  );

alter policy "Owners or moderators delete posts" on public.posts
  using (
    (
      (select auth.uid()) = creator_id
      or (
        (select public.vh_is_moderator())
        and coalesce((select auth.jwt())->>'aal', 'aal1') = 'aal2'
      )
    )
    and (select public.vh_mfa_satisfied())
  );

alter policy "Users update own profile or admins" on public.profiles
  using (
    (
      (select auth.uid()) = id
      or (
        (select public.vh_is_admin())
        and coalesce((select auth.jwt())->>'aal', 'aal1') = 'aal2'
      )
    )
    and (select public.vh_mfa_satisfied())
  )
  with check (
    (
      (select auth.uid()) = id
      or (
        (select public.vh_is_admin())
        and coalesce((select auth.jwt())->>'aal', 'aal1') = 'aal2'
      )
    )
    and (select public.vh_mfa_satisfied())
  );
