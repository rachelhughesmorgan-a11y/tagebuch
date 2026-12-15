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
