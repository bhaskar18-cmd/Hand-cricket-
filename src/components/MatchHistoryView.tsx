import { ArrowLeft, Calendar, ChevronRight, Trophy, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { extractErrorMessage, supabase } from '../lib/supabase';
import type { MatchMove, MatchPlayer, MatchRecord } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

interface MatchHistoryViewProps {
  currentUserId: string;
  onBack: () => void;
}

interface HistoryEntry {
  match: MatchRecord;
  players: MatchPlayer[];
}

export function MatchHistoryView({ currentUserId, onBack }: MatchHistoryViewProps) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<HistoryEntry | null>(null);
  const [selectedMoves, setSelectedMoves] = useState<MatchMove[]>([]);
  const [loadingMoves, setLoadingMoves] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      if (!supabase) return;
      setLoading(true);
      setError(null);
      try {
        const { data: myRows, error: mpErr } = await supabase
          .from('match_players')
          .select('match_id')
          .eq('player_id', currentUserId)
          .order('joined_at', { ascending: false })
          .limit(40);

        if (mpErr) throw mpErr;
        const matchIds = (myRows ?? []).map((r) => r.match_id as string);

        if (matchIds.length === 0) {
          if (!cancelled) {
            setEntries([]);
            setLoading(false);
          }
          return;
        }

        const [matchesRes, allPlayersRes] = await Promise.all([
          supabase
            .from('matches')
            .select('*')
            .in('id', matchIds)
            .eq('status', 'completed')
            .order('completed_at', { ascending: false }),
          supabase
            .from('match_players')
            .select('*')
            .in('match_id', matchIds)
            .order('seat', { ascending: true }),
        ]);

        if (matchesRes.error) throw matchesRes.error;
        if (allPlayersRes.error) throw allPlayersRes.error;

        const playersByMatch = new Map<string, MatchPlayer[]>();
        for (const p of (allPlayersRes.data ?? []) as MatchPlayer[]) {
          const list = playersByMatch.get(p.match_id) ?? [];
          list.push(p);
          playersByMatch.set(p.match_id, list);
        }

        const combined: HistoryEntry[] = ((matchesRes.data ?? []) as MatchRecord[]).map((m) => ({
          match: m,
          players: playersByMatch.get(m.id) ?? [],
        }));

        if (!cancelled) {
          setEntries(combined);
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Failed to load match history.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  const openSummary = async (entry: HistoryEntry) => {
    setSelected(entry);
    setSelectedMoves([]);
    if (!supabase) return;
    setLoadingMoves(true);
    try {
      const { data } = await supabase
        .from('match_moves')
        .select('*')
        .eq('match_id', entry.match.id)
        .eq('phase', 'play')
        .eq('is_resolved', true)
        .order('innings', { ascending: true })
        .order('ball_number', { ascending: true });

      setSelectedMoves((data ?? []) as MatchMove[]);
    } finally {
      setLoadingMoves(false);
    }
  };

  const formatOvers = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

  const formatDate = (iso: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  const getOutcomeForMe = (m: MatchRecord) => {
    if (m.is_tie) return { label: 'Tie', color: 'text-amber-400' };
    if (m.winner_id === currentUserId) return { label: 'Won', color: 'text-emerald-400' };
    return { label: 'Lost', color: 'text-red-400' };
  };

  const getMyAndOppScores = (m: MatchRecord) => {
    const iBattedFirst = m.innings1_batter_id === currentUserId;
    const myScore = iBattedFirst ? m.innings1_score : m.innings2_score;
    const myWickets = iBattedFirst ? m.innings1_wickets : m.innings2_wickets;
    const myBalls = iBattedFirst ? m.innings1_balls : m.innings2_balls;

    const oppScore = iBattedFirst ? m.innings2_score : m.innings1_score;
    const oppWickets = iBattedFirst ? m.innings2_wickets : m.innings1_wickets;
    const oppBalls = iBattedFirst ? m.innings2_balls : m.innings1_balls;

    return { myScore, myWickets, myBalls, oppScore, oppWickets, oppBalls };
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white min-h-[44px] px-1 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>
        <h2 className="font-display text-lg font-bold text-white">Match History</h2>
      </div>

      {loading ? (
        <div className="bg-[#131C26] border border-white/10 rounded-2xl p-8 text-center text-sm text-slate-400">
          Loading completed matches...
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-5 text-sm text-red-300">
          {error}
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-[#131C26] border border-white/10 rounded-2xl p-8 text-center space-y-2">
          <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="font-display text-base font-semibold text-white">No completed matches yet</p>
          <p className="text-sm text-slate-400">
            Create or join a room to play your first online match.
          </p>
        </div>
      ) : (
        <div className="bg-[#131C26] border border-white/10 rounded-2xl divide-y divide-white/10 overflow-hidden">
          {entries.map((entry) => {
            const { match, players } = entry;
            const opponent = players.find((p) => p.player_id !== currentUserId);
            const outcome = getOutcomeForMe(match);
            const scores = getMyAndOppScores(match);

            return (
              <button
                key={match.id}
                type="button"
                onClick={() => void openSummary(entry)}
                className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors text-left min-h-[72px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    username={opponent?.username_snapshot ?? 'Opponent'}
                    color={opponent?.avatar_color ?? '#64748B'}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-white truncate">
                      vs {opponent?.username_snapshot ?? 'Opponent'}
                    </p>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5 tabular-nums">
                      <span className={`font-semibold ${outcome.color}`}>{outcome.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {scores.myScore}/{scores.myWickets} vs {scores.oppScore}/{scores.oppWickets}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(match.completed_at ?? match.created_at)}</span>
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {/* Match Summary Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-[#131C26] border border-white/15 rounded-t-3xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden animate-pitch-pop">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Match Summary</h3>
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{formatDate(selected.match.completed_at ?? selected.match.created_at)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{selected.match.room_code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selected.match.overs_limit} Overs</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-white/10 flex items-center justify-center text-slate-300"
                aria-label="Close summary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="bg-[#0B1117] border border-white/10 rounded-xl p-4 text-center space-y-1">
                <p
                  className={`font-display text-lg font-bold ${
                    selected.match.is_tie
                      ? 'text-amber-400'
                      : selected.match.winner_id === currentUserId
                        ? 'text-emerald-400'
                        : 'text-red-400'
                  }`}
                >
                  {selected.match.is_tie
                    ? 'Match Tied'
                    : selected.match.winner_id === currentUserId
                      ? 'Victory'
                      : 'Defeat'}
                </p>
                <p className="text-sm text-slate-300">{selected.match.result_summary}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[1, 2].map((inn) => {
                  const m = selected.match;
                  const batterId = inn === 1 ? m.innings1_batter_id : m.innings2_batter_id;
                  const batter = selected.players.find((p) => p.player_id === batterId);
                  const score = inn === 1 ? m.innings1_score : m.innings2_score;
                  const wkts = inn === 1 ? m.innings1_wickets : m.innings2_wickets;
                  const balls = inn === 1 ? m.innings1_balls : m.innings2_balls;

                  return (
                    <div key={inn} className="bg-[#0B1117] border border-white/10 rounded-xl p-3.5 space-y-1">
                      <p className="text-[11px] text-slate-400">{inn === 1 ? '1st Innings' : '2nd Innings'}</p>
                      <p className="text-sm font-semibold text-white truncate">
                        {batter?.username_snapshot ?? 'Player'}
                      </p>
                      <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                        {score}/{wkts}{' '}
                        <span className="text-xs font-normal text-slate-400">({formatOvers(balls)} ov)</span>
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">Ball-by-Ball Breakdown</p>
                {loadingMoves ? (
                  <p className="text-xs text-slate-400">Loading deliveries...</p>
                ) : selectedMoves.length === 0 ? (
                  <p className="text-xs text-slate-500">No deliveries recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {([1, 2] as const).map((inn) => {
                      const innBatterId =
                        inn === 1 ? selected.match.innings1_batter_id : selected.match.innings2_batter_id;
                      const innMoves = selectedMoves.filter((mv) => mv.innings === inn);
                      const ballNums = Array.from(new Set(innMoves.map((mv) => mv.ball_number))).sort((a, b) => a - b);
                      if (ballNums.length === 0) return null;

                      return (
                        <div key={inn} className="space-y-1.5">
                          <p className="text-[11px] font-medium text-slate-400">
                            Innings {inn}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {ballNums.map((b) => {
                              const batMv = innMoves.find((mv) => mv.ball_number === b && mv.player_id === innBatterId);
                              const bowlMv = innMoves.find((mv) => mv.ball_number === b && mv.player_id !== innBatterId);
                              if (!batMv || !bowlMv) return null;
                              const isOut = batMv.move_value === bowlMv.move_value;

                              return (
                                <span
                                  key={b}
                                  title={`Ball ${b}: Bat ${batMv.move_value} vs Bowl ${bowlMv.move_value}`}
                                  className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold tabular-nums border ${
                                    isOut
                                      ? 'bg-red-500/20 border-red-500/40 text-red-300'
                                      : batMv.move_value >= 4
                                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                        : 'bg-[#0B1117] border-white/10 text-slate-200'
                                  }`}
                                >
                                  {isOut ? 'W' : batMv.move_value}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
