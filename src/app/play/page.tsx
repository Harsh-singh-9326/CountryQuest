'use client';

import { Flag, Globe2, MapPin, ShieldCheck, Swords } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { useAuth } from '../../components/providers/AuthProvider';
import { useSocket } from '../../components/providers/SocketProvider';
import { GameImage } from '../../components/ui/GameImage';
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
          <p className="text-sm text-slate-300">Face another player in five timed rounds.</p>
          <div className="pt-1">
            <LivePlayersBadge />
          </div>
        </div>
        <QuickPlayCard ctaLabel="Continue" />
      </div>
    );
  }

  const handleFindMatch = () => {
    try {
      sessionStorage.setItem('cc_requested_mode', 'RANDOM');
    } catch {}
    router.push('/matchmaking');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-6">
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
            <p className="mt-1 text-sm text-slate-300">
              Matched by Elo rating. One mystery mode spins at the start of every 5-round duel.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-[#35437c] bg-[#0B111E] px-4 py-2.5 shrink-0">
            <GameImage
              src={user.avatarUrl}
              alt={user.username}
              fallbackKind="avatar"
              className="h-10 w-10 rounded-lg border border-[#3a4784]"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                {user.flagUrl && (
                  <GameImage
                    src={user.flagUrl}
                    alt={user.countryName ?? 'Flag'}
                    className="h-3.5 w-5 rounded-sm"
                  />
                )}
                <span>{user.username}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-slate-300 whitespace-nowrap mt-0.5">
                <span>{user.rating} Elo</span>
                <TierBadge tier={user.tier} />
              </div>
            </div>
          </div>
        </div>

        {/* Visual Mode Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#2c386e] bg-[#0B111E] overflow-hidden">
            <img
              src="/art/mode-flag-roulette.svg"
              alt="Flag Roulette preview"
              className="w-full h-28 object-cover border-b border-[#25334F]"
            />
            <div className="p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Flag className="h-4 w-4 text-blue-400" /> Flag Roulette
              </div>
              <p className="text-xs text-slate-300">
                Pin the national flag on the live interactive world map before time runs out.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#2c386e] bg-[#0B111E] overflow-hidden">
            <img
              src="/art/mode-country-hangman.svg"
              alt="Country Hangman preview"
              className="w-full h-28 object-cover border-b border-[#25334F]"
            />
            <div className="p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Globe2 className="h-4 w-4 text-emerald-400" /> Country Hangman
              </div>
              <p className="text-xs text-slate-300">
                Race to reveal letters (+10) or type the complete country name (+50).
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#2c386e] bg-[#0B111E] overflow-hidden">
            <img
              src="/art/mode-border-battle.svg"
              alt="Border Battle preview"
              className="w-full h-28 object-cover border-b border-[#25334F]"
            />
            <div className="p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                <MapPin className="h-4 w-4 text-amber-400" /> Border Battle
              </div>
              <p className="text-xs text-slate-300">
                Match the real geographic country outline against 4 randomized flags.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#25334F] bg-[#182238]/60 p-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Competitive Elo Duel · Winner takes the rating boost
            </div>
            <p className="text-xs text-slate-400 pl-6">
              Want unranked warm-up first?{' '}
              <Link href="/play-ai" className="text-sky-300 underline hover:text-white">
                Practice vs AI
              </Link>
            </p>
          </div>

          <button
            type="button"
            disabled={connectionStatus !== 'connected'}
            onClick={handleFindMatch}
            className="mini bg-blue-600 shrink-0 whitespace-nowrap"
          >
            <Swords className="h-4 w-4" />
            <span>{connectionStatus !== 'connected' ? 'Connecting…' : 'Find 1v1 Match'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
