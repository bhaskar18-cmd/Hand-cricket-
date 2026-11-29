import { AlertTriangle, CheckCircle2, Copy, Database, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { supabaseConfigDiagnostics } from '../lib/supabase';

interface SetupRequiredScreenProps {
  authError?: string | null;
  onRetryAuth?: () => void;
}

const ENV_TEMPLATE = `VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"`;

export function SetupRequiredScreen({ authError, onRetryAuth }: SetupRequiredScreenProps) {
  const [copiedEnv, setCopiedEnv] = useState(false);

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const configMissing = !supabaseConfigDiagnostics.hasUrl || !supabaseConfigDiagnostics.hasAnonKey;

  return (
    <div className="min-h-screen bg-[#0B1117] text-slate-100 flex items-center justify-center p-4 safe-pt safe-pb">
      <div className="w-full max-w-2xl bg-[#131C26] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-amber-400" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              {configMissing ? 'Supabase Configuration Required' : 'Supabase Authentication Setup'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Hand Cricket Arena requires a real Supabase backend for multiplayer rooms, turn verification, and live
              chat. Demo or simulated data is disabled.
            </p>
          </div>
        </div>

        {authError && !configMissing && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-sm text-red-200 space-y-1">
            <p className="font-semibold text-red-300">Authentication Error</p>
            <p>{authError}</p>
            <p className="text-xs text-red-200/80 pt-1">
              Ensure <strong>Anonymous Sign-Ins</strong> are enabled in Supabase Dashboard → Authentication → Providers,
              and that <code className="font-mono">supabase/schema.sql</code> has been executed.
            </p>
          </div>
        )}

        <div className="space-y-3 bg-[#0B1117] border border-white/10 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Connection Diagnostics</p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-slate-300">
                <Database className="w-4 h-4 text-slate-400" />
                <code className="font-mono text-xs">VITE_SUPABASE_URL</code>
              </span>
              <span className={supabaseConfigDiagnostics.hasUrl ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                {supabaseConfigDiagnostics.hasUrl ? 'Configured' : 'Missing'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-slate-300">
                <KeyRound className="w-4 h-4 text-slate-400" />
                <code className="font-mono text-xs">VITE_SUPABASE_ANON_KEY</code>
              </span>
              <span className={supabaseConfigDiagnostics.hasAnonKey ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                {supabaseConfigDiagnostics.hasAnonKey ? 'Configured' : 'Missing'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Quick Setup Steps
          </h2>
          <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
            <li>Create a Supabase project at supabase.com.</li>
            <li>
              Enable <strong>Anonymous Sign-Ins</strong> under <strong>Authentication → Providers</strong>.
            </li>
            <li>
              Open <strong>SQL Editor</strong> and run the complete script in{' '}
              <code className="font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                supabase/schema.sql
              </code>
              .
            </li>
            <li>
              Add your Project URL and Anon Key to <code className="font-mono text-slate-200">.env</code> and restart
              the app.
            </li>
          </ol>

          <div className="relative bg-[#0B1117] border border-white/10 rounded-xl p-3.5">
            <pre className="font-mono text-xs text-emerald-300 overflow-x-auto">{ENV_TEMPLATE}</pre>
            <button
              type="button"
              onClick={handleCopyEnv}
              className="mt-3 sm:mt-0 sm:absolute sm:top-2.5 sm:right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors min-h-[36px]"
            >
              {copiedEnv ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedEnv ? 'Copied' : 'Copy .env'}
            </button>
          </div>
        </div>

        {!configMissing && onRetryAuth && (
          <button
            type="button"
            onClick={onRetryAuth}
            className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Retry Connection
          </button>
        )}
      </div>
    </div>
  );
}
