-- ============================================================================
-- HAND CRICKET ARENA — SUPABASE POSTGRESQL SCHEMA, RLS & SECURE RPCs
-- Run this complete script in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. EXTENSIONS
create extension if not exists pgcrypto;

-- 2. TABLES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(trim(username)) between 2 and 24),
  avatar_color text not null default '#10B981',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[A-Z0-9]{6}$'),
  created_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'waiting'
    check (status in ('waiting', 'toss', 'toss_decision', 'playing', 'completed', 'cancelled')),
  overs_limit int not null default 2 check (overs_limit in (2, 5, 10)),
  wickets_limit int not null default 1 check (wickets_limit = 1),

  -- Toss state
  toss_caller_id uuid references public.profiles(id),
  toss_call text check (toss_call in ('odd', 'even')),
  toss_winner_id uuid references public.profiles(id),
  toss_decision text check (toss_decision in ('bat', 'bowl')),
  toss_p1_locked boolean not null default false,
  toss_p2_locked boolean not null default false,
  toss_result jsonb,

  -- Live match state (server-authoritative)
  current_innings int not null default 1 check (current_innings in (1, 2)),
  current_ball int not null default 0,
  current_batter_id uuid references public.profiles(id),
  current_bowler_id uuid references public.profiles(id),

  innings1_batter_id uuid references public.profiles(id),
  innings1_score int not null default 0,
  innings1_balls int not null default 0,
  innings1_wickets int not null default 0,

  innings2_batter_id uuid references public.profiles(id),
  innings2_score int not null default 0,
  innings2_balls int not null default 0,
  innings2_wickets int not null default 0,

  target_score int,

  -- Per-turn lock flags (never expose move values before both lock)
  p1_locked boolean not null default false,
  p2_locked boolean not null default false,
  last_ball_result jsonb,

  -- Final outcome
  winner_id uuid references public.profiles(id),
  is_tie boolean not null default false,
  result_summary text,

  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.match_players (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  seat int not null check (seat in (1, 2)),
  username_snapshot text not null,
  avatar_color text not null default '#10B981',
  joined_at timestamptz not null default now(),
  unique (match_id, player_id),
  unique (match_id, seat)
);

create table if not exists public.match_moves (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  phase text not null check (phase in ('toss', 'play')),
  innings int not null default 0 check (innings in (0, 1, 2)),
  ball_number int not null default 0,
  player_id uuid not null references public.profiles(id) on delete cascade,
  move_value int not null check (move_value between 1 and 6),
  parity_choice text check (parity_choice in ('odd', 'even')),
  is_resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (match_id, phase, innings, ball_number, player_id)
);

create table if not exists public.match_chat (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  sender_name text not null,
  message text not null check (char_length(trim(message)) between 1 and 300),
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. INDEXES
create index if not exists idx_matches_room_code on public.matches(room_code);
create index if not exists idx_matches_status_created on public.matches(status, created_at desc);
create index if not exists idx_match_players_match on public.match_players(match_id);
create index if not exists idx_match_players_player on public.match_players(player_id, joined_at desc);
create index if not exists idx_match_moves_lookup on public.match_moves(match_id, phase, innings, ball_number);
create index if not exists idx_match_chat_match_created on public.match_chat(match_id, created_at asc);

-- 4. HELPER FUNCTIONS
create or replace function public.is_match_participant(p_match_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.match_players mp
    where mp.match_id = p_match_id
      and mp.player_id = p_user_id
  );
$$;

create or replace function public.format_overs(p_balls int)
returns text
language sql
immutable
as $$
  select (p_balls / 6)::text || '.' || (p_balls % 6)::text;
$$;

-- 5. ENABLE ROW LEVEL SECURITY ON ALL TABLES
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_moves enable row level security;
alter table public.match_chat enable row level security;

-- 6. RLS POLICIES

-- profiles: users can read/insert/update own profile, and read profiles of co-players
drop policy if exists "profiles_select_own_or_opponent" on public.profiles;
create policy "profiles_select_own_or_opponent"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.match_players mp1
      join public.match_players mp2 on mp1.match_id = mp2.match_id
      where mp1.player_id = auth.uid()
        and mp2.player_id = profiles.id
    )
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- matches: participants only for SELECT; all writes strictly via SECURITY DEFINER RPCs
drop policy if exists "matches_select_participant" on public.matches;
create policy "matches_select_participant"
  on public.matches for select
  to authenticated
  using (public.is_match_participant(id, auth.uid()));

