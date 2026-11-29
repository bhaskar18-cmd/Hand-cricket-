import { History, LogIn, Plus, Settings, Shield, Users, Zap } from 'lucide-react';
import { useState } from 'react';
import type { OversOption, Profile } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

interface HomeScreenProps {
  profile: Profile;
  onCreateRoom: (overs: OversOption) => Promise<void>;
  onOpenJoin: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

const OVERS_CHOICES: OversOption[] = [2, 5, 10];

export function HomeScreen({
  profile,
  onCreateRoom,
  onOpenJoin,
  onOpenHistory,
  onOpenSettings,
}: HomeScreenProps) {
  const [selectedOvers, setSelectedOvers] = useState<OversOption>(2);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      await onCreateRoom(selectedOvers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Top Player Identity Bar */}
      <header className="flex items-center justify-between gap-4 bg-[#131C26] border border-white/10 rounded-2xl px-4 py-3.5">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-3 min-w-0 text-left group"
        >
          <PlayerAvatar username={profile.username} color={profile.avatar_color} size="md" />
          <div className="min-w-0">
            <p className="text-xs text-slate-400">Playing as</p>
            <p className="font-display text-base font-bold text-white truncate group-hover:text-emerald-300 transition-colors">
              {profile.username}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#0B1117] border border-white/10 hover:border-white/25 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
        >
          <Settings className="w-4 h-4 text-slate-400" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </header>

      {/* Main Arena Hero & Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-[#131C26] border border-white/10 rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-emerald-400 tracking-wide">
              Online Multiplayer · 1v1 Live Pitch
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-[1.1] text-balance">
              Hand Cricket Arena
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
              Challenge a friend across devices in real time. Call the toss, lock hidden numbers 1–6 simultaneously,
              and chase down the target.
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Match Format</span>
                <span className="text-slate-400">1 Wicket per innings</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {OVERS_CHOICES.map((overs) => (
                  <button
                    key={overs}
                    type="button"
                    onClick={() => setSelectedOvers(overs)}
                    className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold tabular-nums transition-colors ${
                      selectedOvers === overs
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-[#0B1117] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {overs} Overs
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5 text-sm text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreate()}
                className="min-h-[54px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-display font-bold text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Plus className="w-5 h-5" />
                {creating ? 'Creating Room...' : 'Create Room'}
              </button>

              <button
                type="button"
                onClick={onOpenJoin}
                className="min-h-[54px] rounded-xl bg-[#1A2634] hover:bg-[#223244] border border-white/15 text-white font-display font-bold text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-5 h-5 text-emerald-400" />
                Join Room
              </button>
            </div>
          </div>
        </div>

        {/* Side Column: Navigation & Match Rules */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[88px] bg-[#131C26] hover:bg-[#172330] border border-white/10 rounded-2xl p-4 flex flex-col items-start justify-between text-left transition-colors"
            >
              <History className="w-5 h-5 text-emerald-400" />
              <div>
                <p className="font-display text-sm font-bold text-white">Match History</p>
                <p className="text-xs text-slate-400">Past scorecards</p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[88px] bg-[#131C26] hover:bg-[#172330] border border-white/10 rounded-2xl p-4 flex flex-col items-start justify-between text-left transition-colors"
            >
              <Settings className="w-5 h-5 text-amber-400" />
              <div>
                <p className="font-display text-sm font-bold text-white">Settings</p>
                <p className="text-xs text-slate-400">Name &amp; audio</p>
              </div>
            </button>
          </div>

          <div className="flex-1 bg-[#131C26] border border-white/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-white">How Arena Matches Work</h2>
            <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <Users className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Create a 6-character room and invite an opponent from any phone or browser.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Zap className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Both players pick 1–6 simultaneously. Different numbers score runs for the batter; matching numbers
                  bowl the batter OUT.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Selections remain encrypted by server rules until both players lock in for the ball.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
