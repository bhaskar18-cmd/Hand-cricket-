export type OversOption = 2 | 5 | 10;

export type MatchStatus =
  | 'waiting'
  | 'toss'
  | 'toss_decision'
  | 'playing'
  | 'completed'
  | 'cancelled';

export interface Profile {
  id: string;
  username: string;
  avatar_color: string;
  created_at: string;
  updated_at: string;
}

export interface MatchPlayer {
  id: string;
  match_id: string;
  player_id: string;
  seat: 1 | 2;
  username_snapshot: string;
  avatar_color: string;
  joined_at: string;
}

export interface TossResult {
  caller_id: string;
  caller_parity: 'odd' | 'even';
  p1_id: string;
  p1_number: number;
  p2_id: string;
  p2_number: number;
  sum: number;
  sum_parity: 'odd' | 'even';
  winner_id: string;
}

export interface LastBallResult {
  innings: 1 | 2;
  ball_number: number;
  over_display: string;
  batter_id: string;
  bowler_id: string;
  batter_num: number;
  bowler_num: number;
  runs_scored: number;
  is_out: boolean;
  resolved_at: string;
}

export interface MatchRecord {
  id: string;
  room_code: string;
  created_by: string;
  status: MatchStatus;
  overs_limit: OversOption;
  wickets_limit: number;

  toss_caller_id: string | null;
  toss_call: 'odd' | 'even' | null;
  toss_winner_id: string | null;
  toss_decision: 'bat' | 'bowl' | null;
  toss_p1_locked: boolean;
  toss_p2_locked: boolean;
  toss_result: TossResult | null;

  current_innings: 1 | 2;
  current_ball: number;
  current_batter_id: string | null;
  current_bowler_id: string | null;

  innings1_batter_id: string | null;
  innings1_score: number;
  innings1_balls: number;
  innings1_wickets: number;

  innings2_batter_id: string | null;
  innings2_score: number;
  innings2_balls: number;
  innings2_wickets: number;

  target_score: number | null;

  p1_locked: boolean;
  p2_locked: boolean;
  last_ball_result: LastBallResult | null;

  winner_id: string | null;
  is_tie: boolean;
  result_summary: string | null;

  created_at: string;
  completed_at: string | null;
}

export interface MatchMove {
  id: string;
  match_id: string;
  phase: 'toss' | 'play';
  innings: 0 | 1 | 2;
  ball_number: number;
  player_id: string;
  move_value: number;
  parity_choice: 'odd' | 'even' | null;
  is_resolved: boolean;
  created_at: string;
}

export interface MatchChatMessage {
  id: string;
  match_id: string;
  sender_id: string | null;
  sender_name: string;
  message: string;
  is_system: boolean;
  created_at: string;
}

export type AppScreen =
  | 'home'
  | 'join'
  | 'match'
  | 'history'
  | 'settings';
