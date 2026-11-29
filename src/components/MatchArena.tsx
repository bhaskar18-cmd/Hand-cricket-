import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  MessageSquare,
  RefreshCw,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMatchSession } from '../hooks/useMatchSession';
import { soundFX } from '../lib/sound';
import { LiveChatPanel } from './LiveChatPanel';
import { PlayerAvatar } from './PlayerAvatar';
import { TossArena } from './TossArena';
import { WaitingRoom } from './WaitingRoom';

interface MatchArenaProps {
  matchId: string;
  currentUserId: string;
  currentUsername: string;
  onExitMatch: () => void;
  onOpenHistory: () => void;
}

const NUMBERS = [1, 2, 3, 4, 5, 6] as const;

export function MatchArena({
  matchId,
  currentUserId,
  currentUsername,
  onExitMatch,
  onOpenHistory,
}: MatchArenaProps) {
  const {
    match,
    players,
    chatMessages,
    moves,
    onlineUserIds,
    connectionStatus,
    loading,
    error,
    syncMatchState,
    updateOvers,
    submitTossMove,
    chooseTossDecision,
    submitPlayMove,
    sendChatMessage,
    forfeitMatch,
  } = useMatchSession(matchId, currentUserId, currentUsername);

  const [submittingMove, setSubmittingMove] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [chatMinimized, setChatMinimized] = useState(true);
  const [desktopChatMinimized, setDesktopChatMinimized] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const prevChatLenRef = useRef<number>(0);
  const prevBallRef = useRef<string | null>(null);
  const prevStatusRef = useRef<string | null>(null);

  // Track unread chat messages when mobile chat is minimized
  useEffect(() => {
    if (chatMessages.length > prevChatLenRef.current) {
      if (chatMinimized) {
        setUnreadCount((c) => c + (chatMessages.length - prevChatLenRef.current));
      }
    }
    prevChatLenRef.current = chatMessages.length;
  }, [chatMessages.length, chatMinimized]);

  // Trigger audio feedback on ball resolution or match victory
  useEffect(() => {
    if (!match) return;

    const ballKey = match.last_ball_result
      ? `${match.last_ball_result.innings}-${match.last_ball_result.ball_number}-${match.last_ball_result.resolved_at}`
      : null;

    if (ballKey && prevBallRef.current !== null && ballKey !== prevBallRef.current) {
      if (match.last_ball_result?.is_out) {
        soundFX.wicket();
      } else if (match.last_ball_result) {
        soundFX.run(match.last_ball_result.runs_scored);
      }
    }
    prevBallRef.current = ballKey;

    if (
      match.status === 'completed' &&
      prevStatusRef.current &&
      prevStatusRef.current !== 'completed'
    ) {
      if (match.winner_id === currentUserId) {
        soundFX.victory();
      }
    }
    prevStatusRef.current = match.status;
  }, [match, currentUserId]);

  const handleToggleMobileChat = () => {
    setChatMinimized((prev) => {
      const next = !prev;
      if (!next) setUnreadCount(0);
      return next;
    });
  };

  if (loading && !match) {
    return (
      <div className="w-full max-w-4xl mx-auto bg-[#131C26] border border-white/10 rounded-2xl p-8 text-center text-sm text-slate-300">
        Connecting to match room...
      </div>
    );
  }

  if (error && !match) {
    return (
      <div className="w-full max-w-md mx-auto bg-[#131C26] border border-white/10 rounded-2xl p-6 space-y-4 text-center">
        <p className="text-sm text-red-300">{error}</p>
        <div className="flex gap-3 justify-center">
          <button
            type="button"
            onClick={() => void syncMatchState()}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
          <button
            type="button"
            onClick={onExitMatch}
            className="min-h-[44px] px-4 rounded-xl bg-white/10 text-white text-sm font-semibold"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (!match) return null;

  const me = players.find((p) => p.player_id === currentUserId);
  const opponent = players.find((p) => p.player_id !== currentUserId);
  const mySeat = me?.seat ?? 1;
  const opponentOnline = opponent ? onlineUserIds.includes(opponent.player_id) : false;

  const iAmLocked = mySeat === 1 ? match.p1_locked : match.p2_locked;
  const oppIsLocked = mySeat === 1 ? match.p2_locked : match.p1_locked;

  const nextBallNum = match.current_ball + 1;
  const myPendingMove = moves.find(
    (m) =>
      m.phase === 'play' &&
      m.innings === match.current_innings &&
      m.ball_number === nextBallNum &&
      m.player_id === currentUserId
  );

  const handlePlayNumber = async (num: number) => {
    if (iAmLocked || submittingMove || match.status !== 'playing') return;
    setSubmittingMove(true);
    setMoveError(null);
    soundFX.tap();
    try {
      await submitPlayMove(num);
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Could not submit move.');
    } finally {
      setSubmittingMove(false);
    }
  };

  const handleExitClick = () => {
    if (match.status === 'completed' || match.status === 'cancelled') {
      onExitMatch();
    } else {
      setConfirmExit(true);
    }
  };

  const handleConfirmForfeit = async () => {
    try {
      await forfeitMatch();
    } finally {
      setConfirmExit(false);
      onExitMatch();
    }
  };

  const formatOvers = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

  const currentScore = match.current_innings === 1 ? match.innings1_score : match.innings2_score;
  const currentWickets = match.current_innings === 1 ? match.innings1_wickets : match.innings2_wickets;
  const maxBalls = match.overs_limit * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.current_ball);
  const runsNeeded =
    match.current_innings === 2 && match.target_score !== null
      ? Math.max(0, match.target_score - match.innings2_score)
      : null;

  const batter = players.find((p) => p.player_id === match.current_batter_id);
  const bowler = players.find((p) => p.player_id === match.current_bowler_id);
  const iAmBatting = match.current_batter_id === currentUserId;

  // Build resolved ball chips for current innings
  const currentInningsMoves = moves.filter(
    (m) => m.phase === 'play' && m.innings === match.current_innings && m.is_resolved
  );
  const resolvedBallNums = Array.from(new Set(currentInningsMoves.map((m) => m.ball_number))).sort(
    (a, b) => a - b
  );
  const recentBallNums = resolvedBallNums.slice(-8);

  const lastBall = match.last_ball_result;
  const isInningsBreakHighlight =
    match.status === 'playing' &&
    match.current_innings === 2 &&
    match.current_ball === 0 &&
    lastBall?.innings === 1;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4">
      {/* Top Bar */}
      <header className="bg-[#131C26] border border-white/10 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleExitClick}
          className="min-h-[44px] px-2.5 rounded-xl hover:bg-white/10 text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{match.status === 'completed' || match.status === 'cancelled' ? 'Home' : 'Leave'}</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
          <span className="font-mono font-bold text-white tracking-wider">{match.room_code}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums whitespace-nowrap">{match.overs_limit} Overs</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 ${
              connectionStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'
            }`}
            title={`Realtime: ${connectionStatus}`}
          >
            {connectionStatus === 'connected' ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {connectionStatus === 'connected' ? 'Live' : 'Syncing'}
            </span>
          </span>

          <button
            type="button"
            onClick={handleToggleMobileChat}
            className="lg:hidden min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#0B1117] border border-white/10 text-slate-200 inline-flex items-center justify-center gap-1.5 relative"
            aria-label="Toggle match chat"
          >
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            {unreadCount > 0 && chatMinimized && (
              <span className="text-[11px] font-bold text-emerald-400 tabular-nums">{unreadCount}</span>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Grid: Arena Left + Live Chat Right on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-4">
          {match.status === 'waiting' && (
            <WaitingRoom
              match={match}
              players={players}
              currentUserId={currentUserId}
              onlineUserIds={onlineUserIds}
              onChangeOvers={updateOvers}
            />
          )}

          {(match.status === 'toss' || match.status === 'toss_decision') && (
            <TossArena
              match={match}
              players={players}
              moves={moves}
              currentUserId={currentUserId}
              onlineUserIds={onlineUserIds}
              onSubmitToss={submitTossMove}
              onChooseDecision={chooseTossDecision}
            />
          )}

          {match.status === 'playing' && (
            <div className="space-y-4">
              {/* Scoreboard Card */}
              <div className="bg-[#131C26] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                {/* Players Strip */}
                <div className="grid grid-cols-2 gap-3">
                  {[batter, bowler].map((player, idx) => {
                    if (!player) return null;
                    const isBat = idx === 0;
                    const isMe = player.player_id === currentUserId;
                    const isOnline = onlineUserIds.includes(player.player_id);

                    return (
                      <div
                        key={player.id}
                        className={`rounded-xl p-3 border flex items-center gap-2.5 min-w-0 ${
                          isBat
                            ? 'bg-emerald-600/10 border-emerald-500/35'
                            : 'bg-[#0B1117] border-white/10'
                        }`}
                      >
                        <PlayerAvatar
                          username={player.username_snapshot}
                          color={player.avatar_color}
                          size="sm"
                          showPresence
                          isOnline={isOnline}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white truncate">
                            {player.username_snapshot} {isMe ? '(You)' : ''}
                          </p>
                          <p
                            className={`text-[11px] font-semibold ${
                              isBat ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {isBat ? 'Batting' : 'Bowling'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Big Score Display */}
                <div className="bg-[#0B1117] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-400">
                      {match.current_innings === 1 ? '1st Innings' : '2nd Innings'} ·{' '}
                      {iAmBatting ? 'You are Batting' : 'You are Bowling'}
                    </p>
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-display text-4xl sm:text-5xl font-extrabold text-white tabular-nums">
                        {currentScore}/{currentWickets}
                      </span>
                      <span className="font-mono text-sm text-slate-400 tabular-nums">
                        ({formatOvers(match.current_ball)} / {match.overs_limit}.0 ov)
                      </span>
                    </div>
                  </div>

                  {match.current_innings === 2 && match.target_score !== null ? (
                    <div className="text-right space-y-0.5 shrink-0">
                      <p className="text-xs text-amber-400 font-semibold tabular-nums">
                        Target {match.target_score}
                      </p>
                      <p className="text-xs text-slate-300 tabular-nums">
                        Need <strong className="text-white">{runsNeeded}</strong> off{' '}
                        <strong className="text-white">{ballsRemaining}</strong>b
                      </p>
                    </div>
                  ) : (
                    <div className="text-right space-y-0.5 shrink-0">
                      <p className="text-xs text-slate-400">Balls Left</p>
                      <p className="font-mono text-lg font-bold text-emerald-400 tabular-nums">
                        {ballsRemaining}
                      </p>
                    </div>
                  )}
                </div>

                {/* Recent Balls Strip */}
                {recentBallNums.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    <span className="text-[11px] text-slate-400 shrink-0">Recent:</span>
                    {recentBallNums.map((b) => {
                      const batMv = currentInningsMoves.find(
                        (mv) => mv.ball_number === b && mv.player_id === match.current_batter_id
                      );
                      const bowlMv = currentInningsMoves.find(
                        (mv) => mv.ball_number === b && mv.player_id === match.current_bowler_id
                      );
                      if (!batMv || !bowlMv) return null;
                      const isOut = batMv.move_value === bowlMv.move_value;

                      return (
                        <span
                          key={b}
                          className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums border ${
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
                )}
              </div>

              {/* Innings Break Banner */}
              {isInningsBreakHighlight && lastBall && (
                <div className="bg-amber-500/15 border border-amber-500/35 rounded-2xl p-4 text-center space-y-1 animate-pitch-pop">
                  <p className="font-display text-base font-bold text-amber-300">
                    2nd Innings Begins! Target: {match.target_score}
                  </p>
                  <p className="text-xs text-slate-200">
                    1st Innings ended at {match.innings1_score}/{match.innings1_wickets}. Roles have swapped!
                  </p>
                </div>
              )}

              {/* Pitch Turn Reveal & Status Card */}
              <div className="bg-[#131C26] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                {lastBall && (
                  <div
                    key={`${lastBall.innings}-${lastBall.ball_number}`}
                    className={`rounded-xl p-3.5 border animate-pitch-pop ${
                      lastBall.is_out
                        ? 'bg-red-500/10 border-red-500/35'
                        : lastBall.runs_scored >= 4
                          ? 'bg-emerald-500/15 border-emerald-500/40'
                          : 'bg-[#0B1117] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          Last Ball · Innings {lastBall.innings} · Over {lastBall.over_display}
                        </p>
                        <p
                          className={`font-display text-lg font-extrabold ${
                            lastBall.is_out
                              ? 'text-red-400'
                              : lastBall.runs_scored >= 4
                                ? 'text-emerald-400'
                                : 'text-white'
                          }`}
                        >
                          {lastBall.is_out
                            ? 'OUT! Numbers Matched!'
                            : lastBall.runs_scored === 6
                              ? 'MAXIMUM! +6 Runs'
                              : lastBall.runs_scored === 4
                                ? 'FOUR! +4 Runs'
                                : `+${lastBall.runs_scored} Run${lastBall.runs_scored === 1 ? '' : 's'}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-center">
                          <p className="text-[10px] text-slate-400">Bat</p>
                          <p className="font-mono text-xl font-bold text-emerald-300 tabular-nums">
                            {lastBall.batter_num}
                          </p>
                        </div>
                        <span className="text-xs text-slate-500">vs</span>
                        <div className="text-center">
                          <p className="text-[10px] text-slate-400">Bowl</p>
                          <p className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                            {lastBall.bowler_num}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Current Turn Lock Status */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-300">Your Pick</span>
                    {iAmLocked ? (
                      <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1 tabular-nums">
                        <Lock className="w-3.5 h-3.5" />
                        Locked {myPendingMove ? `(${myPendingMove.move_value})` : ''}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-amber-300">Select 1–6</span>
                    )}
                  </div>

                  <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-300 truncate">
                      {opponent?.username_snapshot ?? 'Opponent'}
                    </span>
                    {oppIsLocked ? (
                      <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Locked
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 shrink-0">
                        {opponentOnline ? 'Thinking...' : 'Offline'}
                      </span>
                    )}
                  </div>
                </div>

                {moveError && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2 text-xs text-red-300">
                    {moveError}
                  </div>
                )}

                {/* Number Selection Thumb Pad */}
                <div className="space-y-2">
                  <p className="text-xs text-slate-400 text-center">
                    {iAmLocked
                      ? `Waiting for ${opponent?.username_snapshot ?? 'opponent'} to lock in...`
                      : iAmBatting
                        ? 'Tap a number to score runs (avoid matching the bowler!)'
                        : 'Tap a number to bowl (match the batter to take a wicket!)'}
                  </p>

                  <div className="grid grid-cols-3 gap-3">
                    {NUMBERS.map((num) => {
                      const isMyLockedNum = iAmLocked && myPendingMove?.move_value === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          disabled={iAmLocked || submittingMove}
                          onClick={() => void handlePlayNumber(num)}
                          className={`min-h-[64px] sm:min-h-[70px] rounded-2xl border font-display text-3xl font-extrabold tabular-nums transition-transform active:scale-[0.96] ${
                            isMyLockedNum
                              ? 'bg-emerald-600 border-emerald-400 text-white'
                              : iAmLocked
                                ? 'bg-[#0B1117]/60 border-white/5 text-slate-600 cursor-not-allowed'
                                : 'bg-[#0B1117] hover:bg-[#182430] border-white/15 hover:border-emerald-500/60 text-white'
                          }`}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Completed / Cancelled Match Summary */}
          {(match.status === 'completed' || match.status === 'cancelled') && (
            <div className="bg-[#131C26] border border-white/10 rounded-2xl p-6 space-y-6 text-center animate-pitch-pop">
              <div className="space-y-2">
                <div
                  className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border ${
                    match.is_tie
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                      : match.winner_id === currentUserId
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                        : 'bg-red-500/15 border-red-500/30 text-red-400'
                  }`}
                >
                  <Trophy className="w-7 h-7" />
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {match.status === 'cancelled'
                    ? 'Room Closed'
                    : match.is_tie
                      ? 'Match Tied!'
                      : match.winner_id === currentUserId
                        ? 'You Won!'
                        : 'You Lost'}
                </h2>
                <p className="text-sm text-slate-300">{match.result_summary}</p>
              </div>

              {match.status === 'completed' && (
                <div className="grid grid-cols-2 gap-3 text-left">
                  {[1, 2].map((inn) => {
                    const bId = inn === 1 ? match.innings1_batter_id : match.innings2_batter_id;
                    const p = players.find((pl) => pl.player_id === bId);
                    const s = inn === 1 ? match.innings1_score : match.innings2_score;
                    const w = inn === 1 ? match.innings1_wickets : match.innings2_wickets;
                    const bl = inn === 1 ? match.innings1_balls : match.innings2_balls;

                    return (
                      <div key={inn} className="bg-[#0B1117] border border-white/10 rounded-xl p-4 space-y-1">
                        <p className="text-[11px] text-slate-400">{inn === 1 ? '1st Innings' : '2nd Innings'}</p>
                        <p className="text-sm font-semibold text-white truncate">
                          {p?.username_snapshot ?? 'Player'}
                        </p>
                        <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                          {s}/{w} <span className="text-xs font-normal text-slate-400">({formatOvers(bl)} ov)</span>
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onExitMatch}
                  className="min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
                >
                  Back to Home
                </button>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="min-h-[50px] rounded-xl bg-[#1A2634] hover:bg-[#223244] border border-white/15 text-white font-semibold text-sm transition-colors"
                >
                  Match History
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Chat Column */}
        <div className="lg:col-span-5">
          {/* Mobile Collapsible Chat */}
          <div className="lg:hidden">
            <LiveChatPanel
              messages={chatMessages}
              currentUserId={currentUserId}
              onSendMessage={sendChatMessage}
              minimized={chatMinimized}
              onToggleMinimize={handleToggleMobileChat}
              unreadCount={unreadCount}
            />
          </div>

          {/* Desktop Docked Chat */}
          <div className="hidden lg:block sticky top-4">
            <LiveChatPanel
              messages={chatMessages}
              currentUserId={currentUserId}
              onSendMessage={sendChatMessage}
              minimized={desktopChatMinimized}
              onToggleMinimize={() => setDesktopChatMinimized((v) => !v)}
              unreadCount={0}
            />
          </div>
        </div>
      </div>

      {/* Confirm Leave / Forfeit Modal */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#131C26] border border-white/15 rounded-2xl p-5 space-y-4 animate-pitch-pop">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                {match.status === 'waiting' ? 'Close Room?' : 'Forfeit Match?'}
              </h3>
              <p className="text-sm text-slate-300">
                {match.status === 'waiting'
                  ? 'Leaving now will cancel this room.'
                  : 'Leaving an active match will forfeit the game to your opponent.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="min-h-[46px] rounded-xl bg-[#0B1117] border border-white/15 text-slate-200 text-sm font-semibold"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmForfeit()}
                className="min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
              >
                {match.status === 'waiting' ? 'Close Room' : 'Forfeit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