-- match_players: participants only for SELECT; writes strictly via RPCs
drop policy if exists "match_players_select_participant" on public.match_players;
create policy "match_players_select_participant"
  on public.match_players for select
  to authenticated
  using (public.is_match_participant(match_id, auth.uid()));

-- match_moves: CRITICAL SECURITY POLICY
-- Players can ONLY view their OWN unresolved move, or moves AFTER is_resolved = true.
-- Direct INSERT/UPDATE/DELETE is blocked; all moves go through RPCs.
drop policy if exists "match_moves_select_safe" on public.match_moves;
create policy "match_moves_select_safe"
  on public.match_moves for select
  to authenticated
  using (
    public.is_match_participant(match_id, auth.uid())
    and (player_id = auth.uid() or is_resolved = true)
  );

-- match_chat: participants only for SELECT; writes via send_chat_message RPC
drop policy if exists "match_chat_select_participant" on public.match_chat;
create policy "match_chat_select_participant"
  on public.match_chat for select
  to authenticated
  using (public.is_match_participant(match_id, auth.uid()));

-- 7. SECURE SERVER-SIDE RPC FUNCTIONS

-- 7A. Create a new room
create or replace function public.create_match(p_overs_limit int default 2)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_code text;
  v_chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_match public.matches;
  v_attempts int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_overs_limit not in (2, 5, 10) then
    raise exception 'Invalid overs limit. Must be 2, 5, or 10.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profile not found. Please set up your username first.';
  end if;

  loop
    v_attempts := v_attempts + 1;
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;

    exit when not exists (select 1 from public.matches where room_code = v_code);
    if v_attempts > 20 then
      raise exception 'Failed to generate unique room code. Try again.';
    end if;
  end loop;

  insert into public.matches (
    room_code, created_by, status, overs_limit, wickets_limit, toss_caller_id
  )
  values (
    v_code, v_uid, 'waiting', p_overs_limit, 1, v_uid
  )
  returning * into v_match;

  insert into public.match_players (
    match_id, player_id, seat, username_snapshot, avatar_color
  )
  values (
    v_match.id, v_uid, 1, v_profile.username, v_profile.avatar_color
  );

  insert into public.match_chat (
    match_id, sender_id, sender_name, message, is_system
  )
  values (
    v_match.id, null, 'Umpire', v_profile.username || ' created room ' || v_code || '.', true
  );

  return v_match;
end;
$$;

-- 7B. Update match overs while waiting
create or replace function public.update_match_settings(p_match_id uuid, p_overs_limit int)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_overs_limit not in (2, 5, 10) then
    raise exception 'Invalid overs limit. Must be 2, 5, or 10.';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found.';
  end if;

  if v_match.created_by <> v_uid then
    raise exception 'Only the room creator can update match settings.';
  end if;

  if v_match.status <> 'waiting' then
    raise exception 'Cannot change match settings after the match has started.';
  end if;

  update public.matches
  set overs_limit = p_overs_limit
  where id = p_match_id
  returning * into v_match;

  insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
  values (p_match_id, null, 'Umpire', 'Match format updated to ' || p_overs_limit || ' overs (1 wicket).', true);

  return v_match;
end;
$$;

