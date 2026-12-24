-- One game on two devices: an older copy never goes over a newer one unasked (2026-12-24, the owner's yes). Until now a
-- game that had earned as much as the one online took its place, so a phone that had bought a boat or named a pet, and
-- sold nothing since, lost its place to the laptop's older copy as soon as the laptop was opened.
--
-- A game now says how long it has been in hand (played, src/state/save.ts, in milliseconds), which device it is on (a word
-- made up at random for the one save code), and how far on the game online was when that device last knew of it: when it
-- last put it there, loaded it, or was asked about it and kept its own (src/state/cloud.ts). Further on than that, another
-- device has played it since, and this one is refused, so that it can ask.
--
-- It adds to Net Profit's own table and changes its two functions, and touches nothing else. To be applied before a game
-- that sends these is put out: the games already out, which do not, go on as they were until one that does has put the
-- same game online, and from then on have to have earned more. Applied as the migration net_profit_saves_played.

alter table net_profit.saves
  add column played bigint not null default 0 check (played between 0 and 10000000000000),
  add column device text check (device ~ '^[a-z0-9]{8,32}$');

-- Dropped, not left beside the new one: a game that sends only the three it knows of would match both, and be refused.
drop function public.np_save_game(text, text, bigint);

-- Put a game online. One not as far on as the game already under its code is refused: one that has earned less, or as much
-- and been in hand for less. So is one from another device than the one that put that there, if that is further on than the
-- one it has seen. A game from before this says neither, and is held to the first alone.
create function public.np_save_game(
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
begin
  if p_code is null or p_code !~ '^[a-z]{3,7}(-[a-z]{3,7}){3}$'
     or p_game is null or length(p_game) not between 2 and 65536
     or p_earned is null or p_earned < 0
     or p_played is null or p_played not between 0 and 10000000000000
     or p_device !~ '^[a-z0-9]{8,32}$' then
    raise exception 'not a save' using errcode = '22023';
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

revoke all on function public.np_save_game(text, text, bigint, bigint, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.np_save_game(text, text, bigint, bigint, text, bigint, bigint) to anon, authenticated;

-- Fetch the game under a code, or null: how far on it is, and the device that put it there, too.
create or replace function public.np_load_game(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('game', s.game, 'earned', s.earned, 'played', s.played, 'device', s.device, 'at', s.saved_at)
  from net_profit.saves s
  where s.code = p_code;
$$;

-- The API knows the functions by their arguments: it reads them again.
notify pgrst, 'reload schema';
