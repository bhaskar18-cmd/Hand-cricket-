import { Check, Copy, Share2, Users, Wifi } from 'lucide-react';
import { useState } from 'react';
import type { MatchPlayer, MatchRecord, OversOption } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

interface WaitingRoomProps {
  match: MatchRecord;
  players: MatchPlayer[];
  currentUserId: string;
  onlineUserIds: string[];
  onChangeOvers: (overs: OversOption) => Promise<void>;
}

const OVERS_OPTIONS: OversOption[] = [2, 5, 10];

export function WaitingRoom({
  match,
  players,
  currentUserId,
  onlineUserIds,
  onChangeOvers,
}: WaitingRoomProps) {
  const [copied, setCopied] = useState(false);
  const [updatingOvers, setUpdatingOvers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCreator = match.created_by === currentUserId;
  const host = players.find((p) => p.seat === 1);
  const opponent = players.find((p) => p.seat === 2);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(match.room_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard might fail in some webviews
    }
  };

  const handleShare = async () => {
    if (!navigator.share) {
      await handleCopyCode();
      return;
    }
    try {
      await navigator.share({
        title: 'Hand Cricket Arena',
        text: `Join my Hand Cricket match! Room Code: ${match.room_code}`,
      });
    } catch {
      // User cancelled share
    }
  };

  const handleSelectOvers = async (overs: OversOption) => {
    if (!isCreator || updatingOvers || match.overs_limit === overs) return;
    setUpdatingOvers(true);
    setError(null);
    try {
      await onChangeOvers(overs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update overs.');
    } finally {
      setUpdatingOvers(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-6 text-center space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-400">Match Lobby · Waiting for Opponent</p>
          <h2 className="font-display text-lg font-semibold text-slate-200">Share Room Code</h2>
        </div>

        <div className="bg-[#0B1117] border border-emerald-500/30 rounded-2xl py-4 px-5 flex items-center justify-center">
          <span className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.22em] text-white select-all">
            {match.room_code}
          </span>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex-1 sm:flex-none min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Code Copied' : 'Copy Code'}
          </button>
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
          )}
        </div>
      </div>

      {/* Match Format Settings */}
      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-white">Match Settings</h3>
          <span className="text-xs text-slate-400">1 Wicket per innings</span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {OVERS_OPTIONS.map((overs) => {
            const active = match.overs_limit === overs;
            return (
              <button
                key={overs}
                type="button"
                disabled={!isCreator || updatingOvers}
                onClick={() => void handleSelectOvers(overs)}
                className={`min-h-[48px] rounded-xl border text-sm font-semibold transition-colors tabular-nums ${
                  active
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                    : 'bg-[#0B1117] border-white/10 text-slate-300 hover:border-white/25'
                } disabled:cursor-default`}
              >
                {overs} Overs
              </button>
            );
          })}
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>

      {/* Players / Connection Status */}
      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            Players ({players.length}/2)
          </h3>
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            Realtime Ready
          </span>
        </div>

        <div className="divide-y divide-white/10">
          {host && (
            <div className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar
                  username={host.username_snapshot}
                  color={host.avatar_color}
                  showPresence
                  isOnline={onlineUserIds.includes(host.player_id)}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {host.username_snapshot} {host.player_id === currentUserId ? '(You)' : ''}
                  </p>
                  <p className="text-xs text-slate-400">Player 1 · Host</p>
                </div>
              </div>
              <span className="text-xs font-medium text-emerald-400 whitespace-nowrap">Connected</span>
            </div>
          )}

          <div className="py-3 flex items-center justify-between gap-3">
            {opponent ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    username={opponent.username_snapshot}
                    color={opponent.avatar_color}
                    showPresence
                    isOnline={onlineUserIds.includes(opponent.player_id)}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {opponent.username_snapshot}
                    </p>
                    <p className="text-xs text-slate-400">Player 2 · Challenger</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-emerald-400 whitespace-nowrap">Joined</span>
              </>
            ) : (
              <div className="flex items-center justify-between w-full gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full border border-dashed border-slate-600 flex items-center justify-center text-xs text-slate-500 font-medium">
                    P2
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-300">Waiting for Player 2...</p>
                    <p className="text-xs text-slate-500">Share the room code to begin toss</p>
                  </div>
                </div>
                <span className="text-xs text-slate-500 whitespace-nowrap">Not joined</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
