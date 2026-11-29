import { ChevronDown, ChevronUp, MessageSquare, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { MatchChatMessage } from '../types/game';

interface LiveChatPanelProps {
  messages: MatchChatMessage[];
  currentUserId: string;
  onSendMessage: (message: string) => Promise<void>;
  minimized: boolean;
  onToggleMinimize: () => void;
  unreadCount: number;
}

const MAX_LENGTH = 300;
const COOLDOWN_MS = 1200;

export function LiveChatPanel({
  messages,
  currentUserId,
  onSendMessage,
  minimized,
  onToggleMinimize,
  unreadCount,
}: LiveChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastSentRef = useRef<number>(0);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!minimized) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, minimized]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    if (trimmed.length > MAX_LENGTH) {
      setErrorMsg(`Message must be ${MAX_LENGTH} characters or less.`);
      return;
    }

    const now = Date.now();
    if (now - lastSentRef.current < COOLDOWN_MS) {
      setErrorMsg('Please wait a moment before sending another message.');
      return;
    }

    setSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(trimmed);
      lastSentRef.current = Date.now();
      setDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <section className="bg-[#131C26] border border-white/10 rounded-2xl overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={onToggleMinimize}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-[#17222E] hover:bg-[#1B2836] transition-colors min-h-[48px] text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-display font-semibold text-sm text-white truncate">Match Chat</span>
          <span className="text-xs text-slate-400 tabular-nums">· {messages.length}</span>
          {minimized && unreadCount > 0 && (
            <span className="text-xs font-semibold text-emerald-400 tabular-nums">
              · {unreadCount} new
            </span>
          )}
        </div>
        <span className="text-slate-400 shrink-0">
          {minimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {!minimized && (
        <>
          <div className="h-56 lg:h-80 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#0F1720]">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                No messages yet. Say hello to your opponent!
              </p>
            ) : (
              messages.map((msg) => {
                if (msg.is_system) {
                  return (
                    <div key={msg.id} className="text-center py-1">
                      <span className="text-xs text-emerald-300/90 leading-snug">
                        {msg.message} · <span className="text-slate-500 tabular-nums">{formatTime(msg.created_at)}</span>
                      </span>
                    </div>
                  );
                }

                const isMine = msg.sender_id === currentUserId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-0.5 px-1">
                      <span className="font-medium text-slate-300">{isMine ? 'You' : msg.sender_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatTime(msg.created_at)}</span>
                    </div>
                    <div
                      className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-snug break-words ${
                        isMine
                          ? 'bg-emerald-600/25 border border-emerald-500/30 text-emerald-50'
                          : 'bg-[#18232F] border border-white/10 text-slate-100'
                      }`}
                    >
                      {msg.message}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-3 bg-[#131C26] border-t border-white/10 space-y-2">
            {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value.slice(0, MAX_LENGTH));
                  if (errorMsg) setErrorMsg(null);
                }}
                maxLength={MAX_LENGTH}
                placeholder="Type a message..."
                className="flex-1 min-w-0 min-h-[44px] bg-[#0B1117] border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 text-sm text-white placeholder:text-slate-500 outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={sending || draft.trim().length === 0}
                className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white flex items-center justify-center transition-colors shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            {draft.length > 200 && (
              <p className="text-[11px] text-slate-400 text-right tabular-nums">
                {draft.length}/{MAX_LENGTH}
              </p>
            )}
          </form>
        </>
      )}
    </section>
  );
}
