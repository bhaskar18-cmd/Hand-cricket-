import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { extractErrorMessage, supabase } from '../lib/supabase';
import type {
  MatchChatMessage,
  MatchMove,
  MatchPlayer,
  MatchRecord,
  OversOption,
} from '../types/game';

export type RealtimeConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export function useMatchSession(matchId: string | null, userId: string | null, username: string) {
  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [players, setPlayers] = useState<MatchPlayer[]>([]);
  const [chatMessages, setChatMessages] = useState<MatchChatMessage[]>([]);
  const [moves, setMoves] = useState<MatchMove[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<RealtimeConnectionStatus>('connecting');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);

  const syncMatchState = useCallback(async () => {
    if (!supabase || !matchId || !userId) return;

    try {
      const [matchRes, playersRes, chatRes, movesRes] = await Promise.all([
        supabase.from('matches').select('*').eq('id', matchId).single(),
        supabase.from('match_players').select('*').eq('match_id', matchId).order('seat', { ascending: true }),
        supabase.from('match_chat').select('*').eq('match_id', matchId).order('created_at', { ascending: true }).limit(200),
        supabase
          .from('match_moves')
          .select('*')
          .eq('match_id', matchId)
          .order('innings', { ascending: true })
          .order('ball_number', { ascending: true }),
      ]);

      if (matchRes.error) throw matchRes.error;
      if (playersRes.error) throw playersRes.error;
      if (chatRes.error) throw chatRes.error;
      if (movesRes.error) throw movesRes.error;

      setMatch(matchRes.data as MatchRecord);
      setPlayers((playersRes.data ?? []) as MatchPlayer[]);
      setChatMessages((chatRes.data ?? []) as MatchChatMessage[]);
      setMoves((movesRes.data ?? []) as MatchMove[]);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load match state.'));
    }
  }, [matchId, userId]);

  // Helper to refresh moves cleanly after a ball resolves
  const refreshMoves = useCallback(async () => {
    if (!supabase || !matchId || !userId) return;
    const { data, error: movesErr } = await supabase
      .from('match_moves')
      .select('*')
      .eq('match_id', matchId)
      .order('innings', { ascending: true })
      .order('ball_number', { ascending: true });

    if (!movesErr && data) {
      setMoves(data as MatchMove[]);
    }
  }, [matchId, userId]);

  useEffect(() => {
    if (!supabase || !matchId || !userId) {
      setMatch(null);
      setPlayers([]);
      setChatMessages([]);
      setMoves([]);
      setOnlineUserIds([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setConnectionStatus('connecting');

    void syncMatchState().finally(() => {
      if (!cancelled) setLoading(false);
    });

    const channel = supabase.channel(`match-room:${matchId}`, {
      config: {
        presence: { key: userId },
      },
    });

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'matches',
          filter: `id=eq.${matchId}`,
        },
        (payload) => {
          if (payload.new && typeof payload.new === 'object') {
            setMatch(payload.new as MatchRecord);
            void refreshMoves();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'match_players',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const incoming = payload.new as MatchPlayer;
            setPlayers((prev) => {
              if (prev.some((p) => p.id === incoming.id)) return prev;
              return [...prev, incoming].sort((a, b) => a.seat - b.seat);
            });
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = payload.new as MatchPlayer;
            setPlayers((prev) =>
              prev.map((p) => (p.id === updated.id ? updated : p)).sort((a, b) => a.seat - b.seat)
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'match_chat',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          if (payload.new) {
            const incoming = payload.new as MatchChatMessage;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, incoming];
            });
          }
        }
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const ids = Object.keys(state);
        setOnlineUserIds(ids);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setConnectionStatus('connected');
          await channel.track({
            player_id: userId,
            username,
            online_at: new Date().toISOString(),
          });
          // Re-sync after subscribe/reconnect to prevent missed events
          void syncMatchState();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnectionStatus('reconnecting');
        }
      });

    channelRef.current = channel;

    return () => {
      cancelled = true;
      if (channelRef.current && supabase) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [matchId, userId, username, syncMatchState, refreshMoves]);

  const updateOvers = useCallback(
    async (overs: OversOption): Promise<void> => {
      if (!supabase || !matchId) return;
      const { data, error: rpcErr } = await supabase.rpc('update_match_settings', {
        p_match_id: matchId,
        p_overs_limit: overs,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      if (data) setMatch(data as MatchRecord);
    },
    [matchId]
  );

  const submitTossMove = useCallback(
    async (number: number, parity?: 'odd' | 'even'): Promise<void> => {
      if (!supabase || !matchId) return;
      const { data, error: rpcErr } = await supabase.rpc('submit_toss_move', {
        p_match_id: matchId,
        p_number: number,
        p_parity: parity ?? null,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      if (data) {
        setMatch(data as MatchRecord);
        void refreshMoves();
      }
    },
    [matchId, refreshMoves]
  );

  const chooseTossDecision = useCallback(
    async (decision: 'bat' | 'bowl'): Promise<void> => {
      if (!supabase || !matchId) return;
      const { data, error: rpcErr } = await supabase.rpc('choose_toss_decision', {
        p_match_id: matchId,
        p_decision: decision,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      if (data) setMatch(data as MatchRecord);
    },
    [matchId]
  );

  const submitPlayMove = useCallback(
    async (number: number): Promise<void> => {
      if (!supabase || !matchId) return;
      const { data, error: rpcErr } = await supabase.rpc('submit_play_move', {
        p_match_id: matchId,
        p_number: number,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      if (data) {
        setMatch(data as MatchRecord);
        void refreshMoves();
      }
    },
    [matchId, refreshMoves]
  );

  const sendChatMessage = useCallback(
    async (message: string): Promise<void> => {
      if (!supabase || !matchId) return;
      const { data, error: rpcErr } = await supabase.rpc('send_chat_message', {
        p_match_id: matchId,
        p_message: message,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      if (data) {
        const msg = data as MatchChatMessage;
        setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    },
    [matchId]
  );

  const forfeitMatch = useCallback(async (): Promise<void> => {
    if (!supabase || !matchId) return;
    const { data, error: rpcErr } = await supabase.rpc('forfeit_match', {
      p_match_id: matchId,
    });
    if (rpcErr) throw new Error(rpcErr.message);
    if (data) setMatch(data as MatchRecord);
  }, [matchId]);

  return {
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
  };
}
