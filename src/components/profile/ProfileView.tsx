'use client';

import { Flame, History, Smile, TrendingUp, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GAME_MODE_META } from '../../shared/constants';
import { buildProfileShareQuery, buildProfileShareText } from '../../shared/share';
import type { PlayerProfileData } from '../../shared/types';
import { QuickPlayCard } from '../auth/QuickPlayCard';
import { useAuth } from '../providers/AuthProvider';
import { ShareOnXButton } from '../ui/ShareOnXButton';
import { TierBadge } from '../ui/TierBadge';

export function ProfileView({ targetUsername }: { targetUsername?: string }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<PlayerProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [friendMsg, setFriendMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!targetUsername && !user) {
      setLoading(false);
      setProfile(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    const url = targetUsername
      ? `/api/profile?username=${encodeURIComponent(targetUsername)}`
      : '/api/profile';
    fetch(url, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error || 'Profile not found');
        }
        return res.json();
      })
      .then((data) => setProfile(data.profile))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [targetUsername, user?.id]);

  const handleAddFriend = async () => {
    if (!profile) return;
    setFriendMsg(null);
    const res = await fetch('/api/friends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: profile.username }),
    });
    const data = await res.json();
    setFriendMsg(res.ok ? 'Friend request sent!' : data.error || 'Unable to send request');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-400">
        Loading profile...
      </div>
    );
  }

  if (!targetUsername && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-white">Your Player Profile</h1>
          <p className="text-sm text-slate-400">
            No signup needed — enter your name to track your stats, Elo, and win streaks.
          </p>
        </div>
        <QuickPlayCard ctaLabel="Enter Profile" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-white">Player Profile Unavailable</h1>
        <p className="text-sm text-slate-400">{error || 'This player profile could not be found.'}</p>
        <Link
          href="/leaderboard"
          className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          View Leaderboard
        </Link>
      </div>
    );
  }

  const isOwn = user?.id === profile.id;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={profile.avatarUrl}
            alt={profile.username}
            className="h-20 w-20 rounded-2xl border border-[#25334F]"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              {profile.flagUrl && (
                <img
                  src={profile.flagUrl}
                  alt={profile.countryName ?? 'Flag'}
                  title={profile.countryName}
                  className="h-5 w-7 rounded-sm border border-[#25334F] object-cover"
                />
              )}
              <h1 className="text-2xl font-bold text-white">{profile.username}</h1>
              <TierBadge tier={profile.tier} />
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  isOwn
                    ? 'border border-blue-500/40 bg-blue-500/15 text-blue-300'
                    : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                {isOwn ? 'Your Profile' : 'Opponent Stats'}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400">
              <span className="text-blue-300 font-semibold">{profile.rating} Elo</span>
              <span>Global Rank {profile.globalRank ? `#${profile.globalRank}` : '—'}</span>
              <span>
                Joined {new Date(profile.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isOwn ? (
            <>
              <Link
                href="/emotes"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#25334F] bg-[#182238] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#22304d]"
              >
                <Smile className="h-3.5 w-3.5 text-amber-400" />
                Emote Deck
              </Link>
              <Link
                href="/history"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#25334F] bg-[#182238] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#22304d]"
              >
                <History className="h-3.5 w-3.5" />
                Match History
              </Link>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Edit Settings
              </Link>
              <ShareOnXButton
                compact
                sharePath={`/share?${buildProfileShareQuery({
                  username: profile.username,
                  rating: profile.rating,
                  tier: profile.tier,
                  wins: profile.wins,
                  losses: profile.losses,
                  winPercentage: profile.winPercentage,
                })}`}
                imagePath={`/api/og?${buildProfileShareQuery({
                  username: profile.username,
                  rating: profile.rating,
                  tier: profile.tier,
                  wins: profile.wins,
                  losses: profile.losses,
                  winPercentage: profile.winPercentage,
                })}`}
                text={buildProfileShareText({
                  username: profile.username,
                  rating: profile.rating,
                  tier: profile.tier,
                  wins: profile.wins,
                  losses: profile.losses,
                  winPercentage: profile.winPercentage,
                })}
              />
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {user && (
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#25334F] bg-[#182238] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#22304d]"
                >
                  My Profile ({user.username})
                </Link>
              )}
              {user && (
                <div className="text-right space-y-1">
                  <button
                    type="button"
                    onClick={() => void handleAddFriend()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add Friend
                  </button>
                  {friendMsg && <p className="text-[11px] text-slate-300">{friendMsg}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
          <div className="text-xs text-slate-400">Record (W / L / D)</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {profile.wins} / {profile.losses} / {profile.draws}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {profile.totalMatches} total matches
          </div>
        </div>

        <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
          <div className="text-xs text-slate-400">Win Percentage</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
            {profile.winPercentage}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Best score: {profile.highestScore}
          </div>
        </div>

        <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-amber-400" /> Win Streak
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {profile.currentWinStreak}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Best streak: {profile.bestWinStreak}
          </div>
        </div>

        <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4">
          <div className="text-xs text-slate-400">Favourite Mode</div>
          <div className="mt-1 text-base font-semibold text-white">
            {profile.favoriteGameMode
              ? GAME_MODE_META[profile.favoriteGameMode].label
              : 'Not enough data'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 font-mono">
            Week: {profile.weeklyScore} • Month: {profile.monthlyScore}
          </div>
        </div>
      </div>

      {/* Recent Rating History */}
      <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-400" />
            Recent Ranking History
          </h2>
          <span className="text-xs text-slate-400">Last {profile.ratingHistory.length} matches</span>
        </div>

        {profile.ratingHistory.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">
            No ranked match rating changes recorded yet.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.ratingHistory.map((h, idx) => (
              <div
                key={`${h.recordedAt}-${idx}`}
                className="rounded-lg border border-[#25334F] bg-[#0B111E] px-3 py-2 font-mono text-xs"
              >
                <div className="font-semibold text-white">{h.rating} Elo</div>
                <div className={h.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {h.delta >= 0 ? `+${h.delta}` : h.delta}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
