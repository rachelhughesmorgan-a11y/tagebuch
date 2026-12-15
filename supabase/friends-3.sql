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
