-- VibeHub: expor apenas os campos de perfil destinados a apresentação pública.
-- Campos internos (note, notes e role) ficam inacessíveis a anon e authenticated.

revoke select on table public.profiles from public, anon, authenticated;
revoke select (note, notes, role) on table public.profiles from public, anon, authenticated;

grant select (
  id,
  display_name,
  name,
  username,
  bio,
  avatar_url,
  status_note,
  is_online,
  last_seen,
  created_at,
  updated_at
) on table public.profiles to anon, authenticated;
