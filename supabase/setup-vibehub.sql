-- VibeHub: executar uma vez no SQL Editor do novo projeto Supabase.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text, name text, username text unique, bio text, avatar_url text,
 phone text, phone_number text, note text, notes text, status_note text,
 is_online boolean not null default false, last_seen timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.posts (
 id uuid primary key default gen_random_uuid(),
 creator_id uuid not null references public.profiles(id) on delete cascade,
 title text not null, description text, media_url text not null,
 media_type text not null check(media_type in ('image','video')),
 access_type text not null default 'free' check(access_type in ('free','premium')),
 price numeric(10,2), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.likes (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(), unique(post_id,user_id)
);
create table if not exists public.comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 content text not null check(char_length(content) between 1 and 1000),
 created_at timestamptz not null default now()
);
create table if not exists public.follows (
 id uuid primary key default gen_random_uuid(),
 follower_id uuid not null references public.profiles(id) on delete cascade,
 following_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 check(follower_id <> following_id), unique(follower_id,following_id)
);
create table if not exists public.messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.profiles(id) on delete cascade,
 receiver_id uuid not null references public.profiles(id) on delete cascade,
 content text not null, media_url text,
 media_type text check(media_type is null or media_type in ('image','video')),
 created_at timestamptz not null default now(), check(sender_id <> receiver_id)
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 post_id uuid references public.posts(id) on delete cascade,
 type text not null, message text not null, content text, title text,
 is_read boolean not null default false, created_at timestamptz not null default now()
);

create index if not exists posts_creator_created_idx on public.posts(creator_id,created_at desc);
create index if not exists posts_created_idx on public.posts(created_at desc);
create index if not exists likes_post_idx on public.likes(post_id);
create index if not exists comments_post_created_idx on public.comments(post_id,created_at);
create index if not exists follows_following_idx on public.follows(following_id);
create index if not exists messages_pair_created_idx on public.messages(sender_id,receiver_id,created_at);
create index if not exists messages_receiver_created_idx on public.messages(receiver_id,created_at);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);

create or replace function public.vh_set_updated_at()
returns trigger language plpgsql set search_path=public as $$
begin new.updated_at=now(); return new; end; $$;
drop trigger if exists vh_profiles_updated_at on public.profiles;
create trigger vh_profiles_updated_at before update on public.profiles for each row execute function public.vh_set_updated_at();
drop trigger if exists vh_posts_updated_at on public.posts;
create trigger vh_posts_updated_at before update on public.posts for each row execute function public.vh_set_updated_at();

