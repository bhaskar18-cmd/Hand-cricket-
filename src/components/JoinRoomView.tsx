import { ArrowLeft, LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface JoinRoomViewProps {
  onBack: () => void;
  onJoinRoom: (roomCode: string) => Promise<void>;
}

export function JoinRoomView({ onBack, onJoinRoom }: JoinRoomViewProps) {
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sanitized = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (sanitized.length !== 6) {
      setError('Enter all 6 characters of the room code.');
      return;
    }

    setJoining(true);
    setError(null);
    try {
      await onJoinRoom(sanitized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white min-h-[44px] px-1 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-white">Join Room</h2>
          <p className="text-sm text-slate-400">
            Enter the 6-character room code shared by your opponent.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="room-code-input" className="block text-xs font-medium text-slate-300">
              Room Code
            </label>
            <input
              id="room-code-input"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              value={sanitized}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. K7M4P9"
              className="w-full min-h-[56px] bg-[#0B1117] border border-white/15 focus:border-emerald-500 rounded-xl px-4 text-center font-mono text-2xl font-bold tracking-[0.25em] text-white placeholder:text-slate-600 placeholder:tracking-normal placeholder:text-base placeholder:font-sans outline-none transition-colors"
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={joining || sanitized.length !== 6}
            className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-5 h-5" />
            {joining ? 'Joining Room...' : 'Join Match'}
          </button>
        </form>
      </div>
    </div>
  );
}
