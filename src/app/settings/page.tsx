'use client';

import { Check, Settings, Trash2, UserCheck, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { useAuth } from '../../components/providers/AuthProvider';

const AVATARS = [
  '/avatars/globe.svg',
  '/avatars/compass.svg',
  '/avatars/atlas.svg',
  '/avatars/peak.svg',
  '/avatars/ocean.svg',
  '/avatars/meridian.svg',
];

interface FriendshipItem {
  id: string;
  status: 'pending' | 'accepted' | 'blocked';
  friendId: string;
  friendUsername: string;
  friendAvatarUrl: string;
  friendRating: number;
  direction: 'incoming' | 'outgoing';
}

export default function SettingsPage() {
  const { user, settings, refreshUser, loading } = useAuth();
  const [avatarUrl, setAvatarUrl] = useState('/avatars/globe.svg');
  const [countryIso2, setCountryIso2] = useState('');
  const [countries, setCountries] = useState<Array<{ iso2: string; name: string }>>([]);
  const [preferredRegion, setPreferredRegion] = useState('global');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [friendInput, setFriendInput] = useState('');
  const [friendMsg, setFriendMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setAvatarUrl(settings.avatarUrl);
      setCountryIso2(settings.countryIso2 ?? '');
      setPreferredRegion(settings.preferredRegion);
      setSoundEnabled(settings.soundEnabled);
      setAnimationsEnabled(settings.animationsEnabled);
    }
  }, [settings]);

  useEffect(() => {
    fetch('/api/countries', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((d) => setCountries(d.countries ?? []))
      .catch(() => {});
  }, []);

  const loadFriends = () => {
    if (!user) return;
    fetch('/api/friends', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { friendships: [] }))
      .then((d) => setFriends(d.friendships ?? []));
  };

  useEffect(() => {
    loadFriends();
  }, [user?.id]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        avatarUrl,
        ...(countryIso2 ? { countryIso2 } : {}),
        preferredRegion,
        soundEnabled,
        animationsEnabled,
      }),
    });
    setSaving(false);
    if (res.ok) {
      await refreshUser();
      setSaveMsg('Settings saved.');
    } else {
      const d = await res.json().catch(() => ({}));
      setSaveMsg(d.error || 'Failed to save settings');
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendInput.trim()) return;
    setFriendMsg(null);
    const res = await fetch('/api/friends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: friendInput.trim() }),
    });
    const d = await res.json();
    if (res.ok) {
      setFriendInput('');
      setFriends(d.friendships ?? []);
      setFriendMsg('Friend request sent.');
    } else {
      setFriendMsg(d.error || 'Unable to send request');
    }
  };

  const handleFriendAction = async (
    friendshipId: string,
    action: 'accept' | 'decline' | 'remove',
  ) => {
    const res = await fetch('/api/friends', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ friendshipId, action }),
    });
    if (res.ok) {
      const d = await res.json();
      setFriends(d.friendships ?? []);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-400">Loading settings...</div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-white">Settings & Friends</h1>
          <p className="text-sm text-slate-400">
            No signup needed — enter your name to customize your flag, avatar, and friends list.
          </p>
        </div>
        <QuickPlayCard ctaLabel="Continue" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex items-center gap-2.5">
        <Settings className="h-6 w-6 text-blue-400" />
        <h1 className="text-2xl font-bold text-white">Settings & Friends</h1>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 space-y-5"
      >
        <h2 className="text-base font-semibold text-white">Player Preferences</h2>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-2">Profile Avatar</label>
          <div className="flex flex-wrap gap-2.5">
            {AVATARS.map((av) => (
              <button
                key={av}
                type="button"
                onClick={() => setAvatarUrl(av)}
                className={`rounded-xl border p-1.5 transition-all ${
                  avatarUrl === av
                    ? 'border-blue-500 bg-blue-500/20 ring-2 ring-blue-500/40'
                    : 'border-[#25334F] bg-[#0B111E] hover:border-slate-500'
                }`}
              >
                <img src={av} alt="Avatar" className="h-10 w-10 rounded-lg" />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Country Flag</label>
          <select
            value={countryIso2}
            onChange={(e) => setCountryIso2(e.target.value)}
            className="w-full sm:w-64 rounded-lg border border-[#25334F] bg-[#0B111E] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          >
            <option value="">Auto-detected</option>
            {countries.map((c) => (
              <option key={c.iso2} value={c.iso2}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Preferred Matchmaking Region
          </label>
          <select
            value={preferredRegion}
            onChange={(e) => setPreferredRegion(e.target.value)}
            className="w-full sm:w-64 rounded-lg border border-[#25334F] bg-[#0B111E] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          >
            <option value="global">Global (Fastest Match)</option>
            <option value="europe">Europe</option>
            <option value="americas">Americas</option>
            <option value="asia">Asia</option>
            <option value="africa">Africa</option>
            <option value="oceania">Oceania</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-5">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[#25334F] bg-[#0B111E] text-blue-600"
            />
            Enable UI sound cues
          </label>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={animationsEnabled}
              onChange={(e) => setAnimationsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[#25334F] bg-[#0B111E] text-blue-600"
            />
            Enable smooth round transitions
          </label>
        </div>

        <div className="flex items-center gap-4 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
          {saveMsg && <span className="text-xs text-emerald-400">{saveMsg}</span>}
        </div>
      </form>

      {/* Friends Management */}
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-400" />
            Friends & Rivals
          </h2>
          <Link
            href="/leaderboard?period=friends"
            className="text-xs text-blue-400 hover:text-blue-300"
          >
            Friends Leaderboard
          </Link>
        </div>

        <form onSubmit={handleAddFriend} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={friendInput}
            onChange={(e) => setFriendInput(e.target.value)}
            placeholder="Add friend by exact username..."
            className="min-w-0 flex-1 rounded-lg border border-[#25334F] bg-[#0B111E] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            <UserPlus className="h-4 w-4" />
            Send Request
          </button>
        </form>

        {friendMsg && <p className="text-xs text-slate-300">{friendMsg}</p>}

        {friends.length === 0 ? (
          <p className="text-sm text-slate-400">
            No friends added yet. Add players by username to compare rankings.
          </p>
        ) : (
          <div className="divide-y divide-[#25334F] rounded-xl border border-[#25334F] bg-[#0B111E]">
            {friends.map((f) => (
              <div
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <Link
                  href={`/profile/${f.friendUsername}`}
                  className="flex items-center gap-3 hover:underline"
                >
                  <img
                    src={f.friendAvatarUrl}
                    alt={f.friendUsername}
                    className="h-8 w-8 rounded border border-[#25334F]"
                  />
                  <div>
                    <div className="text-sm font-medium text-white">{f.friendUsername}</div>
                    <div className="text-xs font-mono text-slate-400">
                      {f.friendRating} Elo •{' '}
                      {f.status === 'accepted'
                        ? 'Friends'
                        : f.direction === 'incoming'
                          ? 'Incoming Request'
                          : 'Pending'}
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-2">
                  {f.status === 'pending' && f.direction === 'incoming' && (
                    <button
                      type="button"
                      onClick={() => void handleFriendAction(f.id, 'accept')}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </button>
                  )}
                  {f.status === 'accepted' && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400 mr-2">
                      <UserCheck className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void handleFriendAction(f.id, f.status === 'pending' ? 'decline' : 'remove')
                    }
                    className="rounded p-1.5 text-slate-400 hover:bg-[#182238] hover:text-rose-400"
                    aria-label="Remove friend"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
