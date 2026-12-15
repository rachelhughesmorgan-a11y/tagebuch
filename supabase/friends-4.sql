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
