-- VibeHub: funcionalidades de conta, segurança e auditoria.
-- Executar no SQL Editor do projeto Supabase depois dos scripts anteriores.

alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user','moderator','admin'));

-- Impede que um utilizador promova a própria conta através da API normal.
create or replace function public.vh_protect_profile_role()
returns trigger language plpgsql set search_path=public as $vhprotect$
begin
 if tg_op='INSERT' then
   if auth.uid() is not null and auth.uid()=new.id then new.role:='user'; end if;
 elsif new.role is distinct from old.role and not public.vh_is_admin() then
   raise exception 'Só um administrador pode alterar papéis.';
 end if;
 return new;
end;
$vhprotect$;
drop trigger if exists vh_protect_profile_role_trigger on public.profiles;
create trigger vh_protect_profile_role_trigger before insert or update on public.profiles
for each row execute function public.vh_protect_profile_role();

create or replace function public.vh_is_admin()
returns boolean language sql stable security definer set search_path=public as $vhadmin$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin');
$vhadmin$;
revoke all on function public.vh_is_admin() from public,anon;
grant execute on function public.vh_is_admin() to authenticated;

-- Função de autorização para moderadores e administradores.
create or replace function public.vh_is_moderator()
returns boolean language sql stable security definer set search_path=public as $vhmoderator$
 select exists(select 1 from public.profiles where id=auth.uid() and role in ('moderator','admin'));
$vhmoderator$;
revoke all on function public.vh_is_moderator() from public,anon;
grant execute on function public.vh_is_moderator() to authenticated;

-- Se o utilizador registou TOTP, exige uma sessão AAL2 nas operações privadas.
create or replace function public.vh_mfa_satisfied()
returns boolean language sql stable security definer set search_path=public,auth as $vhmfa$
 select
   not exists (
     select 1 from auth.mfa_factors
     where user_id=auth.uid() and factor_type='totp' and status='verified'
   )
   or coalesce(auth.jwt()->>'aal','aal1')='aal2';
$vhmfa$;
revoke all on function public.vh_mfa_satisfied() from public,anon;
grant execute on function public.vh_mfa_satisfied() to authenticated;

-- Permissões de moderação no backend (não dependem de esconder botões no frontend).
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile or admins"
on public.profiles for update to authenticated
using ((auth.uid()=id or public.vh_is_admin()) and public.vh_mfa_satisfied())
with check ((auth.uid()=id or public.vh_is_admin()) and public.vh_mfa_satisfied());

drop policy if exists "Users delete own posts" on public.posts;
create policy "Owners or moderators delete posts"
on public.posts for delete to authenticated
using ((auth.uid()=creator_id or public.vh_is_moderator()) and public.vh_mfa_satisfied());

drop policy if exists "Users remove own comments" on public.comments;
create policy "Owners or moderators delete comments"
on public.comments for delete to authenticated
using ((auth.uid()=user_id or public.vh_is_moderator()) and public.vh_mfa_satisfied());

create table if not exists public.security_events(
 id uuid primary key default gen_random_uuid(),
 user_id uuid references auth.users(id) on delete set null,
 event_type text not null check(event_type in ('login','logout','password_changed','email_change_requested','mfa_enabled','mfa_disabled','account_deleted')),
 created_at timestamptz not null default now()
);
create index if not exists security_events_user_created_idx on public.security_events(user_id,created_at desc);
alter table public.security_events enable row level security;
revoke all on public.security_events from anon,authenticated;
grant select on public.security_events to authenticated;
drop policy if exists "Users read own security events" on public.security_events;
create policy "Users read own security events" on public.security_events for select to authenticated using(auth.uid()=user_id);

create or replace function public.vh_log_security_event(p_event_type text)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Sessão necessária.'; end if;
 if p_event_type not in ('login','logout','password_changed','email_change_requested','mfa_enabled','mfa_disabled','account_deleted') then
   raise exception 'Evento inválido.';
 end if;
 insert into public.security_events(user_id,event_type) values(auth.uid(),p_event_type);
end; $$;
revoke all on function public.vh_log_security_event(text) from public,anon;
grant execute on function public.vh_log_security_event(text) to authenticated;

-- Apaga a conta autenticada. As relações com ON DELETE CASCADE removem os dados
-- associados; também são removidos ficheiros da pasta pessoal no bucket media.
create or replace function public.vh_delete_my_account()
returns void language plpgsql security definer set search_path=public,storage as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sessão necessária.'; end if;
 if not public.vh_mfa_satisfied() then raise exception 'É necessária verificação MFA para eliminar a conta.'; end if;
 insert into public.security_events(user_id,event_type) values(uid,'account_deleted');
 delete from storage.objects where (bucket_id='media' and (storage.foldername(name))[1]=uid::text) or (bucket_id='private-messages' and ((storage.foldername(name))[1]=uid::text or (storage.foldername(name))[2]=uid::text));
 delete from auth.users where id=uid;
end; $$;
revoke all on function public.vh_delete_my_account() from public,anon;
grant execute on function public.vh_delete_my_account() to authenticated;


-- Remover anexos de chat antigos que estavam no bucket público.
-- Publicações partilhadas mantêm os seus URLs públicos; só paths /chat- são removidos.
update public.messages set media_url=null,media_type=null
where media_url like '%/chat-%';
delete from storage.objects where bucket_id='media' and name like '%/chat-%';

