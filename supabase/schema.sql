-- Tagebuch database setup.
-- Paste this whole file into Supabase → SQL Editor → New query, and press Run.
-- Safe to run again: it only creates what's missing.

-- ── Profiles (one per user) ─────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  username text unique,
  display_name text,
  german_level text not null default 'B1' check (german_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  created_at timestamptz not null default now()
);

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Entries (one per user per day) ──────────────────────────────────
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  text text not null default '',
  title text not null default '',
  word_count integer not null default 0,
  mood smallint check (mood between 1 and 5),
  mood_note text not null default '',
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  saved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- ── Photos (files live in the private "photos" storage bucket) ──────
create table if not exists public.photos (
  id uuid primary key,
  entry_id uuid not null references public.entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  storage_path text not null,
  caption text not null default '',
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists photos_entry_idx on public.photos (entry_id);

-- ── Corrections (the full AI answer is kept for recalculating stats) ─
create table if not exists public.corrections (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version text not null default 'original' check (version in ('original', 'rewrite')),
  checked_text text not null,
  level text not null,
  model text not null default '',
  corrected_text text not null,
  summary_json jsonb not null,
  mistakes_json jsonb not null,
  estimated_cefr text,
  mistake_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists corrections_entry_idx on public.corrections (entry_id, created_at);

-- ── Mistakes, flattened for the progress page ───────────────────────
create table if not exists public.mistakes (
  id bigint generated always as identity primary key,
  correction_id uuid not null references public.corrections (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  category text not null,
  severity text not null
);
create index if not exists mistakes_user_date_idx on public.mistakes (user_id, date);

-- ── Privacy: every row belongs to one user, and only they can see it ─
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.photos enable row level security;
alter table public.corrections enable row level security;
alter table public.mistakes enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own photos" on public.photos;
create policy "own photos" on public.photos
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own corrections" on public.corrections;
create policy "own corrections" on public.corrections
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own mistakes" on public.mistakes;
create policy "own mistakes" on public.mistakes
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── Photo storage: private bucket, files under <user id>/... ────────
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "own photo files" on storage.objects;
create policy "own photo files" on storage.objects
  for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Let logged-in users use the tables (row-level security above still
--    limits them to their own rows). Newer Supabase projects don't grant
--    this automatically. Logged-out visitors get no access at all.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.entries, public.photos, public.corrections, public.mistakes to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ── 3 Dec: allow all CEFR levels (run once on an existing project) ──
alter table public.profiles drop constraint if exists profiles_german_level_check;
alter table public.profiles add constraint profiles_german_level_check
  check (german_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2'));

-- ── 3 Dec: your own title for each day (run once on an existing project) ──
alter table public.entries add column if not exists title text not null default '';

-- ── 4 Dec: Ideenwand, notes about what you want to practise or talk about
--    (run once on an existing project) ──
create table if not exists public.wall_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'ueben' check (kind in ('ueben', 'erzaehlen')),
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists wall_notes_user_idx on public.wall_notes (user_id, created_at desc);
alter table public.wall_notes enable row level security;
drop policy if exists "own wall notes" on public.wall_notes;
create policy "own wall notes" on public.wall_notes
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.wall_notes to authenticated;
-- 7 Dec: Freunde. Paste into Supabase → SQL Editor → New query → Run (safe to run again).
-- Privacy by design: nobody reads another person's tables directly. Friends only get
-- what a person explicitly shared, through the functions below (text + corrections, no photos).

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  addressee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table if not exists public.entry_shares (
  entry_id uuid not null references public.entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, friend_id)
);

alter table public.friendships enable row level security;
alter table public.entry_shares enable row level security;

drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships
  for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

drop policy if exists "see own shares" on public.entry_shares;
create policy "see own shares" on public.entry_shares
  for select to authenticated using (user_id = (select auth.uid()));

-- Everything else goes through the functions below.
revoke all on public.friendships, public.entry_shares from anon, authenticated;
grant select on public.friendships, public.entry_shares to authenticated;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b) or (f.requester_id = b and f.addressee_id = a))
  );
$$;