-- Criar o perfil automaticamente quando alguém cria uma conta.
create or replace function public.vh_create_profile_for_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare n text; u text;
begin
 n:=coalesce(new.raw_user_meta_data->>'name','Utilizador');
 u:=nullif(lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username',''),'^@','')),'');
 insert into public.profiles(id,display_name,name,username) values(new.id,n,n,u)
 on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists vh_auth_user_profile on auth.users;
create trigger vh_auth_user_profile after insert on auth.users for each row execute function public.vh_create_profile_for_user();

-- Notificações para gostos, comentários e novos seguidores.
create or replace function public.vh_notify_activity()
returns trigger language plpgsql security definer set search_path=public as $$
declare owner_id uuid; actor_id_value uuid; post_id_value uuid; actor_name text; post_title text; msg text; kind text;
begin
 if tg_table_name='follows' then
   owner_id:=new.following_id; actor_id_value:=new.follower_id; kind:='follow'; post_id_value:=null;
   msg:='Começou a seguir-te.';
 elsif tg_table_name='likes' then
   actor_id_value:=new.user_id; post_id_value:=new.post_id; kind:='like';
   select creator_id,title into owner_id,post_title from public.posts where id=new.post_id;
   msg:='Gostou da tua publicação' || case when coalesce(post_title,'')<>'' then ': '||post_title else '' end;
 else
   actor_id_value:=new.user_id; post_id_value:=new.post_id; kind:='comment';
   select creator_id,title into owner_id,post_title from public.posts where id=new.post_id;
   msg:='Comentou na tua publicação' || case when coalesce(post_title,'')<>'' then ': '||post_title else '' end;
 end if;
 if owner_id is not null and owner_id<>actor_id_value then
   select coalesce(display_name,name,username,'Alguém') into actor_name from public.profiles where id=actor_id_value;
   insert into public.notifications(user_id,actor_id,post_id,type,message)
   values(owner_id,actor_id_value,post_id_value,kind,coalesce(actor_name,'Alguém')||' '||msg);
 end if;
 return new;
end; $$;
drop trigger if exists vh_like_notification on public.likes;
create trigger vh_like_notification after insert on public.likes for each row execute function public.vh_notify_activity();
drop trigger if exists vh_comment_notification on public.comments;
create trigger vh_comment_notification after insert on public.comments for each row execute function public.vh_notify_activity();
drop trigger if exists vh_follow_notification on public.follows;
create trigger vh_follow_notification after insert on public.follows for each row execute function public.vh_notify_activity();

-- RLS: ativar e definir quem pode consultar ou alterar cada registo.
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Profiles are visible to everyone" on public.profiles;
drop policy if exists "Users create own profile" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;
create policy "Profiles are visible to everyone" on public.profiles for select to anon,authenticated using(true);
create policy "Users create own profile" on public.profiles for insert to authenticated with check(auth.uid()=id);
create policy "Users update own profile" on public.profiles for update to authenticated using(auth.uid()=id) with check(auth.uid()=id);

drop policy if exists "Posts are visible to everyone" on public.posts;
drop policy if exists "Users create own posts" on public.posts;
drop policy if exists "Users update own posts" on public.posts;
drop policy if exists "Users delete own posts" on public.posts;
create policy "Posts are visible to everyone" on public.posts for select to anon,authenticated using(true);
create policy "Users create own posts" on public.posts for insert to authenticated with check(auth.uid()=creator_id);
create policy "Users update own posts" on public.posts for update to authenticated using(auth.uid()=creator_id) with check(auth.uid()=creator_id);
create policy "Users delete own posts" on public.posts for delete to authenticated using(auth.uid()=creator_id);

drop policy if exists "Likes are visible to everyone" on public.likes;
drop policy if exists "Users add own likes" on public.likes;
drop policy if exists "Users remove own likes" on public.likes;
create policy "Likes are visible to everyone" on public.likes for select to anon,authenticated using(true);
create policy "Users add own likes" on public.likes for insert to authenticated with check(auth.uid()=user_id);
create policy "Users remove own likes" on public.likes for delete to authenticated using(auth.uid()=user_id);

drop policy if exists "Comments are visible to everyone" on public.comments;
drop policy if exists "Users add own comments" on public.comments;
drop policy if exists "Users remove own comments" on public.comments;
create policy "Comments are visible to everyone" on public.comments for select to anon,authenticated using(true);
create policy "Users add own comments" on public.comments for insert to authenticated with check(auth.uid()=user_id);
create policy "Users remove own comments" on public.comments for delete to authenticated using(auth.uid()=user_id);

drop policy if exists "Follows are visible to everyone" on public.follows;
drop policy if exists "Users follow as themselves" on public.follows;
drop policy if exists "Users unfollow as themselves" on public.follows;
create policy "Follows are visible to everyone" on public.follows for select to anon,authenticated using(true);
create policy "Users follow as themselves" on public.follows for insert to authenticated with check(auth.uid()=follower_id);
create policy "Users unfollow as themselves" on public.follows for delete to authenticated using(auth.uid()=follower_id);

drop policy if exists "Participants read messages" on public.messages;
drop policy if exists "Sender sends own messages" on public.messages;
create policy "Participants read messages" on public.messages for select to authenticated using(auth.uid()=sender_id or auth.uid()=receiver_id);
create policy "Sender sends own messages" on public.messages for insert to authenticated with check(auth.uid()=sender_id and sender_id<>receiver_id);

drop policy if exists "Users read own notifications" on public.notifications;
drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users read own notifications" on public.notifications for select to authenticated using(auth.uid()=user_id);
create policy "Users mark own notifications read" on public.notifications for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);

grant usage on schema public to anon,authenticated;
grant select on public.profiles,public.posts,public.likes,public.comments,public.follows to anon,authenticated;
grant select,insert,update,delete on public.profiles,public.posts,public.likes,public.comments,public.follows to authenticated;
grant select,insert on public.messages to authenticated;
grant select,update on public.notifications to authenticated;

-- Bucket público para apresentar media; uploads limitados à pasta do próprio utilizador.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('media','media',true,52428800,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Public can view VibeHub media" on storage.objects;
drop policy if exists "Users upload to own VibeHub folder" on storage.objects;
drop policy if exists "Users update own VibeHub media" on storage.objects;
drop policy if exists "Users delete own VibeHub media" on storage.objects;
create policy "Public can view VibeHub media" on storage.objects for select to anon,authenticated using(bucket_id='media');
create policy "Users upload to own VibeHub folder" on storage.objects for insert to authenticated with check(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users update own VibeHub media" on storage.objects for update to authenticated using(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users delete own VibeHub media" on storage.objects for delete to authenticated using(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
