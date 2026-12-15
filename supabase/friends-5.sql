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
