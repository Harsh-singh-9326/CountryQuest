import { ArrowRight, Bot, Flag, Globe2, MapPin, ShieldCheck, Swords, Trophy } from 'lucide-react';
import Link from 'next/link';
import { getDb } from '../../server/db/index';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  let topPlayers: Awaited<ReturnType<Awaited<ReturnType<typeof getDb>>['getLeaderboard']>> = [];
  try {
    const db = await getDb();
    topPlayers = await db.getLeaderboard({ period: 'global', limit: 5 });
  } catch {
    topPlayers = [];
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#25334F] bg-[#11192B] px-3 py-1 text-xs font-medium text-blue-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Server-Authoritative 1v1 Ranked Geography Battles
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            Test your world knowledge in real-time 1v1 duels.
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
            Country Clash pits two players head-to-head across five timed 20-second
            challenges. Every match randomly selects Flag Roulette, Country Hangman, or
            Border Battle—scored with precision speed bonuses and live Elo rankings.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/play"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
            >
              <Swords className="h-4 w-4" />
              Play Online
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/play-ai"
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-5 py-3 text-sm font-semibold text-emerald-300 hover:bg-emerald-600/30 transition-colors"
            >
              <Bot className="h-4 w-4" />
              Play Against AI
            </Link>
            <Link
              href="/daily"
              className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-5 py-3 text-sm font-medium text-slate-200 hover:bg-[#182238] transition-colors"
            >
              Daily Challenge
            </Link>
            <Link
              href="/leaderboard"
              className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-5 py-3 text-sm font-medium text-slate-200 hover:bg-[#182238] transition-colors"
            >
              <Trophy className="h-4 w-4 text-amber-400" />
              Global Rankings
            </Link>
          </div>
        </div>

        {/* Live Standings Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#25334F] pb-3">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                Top Ranked Geographers
              </h2>
              <Link
                href="/leaderboard"
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Full table
              </Link>
            </div>

            {topPlayers.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No ranked matches completed yet. Register and claim rank #1.
              </div>
            ) : (
              <div className="divide-y divide-[#25334F]">
                {topPlayers.map((entry) => (
                  <Link
                    key={entry.playerId}
                    href={`/profile/${entry.username}`}
                    className="flex items-center justify-between py-2.5 hover:bg-[#182238]/60 px-2 rounded transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-5 font-mono text-xs font-bold text-slate-400">
                        #{entry.rank}
                      </span>
                      <img
                        src={entry.avatarUrl}
                        alt={entry.username}
                        className="h-7 w-7 rounded border border-[#25334F]"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-medium text-white">
                          {entry.flagUrl && (
                            <img
                              src={entry.flagUrl}
                              alt={entry.countryName ?? 'Flag'}
                              className="h-3.5 w-5 rounded-sm object-cover"
                            />
                          )}
                          <span>{entry.username}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {entry.wins}W - {entry.losses}L
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-semibold text-blue-300">
                        {entry.rating}
                      </div>
                      <div className="text-[10px] uppercase text-slate-500">
                        {entry.tier}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Three Game Modes */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-white">Three Competitive Modes</h2>
          <p className="text-sm text-slate-400 mt-1">
            Each match randomly selects one mode for all five 20-second rounds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-6 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/15 text-blue-400 border border-blue-500/30">
              <Flag className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">Flag Roulette</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Study the displayed national flag and pinpoint the sovereign country on an
              interactive MapLibre world map. Lock in fastest for up to +50 bonus points.
            </p>
          </div>

          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-6 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-400 border border-emerald-500/30">
              <Globe2 className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">Country Hangman</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Race simultaneously on independent boards to uncover a hidden country name.
              Earn +10 per unique letter and +50 plus time bonuses for solving first.
            </p>
          </div>

          <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-6 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-600/15 text-amber-400 border border-amber-500/30">
              <MapPin className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">Border Battle</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Identify a country solely from its Natural Earth geographic border silhouette
              and choose the matching flag from four randomized sovereign options.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
