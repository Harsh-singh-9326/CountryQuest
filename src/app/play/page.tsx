'use client';

import { Flag, Globe2, MapPin, ShieldCheck, Swords } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { useAuth } from '../../components/providers/AuthProvider';
import { useSocket } from '../../components/providers/SocketProvider';
import { LivePlayersBadge } from '../../components/ui/LivePlayersBadge';
import { TierBadge } from '../../components/ui/TierBadge';

export default function PlayOnlinePage() {
  const { user, loading } = useAuth();
  const { connectionStatus, activeMatch, leaveMatch } = useSocket();
  const router = useRouter();

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-400">Loading arena...</div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-6">
        <div className="text-center space-y-2">
          <Swords className="mx-auto h-10 w-10 text-blue-400" />
          <h1 className="text-2xl font-bold text-white">Play Online — 1v1 Arena</h1>
          <p className="text-sm text-slate-400">Face another player in five timed rounds.</p>
          <div className="pt-1">
            <LivePlayersBadge />
          </div>
        </div>
        <QuickPlayCard ctaLabel="Continue" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-6">
      {activeMatch &&
        activeMatch.state !== 'MATCH_COMPLETED' &&
        activeMatch.state !== 'ABANDONED' &&
        activeMatch.state !== 'CANCELLED' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-blue-500/40 bg-blue-950/30 p-4">
            <div className="text-sm text-blue-200">
              You have an active match in progress ({activeMatch.state}). Resume or forfeit it to
              start a new match.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/match/${activeMatch.matchId}`}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Resume Match
              </Link>
              <button
                type="button"
                onClick={() => void leaveMatch(activeMatch.matchId)}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-600"
              >
                Forfeit
              </button>
            </div>
          </div>
        )}

      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#25334F] pb-5">
          <div>
            <h1 className="text-2xl font-bold text-white">Play Online — 1v1 Ranked</h1>
            <p className="mt-1 text-sm text-slate-400">
              You will be matched against another live player near your Elo rating. One game mode is
              randomly chosen per match.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-[#25334F] bg-[#0B111E] px-4 py-2.5">
            <img src={user.avatarUrl} alt={user.username} className="h-9 w-9 rounded-lg" />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                {user.flagUrl && (
                  <img
                    src={user.flagUrl}
                    alt={user.countryName ?? 'Flag'}
                    className="h-3.5 w-5 rounded-sm object-cover"
                  />
                )}
                <span>{user.username}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-mono text-slate-300">
                {user.rating} Elo <TierBadge tier={user.tier} />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#25334F] bg-[#0B111E] p-4 space-y-1.5">
            <Flag className="h-4 w-4 text-blue-400" />
            <div className="text-sm font-semibold text-white">Flag Roulette</div>
            <p className="text-xs text-slate-400">
              5 flags, interactive world map, 20s per challenge.
            </p>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#0B111E] p-4 space-y-1.5">
            <Globe2 className="h-4 w-4 text-emerald-400" />
            <div className="text-sm font-semibold text-white">Country Hangman</div>
            <p className="text-xs text-slate-400">
              Simultaneous letter & solve race on independent boards.
            </p>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#0B111E] p-4 space-y-1.5">
            <MapPin className="h-4 w-4 text-amber-400" />
            <div className="text-sm font-semibold text-white">Border Battle</div>
            <p className="text-xs text-slate-400">
              Real country silhouette matched against 4 flags.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#25334F] bg-[#182238]/50 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            Ranked matches affect your Elo.
          </div>

          <button
            type="button"
            disabled={connectionStatus !== 'connected'}
            onClick={() => router.push('/matchmaking')}
            className="mini bg-blue-600 shrink-0"
          >
            <Swords className="h-4 w-4" />
            {connectionStatus !== 'connected' ? 'Connecting to Server...' : 'Find 1v1 Match'}
          </button>
        </div>
      </div>
    </div>
  );
}
