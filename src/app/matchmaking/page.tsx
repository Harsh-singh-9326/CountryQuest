'use client';

import { Loader2, Radio, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { useAuth } from '../../components/providers/AuthProvider';
import { useSocket } from '../../components/providers/SocketProvider';

export default function MatchmakingPage() {
  const { user, loading } = useAuth();
  const { connectionStatus, queueStatus, activeMatch, joinQueue, leaveQueue, leaveMatch } =
    useSocket();
  const router = useRouter();

  const joined = useRef(false);
  const [error, setError] = useState('');
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (connectionStatus !== 'connected') {
      joined.current = false;
      return;
    }
    if (!user || joined.current) return;
    if (activeMatch && !['ABANDONED', 'MATCH_COMPLETED', 'CANCELLED'].includes(activeMatch.state)) {
      return;
    }
    joined.current = true;
    setStartedAtMs(Date.now());
    if (!queueStatus.inQueue) {
      void joinQueue().then((res) => {
        if (!res.ok) setError(res.error || 'Could not search');
      });
    }
  }, [user, connectionStatus, queueStatus.inQueue, activeMatch, joinQueue]);

  // Smoothly tick elapsed seconds locally, anchored to server waitTimeMs updates
  useEffect(() => {
    if (!queueStatus.inQueue) return;
    setStartedAtMs((prev) => {
      const serverStart = Date.now() - queueStatus.waitTimeMs;
      return prev === null || Math.abs(serverStart - prev) > 1500 ? serverStart : prev;
    });
  }, [queueStatus.inQueue, queueStatus.waitTimeMs]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  if (loading) return null;

  const handleCancel = async () => {
    await leaveQueue();
    router.push('/play');
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-4">
        <QuickPlayCard title="Enter Your Name to Find a Match" ctaLabel="Join Queue" />
      </div>
    );
  }

  if (activeMatch && !['ABANDONED', 'MATCH_COMPLETED', 'CANCELLED'].includes(activeMatch.state)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 text-center space-y-4">
          <h1 className="text-2xl font-bold text-white">Match in Progress</h1>
          <p className="text-sm text-slate-300">
            You still have an active match running. Resume it or forfeit (counts as a win for your
            opponent).
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              className="mini bg-blue-600"
              onClick={() => router.replace('/match/' + activeMatch.matchId)}
            >
              Resume Match
            </button>
            <button
              type="button"
              className="mini bg-rose-700"
              onClick={async () => {
                await leaveMatch(activeMatch.matchId);
              }}
            >
              Forfeit Match
            </button>
          </div>
        </div>
      </div>
    );
  }

  const elapsedMs = startedAtMs ? Math.max(queueStatus.waitTimeMs, nowMs - startedAtMs) : 0;
  const seconds = Math.floor(elapsedMs / 1000);

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-8 text-center space-y-6">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-blue-500/40 bg-blue-600/15 text-blue-400">
          {!error && <Loader2 className="h-8 w-8 animate-spin" />}
        </div>

        <div>
          <h1 className="text-2xl font-bold text-white">{error || 'Finding Opponent...'}</h1>
          <p className="mt-2 text-sm text-slate-300">
            {seconds >= 5
              ? 'Locking in an opponent near your Elo rating...'
              : queueStatus.statusText}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#25334F] bg-[#0B111E] p-4 text-center">
          <div>
            <div className="text-[11px] uppercase text-slate-500">Elapsed</div>
            <div className="mt-1 font-mono text-lg font-bold text-white">{seconds}s</div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-slate-500">Elo Range</div>
            <div className="mt-1 font-mono text-lg font-bold text-blue-300">
              ±{queueStatus.currentRatingRange}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-slate-500">Players</div>
            <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
              {Math.max(5, queueStatus.queueSize + 4)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
          <Radio className="h-3.5 w-3.5 text-emerald-400" />
          Matching against players near {user.rating} Elo. Game starts automatically once paired!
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
