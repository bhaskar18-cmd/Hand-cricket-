import { CheckCircle2, Coins, Lock } from 'lucide-react';
import { useState } from 'react';
import { soundFX } from '../lib/sound';
import type { MatchMove, MatchPlayer, MatchRecord } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

interface TossArenaProps {
  match: MatchRecord;
  players: MatchPlayer[];
  moves: MatchMove[];
  currentUserId: string;
  onlineUserIds: string[];
  onSubmitToss: (number: number, parity?: 'odd' | 'even') => Promise<void>;
  onChooseDecision: (decision: 'bat' | 'bowl') => Promise<void>;
}

const FINGERS = [1, 2, 3, 4, 5, 6] as const;

export function TossArena({
  match,
  players,
  moves,
  currentUserId,
  onlineUserIds,
  onSubmitToss,
  onChooseDecision,
}: TossArenaProps) {
  const [selectedParity, setSelectedParity] = useState<'odd' | 'even'>('odd');
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const me = players.find((p) => p.player_id === currentUserId);
  const opponent = players.find((p) => p.player_id !== currentUserId);
  const isCaller = match.toss_caller_id === currentUserId;

  const myTossMove = moves.find(
    (m) => m.phase === 'toss' && m.player_id === currentUserId
  );

  const mySeat = me?.seat ?? 1;
  const iAmLocked = mySeat === 1 ? match.toss_p1_locked : match.toss_p2_locked;
  const opponentLocked = mySeat === 1 ? match.toss_p2_locked : match.toss_p1_locked;

  const callerPlayer = players.find((p) => p.player_id === match.toss_caller_id);

  const handleLockToss = async () => {
    if (selectedNumber === null || iAmLocked || submitting) return;
    setSubmitting(true);
    setError(null);
    soundFX.tap();
    try {
      await onSubmitToss(selectedNumber, isCaller ? selectedParity : undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit toss.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (decision: 'bat' | 'bowl') => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    soundFX.tap();
    try {
      await onChooseDecision(decision);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to lock decision.');
    } finally {
      setSubmitting(false);
    }
  };

  if (match.status === 'toss_decision' && match.toss_result) {
    const res = match.toss_result;
    const winner = players.find((p) => p.player_id === res.winner_id);
    const iWonToss = res.winner_id === currentUserId;
    const myNumber = mySeat === 1 ? res.p1_number : res.p2_number;
    const oppNumber = mySeat === 1 ? res.p2_number : res.p1_number;

    return (
      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-6 space-y-6 animate-pitch-pop">
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 mb-1">
            <Coins className="w-6 h-6 text-amber-400" />
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            {iWonToss ? 'You Won the Toss!' : `${winner?.username_snapshot ?? 'Opponent'} Won the Toss`}
          </h2>
          <p className="text-sm text-slate-400">
            {callerPlayer?.username_snapshot} called{' '}
            <span className="font-semibold text-slate-200 uppercase">{res.caller_parity}</span> · Sum was{' '}
            <span className="font-mono font-bold text-amber-300 tabular-nums">{res.sum}</span> (
            <span className="uppercase font-semibold text-slate-200">{res.sum_parity}</span>)
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#0B1117] border border-white/10 rounded-xl p-4 text-center space-y-1">
            <p className="text-xs text-slate-400 truncate">You ({me?.username_snapshot})</p>
            <p className="font-display text-4xl font-extrabold text-emerald-400 tabular-nums">{myNumber}</p>
          </div>
          <div className="bg-[#0B1117] border border-white/10 rounded-xl p-4 text-center space-y-1">
            <p className="text-xs text-slate-400 truncate">{opponent?.username_snapshot ?? 'Opponent'}</p>
            <p className="font-display text-4xl font-extrabold text-amber-400 tabular-nums">{oppNumber}</p>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5 text-sm text-red-300">
            {error}
          </div>
        )}

        {iWonToss ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-center text-slate-200">Choose how to start the match</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('bat')}
                className="min-h-[56px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-display font-bold text-base transition-colors"
              >
                Bat First
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('bowl')}
                className="min-h-[56px] rounded-xl bg-[#1A2634] hover:bg-[#223244] border border-white/15 disabled:opacity-50 text-white font-display font-bold text-base transition-colors"
              >
                Bowl First
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[#0B1117] border border-white/10 rounded-xl py-4 px-4 text-center">
            <p className="text-sm text-slate-300">
              Waiting for <span className="font-semibold text-white">{winner?.username_snapshot}</span> to choose
              batting or bowling...
            </p>
          </div>
        )}
      </div>
    );
  }

  // Active Toss Selection ('toss')
  const callerCallDisplay = match.toss_call
    ? isCaller
      ? `You called ${match.toss_call.toUpperCase()}`
      : `${callerPlayer?.username_snapshot ?? 'Host'} called ${match.toss_call.toUpperCase()} · You are ${
          match.toss_call === 'odd' ? 'EVEN' : 'ODD'
        }`
    : isCaller
      ? 'Select Odd or Even and your finger number (1–6)'
      : `${callerPlayer?.username_snapshot ?? 'Host'} calls Odd or Even · You take the opposite side`;

  return (
    <div className="bg-[#131C26] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-400" />
            Match Toss
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">{callerCallDisplay}</p>
        </div>
      </div>

      {/* Player Readiness Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3 flex items-center gap-2.5 min-w-0">
          <PlayerAvatar
            username={me?.username_snapshot ?? 'You'}
            color={me?.avatar_color ?? '#10B981'}
            size="sm"
            showPresence
            isOnline={onlineUserIds.includes(currentUserId)}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">You</p>
            <p className={`text-[11px] font-medium ${iAmLocked ? 'text-emerald-400' : 'text-slate-400'}`}>
              {iAmLocked ? `Locked (${myTossMove?.move_value ?? '✓'})` : 'Choosing...'}
            </p>
          </div>
        </div>

        <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3 flex items-center gap-2.5 min-w-0">
          <PlayerAvatar
            username={opponent?.username_snapshot ?? 'Opponent'}
            color={opponent?.avatar_color ?? '#F59E0B'}
            size="sm"
            showPresence
            isOnline={opponent ? onlineUserIds.includes(opponent.player_id) : false}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {opponent?.username_snapshot ?? 'Opponent'}
            </p>
            <p className={`text-[11px] font-medium ${opponentLocked ? 'text-emerald-400' : 'text-slate-400'}`}>
              {opponentLocked ? 'Locked in' : 'Choosing...'}
            </p>
          </div>
        </div>
      </div>

      {!iAmLocked ? (
        <div className="space-y-4">
          {isCaller ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">1. Call Odd or Even</p>
              <div className="grid grid-cols-2 gap-3">
                {(['odd', 'even'] as const).map((parity) => (
                  <button
                    key={parity}
                    type="button"
                    onClick={() => {
                      soundFX.tap();
                      setSelectedParity(parity);
                    }}
                    className={`min-h-[48px] rounded-xl border font-display font-bold text-base uppercase tracking-wide transition-colors ${
                      selectedParity === parity
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-[#0B1117] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {parity}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3.5 text-xs text-slate-300">
              {match.toss_call ? (
                <span>
                  Host called <strong className="text-amber-300 uppercase">{match.toss_call}</strong>. You automatically
                  win if the sum is <strong className="text-emerald-300 uppercase">{match.toss_call === 'odd' ? 'even' : 'odd'}</strong>.
                </span>
              ) : (
                <span>Host is selecting Odd or Even. Pick your number 1–6 below to lock in!</span>
              )}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-300">
              {isCaller ? '2. Pick Your Number (1–6)' : 'Pick Your Number (1–6)'}
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {FINGERS.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    soundFX.tap();
                    setSelectedNumber(num);
                  }}
                  className={`min-h-[56px] rounded-xl border font-display text-2xl font-bold tabular-nums transition-transform active:scale-[0.97] ${
                    selectedNumber === num
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-[#0B1117] border-white/15 text-slate-100 hover:border-emerald-500/50'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={selectedNumber === null || submitting}
            onClick={() => void handleLockToss()}
            className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4" />
            {submitting ? 'Locking...' : 'Lock Toss Choice'}
          </button>
        </div>
      ) : (
        <div className="bg-[#0B1117] border border-emerald-500/25 rounded-xl p-5 text-center space-y-2">
          <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
          <p className="text-sm font-semibold text-white">
            Your toss number ({myTossMove?.move_value ?? selectedNumber}) is locked in!
          </p>
          <p className="text-xs text-slate-400">
            Waiting for {opponent?.username_snapshot ?? 'opponent'} to lock in. Numbers stay hidden until both submit.
          </p>
        </div>
      )}
    </div>
  );
}
