-- VibeHub security patch: remove public access to phone fields in profiles.
-- Safe to run in Supabase SQL Editor. Existing profile data is preserved.
revoke select, insert, update, delete on table public.profiles from anon, authenticated;

grant select (
  id, display_name, name, username, bio, avatar_url,
  note, notes, status_note, is_online, last_seen, created_at, updated_at
) on table public.profiles to anon, authenticated;

grant insert (
  id, display_name, name, username, bio, avatar_url,
  note, notes, status_note, is_online, last_seen
) on table public.profiles to authenticated;

grant update (
  display_name, name, username, bio, avatar_url,
  note, notes, status_note, is_online, last_seen
) on table public.profiles to authenticated;

-- RLS policies continue to restrict profile inserts/updates to the account owner.