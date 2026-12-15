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
