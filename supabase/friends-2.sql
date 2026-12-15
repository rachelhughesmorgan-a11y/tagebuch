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