-- 7C. Join an existing room by 6-char code
create or replace function public.join_match(p_room_code text)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_room_code, '')));
  v_profile public.profiles;
  v_match public.matches;
  v_player_count int;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if length(v_code) <> 6 then
    raise exception 'Please enter a valid 6-character room code.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profile not found. Please set up your username first.';
  end if;

  select * into v_match from public.matches where room_code = v_code for update;
  if not found then
    raise exception 'Room not found. Check the 6-character code.';
  end if;

  -- Allow participant to rejoin their own match
  if exists (
    select 1 from public.match_players
    where match_id = v_match.id and player_id = v_uid
  ) then
    return v_match;
  end if;

  select count(*) into v_player_count
  from public.match_players
  where match_id = v_match.id;

  if v_player_count >= 2 then
    raise exception 'Room is full (2/2 players).';
  end if;

  if v_match.status <> 'waiting' then
    raise exception 'This match has already started or ended.';
  end if;

  insert into public.match_players (
    match_id, player_id, seat, username_snapshot, avatar_color
  )
  values (
    v_match.id, v_uid, 2, v_profile.username, v_profile.avatar_color
  );

  update public.matches
  set status = 'toss'
  where id = v_match.id
  returning * into v_match;

  insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
  values (
    v_match.id,
    null,
    'Umpire',
    v_profile.username || ' joined the arena! Time for the toss.',
    true
  );

  return v_match;
end;
$$;

-- 7D. Submit toss move (Odd/Even + 1..6) and resolve when both submit
create or replace function public.submit_toss_move(
  p_match_id uuid,
  p_number int,
  p_parity text default null
)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches;
  v_seat int;
  v_p1 public.match_players;
  v_p2 public.match_players;
  v_m1 public.match_moves;
  v_m2 public.match_moves;
  v_sum int;
  v_sum_parity text;
  v_caller_parity text;
  v_winner_id uuid;
  v_winner_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_number is null or p_number < 1 or p_number > 6 then
    raise exception 'Choose a valid number from 1 to 6.';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found.';
  end if;

  if v_match.status <> 'toss' then
    raise exception 'Toss is not currently active.';
  end if;

  select seat into v_seat
  from public.match_players
  where match_id = p_match_id and player_id = v_uid;

  if not found then
    raise exception 'You are not a player in this match.';
  end if;

  if exists (
    select 1 from public.match_moves
    where match_id = p_match_id
      and phase = 'toss'
      and innings = 0
      and ball_number = 0
      and player_id = v_uid
  ) then
    raise exception 'You have already locked in your toss move.';
  end if;

  if v_uid = v_match.toss_caller_id then
    if p_parity not in ('odd', 'even') then
      raise exception 'Toss caller must select Odd or Even.';
    end if;
    update public.matches
    set toss_call = p_parity
    where id = p_match_id;
  end if;

  insert into public.match_moves (
    match_id, phase, innings, ball_number, player_id, move_value, parity_choice, is_resolved
  )
  values (
    p_match_id, 'toss', 0, 0, v_uid, p_number,
    case when v_uid = v_match.toss_caller_id then p_parity else null end,
    false
  );

  if v_seat = 1 then
    update public.matches set toss_p1_locked = true where id = p_match_id returning * into v_match;
  else
    update public.matches set toss_p2_locked = true where id = p_match_id returning * into v_match;
  end if;

  -- Check if both players have submitted
  select * into v_p1 from public.match_players where match_id = p_match_id and seat = 1;
  select * into v_p2 from public.match_players where match_id = p_match_id and seat = 2;

  select * into v_m1 from public.match_moves
  where match_id = p_match_id and phase = 'toss' and innings = 0 and ball_number = 0 and player_id = v_p1.player_id;

  select * into v_m2 from public.match_moves
  where match_id = p_match_id and phase = 'toss' and innings = 0 and ball_number = 0 and player_id = v_p2.player_id;

  if v_m1.id is not null and v_m2.id is not null then
    v_sum := v_m1.move_value + v_m2.move_value;
    v_sum_parity := case when (v_sum % 2) = 0 then 'even' else 'odd' end;
    v_caller_parity := coalesce(v_match.toss_call, v_m1.parity_choice, 'even');

    if v_sum_parity = v_caller_parity then
      v_winner_id := v_match.toss_caller_id;
    else
      v_winner_id := case when v_match.toss_caller_id = v_p1.player_id then v_p2.player_id else v_p1.player_id end;
    end if;

    v_winner_name := case when v_winner_id = v_p1.player_id then v_p1.username_snapshot else v_p2.username_snapshot end;

    update public.match_moves
    set is_resolved = true
    where match_id = p_match_id and phase = 'toss' and innings = 0 and ball_number = 0;

    update public.matches
    set
      status = 'toss_decision',
      toss_winner_id = v_winner_id,
      toss_result = jsonb_build_object(
        'caller_id', v_match.toss_caller_id,
        'caller_parity', v_caller_parity,
        'p1_id', v_p1.player_id,
        'p1_number', v_m1.move_value,
        'p2_id', v_p2.player_id,
        'p2_number', v_m2.move_value,
        'sum', v_sum,
        'sum_parity', v_sum_parity,
        'winner_id', v_winner_id
      )
    where id = p_match_id
    returning * into v_match;

    insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
    values (
      p_match_id,
      null,
      'Umpire',
      'Toss sum is ' || v_sum || ' (' || upper(v_sum_parity) || '). ' || v_winner_name || ' won the toss!',
      true
    );
  end if;

  return v_match;
