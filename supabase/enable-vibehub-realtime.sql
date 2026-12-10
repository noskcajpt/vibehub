-- VibeHub: habilita eventos Realtime para as tabelas usadas pela aplicação.
-- As políticas RLS existentes continuam a controlar quais as linhas visíveis.
alter publication supabase_realtime
  add table public.comments,
             public.follows,
             public.likes,
             public.messages,
             public.notifications,
             public.profiles,
             public.stories;
