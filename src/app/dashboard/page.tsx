'use client';

import { ArrowRight, Bot, Calendar, History, Swords, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { CountryRankingChart } from '../../components/leaderboard/CountryRankingChart';
import { useAuth } from '../../components/providers/AuthProvider';
import { TierBadge } from '../../components/ui/TierBadge';
import { GAME_MODE_META } from '../../shared/constants';
import type { LeaderboardEntry, MatchHistorySummary, PlayerProfileData } from '../../shared/types';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const [profile, setProfile] = useState<PlayerProfileData | null>(null);
  const [history, setHistory] = useState<MatchHistorySummary[]>([]);
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      fetch('/api/profile', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/matches/history?limit=5', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/api/leaderboard?period=global&limit=5', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ]).then(([profData, histData, lbData]) => {
      if (profData?.profile) setProfile(profData.profile);
      if (histData?.matches) setHistory(histData.matches);
      if (lbData?.entries) setLeaders(lbData.entries);
    });
  }, [user]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-400">
        Loading dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-white">Welcome to Country Clash</h1>
          <p className="text-sm text-slate-400">
            Enter your name to play 1v1 online, battle AI opponents, or tackle the Daily Challenge.
          </p>
        </div>
        <QuickPlayCard ctaLabel="Enter Dashboard" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      {/* Primary Game Modes: Play Online vs Play Against AI */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-400">
                <Swords className="h-3.5 w-3.5" /> Competitive Ranked
              </span>
              <h2 className="text-xl font-bold text-white">Play Online</h2>
              <p className="text-sm text-slate-300">
                Enter live 1v1 matchmaking against real players near your Elo rating.
                Affects global, weekly, and monthly rankings.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#25334F]">
            <span className="text-xs font-mono text-slate-400">
              {user.rating} Elo • 5 rounds
            </span>
            <Link
              href="/play"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
            >
              <Swords className="h-4 w-4" />
              Play Online
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <Bot className="h-3.5 w-3.5" /> Instant Solo Arena
              </span>
              <h2 className="text-xl font-bold text-white">Play Against AI</h2>
              <p className="text-sm text-slate-300">
                Challenge 24 distinct AI personalities from Easy to Expert across any
                mode immediately. Unranked — never risks human Elo.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#25334F]">
            <Link
              href="/ai-history"
              className="text-xs font-medium text-slate-400 hover:text-slate-200"
            >
              View AI Match History →
            </Link>
            <Link
              href="/play-ai"
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-5 py-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-600/30 transition-colors"
            >
              <Bot className="h-4 w-4" />
              Play Against AI
            </Link>
          </div>
        </div>
      </div>

      {/* Top Player Summary & Daily Challenge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl border border-[#25334F] bg-[#11192B] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img
              src={user.avatarUrl}
              alt={user.username}
              className="h-16 w-16 rounded-xl border border-[#25334F]"
            />
            <div>
              <div className="flex items-center gap-2.5">
                {user.flagUrl && (
                  <img
                    src={user.flagUrl}
                    alt={user.countryName ?? 'Flag'}
                    title={user.countryName}
                    className="h-5 w-7 rounded-sm border border-[#25334F] object-cover"
                  />
                )}
                <h1 className="text-2xl font-bold text-white">{user.username}</h1>
                <TierBadge tier={user.tier} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400">
                <span className="text-blue-300 font-semibold">{user.rating} Elo</span>
                {profile?.globalRank && <span>Global Rank #{profile.globalRank}</span>}
                <span>
                  {user.wins}W / {user.losses}L / {user.draws}D
                </span>
                {profile && <span>Win Rate {profile.winPercentage}%</span>}
              </div>
            </div>
          </div>

          <Link
            href="/profile"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#25334F] bg-[#182238] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#22304d] shrink-0"
          >
            View Profile
          </Link>
        </div>

        <Link
          href="/daily"
          className="lg:col-span-4 rounded-2xl border border-[#25334F] bg-[#11192B] p-6 hover:border-blue-500/60 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <Calendar className="h-4 w-4" />
              Daily Challenge
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3">
            <div className="text-lg font-semibold text-white">Today&apos;s Solo Test</div>
            <p className="text-xs text-slate-400 mt-1">
              One global country challenge every 24 hours. Compete on the daily speed table.
            </p>
          </div>
        </Link>
      </div>

      {/* Stat Cards */}
      {profile && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Matches Played</div>
            <div className="mt-1 text-2xl font-mono font-bold text-white">
              {profile.totalMatches}
            </div>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Highest Match Score</div>
            <div className="mt-1 text-2xl font-mono font-bold text-white">
              {profile.highestScore}
            </div>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Current Win Streak</div>
            <div className="mt-1 text-2xl font-mono font-bold text-emerald-400">
              {profile.currentWinStreak}
            </div>
          </div>
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="text-xs text-slate-400">Weekly Score</div>
            <div className="mt-1 text-2xl font-mono font-bold text-blue-300">
              {profile.weeklyScore}
            </div>
          </div>
        </div>
      )}

      {/* Recent Matches & Top Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#25334F] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-blue-400" />
              Recent Matches
            </h2>
            <Link href="/history" className="text-xs text-blue-400 hover:text-blue-300">
              View all
            </Link>
          </div>
          {history.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No completed matches yet. Enter the matchmaking queue to play your first 1v1!
            </div>
          ) : (
            <div className="divide-y divide-[#25334F]">
              {history.map((m) => (
                <Link
                  key={m.matchId}
                  href={`/match/${m.matchId}/results`}
                  className="flex items-center justify-between px-5 py-3 hover:bg-[#182238]/60"
                >
                  <div>
                    <div className="text-sm font-medium text-white">
                      vs {m.opponent.username}
                    </div>
                    <div className="text-xs text-slate-400">
                      {GAME_MODE_META[m.mode].label} • {m.myCorrect} – {m.opponentCorrect} correct
                      {' · '}{m.myScore} – {m.opponentScore} pts
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs">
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
                    <div className="mt-1 text-slate-400">
                      {m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta} Elo
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#25334F] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              Global Top 5
            </h2>
            <Link
              href="/leaderboard"
              className="text-xs text-blue-400 hover:text-blue-300"
            >
              Leaderboard
            </Link>
          </div>
          <div className="divide-y divide-[#25334F]">
            {leaders.map((entry) => (
              <Link
                key={entry.playerId}
                href={`/profile/${entry.username}`}
                className="flex items-center justify-between px-5 py-3 hover:bg-[#182238]/60"
              >
                <div className="flex items-center gap-3">
                  <span className="w-5 font-mono text-xs text-slate-400">
                    #{entry.rank}
                  </span>
                  <img
                    src={entry.avatarUrl}
                    alt={entry.username}
                    className="h-7 w-7 rounded border border-[#25334F]"
                  />
                  <span className="text-sm font-medium text-white">{entry.username}</span>
                </div>
                <span className="font-mono text-sm font-semibold text-blue-300">
                  {entry.rating}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Country Ranking Chart */}
      <CountryRankingChart compact limit={6} userCountryIso2={user.countryIso2} />
    </div>
  );
}