end;
$$;

-- 7E. Toss winner chooses bat or bowl
create or replace function public.choose_toss_decision(p_match_id uuid, p_decision text)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches;
  v_p1 public.match_players;
  v_p2 public.match_players;
  v_other_id uuid;
  v_batter_id uuid;
  v_bowler_id uuid;
  v_winner_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_decision not in ('bat', 'bowl') then
    raise exception 'Decision must be bat or bowl.';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found.';
  end if;

  if v_match.status <> 'toss_decision' then
    raise exception 'Toss decision is not currently open.';
  end if;

  if v_match.toss_winner_id <> v_uid then
    raise exception 'Only the toss winner can choose batting or bowling.';
  end if;

  select * into v_p1 from public.match_players where match_id = p_match_id and seat = 1;
  select * into v_p2 from public.match_players where match_id = p_match_id and seat = 2;

  v_other_id := case when v_uid = v_p1.player_id then v_p2.player_id else v_p1.player_id end;
  v_winner_name := case when v_uid = v_p1.player_id then v_p1.username_snapshot else v_p2.username_snapshot end;

  if p_decision = 'bat' then
    v_batter_id := v_uid;
    v_bowler_id := v_other_id;
  else
    v_batter_id := v_other_id;
    v_bowler_id := v_uid;
  end if;

  update public.matches
  set
    status = 'playing',
    toss_decision = p_decision,
    current_innings = 1,
    current_ball = 0,
    current_batter_id = v_batter_id,
    current_bowler_id = v_bowler_id,
    innings1_batter_id = v_batter_id,
    innings2_batter_id = v_bowler_id,
    p1_locked = false,
    p2_locked = false
  where id = p_match_id
  returning * into v_match;

  insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
  values (
    p_match_id,
    null,
    'Umpire',
    v_winner_name || ' elected to ' || p_decision || ' first. 1st Innings underway!',
    true
  );

  return v_match;
end;
$$;

