-- How often the online saves may be called (2026-12-24, the owner's yes). Until now a script could fill the project, whose
-- room is shared with the waterways app, or try save codes as fast as it liked.
--
-- Every call is counted, by the hour and by the address it comes from, before anything is looked up. In an hour, an
-- address may put 3,000 games, make 120 new codes, and ask for 60 codes that are not there; everyone together may make
-- 2,000 new codes. That is far above play: a game goes online about once a minute, and people have never made more than
-- 15 codes in an hour. Past a limit the answer is 429 (later) and nothing else: the game says the online save cannot be
-- reached, keeps the game on the device as always, and tries again. The count stands, so a refusal is not a free guess.
--
-- The address is kept only scrambled, and only for this hour and the last: the first call of a new hour clears the rest.
--
-- It adds a table and three functions to Net Profit's own schema, which the API does not serve, and changes its two
-- functions, and touches nothing else. No save is touched, and games already out need no change. Applied after
-- net_profit_saves_played, as the migration net_profit_saves_limits.

create unlogged table net_profit.calls (
  hour timestamptz not null,
  who text not null,
  puts int not null default 0,
  loads int not null default 0,
  made int not null default 0,
  missed int not null default 0,
  primary key (hour, who)
);
alter table net_profit.calls enable row level security;
revoke all on table net_profit.calls from public, anon, authenticated;

-- Who is calling: the address, scrambled. One home on the newer addresses (IPv6) has more of them than could be counted,
-- all alike in the first half, so it is told by that. Called from anywhere but the API, there is none.
create function net_profit.caller()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  a text := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), '');
begin
  if pg_input_is_valid(a, 'inet') and family(a::inet) = 6 and a !~* '^::ffff:' then
    a := host(network(set_masklen(a::inet, 64)));
  end if;
  return left(encode(sha256(convert_to(a, 'UTF8')), 'hex'), 20);
end;
$$;

-- Count a call, and how many there have been. (The hour is the world's, not the caller's: a request can name its own time
-- zone, and one half an hour out would have been another hour to count in.)
create function net_profit.count_call(p_who text, p_puts int, p_loads int, p_made int, p_missed int)
returns net_profit.calls
language plpgsql
set search_path = ''
as $$
declare
  this_hour timestamptz := date_trunc('hour', now(), 'UTC');
  n net_profit.calls;
begin
  insert into net_profit.calls as c (hour, who, puts, loads, made, missed)
  values (this_hour, p_who, p_puts, p_loads, p_made, p_missed)
  on conflict (hour, who) do update
    set puts = c.puts + p_puts, loads = c.loads + p_loads, made = c.made + p_made, missed = c.missed + p_missed
  returning * into n;
  if n.puts + n.loads = 1 and p_made + p_missed = 0 then
    delete from net_profit.calls where hour < this_hour - interval '1 hour';
  end if;
  return n;
end;
$$;

-- The answer past a limit: 429, and nothing said. Not an exception, which would undo the count.
create function net_profit.later()
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  perform set_config('response.status', '429', true);
  return null;
end;
$$;

revoke all on function net_profit.caller() from public, anon, authenticated;
revoke all on function net_profit.count_call(text, int, int, int, int) from public, anon, authenticated;
revoke all on function net_profit.later() from public, anon, authenticated;

-- Put a game online, as in net_profit_saves_played.sql, within the limits. An address that has made its 120 new codes may
-- go on putting the games that are its devices' own, by the device's word, and nothing else, or it could go on trying for
-- codes that are there. A game is at most 32 KB of a link's own letters (the longest yet is 7). Once the saves take 200 MB
-- there are no new codes, and no game over 8 KB.
create or replace function public.np_save_game(
  p_code text, p_game text, p_earned bigint, p_played bigint default 0,
  p_device text default null, p_seen_earned bigint default null, p_seen_played bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r net_profit.saves;
  asker text;
  so_far net_profit.calls;
  there boolean;
  full_up boolean;
begin
  if p_code is null or p_code !~ '^[a-z]{3,7}(-[a-z]{3,7}){3}$'
     or p_game is null or length(p_game) not between 2 and 32768 or p_game !~ '^[A-Za-z0-9_-]+$'
     or p_earned is null or p_earned < 0
     or p_played is null or p_played not between 0 and 10000000000000
     or p_device !~ '^[a-z0-9]{8,32}$' then
    raise exception 'not a save' using errcode = '22023';
  end if;
  asker := net_profit.caller();
  so_far := net_profit.count_call(asker, 1, 0, 0, 0);
  if so_far.puts > 3000 then
    return net_profit.later();
  end if;
  select * into r from net_profit.saves s where s.code = p_code;
  there := found;
  if so_far.made >= 120 and not (there and r.device is not distinct from p_device and p_device is not null) then
    return net_profit.later();
  end if;
  full_up := pg_total_relation_size('net_profit.saves') > 200 * 1024 * 1024;
  if not there then
    perform net_profit.count_call(asker, 0, 0, 1, 0);
    so_far := net_profit.count_call('everyone', 0, 0, 1, 0);
    if full_up or so_far.made > 2000 then
      return net_profit.later();
    end if;
  elsif full_up and length(p_game) > 8192 then
    return net_profit.later();
  end if;
  insert into net_profit.saves as s (code, game, earned, played, device)
  values (p_code, p_game, p_earned, p_played, p_device)
  on conflict (code) do update
    set game = excluded.game, earned = excluded.earned, played = excluded.played, saved_at = now(),
      -- The very same game, just loaded on another device, is still the one the first put there.
      device = case when (s.earned, s.played) = (excluded.earned, excluded.played) then s.device else excluded.device end
    where (s.earned, s.played) <= (excluded.earned, excluded.played)
      and (p_device is null or s.device = p_device
           or (s.earned, s.played) <= (p_seen_earned, p_seen_played))
  returning * into r;
  if found then
    return jsonb_build_object('saved', true, 'earned', r.earned, 'played', r.played, 'at', r.saved_at);
  end if;
  select * into r from net_profit.saves where code = p_code;
  return jsonb_build_object('saved', false, 'earned', r.earned, 'played', r.played, 'at', r.saved_at);
end;
$$;

-- Fetch the game under a code, or null. After 60 in an hour that are not there, an address is told nothing more, there or
-- not. It writes its count before it looks, so asked for as a page is (GET), where nothing may be written, it fails for
-- every code alike.
create or replace function public.np_load_game(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r net_profit.saves;
  asker text := net_profit.caller();
  so_far net_profit.calls := net_profit.count_call(asker, 0, 1, 0, 0);
begin
  if so_far.missed >= 60 then
    return net_profit.later();
  end if;
  select * into r from net_profit.saves s where s.code = p_code;
  if not found then
    perform net_profit.count_call(asker, 0, 0, 0, 1);
    return null;
  end if;
  return jsonb_build_object('game', r.game, 'earned', r.earned, 'played', r.played, 'device', r.device, 'at', r.saved_at);
end;
$$;

notify pgrst, 'reload schema';
