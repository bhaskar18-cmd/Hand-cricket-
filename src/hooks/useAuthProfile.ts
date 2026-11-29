import { useCallback, useEffect, useState } from 'react';
import { extractErrorMessage, isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile } from '../types/game';

const AVATAR_COLORS = [
  '#10B981',
  '#059669',
  '#F59E0B',
  '#3B82F6',
  '#EC4899',
  '#8B5CF6',
  '#14B8A6',
];

function defaultUsername(userId: string): string {
  return `Player_${userId.slice(0, 4).toUpperCase()}`;
}

export function useAuthProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const ensureProfile = useCallback(async (uid: string): Promise<Profile> => {
    if (!supabase) {
      throw new Error('Supabase client is not initialized.');
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (fetchErr) {
      throw fetchErr;
    }

    if (existing) {
      return existing as Profile;
    }

    const randomColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const { data: created, error: insertErr } = await supabase
      .from('profiles')
      .insert({
        id: uid,
        username: defaultUsername(uid),
        avatar_color: randomColor,
      })
      .select('*')
      .single();

    if (insertErr) {
      throw insertErr;
    }

    return created as Profile;
  }, []);

  const authenticate = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setAuthError(null);

    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      if (sessionErr) throw sessionErr;

      let activeUser = sessionData.session?.user ?? null;

      if (!activeUser) {
        const { data: anonData, error: anonErr } = await supabase.auth.signInAnonymously();
        if (anonErr) {
          throw anonErr;
        }
        activeUser = anonData.user;
      }

      if (!activeUser) {
        throw new Error('Unable to establish an authenticated session.');
      }

      setUserId(activeUser.id);
      const prof = await ensureProfile(activeUser.id);
      setProfile(prof);
    } catch (err) {
      const message = extractErrorMessage(err, 'Failed to sign in with Supabase.');
      setAuthError(message);
    } finally {
      setLoading(false);
    }
  }, [ensureProfile]);

  useEffect(() => {
    void authenticate();

    if (!supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserId(session.user.id);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [authenticate]);

  const updateProfile = useCallback(
    async (username: string, avatarColor?: string): Promise<void> => {
      if (!supabase || !userId) {
        throw new Error('Not authenticated.');
      }

      const trimmed = username.trim();
      if (trimmed.length < 2 || trimmed.length > 24) {
        throw new Error('Username must be between 2 and 24 characters.');
      }

      const updates: Partial<Profile> = {
        username: trimmed,
        updated_at: new Date().toISOString(),
      };
      if (avatarColor) {
        updates.avatar_color = avatarColor;
      }

      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', userId)
        .select('*')
        .single();

      if (error) throw error;
      setProfile(data as Profile);
    },
    [userId]
  );

  return {
    userId,
    profile,
    loading,
    authError,
    retryAuth: authenticate,
    updateProfile,
    avatarColors: AVATAR_COLORS,
  };
}
