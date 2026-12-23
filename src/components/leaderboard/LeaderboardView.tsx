'use client';

import { Trophy } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buildProfileShareQuery, buildProfileShareText } from '../../shared/share';
import type { LeaderboardEntry } from '../../shared/types';
import { QuickPlayCard } from '../auth/QuickPlayCard';
import { useAuth } from '../providers/AuthProvider';
import { ShareOnXButton } from '../ui/ShareOnXButton';
import { TierBadge } from '../ui/TierBadge';
import { CountryRankingChart } from './CountryRankingChart';

type LeaderboardPeriod = 'global' | 'weekly' | 'monthly' | 'friends' | 'countries';

export function LeaderboardView({
  initialPeriod = 'global',
}: {
  initialPeriod?: LeaderboardPeriod;
}) {
  const { user } = useAuth();
  const [period, setPeriod] = useState<LeaderboardPeriod>(initialPeriod);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [personalRank, setPersonalRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (period === 'countries') {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(`/api/leaderboard?period=${period}&limit=50`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { entries: [], personalRank: null }))
      .then((data) => {
        setEntries(data.entries ?? []);
        setPersonalRank(data.personalRank ?? null);
      })
      .finally(() => setLoading(false));
  }, [period]);

  const tabs: Array<{ key: LeaderboardPeriod; label: string; href: string }> = [
    { key: 'global', label: 'Global Elo', href: '/leaderboard/global' },
    { key: 'countries', label: 'Country Chart', href: '/leaderboard?period=countries' },
    { key: 'weekly', label: 'Weekly', href: '/leaderboard/weekly' },
    { key: 'monthly', label: 'Monthly', href: '/leaderboard/monthly' },
    { key: 'friends', label: 'Friends', href: '/leaderboard?period=friends' },
  ];

  const isPeriodScore = period === 'weekly' || period === 'monthly';

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-amber-400" />
            Competitive Leaderboards
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Lifetime Elo rating is tracked separately from weekly and monthly match scores.
          </p>
        </div>

        {user && personalRank && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#25334F] bg-[#11192B] px-4 py-2.5 text-sm">
            <div>
              <span className="text-slate-400">Your Global Rank: </span>
              <span className="font-mono font-bold text-blue-300">#{personalRank}</span>
              <span className="mx-2 text-slate-600">•</span>
              <span className="font-mono text-slate-200">{user.rating} Elo</span>
            </div>
            <ShareOnXButton
              compact
              label="Share Rank on X"
              sharePath={`/share?${buildProfileShareQuery({
                username: user.username,
                rating: user.rating,
                tier: user.tier,
                wins: user.wins,
                losses: user.losses,
                winPercentage:
                  user.wins + user.losses + user.draws > 0
                    ? Math.round((user.wins / (user.wins + user.losses + user.draws)) * 1000) / 10
                    : 0,
                globalRank: personalRank,
              })}`}
              imagePath={`/api/og?${buildProfileShareQuery({
                username: user.username,
                rating: user.rating,
                tier: user.tier,
                wins: user.wins,
                losses: user.losses,
                winPercentage:
                  user.wins + user.losses + user.draws > 0
                    ? Math.round((user.wins / (user.wins + user.losses + user.draws)) * 1000) / 10
                    : 0,
                globalRank: personalRank,
              })}`}
              text={buildProfileShareText({
                username: user.username,
                rating: user.rating,
                tier: user.tier,
                wins: user.wins,
                losses: user.losses,
                winPercentage:
                  user.wins + user.losses + user.draws > 0
                    ? Math.round((user.wins / (user.wins + user.losses + user.draws)) * 1000) / 10
                    : 0,
                globalRank: personalRank,
              })}
            />
          </div>
        )}
      </div>

      {/* Period Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#25334F] pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const active = period === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setPeriod(t.key)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'border border-[#25334F] bg-[#11192B] text-slate-300 hover:bg-[#182238]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Country Ranking Chart or Player Table */}
      {period === 'countries' ? (
        <CountryRankingChart userCountryIso2={user?.countryIso2} limit={30} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Loading rankings...
          </div>
        ) : period === 'friends' && !user ? (
          <div className="p-6 sm:p-8 max-w-xl mx-auto">
            <QuickPlayCard
              title="Friends Leaderboard"
              subtitle="No signup needed — enter your name to add friends and compare rankings."
              ctaLabel="Continue"
            />
          </div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No ranked players in this view yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#25334F] bg-[#0B111E] text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3 text-right">
                    {isPeriodScore ? 'Period Score' : 'Elo Rating'}
                  </th>
                  {isPeriodScore && <th className="px-4 py-3 text-right">Elo</th>}
                  <th className="px-4 py-3 text-right">W - L - D</th>
                  <th className="px-4 py-3 text-right">Win %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#25334F]">
                {entries.map((e) => {
                  const isSelf = user?.id === e.playerId;
                  return (
                    <tr
                      key={e.playerId}
                      className={isSelf ? 'bg-blue-950/25' : 'hover:bg-[#182238]/50'}
                    >
                      <td className="px-3 sm:px-4 py-3 font-mono font-bold text-slate-300 whitespace-nowrap">
                        #{e.rank}
                      </td>
                      <td className="px-3 sm:px-4 py-3 max-w-[165px] sm:max-w-none">
                        <Link
                          href={`/profile/${e.username}`}
                          className="flex items-center gap-2 hover:underline min-w-0"
                        >
                          <img
                            src={e.avatarUrl}
                            alt={e.username}
                            className="h-7 w-7 rounded border border-[#25334F] shrink-0"
                          />
                          {e.flagUrl && (
                            <img
                              src={e.flagUrl}
                              alt={e.countryName ?? 'Flag'}
                              title={e.countryName}
                              className="h-3.5 w-5 rounded-sm object-contain shrink-0"
                            />
                          )}
                          <span className="font-medium text-white truncate">
                            {e.username}
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 sm:px-4 py-3 whitespace-nowrap">
                        <TierBadge tier={e.tier} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-blue-300">
                        {isPeriodScore ? e.periodScore ?? 0 : e.rating}
                      </td>
                      {isPeriodScore && (
                        <td className="px-4 py-3 text-right font-mono text-slate-400">
                          {e.rating}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                        {e.wins} - {e.losses} - {e.draws}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                        {e.winRate}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
          </div>
          {period === 'global' && (
            <CountryRankingChart compact limit={6} userCountryIso2={user?.countryIso2} />
          )}
        </div>
      )}
    </div>
  );
}
