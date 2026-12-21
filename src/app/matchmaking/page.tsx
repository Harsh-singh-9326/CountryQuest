'use client';

import { Loader2, Radio, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '../../components/providers/AuthProvider';
import { useSocket } from '../../components/providers/SocketProvider';

export default function MatchmakingPage() {
  const { user } = useAuth();
  const { connectionStatus, queueStatus, joinQueue, leaveQueue } = useSocket();
  const router = useRouter();

  useEffect(() => {
    if (user && connectionStatus === 'connected' && !queueStatus.inQueue) {
      void joinQueue();
    }
  }, [user, connectionStatus, queueStatus.inQueue, joinQueue]);

  const handleCancel = async () => {
    await leaveQueue();
    router.push('/play');
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <p className="text-slate-300">Sign in required to enter matchmaking.</p>
        <Link
          href="/auth/login"
          className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const seconds = Math.floor(queueStatus.waitTimeMs / 1000);

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-8 text-center space-y-6">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-blue-500/40 bg-blue-600/15 text-blue-400">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-white">Searching for Opponent</h1>
          <p className="mt-2 text-sm text-slate-300">{queueStatus.statusText}</p>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#25334F] bg-[#0B111E] p-4 text-center">
          <div>
            <div className="text-[11px] uppercase text-slate-500">Elapsed</div>
            <div className="mt-1 font-mono text-lg font-bold text-white">
              {seconds}s
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-slate-500">Elo Range</div>
            <div className="mt-1 font-mono text-lg font-bold text-blue-300">
              ±{queueStatus.currentRatingRange}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-slate-500">In Queue</div>
            <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
              {queueStatus.queueSize}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
          <Radio className="h-3.5 w-3.5 text-emerald-400" />
          Searching real players ({user.rating} Elo). Range expands every 5 seconds.
        </div>

        <button
          type="button"
          onClick={() => void handleCancel()}
          className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#182238] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#22304d]"
        >
          <X className="h-4 w-4" />
          Cancel Search
        </button>
      </div>
    </div>
  );
}
