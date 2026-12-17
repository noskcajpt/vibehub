CREATE OR REPLACE FUNCTION private.vh_can_view_profile_content(p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    (SELECT auth.uid()) = p_owner_id
    OR (
      NOT private.vh_is_blocked_between((SELECT auth.uid()), p_owner_id)
      AND (
        NOT private.vh_is_private_account(p_owner_id)
        OR EXISTS (
          SELECT 1
          FROM public.follows f
          WHERE f.follower_id = (SELECT auth.uid())
            AND f.following_id = p_owner_id
            AND f.status = 'accepted'
        )
      )
    );
$function$;