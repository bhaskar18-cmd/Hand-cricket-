import { useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { JoinRoomView } from './components/JoinRoomView';
import { MatchArena } from './components/MatchArena';
import { MatchHistoryView } from './components/MatchHistoryView';
import { SettingsView } from './components/SettingsView';
import { SetupRequiredScreen } from './components/SetupRequiredScreen';
import { useAuthProfile } from './hooks/useAuthProfile';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { AppScreen, MatchRecord, OversOption } from './types/game';

const ACTIVE_MATCH_KEY = 'hca_active_match_id';

function readStoredMatchId(): string | null {
  try {
    return sessionStorage.getItem(ACTIVE_MATCH_KEY);
  } catch {
    return null;
  }
}

function writeStoredMatchId(id: string | null): void {
  try {
    if (id) {
      sessionStorage.setItem(ACTIVE_MATCH_KEY, id);
    } else {
      sessionStorage.removeItem(ACTIVE_MATCH_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export default function App() {
  const { userId, profile, loading, authError, retryAuth, updateProfile, avatarColors } =
    useAuthProfile();

  const initialMatchId = readStoredMatchId();
  const [activeMatchId, setActiveMatchId] = useState<string | null>(initialMatchId);
  const [screen, setScreen] = useState<AppScreen>(initialMatchId ? 'match' : 'home');

  if (!isSupabaseConfigured || !supabase) {
    return <SetupRequiredScreen />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1117] text-slate-100 flex items-center justify-center p-4 safe-pt safe-pb">
        <div className="text-center space-y-2">
          <h1 className="font-display text-2xl font-bold text-white">Hand Cricket Arena</h1>
          <p className="text-sm text-slate-400">Signing in securely...</p>
        </div>
      </div>
    );
  }

  if (authError || !userId || !profile) {
    return <SetupRequiredScreen authError={authError} onRetryAuth={() => void retryAuth()} />;
  }

  const enterMatch = (matchId: string) => {
    setActiveMatchId(matchId);
    writeStoredMatchId(matchId);
    setScreen('match');
  };

  const exitMatch = () => {
    setActiveMatchId(null);
    writeStoredMatchId(null);
    setScreen('home');
  };

  const handleCreateRoom = async (overs: OversOption) => {
    const { data, error } = await supabase!.rpc('create_match', {
      p_overs_limit: overs,
    });
    if (error) throw new Error(error.message);
    const created = data as MatchRecord;
    enterMatch(created.id);
  };

  const handleJoinRoom = async (roomCode: string) => {
    const { data, error } = await supabase!.rpc('join_match', {
      p_room_code: roomCode,
    });
    if (error) throw new Error(error.message);
    const joined = data as MatchRecord;
    enterMatch(joined.id);
  };

  return (
    <div className="min-h-screen bg-[#0B1117] text-slate-100 safe-pt safe-pb">
      <main className="px-4 py-5 sm:px-6 sm:py-8">
        {screen === 'home' && (
          <HomeScreen
            profile={profile}
            onCreateRoom={handleCreateRoom}
            onOpenJoin={() => setScreen('join')}
            onOpenHistory={() => setScreen('history')}
            onOpenSettings={() => setScreen('settings')}
          />
        )}

        {screen === 'join' && (
          <JoinRoomView
            onBack={() => setScreen('home')}
            onJoinRoom={handleJoinRoom}
          />
        )}

        {screen === 'match' && activeMatchId && (
          <MatchArena
            matchId={activeMatchId}
            currentUserId={userId}
            currentUsername={profile.username}
            onExitMatch={exitMatch}
            onOpenHistory={() => {
              setActiveMatchId(null);
              writeStoredMatchId(null);
              setScreen('history');
            }}
          />
        )}

        {screen === 'history' && (
          <MatchHistoryView
            currentUserId={userId}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'settings' && (
          <SettingsView
            profile={profile}
            avatarColors={avatarColors}
            onSaveProfile={updateProfile}
            onBack={() => setScreen('home')}
          />
        )}
      </main>
    </div>
  );
}
