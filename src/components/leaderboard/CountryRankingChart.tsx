'use client';

import { BarChart3, Globe2, Medal, Target, Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { CountryRankingEntry } from '../../shared/types';
import { GameImage } from '../ui/GameImage';

type RankingMetric = 'avgRating' | 'totalWins' | 'accuracyRate' | 'winRate';

const METRICS: Array<{
  key: RankingMetric;
  label: string;
  shortLabel: string;
  format: (entry: CountryRankingEntry) => string;
  valueOf: (entry: CountryRankingEntry) => number;
  barClass: string;
}> = [
  {
    key: 'avgRating',
    label: 'Avg Elo Rating',
    shortLabel: 'Elo',
    format: (e) => `${e.avgRating} Elo`,
    valueOf: (e) => e.avgRating,
    barClass: 'from-sky-500 to-blue-400',
  },
  {
    key: 'totalWins',
    label: 'Total Wins',
    shortLabel: 'Wins',
    format: (e) => `${e.totalWins} W`,
    valueOf: (e) => e.totalWins,
    barClass: 'from-emerald-500 to-teal-400',
  },
  {
    key: 'accuracyRate',
    label: 'Round Accuracy',
    shortLabel: 'Accuracy',
    format: (e) => `${e.accuracyRate}%`,
    valueOf: (e) => e.accuracyRate,
    barClass: 'from-amber-500 to-yellow-400',
  },
  {
    key: 'winRate',
    label: 'Match Win Rate',
    shortLabel: 'Win %',
    format: (e) => `${e.winRate}%`,
    valueOf: (e) => e.winRate,
    barClass: 'from-indigo-500 to-sky-400',
  },
];

function rankMedalTone(rank: number): string {
  if (rank === 1) return 'border-amber-400/50 bg-amber-500/15 text-amber-300';
  if (rank === 2) return 'border-slate-300/40 bg-slate-400/15 text-slate-200';
  if (rank === 3) return 'border-orange-400/40 bg-orange-500/15 text-orange-300';
  return 'border-[#25334F] bg-[#0B111E] text-slate-400';
}

export function CountryRankingChart({
  compact = false,
  limit = compact ? 6 : 24,
  userCountryIso2,
  initialEntries,
}: {
  compact?: boolean;
  limit?: number;
  userCountryIso2?: string;
  initialEntries?: CountryRankingEntry[];
}) {
  const [entries, setEntries] = useState<CountryRankingEntry[]>(initialEntries ?? []);
  const [loading, setLoading] = useState(!initialEntries);
  const [metric, setMetric] = useState<RankingMetric>('avgRating');
  const [selectedIso2, setSelectedIso2] = useState<string | null>(null);

  useEffect(() => {
    if (initialEntries) {
      setEntries(initialEntries);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`/api/leaderboard/countries?limit=${limit}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { countries: [] }))
      .then((data) => {
        if (!active) return;
        setEntries(Array.isArray(data.countries) ? data.countries : []);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialEntries, limit]);

  const activeMetric = useMemo(
    () => METRICS.find((m) => m.key === metric) ?? METRICS[0],
    [metric],
  );

  const sorted = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      const diff = activeMetric.valueOf(b) - activeMetric.valueOf(a);
      if (diff !== 0) return diff;
      if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating;
      if (b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
      return a.countryName.localeCompare(b.countryName);
    });
    return copy.map((entry, idx) => ({ ...entry, displayRank: idx + 1 }));
  }, [entries, activeMetric]);

  const maxVal = useMemo(() => {
    if (sorted.length === 0) return 1;
    if (metric === 'accuracyRate' || metric === 'winRate') return 100;
    return Math.max(1, ...sorted.map((item) => activeMetric.valueOf(item)));
  }, [sorted, metric, activeMetric]);

  const selectedCountry = useMemo(() => {
    if (sorted.length === 0) return null;
    if (selectedIso2) {
      const match = sorted.find((c) => c.countryIso2 === selectedIso2);
      if (match) return match;
    }
    if (userCountryIso2) {
      const mine = sorted.find((c) => c.countryIso2 === userCountryIso2.toLowerCase());
      if (mine) return mine;
    }
    return sorted[0];
  }, [sorted, selectedIso2, userCountryIso2]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-44 rounded bg-[#182238] animate-pulse" />
          <div className="h-6 w-28 rounded bg-[#182238] animate-pulse" />
        </div>
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-8 rounded-lg bg-[#0B111E] animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <section
      aria-label="Country Ranking Chart"
      className="rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden"
    >
      {/* Header + Metric Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#25334F] px-5 py-3.5">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            Country Ranking Chart
          </h2>
          {!compact && (
            <p className="text-xs text-slate-400 mt-0.5">
              Aggregated from active players&apos; flags, Elo ratings, match wins, and round accuracy.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {METRICS.filter((m) => (!compact ? true : m.key !== 'winRate')).map((m) => {
            const active = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'border border-[#25334F] bg-[#0B111E] text-slate-300 hover:bg-[#182238]'
                }`}
              >
                {compact ? m.shortLabel : m.label}
              </button>
            );
          })}

          {compact && (
            <Link
              href="/leaderboard?period=countries"
              className="ml-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              Full chart →
            </Link>
          )}
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <Globe2 className="h-8 w-8 text-slate-500 mx-auto" />
          <p className="text-sm text-slate-300 font-medium">No country rankings recorded yet</p>
          <p className="text-xs text-slate-400">
            Play an online match or set your flag in settings to put your country on the chart.
          </p>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-5">
          {/* Spotlight Card on Full View or Compact Top Highlight */}
          {!compact && selectedCountry && (
            <div className="rounded-xl border border-[#2a3b61] bg-[#0B111E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-xs font-bold shrink-0 ${rankMedalTone(
                    selectedCountry.displayRank,
                  )}`}
                >
                  #{selectedCountry.displayRank}
                </span>
                <div className="h-8 w-12 rounded-md border border-[#25334F] bg-[#11192B] p-0.5 shrink-0 overflow-hidden">
                  <GameImage
                    src={selectedCountry.flagUrl}
                    alt={`${selectedCountry.countryName} flag`}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white truncate">
                      {selectedCountry.countryName}
                    </span>
                    {userCountryIso2?.toLowerCase() === selectedCountry.countryIso2 && (
                      <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-300">
                        Your Nation
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-3 mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3 text-slate-400" />
                      {selectedCountry.playerCount}{' '}
                      {selectedCountry.playerCount === 1 ? 'player' : 'players'}
                    </span>
                    <span>Top Elo: {selectedCountry.topRating}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 text-center sm:text-right font-mono">
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Avg Elo</div>
                  <div className="text-sm font-bold text-sky-300">{selectedCountry.avgRating}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Wins</div>
                  <div className="text-sm font-bold text-emerald-300">
                    {selectedCountry.totalWins}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Win %</div>
                  <div className="text-sm font-bold text-slate-200">{selectedCountry.winRate}%</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Accuracy</div>
                  <div className="text-sm font-bold text-amber-300">
                    {selectedCountry.accuracyRate}%
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Horizontal Bar Chart */}
          <div className="space-y-2.5" role="list" aria-label="Country comparison bars">
            {sorted.map((country) => {
              const rawValue = activeMetric.valueOf(country);
              const pct = Math.max(6, Math.min(100, Math.round((rawValue / maxVal) * 100)));
              const isSelected = selectedCountry?.countryIso2 === country.countryIso2;
              const isMine = userCountryIso2?.toLowerCase() === country.countryIso2;

              return (
                <button
                  key={country.countryIso2}
                  type="button"
                  onClick={() => setSelectedIso2(country.countryIso2)}
                  className={`w-full text-left rounded-lg border px-3 py-2 transition-colors ${
                    isSelected && !compact
                      ? 'border-blue-500/60 bg-[#15203a]'
                      : isMine
                      ? 'border-blue-500/35 bg-blue-950/20 hover:bg-[#182238]/70'
                      : 'border-[#1d2944] bg-[#0B111E]/75 hover:bg-[#182238]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex w-6 h-5 items-center justify-center rounded border font-mono text-[11px] font-bold shrink-0 ${rankMedalTone(
                          country.displayRank,
                        )}`}
                      >
                        {country.displayRank}
                      </span>
                      <div className="h-4 w-6 rounded-sm border border-[#25334F] bg-[#11192B] shrink-0 overflow-hidden">
                        <GameImage
                          src={country.flagUrl}
                          alt={country.countryName}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <span className="font-semibold text-white truncate">
                        {country.countryName}
                      </span>
                      <span className="hidden sm:inline text-[11px] font-mono text-slate-500 shrink-0">
                        ({country.playerCount}p)
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono shrink-0">
                      {!compact && metric !== 'avgRating' && (
                        <span className="hidden md:inline text-[11px] text-slate-400">
                          {country.avgRating} Elo
                        </span>
                      )}
                      <span className="font-bold text-slate-100 tabular-nums">
                        {activeMetric.format(country)}
                      </span>
                    </div>
                  </div>

                  {/* Scaled Bar */}
                  <div className="h-2.5 w-full rounded-full bg-[#151e34] overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${activeMetric.barClass} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Full Detailed Country Breakdown Table */}
          {!compact && (
            <div className="overflow-x-auto rounded-lg border border-[#25334F]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-[#25334F] bg-[#0B111E] text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5">Rank</th>
                    <th className="px-3.5 py-2.5">Country</th>
                    <th className="px-3.5 py-2.5 text-right">Players</th>
                    <th className="px-3.5 py-2.5 text-right">Avg Elo</th>
                    <th className="px-3.5 py-2.5 text-right">Top Elo</th>
                    <th className="px-3.5 py-2.5 text-right">Wins / Matches</th>
                    <th className="px-3.5 py-2.5 text-right">Win %</th>
                    <th className="px-3.5 py-2.5 text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#25334F]">
                  {sorted.map((country) => (
                    <tr
                      key={country.countryIso2}
                      onClick={() => setSelectedIso2(country.countryIso2)}
                      className={`cursor-pointer ${
                        selectedCountry?.countryIso2 === country.countryIso2
                          ? 'bg-blue-950/25'
                          : 'hover:bg-[#182238]/50'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono font-bold text-slate-300">
                        {country.displayRank <= 3 ? (
                          <span className="inline-flex items-center gap-1">
                            {country.displayRank === 1 ? (
                              <Trophy className="h-3.5 w-3.5 text-amber-400" />
                            ) : (
                              <Medal
                                className={`h-3.5 w-3.5 ${
                                  country.displayRank === 2 ? 'text-slate-300' : 'text-orange-400'
                                }`}
                              />
                            )}
                            #{country.displayRank}
                          </span>
                        ) : (
                          `#${country.displayRank}`
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-4 w-6 rounded-sm border border-[#25334F] bg-[#0B111E] shrink-0 overflow-hidden">
                            <GameImage
                              src={country.flagUrl}
                              alt={country.countryName}
                              className="h-full w-full object-contain"
                            />
                          </div>
                          <span className="font-medium text-white truncate">
                            {country.countryName}
                          </span>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-slate-300">
                        {country.playerCount}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-sky-300">
                        {country.avgRating}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-slate-300">
                        {country.topRating}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-slate-300">
                        {country.totalWins} / {country.totalMatches}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-emerald-300">
                        {country.winRate}%
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-amber-300">
                        <span className="inline-flex items-center justify-end gap-1">
                          <Target className="h-3 w-3 opacity-75" />
                          {country.accuracyRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
