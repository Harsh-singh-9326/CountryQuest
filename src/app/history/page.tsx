'use client';

import { History } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { useAuth } from '../../components/providers/AuthProvider';
import { GAME_MODE_META } from '../../shared/constants';
import type { GameMode, MatchHistorySummary } from '../../shared/types';

export default function MatchHistoryPage() {
  const { user, loading } = useAuth();
  const [matches, setMatches] = useState<MatchHistorySummary[]>([]);
  const [modeFilter, setModeFilter] = useState<'ALL' | GameMode>('ALL');
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!user) {
      setFetching(false);
      return;
    }
    fetch('/api/matches/history?limit=50', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { matches: [] }))
      .then((data) => setMatches(data.matches ?? []))
      .finally(() => setFetching(false));
  }, [user]);

  if (loading || fetching) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-400">
        Loading match history...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-white">Ranked Match History</h1>
          <p className="text-sm text-slate-400">
            No signup needed — enter your name to play and review your matches.
          </p>
        </div>
        <QuickPlayCard ctaLabel="Continue" />
      </div>
    );
  }

  const filtered =
    modeFilter === 'ALL' ? matches : matches.filter((m) => m.mode === modeFilter);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <History className="h-6 w-6 text-blue-400" />
            Match History
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Review past 1v1 duels, accuracy percentages, and round-by-round breakdowns.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['ALL', 'FLAG_ROULETTE', 'COUNTRY_HANGMAN', 'BORDER_BATTLE'] as const).map(
            (mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  modeFilter === mode
                    ? 'bg-blue-600 text-white'
                    : 'border border-[#25334F] bg-[#11192B] text-slate-300 hover:bg-[#182238]'
                }`}
              >
                {mode === 'ALL' ? 'All Modes' : GAME_MODE_META[mode].label}
              </button>
            )
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No matches found for this filter.
          </div>
        ) : (
          <div className="divide-y divide-[#25334F]">
            {filtered.map((m) => (
              <Link
                key={m.matchId}
                href={`/match/${m.matchId}/results`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-[#182238]/60"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={m.opponent.avatarUrl}
                    alt={m.opponent.username}
                    className="h-10 w-10 rounded-lg border border-[#25334F]"
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      vs {m.opponent.username}
                    </div>
                    <div className="text-xs text-slate-400">
                      {GAME_MODE_META[m.mode].label} •{' '}
                      {new Date(m.playedAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-6 font-mono text-xs">
                  <div className="text-right">
                    <div className="text-sm font-bold text-white">
                      {m.myCorrect} – {m.opponentCorrect} correct
                    </div>
                    <div className="text-slate-400">
                      {m.myScore} – {m.opponentScore} pts · {m.accuracyPercent}% accuracy
                    </div>
                  </div>

                  <div className="text-right w-20">
                    <span
                      className={`inline-block rounded px-2 py-0.5 font-semibold ${
                        m.outcome === 'WIN'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : m.outcome === 'DRAW'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {m.outcome}
                    </span>
                    <div
                      className={`mt-1 ${
                        m.ratingDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta} Elo
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
