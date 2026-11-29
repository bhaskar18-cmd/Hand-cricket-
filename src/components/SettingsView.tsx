import { ArrowLeft, Check, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { isSoundEnabled, setSoundEnabled } from '../lib/sound';
import type { Profile } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

interface SettingsViewProps {
  profile: Profile;
  avatarColors: string[];
  onSaveProfile: (username: string, avatarColor: string) => Promise<void>;
  onBack: () => void;
}

export function SettingsView({
  profile,
  avatarColors,
  onSaveProfile,
  onBack,
}: SettingsViewProps) {
  const [username, setUsername] = useState(profile.username);
  const [selectedColor, setSelectedColor] = useState(profile.avatar_color);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      await onSaveProfile(username, selectedColor);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  return (
    <div className="w-full max-w-lg mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white min-h-[44px] px-1 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>
        <h2 className="font-display text-lg font-bold text-white">Settings</h2>
      </div>

      <form onSubmit={handleSubmit} className="bg-[#131C26] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-4">
          <PlayerAvatar username={username || 'Player'} color={selectedColor} size="lg" />
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-white truncate">{username || 'Player'}</p>
            <p className="text-xs text-slate-400 font-mono truncate">ID: {profile.id.slice(0, 8)}...</p>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="username-input" className="block text-xs font-medium text-slate-300">
            Player Username
          </label>
          <input
            id="username-input"
            type="text"
            minLength={2}
            maxLength={24}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full min-h-[48px] bg-[#0B1117] border border-white/15 focus:border-emerald-500 rounded-xl px-4 text-sm text-white outline-none transition-colors"
          />
          <p className="text-[11px] text-slate-400">2 to 24 characters. Displayed to opponents in rooms and chat.</p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-300">Avatar Accent Color</p>
          <div className="flex flex-wrap gap-2.5">
            {avatarColors.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setSelectedColor(color)}
                className={`w-11 h-11 rounded-full border-2 transition-transform active:scale-95 ${
                  selectedColor === color ? 'border-white scale-105' : 'border-transparent opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: color }}
                aria-label={`Select color ${color}`}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5 text-sm text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving || username.trim().length < 2}
          className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          {savedNotice ? <Check className="w-4 h-4" /> : null}
          {saving ? 'Saving...' : savedNotice ? 'Profile Saved' : 'Save Profile'}
        </button>
      </form>

      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {soundOn ? (
            <Volume2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <VolumeX className="w-5 h-5 text-slate-400 shrink-0" />
          )}
          <div>
            <p className="text-sm font-semibold text-white">Sound Effects</p>
            <p className="text-xs text-slate-400">Tactile clicks, runs, and wicket audio</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggleSound}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
            soundOn
              ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
              : 'bg-[#0B1117] border-white/10 text-slate-400'
          }`}
        >
          {soundOn ? 'Enabled' : 'Muted'}
        </button>
      </div>

      <div className="bg-[#131C26] border border-white/10 rounded-2xl p-5 space-y-1.5">
        <p className="text-xs font-semibold text-slate-200 flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-emerald-400" />
          Capacitor Android Ready
        </p>
        <p className="text-xs text-slate-400 leading-relaxed">
          Session tokens persist securely via Supabase Auth, and the layout adapts to Android safe areas and touch
          targets.
        </p>
      </div>
    </div>
  );
}