-- Anexos de mensagens privadas: bucket separado e não público.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('private-messages','private-messages',false,52428800,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Private chat participants read attachments" on storage.objects;
drop policy if exists "Users upload private chat attachments" on storage.objects;
drop policy if exists "Users delete own private chat attachments" on storage.objects;
create policy "Private chat participants read attachments" on storage.objects for select to authenticated
using(bucket_id='private-messages' and ((storage.foldername(name))[1]=auth.uid()::text or (storage.foldername(name))[2]=auth.uid()::text) and public.vh_mfa_satisfied());
create policy "Users upload private chat attachments" on storage.objects for insert to authenticated
with check(bucket_id='private-messages' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());
create policy "Users delete own private chat attachments" on storage.objects for delete to authenticated
using(bucket_id='private-messages' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());

-- Atualização de email e MFA são geridos pelo Supabase Auth.
-- Não existe qualquer chave service_role no frontend.


-- Reaplicar políticas de escrita/leitura privada com enforcement condicional de MFA.
drop policy if exists "Users create own profile" on public.profiles;
create policy "Users create own profile" on public.profiles for insert to authenticated
with check(auth.uid()=id and public.vh_mfa_satisfied());

drop policy if exists "Users update own profile or admins" on public.profiles;
create policy "Users update own profile or admins" on public.profiles for update to authenticated
using((auth.uid()=id or public.vh_is_admin()) and public.vh_mfa_satisfied())
with check((auth.uid()=id or public.vh_is_admin()) and public.vh_mfa_satisfied());

drop policy if exists "Users create own posts" on public.posts;
create policy "Users create own posts" on public.posts for insert to authenticated
with check(auth.uid()=creator_id and public.vh_mfa_satisfied());
drop policy if exists "Users update own posts" on public.posts;
create policy "Users update own posts" on public.posts for update to authenticated
using(auth.uid()=creator_id and public.vh_mfa_satisfied())
with check(auth.uid()=creator_id and public.vh_mfa_satisfied());
drop policy if exists "Owners or moderators delete posts" on public.posts;
create policy "Owners or moderators delete posts" on public.posts for delete to authenticated
using((auth.uid()=creator_id or public.vh_is_moderator()) and public.vh_mfa_satisfied());

drop policy if exists "Users add own likes" on public.likes;
create policy "Users add own likes" on public.likes for insert to authenticated
with check(auth.uid()=user_id and public.vh_mfa_satisfied());
drop policy if exists "Users remove own likes" on public.likes;
create policy "Users remove own likes" on public.likes for delete to authenticated
using(auth.uid()=user_id and public.vh_mfa_satisfied());

drop policy if exists "Users add own comments" on public.comments;
create policy "Users add own comments" on public.comments for insert to authenticated
with check(auth.uid()=user_id and public.vh_mfa_satisfied());
drop policy if exists "Owners or moderators delete comments" on public.comments;
create policy "Owners or moderators delete comments" on public.comments for delete to authenticated
using((auth.uid()=user_id or public.vh_is_moderator()) and public.vh_mfa_satisfied());

drop policy if exists "Users follow as themselves" on public.follows;
create policy "Users follow as themselves" on public.follows for insert to authenticated
with check(auth.uid()=follower_id and public.vh_mfa_satisfied());
drop policy if exists "Users unfollow as themselves" on public.follows;
create policy "Users unfollow as themselves" on public.follows for delete to authenticated
using(auth.uid()=follower_id and public.vh_mfa_satisfied());

drop policy if exists "Participants read messages" on public.messages;
create policy "Participants read messages" on public.messages for select to authenticated
using((auth.uid()=sender_id or auth.uid()=receiver_id) and public.vh_mfa_satisfied());
drop policy if exists "Sender sends own messages" on public.messages;
create policy "Sender sends own messages" on public.messages for insert to authenticated
with check(auth.uid()=sender_id and sender_id<>receiver_id and public.vh_mfa_satisfied());

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications" on public.notifications for select to authenticated
using(auth.uid()=user_id and public.vh_mfa_satisfied());
drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users mark own notifications read" on public.notifications for update to authenticated
using(auth.uid()=user_id and public.vh_mfa_satisfied())
with check(auth.uid()=user_id and public.vh_mfa_satisfied());

drop policy if exists "Users upload to own VibeHub folder" on storage.objects;
create policy "Users upload to own VibeHub folder" on storage.objects for insert to authenticated
with check(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());
drop policy if exists "Users update own VibeHub media" on storage.objects;
create policy "Users update own VibeHub media" on storage.objects for update to authenticated
using(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied())
with check(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());
drop policy if exists "Users delete own VibeHub media" on storage.objects;
create policy "Users delete own VibeHub media" on storage.objects for delete to authenticated
using(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());

drop policy if exists "Private chat participants read attachments" on storage.objects;
create policy "Private chat participants read attachments" on storage.objects for select to authenticated
using(bucket_id='private-messages' and ((storage.foldername(name))[1]=auth.uid()::text or (storage.foldername(name))[2]=auth.uid()::text) and public.vh_mfa_satisfied());
drop policy if exists "Users upload private chat attachments" on storage.objects;
create policy "Users upload private chat attachments" on storage.objects for insert to authenticated
with check(bucket_id='private-messages' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());
drop policy if exists "Users delete own private chat attachments" on storage.objects;
create policy "Users delete own private chat attachments" on storage.objects for delete to authenticated
using(bucket_id='private-messages' and (storage.foldername(name))[1]=auth.uid()::text and public.vh_mfa_satisfied());