-- 7F. Submit play move (1..6) and resolve ball atomically when both submit
create or replace function public.submit_play_move(p_match_id uuid, p_number int)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches;
  v_seat int;
  v_next_ball int;
  v_max_balls int;
  v_batter_move public.match_moves;
  v_bowler_move public.match_moves;
  v_batter_num int;
  v_bowler_num int;
  v_is_out boolean;
  v_runs int;
  v_new_score int;
  v_over_display text;
  v_batter_name text;
  v_bowler_name text;
  v_innings_ended boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_number is null or p_number < 1 or p_number > 6 then
    raise exception 'Invalid number. Must be between 1 and 6.';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found.';
  end if;

  if v_match.status <> 'playing' then
    raise exception 'Match is not currently in play.';
  end if;

  select seat into v_seat
  from public.match_players
  where match_id = p_match_id and player_id = v_uid;

  if not found then
    raise exception 'You are not a participant in this match.';
  end if;

  v_next_ball := v_match.current_ball + 1;
  v_max_balls := v_match.overs_limit * 6;

  if exists (
    select 1 from public.match_moves
    where match_id = p_match_id
      and phase = 'play'
      and innings = v_match.current_innings
      and ball_number = v_next_ball
      and player_id = v_uid
  ) then
    raise exception 'You already locked in a number for this ball.';
  end if;

  insert into public.match_moves (
    match_id, phase, innings, ball_number, player_id, move_value, is_resolved
  )
  values (
    p_match_id, 'play', v_match.current_innings, v_next_ball, v_uid, p_number, false
  );

  if v_seat = 1 then
    update public.matches set p1_locked = true where id = p_match_id returning * into v_match;
  else
    update public.matches set p2_locked = true where id = p_match_id returning * into v_match;
  end if;

  -- Check if both batter and bowler have submitted
  select * into v_batter_move
  from public.match_moves
  where match_id = p_match_id
    and phase = 'play'
    and innings = v_match.current_innings
    and ball_number = v_next_ball
    and player_id = v_match.current_batter_id;

  select * into v_bowler_move
  from public.match_moves
  where match_id = p_match_id
    and phase = 'play'
    and innings = v_match.current_innings
    and ball_number = v_next_ball
    and player_id = v_match.current_bowler_id;

  if v_batter_move.id is null or v_bowler_move.id is null then
    return v_match;
  end if;

  -- Both submitted: resolve ball on server!
  v_batter_num := v_batter_move.move_value;
  v_bowler_num := v_bowler_move.move_value;
  v_is_out := (v_batter_num = v_bowler_num);
  v_runs := case when v_is_out then 0 else v_batter_num end;
  v_over_display := public.format_overs(v_next_ball);

  select username_snapshot into v_batter_name
  from public.match_players where match_id = p_match_id and player_id = v_match.current_batter_id;

  select username_snapshot into v_bowler_name
  from public.match_players where match_id = p_match_id and player_id = v_match.current_bowler_id;

  update public.match_moves
  set is_resolved = true
  where match_id = p_match_id
    and phase = 'play'
    and innings = v_match.current_innings
    and ball_number = v_next_ball;

  if v_match.current_innings = 1 then
    v_new_score := v_match.innings1_score + v_runs;
    v_innings_ended := v_is_out or (v_next_ball >= v_max_balls);

    update public.matches
    set
      innings1_score = v_new_score,
      innings1_balls = v_next_ball,
      innings1_wickets = case when v_is_out then 1 else 0 end,
      p1_locked = false,
      p2_locked = false,
      last_ball_result = jsonb_build_object(
        'innings', 1,
        'ball_number', v_next_ball,
        'over_display', v_over_display,
        'batter_id', v_match.current_batter_id,
        'bowler_id', v_match.current_bowler_id,
        'batter_num', v_batter_num,
        'bowler_num', v_bowler_num,
        'runs_scored', v_runs,
        'is_out', v_is_out,
        'resolved_at', now()
      ),
      -- Transition to 2nd innings immediately if 1st innings ended
      target_score = case when v_innings_ended then v_new_score + 1 else null end,
      current_innings = case when v_innings_ended then 2 else 1 end,
      current_ball = case when v_innings_ended then 0 else v_next_ball end,
      current_batter_id = case when v_innings_ended then v_match.current_bowler_id else v_match.current_batter_id end,
      current_bowler_id = case when v_innings_ended then v_match.current_batter_id else v_match.current_bowler_id end
    where id = p_match_id
    returning * into v_match;

    if v_is_out then
      insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
      values (
        p_match_id, null, 'Umpire',
        'WICKET! ' || v_batter_name || ' is OUT on ' || v_batter_num || ' (' || v_new_score || '/1). Target for ' || v_bowler_name || ' is ' || (v_new_score + 1) || '.',
        true
      );
    elsif v_innings_ended then
      insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
      values (
        p_match_id, null, 'Umpire',
        'End of 1st Innings! ' || v_batter_name || ' finished on ' || v_new_score || '/0. Target for ' || v_bowler_name || ' is ' || (v_new_score + 1) || '.',
        true
      );
    end if;

  else
    -- 2nd Innings
    v_new_score := v_match.innings2_score + v_runs;

    if v_new_score >= v_match.target_score then
      -- Chasing batter wins!
      update public.matches
      set
        innings2_score = v_new_score,
        innings2_balls = v_next_ball,
        innings2_wickets = 0,
        current_ball = v_next_ball,
        p1_locked = false,
        p2_locked = false,
        status = 'completed',
        winner_id = v_match.current_batter_id,
        is_tie = false,
        result_summary = v_batter_name || ' won by chasing ' || v_match.target_score || '!',
        completed_at = now(),
        last_ball_result = jsonb_build_object(
          'innings', 2,
          'ball_number', v_next_ball,
          'over_display', v_over_display,
          'batter_id', v_match.current_batter_id,
          'bowler_id', v_match.current_bowler_id,
          'batter_num', v_batter_num,
          'bowler_num', v_bowler_num,
          'runs_scored', v_runs,
          'is_out', false,
          'resolved_at', now()
        )
      where id = p_match_id
      returning * into v_match;

      insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
      values (p_match_id, null, 'Umpire', 'MATCH OVER! ' || v_match.result_summary, true);

    elsif v_is_out or (v_next_ball >= v_max_balls) then
      -- 2nd innings ended without reaching target -> Tie or Bowler wins
      if v_new_score = v_match.innings1_score then
        update public.matches
        set
          innings2_score = v_new_score,
          innings2_balls = v_next_ball,
          innings2_wickets = case when v_is_out then 1 else 0 end,
          current_ball = v_next_ball,
          p1_locked = false,
          p2_locked = false,
          status = 'completed',
          winner_id = null,
          is_tie = true,
          result_summary = 'Match Tied at ' || v_new_score || ' runs!',
          completed_at = now(),
          last_ball_result = jsonb_build_object(
            'innings', 2,
            'ball_number', v_next_ball,
            'over_display', v_over_display,
            'batter_id', v_match.current_batter_id,
            'bowler_id', v_match.current_bowler_id,
            'batter_num', v_batter_num,
            'bowler_num', v_bowler_num,
            'runs_scored', v_runs,
            'is_out', v_is_out,
            'resolved_at', now()
          )
        where id = p_match_id
        returning * into v_match;
      else
        update public.matches
        set
          innings2_score = v_new_score,
          innings2_balls = v_next_ball,
          innings2_wickets = case when v_is_out then 1 else 0 end,
          current_ball = v_next_ball,
          p1_locked = false,
          p2_locked = false,
          status = 'completed',
          winner_id = v_match.current_bowler_id,
          is_tie = false,
          result_summary = v_bowler_name || ' won by ' || (v_match.innings1_score - v_new_score) || ' run' || case when (v_match.innings1_score - v_new_score) = 1 then '' else 's' end || '!',
          completed_at = now(),
          last_ball_result = jsonb_build_object(
            'innings', 2,
            'ball_number', v_next_ball,
            'over_display', v_over_display,
            'batter_id', v_match.current_batter_id,
            'bowler_id', v_match.current_bowler_id,
            'batter_num', v_batter_num,
            'bowler_num', v_bowler_num,
            'runs_scored', v_runs,
            'is_out', v_is_out,
            'resolved_at', now()
          )
        where id = p_match_id
        returning * into v_match;
      end if;

      insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
      values (p_match_id, null, 'Umpire', 'MATCH OVER! ' || v_match.result_summary, true);

    else
      -- Normal ball in 2nd innings
      update public.matches
      set
        innings2_score = v_new_score,
        innings2_balls = v_next_ball,
        current_ball = v_next_ball,
        p1_locked = false,
        p2_locked = false,
        last_ball_result = jsonb_build_object(
          'innings', 2,
          'ball_number', v_next_ball,
          'over_display', v_over_display,
          'batter_id', v_match.current_batter_id,
          'bowler_id', v_match.current_bowler_id,
          'batter_num', v_batter_num,
          'bowler_num', v_bowler_num,
          'runs_scored', v_runs,
          'is_out', false,
          'resolved_at', now()
        )
      where id = p_match_id
      returning * into v_match;
    end if;
  end if;

  return v_match;
