'use client';

import { ArrowRight, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { isTerminalMatchState } from '../../shared/state-machine';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';
import { GameImage } from './GameImage';
import { TierBadge } from './TierBadge';

export function ReturningUserBanner() {
  const { user, loading } = useAuth();
  const { activeMatch } = useSocket();

  if (loading || !user) return null;

  const hasLiveMatch = Boolean(activeMatch && !isTerminalMatchState(activeMatch.state));

  return (
    <div className="mx-auto w-fit max-w-[92vw] rounded-xl border border-[#35437c] bg-[#11192B]/90 px-4 py-2 text-xs sm:text-sm text-slate-200 shadow-lg flex flex-wrap items-center justify-center gap-2.5">
      <GameImage
        src={user.avatarUrl}
        alt={user.username}
        fallbackKind="avatar"
        className="h-6 w-6 rounded-md border border-[#3a4784]"
      />
      <span>Welcome back,</span>
      {user.flagUrl && (
        <GameImage
          src={user.flagUrl}
          alt={user.countryName ?? 'Flag'}
          className="h-3.5 w-5 rounded-sm"
        />
      )}
      <strong className="text-white">{user.username}</strong>
      <span className="font-mono text-sky-300">{user.rating} Elo</span>
      <TierBadge tier={user.tier} />
      {hasLiveMatch && activeMatch ? (
        <Link
          href={`/match/${activeMatch.matchId}`}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Resume Match
        </Link>
      ) : (
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200"
        >
          <span>Stats</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}
