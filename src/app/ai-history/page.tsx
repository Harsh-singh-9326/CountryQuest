'use client';

import { Bot, CheckCircle2, ChevronDown, ChevronUp, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { useAuth } from '../../components/providers/AuthProvider';
import type { AiMatchSummary, AiPlayerStats } from '../../shared/ai-types';
import { GAME_MODE_META } from '../../shared/constants';

export default function AiHistoryPage() {
  const { user, loading } = useAuth();
  const [matches, setMatches] = useState<AiMatchSummary[]>([]);
  const [stats, setStats] = useState<AiPlayerStats | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!user) {
      setFetching(false);
      return;
    }
    fetch('/api/ai/history?limit=30', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { matches: [], stats: null }))
      .then((data) => {
        setMatches(data.matches ?? []);
        setStats(data.stats ?? null);
      })
      .finally(() => setFetching(false));
  }, [user]);

  if (loading || fetching) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-400">
        Loading AI match history...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-white">AI Match History</h1>
          <p className="text-sm text-slate-400">
            No signup needed — enter your name to battle AI opponents and track results.
          </p>
        </div>
        <QuickPlayCard ctaLabel="Continue" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bot className="h-6 w-6 text-emerald-400" />
            AI Match History & Statistics
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Solo AI battles are tracked separately and do not affect your ranked human Elo.
          </p>
        </div>

        <Link
          href="/play-ai"
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 w-fit"
        >
          New AI Battle
        </Link>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">AI Matches</div>
            <div className="mt-1 font-mono text-2xl font-bold text-white">
              {stats.matchesPlayed}
            </div>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Wins / Losses / Draws</div>
            <div className="mt-1 font-mono text-xl font-bold text-white">
              {stats.wins} / {stats.losses} / {stats.draws}
            </div>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Win Rate</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-400">
              {stats.matchesPlayed > 0
                ? `${Math.round((stats.wins / stats.matchesPlayed) * 100)}%`
                : '0%'}
            </div>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Best Score vs AI</div>
            <div className="mt-1 font-mono text-2xl font-bold text-blue-300">
              {stats.highestScore} pts
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
        {matches.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No AI matches played yet. Challenge a bot in Play Against AI!
          </div>
        ) : (
          <div className="divide-y divide-[#25334F]">
            {matches.map((m) => {
              const isExpanded = expandedId === m.id;
              return (
                <div key={m.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : m.id)}
                    className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-[#182238]/60"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={m.botAvatarUrl}
                        alt={m.botUsername}
                        className="h-10 w-10 rounded-lg border border-[#25334F]"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">
                            vs {m.botUsername}
                          </span>
                          <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.2 text-[9px] font-bold uppercase text-emerald-300">
                            AI
                          </span>
                          <img
                            src={m.botFlagUrl}
                            alt={m.botCountryName}
                            className="h-3.5 w-5 rounded-sm object-cover"
                          />
                          <span className="text-xs text-slate-400">
                            {m.botCountryName}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {GAME_MODE_META[m.mode].label} •{' '}
                          <span className="uppercase font-mono">{m.botDifficulty}</span> •{' '}
                          {new Date(m.playedAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-5 font-mono text-xs">
                      <div className="text-right">
                        <div className="text-sm font-bold text-white">
                          {m.rounds.filter((r) => r.humanCorrect).length} –{' '}
                          {m.rounds.filter((r) => r.botCorrect).length} correct
                        </div>
                        <div className="text-slate-400">
                          {m.humanScore} – {m.botScore} pts · {m.humanAccuracy}% accuracy
                        </div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 font-semibold uppercase ${
                          m.winnerType === 'human'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : m.winnerType === 'draw'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {m.winnerType === 'human'
                          ? 'WIN'
                          : m.winnerType === 'draw'
                          ? 'DRAW'
                          : 'LOSS'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-[#25334F] bg-[#0B111E] px-5 py-3 space-y-2">
                      {m.rounds.map((r) => (
                        <div
                          key={r.roundNumber}
                          className="flex items-center justify-between text-xs py-1"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-slate-500">
                              #{r.roundNumber}
                            </span>
                            <img
                              src={r.flagUrl}
                              alt={r.countryName}
                              className="h-4 w-6 rounded-sm object-cover"
                            />
                            <span className="text-slate-200">{r.countryName}</span>
                          </div>
                          <div className="flex items-center gap-4 font-mono">
                            <span className="inline-flex items-center gap-1">
                              {r.humanCorrect ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-rose-400" />
                              )}
                              You +{r.humanPoints}
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              {r.botCorrect ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-rose-400" />
                              )}
                              Bot +{r.botPoints}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
