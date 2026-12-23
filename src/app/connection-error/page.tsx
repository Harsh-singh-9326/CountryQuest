'use client';

import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useSocket } from '../../components/providers/SocketProvider';

export default function ConnectionErrorPage() {
  const {
    connectionStatus,
    connectionError,
    activeMatch,
    retryConnection,
    requestReconnectSnapshot,
  } = useSocket();
  const [healthStatus, setHealthStatus] = useState<string | null>(null);

  const checkHealth = async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = await res.json();
      setHealthStatus(data.ok ? 'Web API & Database reachable' : 'Database unreachable');
    } catch {
      setHealthStatus('Web API unreachable');
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-8 space-y-6">
        <img
          src="/art/signal-lost.svg"
          alt="Globi checking server signal"
          className="mx-auto h-28 w-auto"
        />
        <div className="flex items-center gap-3">
          {connectionStatus === 'connected' ? (
            <CheckCircle2 className="h-8 w-8 text-emerald-400" />
          ) : (
            <WifiOff className="h-8 w-8 text-rose-400" />
          )}
          <div>
            <h1 className="text-xl font-bold text-white">
              Connection & Match Recovery
            </h1>
            <p className="text-xs text-slate-400">
              Current WebSocket state:{' '}
              <span className="font-mono text-slate-200">{connectionStatus}</span>
            </p>
          </div>
        </div>

        {connectionError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            {connectionError}
          </div>
        )}

        <p className="text-sm text-slate-300 leading-relaxed">
          If you experienced a temporary network drop during an active match, you have a
          15-second grace period to reconnect and restore your exact round state and score.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={retryConnection}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
          >
            <RefreshCw className="h-4 w-4" />
            Reconnect Socket
          </button>

          <button
            type="button"
            onClick={() => void requestReconnectSnapshot()}
            className="rounded-lg border border-[#25334F] bg-[#182238] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#22304d]"
          >
            Restore Active Match
          </button>

          <button
            type="button"
            onClick={() => void checkHealth()}
            className="rounded-lg border border-[#25334F] bg-[#0B111E] px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-[#182238]"
          >
            Check Server Health
          </button>
        </div>

        {healthStatus && (
          <p className="text-xs font-mono text-blue-300">{healthStatus}</p>
        )}

        {activeMatch && (
          <div className="pt-2 border-t border-[#25334F] flex items-center justify-between text-sm">
            <span className="text-slate-300">
              Recovered match: <span className="font-mono">{activeMatch.matchId.slice(0, 8)}</span>
            </span>
            <Link
              href={`/match/${activeMatch.matchId}`}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Return to Match
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
