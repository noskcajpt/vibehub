-- VibeHub: corrigir permissões de profiles sem expor telefones.
-- Preserva os números existentes numa tabela privada antes de os retirar de profiles.

create table if not exists public.profiles_private (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text,
  phone_number text,
  updated_at timestamptz not null default now()
);

insert into public.profiles_private (id, phone, phone_number)
select id, phone, phone_number
from public.profiles
where phone is not null or phone_number is not null
on conflict (id) do update
set phone = coalesce(excluded.phone, public.profiles_private.phone),
    phone_number = coalesce(excluded.phone_number, public.profiles_private.phone_number),
    updated_at = now();

alter table public.profiles drop column if exists phone;
alter table public.profiles drop column if exists phone_number;

-- A tabela pública volta a ter permissões normais; já não contém telefones.
revoke all on table public.profiles from public, anon, authenticated;
revoke select (note, notes, role) on table public.profiles from public, anon, authenticated;
grant select (id, display_name, name, username, bio, avatar_url, status_note, is_online, last_seen, created_at, updated_at) on table public.profiles to anon, authenticated;
grant insert, update, delete on table public.profiles to authenticated;

-- Os telefones ficam numa tabela separada, inacessível a utilizadores anónimos.
alter table public.profiles_private enable row level security;
revoke all on table public.profiles_private from anon, authenticated;
grant select, insert, update, delete on table public.profiles_private to authenticated;

drop policy if exists "Users read own private profile" on public.profiles_private;
drop policy if exists "Users insert own private profile" on public.profiles_private;
drop policy if exists "Users update own private profile" on public.profiles_private;
drop policy if exists "Users delete own private profile" on public.profiles_private;

create policy "Users read own private profile"
on public.profiles_private for select to authenticated
using (auth.uid() = id);

create policy "Users insert own private profile"
on public.profiles_private for insert to authenticated
with check (auth.uid() = id);

create policy "Users update own private profile"
on public.profiles_private for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "Users delete own private profile"
on public.profiles_private for delete to authenticated
using (auth.uid() = id);
