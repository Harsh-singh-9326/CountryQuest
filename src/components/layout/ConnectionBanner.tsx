'use client';

import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';

export function ConnectionBanner() {
  const { user } = useAuth();
  const { connectionStatus, connectionError, retryConnection } = useSocket();

  if (!user) return null;
  if (
    connectionStatus === 'connected' ||
    connectionStatus === 'idle' ||
    connectionStatus === 'connecting'
  )
    return null;

  const isError = connectionStatus === 'error';

  return (
    <div
      className={`border-b px-4 py-2 text-xs sm:text-sm ${
        isError
          ? 'border-rose-500/40 bg-rose-950/70 text-rose-200'
          : 'border-amber-500/40 bg-amber-950/60 text-amber-200'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isError ? (
            <WifiOff className="h-4 w-4 text-rose-400 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 animate-pulse" />
          )}
          <span>
            {isError
              ? `Real-time connection lost: ${connectionError || 'Unable to reach game server'}.`
              : 'Reconnecting to Country Clash match server...'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={retryConnection}
            className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
          >
            <RefreshCw className="h-3 w-3" />
            Reconnect
          </button>
          <Link
            href="/connection-error"
            className="text-xs underline underline-offset-2 hover:text-white"
          >
            Recovery help
          </Link>
        </div>
      </div>
    </div>
  );
}