end;
$$;

-- 7G. Send chat message with validation & spam protection
create or replace function public.send_chat_message(p_match_id uuid, p_message text)
returns public.match_chat
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := trim(coalesce(p_message, ''));
  v_profile public.profiles;
  v_last_sent timestamptz;
  v_row public.match_chat;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not public.is_match_participant(p_match_id, v_uid) then
    raise exception 'You can only send messages in your own match.';
  end if;

  if char_length(v_clean) < 1 then
    raise exception 'Message cannot be empty.';
  end if;

  if char_length(v_clean) > 300 then
    raise exception 'Message cannot exceed 300 characters.';
  end if;

  -- Basic spam protection: max 1 message per 1.2 seconds
  select max(created_at) into v_last_sent
  from public.match_chat
  where match_id = p_match_id
    and sender_id = v_uid
    and is_system = false;

  if v_last_sent is not null and now() - v_last_sent < interval '1.2 seconds' then
    raise exception 'Slow down! Please wait a moment before sending another message.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
  values (p_match_id, v_uid, coalesce(v_profile.username, 'Player'), v_clean, false)
  returning * into v_row;

  return v_row;
end;
$$;

-- 7H. Cancel waiting room or forfeit active match
create or replace function public.forfeit_match(p_match_id uuid)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches;
  v_other_id uuid;
  v_other_name text;
  v_self_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found.';
  end if;

  if not public.is_match_participant(p_match_id, v_uid) then
    raise exception 'Not a participant.';
  end if;

  if v_match.status in ('completed', 'cancelled') then
    return v_match;
  end if;

  select username_snapshot into v_self_name
  from public.match_players where match_id = p_match_id and player_id = v_uid;

  if v_match.status = 'waiting' then
    update public.matches
    set status = 'cancelled', result_summary = 'Room closed by host', completed_at = now()
    where id = p_match_id
    returning * into v_match;
    return v_match;
  end if;

  select player_id, username_snapshot into v_other_id, v_other_name
  from public.match_players
  where match_id = p_match_id and player_id <> v_uid
  limit 1;

  update public.matches
  set
    status = 'completed',
    winner_id = v_other_id,
    is_tie = false,
    result_summary = coalesce(v_other_name, 'Opponent') || ' won (' || coalesce(v_self_name, 'Player') || ' forfeited)',
    completed_at = now()
  where id = p_match_id
  returning * into v_match;

  insert into public.match_chat (match_id, sender_id, sender_name, message, is_system)
  values (p_match_id, null, 'Umpire', v_match.result_summary, true);

  return v_match;
end;
$$;

-- 8. GRANT EXECUTE ON RPCs
grant execute on function public.create_match(int) to authenticated;
grant execute on function public.update_match_settings(uuid, int) to authenticated;
grant execute on function public.join_match(text) to authenticated;
grant execute on function public.submit_toss_move(uuid, int, text) to authenticated;
grant execute on function public.choose_toss_decision(uuid, text) to authenticated;
grant execute on function public.submit_play_move(uuid, int) to authenticated;
grant execute on function public.send_chat_message(uuid, text) to authenticated;
grant execute on function public.forfeit_match(uuid) to authenticated;

-- 9. ENABLE REALTIME
-- Note: match_moves is intentionally NOT published directly in Realtime;
-- locked-in status & resolved outcomes are broadcast via matches rows only after resolution.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
  ) then
    alter publication supabase_realtime add table public.matches;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_players'
  ) then
    alter publication supabase_realtime add table public.match_players;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_chat'
  ) then
    alter publication supabase_realtime add table public.match_chat;
  end if;
end $$;