-- Invite by email. Returns: sent | accepted | already | not_found | self
create or replace function public.invite_friend(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  other uuid;
  f public.friendships;
begin
  if me is null then raise exception 'not logged in'; end if;
  select id into other from public.profiles where lower(email) = lower(trim(p_email));
  if other is null then return 'not_found'; end if;
  if other = me then return 'self'; end if;
  select * into f from public.friendships
    where (requester_id = me and addressee_id = other) or (requester_id = other and addressee_id = me);
  if found then
    if f.status = 'accepted' then return 'already'; end if;
    if f.addressee_id = me then
      update public.friendships set status = 'accepted' where id = f.id;
      return 'accepted';
    end if;
    return 'already';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (me, other);
  return 'sent';
end;
$$;

create or replace function public.respond_friend(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.friendships set status = 'accepted'
      where id = p_id and addressee_id = auth.uid() and status = 'pending';
  else
    delete from public.friendships where id = p_id and addressee_id = auth.uid() and status = 'pending';
  end if;
end;
$$;

-- Remove a friend (or cancel / decline a request). Their shares to each other go too.
create or replace function public.remove_friend(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare f public.friendships;
begin
  select * into f from public.friendships
    where id = p_id and (requester_id = auth.uid() or addressee_id = auth.uid());
  if not found then return; end if;
  delete from public.entry_shares
    where (user_id = f.requester_id and friend_id = f.addressee_id)
       or (user_id = f.addressee_id and friend_id = f.requester_id);
  delete from public.friendships where id = f.id;
end;
$$;

-- My friends and open requests, with names and which of the last 14 days they wrote
-- (days only, never the text).
create or replace function public.friend_list()
returns table (id uuid, other_id uuid, name text, status text, incoming boolean, days date[])
language sql stable security definer set search_path = '' as $$
  select f.id,
         o.id,
         coalesce(nullif(trim(o.display_name), ''), split_part(o.email, '@', 1)),
         f.status,
         (f.addressee_id = auth.uid()),
         case when f.status = 'accepted' then
           coalesce((select array_agg(e.date order by e.date) from public.entries e
                     where e.user_id = o.id and e.date >= current_date - 14 and btrim(e.text) <> ''), '{}')
         else '{}'::date[] end
  from public.friendships f
  join public.profiles o on o.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where f.requester_id = auth.uid() or f.addressee_id = auth.uid()
  order by f.created_at;
$$;

-- Choose who may read an entry (replaces the previous choice). Empty list = private again.
create or replace function public.set_entry_shares(p_entry_id uuid, p_friends uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.entries where id = p_entry_id and user_id = me) then
    raise exception 'not your entry';
  end if;
  delete from public.entry_shares where entry_id = p_entry_id;
  insert into public.entry_shares (entry_id, user_id, friend_id)
    select p_entry_id, me, fid from unnest(p_friends) as fid where public.are_friends(me, fid);
end;
$$;

-- What friends shared with me: text and corrections as they are now.
create or replace function public.feed_entries()
returns table (entry_id uuid, owner_id uuid, owner_name text, date date, title text, text text,
               updated_at timestamptz, corrections jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id,
         coalesce(nullif(trim(p.display_name), ''), split_part(p.email, '@', 1)),
         e.date, e.title, e.text, e.updated_at,
         coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.corrections c where c.entry_id = e.id), '[]'::jsonb)
  from public.entry_shares s
  join public.entries e on e.id = s.entry_id
  join public.profiles p on p.id = e.user_id
  where s.friend_id = auth.uid() and public.are_friends(e.user_id, auth.uid()) and btrim(e.text) <> ''
  order by e.date desc, e.updated_at desc
  limit 60;
$$;

revoke execute on function public.are_friends(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.invite_friend(text), public.respond_friend(uuid, boolean), public.remove_friend(uuid),
  public.friend_list(), public.set_entry_shares(uuid, uuid[]), public.feed_entries() from public, anon;
grant execute on function public.invite_friend(text), public.respond_friend(uuid, boolean), public.remove_friend(uuid),
  public.friend_list(), public.set_entry_shares(uuid, uuid[]), public.feed_entries() to authenticated;
-- 7 Dec (2): invite by email even without an account, and public entries.
-- Paste into Supabase → SQL Editor → New query → Run (safe to run again). Run friends.sql first.

-- ── Invites to people who don't have a Tagebuch yet ──
create table if not exists public.email_invites (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  unique (inviter_id, email)
);
alter table public.email_invites enable row level security;
drop policy if exists "see own email invites" on public.email_invites;
create policy "see own email invites" on public.email_invites
  for select to authenticated using (inviter_id = (select auth.uid()));
revoke all on public.email_invites from anon, authenticated;
grant select on public.email_invites to authenticated;

-- When someone signs up, their open email invites become friend requests.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  insert into public.friendships (requester_id, addressee_id)
    select i.inviter_id, new.id from public.email_invites i
    where i.email = lower(new.email) and i.inviter_id <> new.id
    on conflict do nothing;
  delete from public.email_invites where email = lower(new.email);
  return new;
end;
$$;

-- invite_friend: unknown email → remember it (the app then sends the login email). Returns
-- sent | accepted | already | emailed | self
create or replace function public.invite_friend(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  other uuid;
  mail text := lower(trim(p_email));
  f public.friendships;
begin
  if me is null then raise exception 'not logged in'; end if;
  select id into other from public.profiles where lower(email) = mail;
  if other is null then
    insert into public.email_invites (inviter_id, email) values (me, mail) on conflict do nothing;
    return 'emailed';
  end if;
  if other = me then return 'self'; end if;
  select * into f from public.friendships
    where (requester_id = me and addressee_id = other) or (requester_id = other and addressee_id = me);
  if found then
    if f.status = 'accepted' then return 'already'; end if;
    if f.addressee_id = me then
      update public.friendships set status = 'accepted' where id = f.id;
      return 'accepted';
    end if;
    return 'already';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (me, other);
  return 'sent';
end;
$$;

create or replace function public.email_invites_list()
returns table (id uuid, email text) language sql stable security definer set search_path = '' as $$
  select i.id, i.email from public.email_invites i where i.inviter_id = auth.uid() order by i.created_at;
$$;

create or replace function public.cancel_email_invite(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.email_invites where id = p_id and inviter_id = auth.uid();
$$;

-- ── Public entries: entries.visibility = 'public' is readable by everyone logged in ──
create or replace function public.set_entry_public(p_entry_id uuid, p_public boolean)
returns void language sql security definer set search_path = '' as $$
  update public.entries set visibility = case when p_public then 'public' else 'private' end
  where id = p_entry_id and user_id = auth.uid();
$$;

-- The feed: public entries from everyone, plus entries shared with me. Names: the display
-- name; friends also fall back to the start of their email, strangers to "Anonym".
drop function if exists public.feed_entries();
create or replace function public.feed_entries()
returns table (entry_id uuid, owner_id uuid, owner_name text, is_friend boolean, is_public boolean,
               date date, title text, text text, updated_at timestamptz, corrections jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id,
         coalesce(nullif(trim(p.display_name), ''),
                  case when public.are_friends(e.user_id, auth.uid()) then split_part(p.email, '@', 1) else 'Anonym' end),
         public.are_friends(e.user_id, auth.uid()),
         e.visibility = 'public',
         e.date, e.title, e.text, e.updated_at,
         coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.corrections c where c.entry_id = e.id), '[]'::jsonb)
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where e.user_id <> auth.uid() and btrim(e.text) <> ''
    and (e.visibility = 'public'
         or (public.are_friends(e.user_id, auth.uid())
             and exists (select 1 from public.entry_shares s where s.entry_id = e.id and s.friend_id = auth.uid())))
  order by e.date desc, e.updated_at desc
  limit 100;
$$;

revoke execute on function public.email_invites_list(), public.cancel_email_invite(uuid),
  public.set_entry_public(uuid, boolean), public.feed_entries(), public.invite_friend(text) from public, anon;
grant execute on function public.email_invites_list(), public.cancel_email_invite(uuid),
  public.set_entry_public(uuid, boolean), public.feed_entries(), public.invite_friend(text) to authenticated;
-- 7 Dec (3): entries are visible to accepted friends by default; you can hide single entries.
-- Nothing is public any more. Paste into Supabase → SQL Editor → New query → Run (safe to run again).
-- Run friends.sql and friends-2.sql first.

alter table public.entries add column if not exists hidden_from_friends boolean not null default false;

-- Anything that was set to "public" goes back to private.
update public.entries set visibility = 'private' where visibility = 'public';
drop function if exists public.set_entry_public(uuid, boolean);

-- The feed: entries of my accepted friends, except the ones they hid. Text and corrections only.
drop function if exists public.feed_entries();
create or replace function public.feed_entries()
returns table (entry_id uuid, owner_id uuid, owner_name text,
               date date, title text, text text, updated_at timestamptz, corrections jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id,
         coalesce(nullif(trim(p.display_name), ''), split_part(p.email, '@', 1)),
         e.date, e.title, e.text, e.updated_at,
         coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.corrections c where c.entry_id = e.id), '[]'::jsonb)
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where e.user_id <> auth.uid()
    and btrim(e.text) <> ''
    and not e.hidden_from_friends
    and public.are_friends(e.user_id, auth.uid())
  order by e.date desc, e.updated_at desc
  limit 100;
$$;

revoke execute on function public.feed_entries() from public, anon;
grant execute on function public.feed_entries() to authenticated;
-- 7 Dec (4): friends see ALL your entries by default (you can hide single ones), WITH photos.
-- This replaces friends-3.sql: you only need to run THIS one (after friends.sql and friends-2.sql).
-- Paste into Supabase → SQL Editor → New query → Run (safe to run again).

alter table public.entries add column if not exists hidden_from_friends boolean not null default false;
update public.entries set visibility = 'private' where visibility = 'public';
drop function if exists public.set_entry_public(uuid, boolean);

-- May the logged-in person look at this photo file? Only friends of its owner, and only if the
-- entry isn't hidden. (A function, because policies can't call the friends helper directly.)
create or replace function public.can_see_photo(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.photos ph
    join public.entries e on e.id = ph.entry_id
    where ph.storage_path = p_path
      and not e.hidden_from_friends
      and public.are_friends(e.user_id, auth.uid())
  );
$$;
revoke execute on function public.can_see_photo(text) from public, anon;
grant execute on function public.can_see_photo(text) to authenticated;

drop policy if exists "friends see photo files" on storage.objects;
create policy "friends see photo files" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and public.can_see_photo(name));

-- The feed: entries of my accepted friends (except hidden ones), with corrections and photos.
drop function if exists public.feed_entries();
create or replace function public.feed_entries()
returns table (entry_id uuid, owner_id uuid, owner_name text,
               date date, title text, text text, updated_at timestamptz,
               corrections jsonb, photos jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id,
         coalesce(nullif(trim(p.display_name), ''), split_part(p.email, '@', 1)),
         e.date, e.title, e.text, e.updated_at,
         coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.corrections c where c.entry_id = e.id), '[]'::jsonb),
         coalesce((select jsonb_agg(jsonb_build_object('id', ph.id, 'storage_path', ph.storage_path, 'caption', ph.caption)
                                    order by ph.position) from public.photos ph where ph.entry_id = e.id), '[]'::jsonb)
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where e.user_id <> auth.uid()
    and btrim(e.text) <> ''
    and not e.hidden_from_friends
    and public.are_friends(e.user_id, auth.uid())
  order by e.date desc, e.updated_at desc
  limit 100;
$$;
revoke execute on function public.feed_entries() from public, anon;
grant execute on function public.feed_entries() to authenticated;
-- 7 Dec (5): Anstupsen. Paste into Supabase → SQL Editor → New query → Run (safe to run again).
-- Run friends.sql … friends-4.sql first.

create table if not exists public.nudges (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  message text not null,
  seen boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists nudges_to_idx on public.nudges (to_id, created_at desc);
alter table public.nudges enable row level security;
drop policy if exists "see nudges to me" on public.nudges;
create policy "see nudges to me" on public.nudges
  for select to authenticated using (to_id = (select auth.uid()));
revoke all on public.nudges from anon, authenticated;
grant select on public.nudges to authenticated;

-- Nudge a friend who hasn't written today. One per friend per day. Returns:
-- sent | already | wrote | not_friends
create or replace function public.send_nudge(p_friend uuid, p_message text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Europe/Berlin')::date;
  msg text := left(coalesce(nullif(trim(p_message), ''), 'Schreib los, nur ein Satz!'), 140);
begin
  if me is null or not public.are_friends(me, p_friend) then return 'not_friends'; end if;
  if exists (select 1 from public.entries e where e.user_id = p_friend and e.date = today and btrim(e.text) <> '') then
    return 'wrote';
  end if;
  if exists (select 1 from public.nudges n where n.from_id = me and n.to_id = p_friend
             and (n.created_at at time zone 'Europe/Berlin')::date = today) then
    return 'already';
  end if;
  insert into public.nudges (from_id, to_id, message) values (me, p_friend, msg);
  return 'sent';
end;
$$;

-- Nudges for me from today that I haven't dismissed.
create or replace function public.my_nudges()
returns table (id uuid, from_name text, message text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id,
         coalesce(nullif(trim(p.display_name), ''), split_part(p.email, '@', 1)),
         n.message, n.created_at
  from public.nudges n
  join public.profiles p on p.id = n.from_id
  where n.to_id = auth.uid() and not n.seen
    and (n.created_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date
    and public.are_friends(n.from_id, auth.uid())
  order by n.created_at desc
  limit 3;
$$;

create or replace function public.dismiss_nudge(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.nudges set seen = true where id = p_id and to_id = auth.uid();
$$;

revoke execute on function public.send_nudge(uuid, text), public.my_nudges(), public.dismiss_nudge(uuid) from public, anon;
grant execute on function public.send_nudge(uuid, text), public.my_nudges(), public.dismiss_nudge(uuid) to authenticated;
-- 7 Dec (6): nudge emails. The server asks for the friend's email only right after you nudged them today.
-- Paste into Supabase → SQL Editor → New query → Run (safe to run again). Run friends-5.sql first.

create or replace function public.nudge_email(p_friend uuid)
returns table (to_email text, from_name text)
language sql stable security definer set search_path = '' as $$
  select t.email,
         coalesce(nullif(trim(f.display_name), ''), split_part(f.email, '@', 1))
  from public.nudges n
  join public.profiles t on t.id = n.to_id
  join public.profiles f on f.id = n.from_id
  where n.from_id = auth.uid() and n.to_id = p_friend
    and (n.created_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date
    and public.are_friends(n.from_id, n.to_id)
  order by n.created_at desc
  limit 1;
$$;
revoke execute on function public.nudge_email(uuid) from public, anon;
grant execute on function public.nudge_email(uuid) to authenticated;
