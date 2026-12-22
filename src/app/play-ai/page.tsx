'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { Flag, Shuffle, Map, Keyboard } from 'lucide-react';
import { QuickPlayCard } from '@/components/auth/QuickPlayCard';
import { useAuth } from '@/components/providers/AuthProvider';
import { useSocket } from '@/components/providers/SocketProvider';
import { PixelIcon } from '@/components/ui/PixelIcon';
import { GAME_MODE_META } from '@/shared/constants';
import type {
  BotCountryRecord,
  BotCountrySelectionMode,
  BotDifficulty,
  BotIdentity,
  BotDifficultyProfile,
} from '@/shared/ai-types';
import type { GameMode } from '@/shared/types';

interface Roster {
  identities: BotIdentity[];
  countries: BotCountryRecord[];
  difficulties: BotDifficultyProfile[];
  enabledModes: GameMode[];
}
const icons = {
  RANDOM: Shuffle,
  FLAG_ROULETTE: Flag,
  COUNTRY_HANGMAN: Keyboard,
  BORDER_BATTLE: Map,
};
export default function PlayAI() {
  const { user, loading } = useAuth();
  const { connectionStatus, startAiMatch } = useSocket();
  const [roster, setRoster] = useState<Roster>();
  const [mode, setMode] = useState<GameMode | 'RANDOM'>('RANDOM');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [botId, setBotId] = useState('');
  const [selection, setSelection] = useState<BotCountrySelectionMode>('auto_weighted');
  const [country, setCountry] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/ai/opponents')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setRoster)
      .catch(() => setError('Unable to load challengers. Refresh to retry.'));
  }, []);
  if (loading) return null;
  async function start() {
    setStarting(true);
    setError('');
    const res = await startAiMatch({
      mode,
      difficulty,
      randomizeBot: !botId,
      botId: botId || undefined,
      countrySelectionMode: selection,
      preferredCountryIso3: selection === 'random' ? undefined : country || undefined,
    });
    if (!res.ok) {
      setError(res.error || 'Match could not start');
      setStarting(false);
    }
  }
  const bot = roster?.identities.find((b) => b.id === botId);
  const modes: Array<GameMode | 'RANDOM'> = ['RANDOM', ...new Set(roster?.enabledModes)];
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 space-y-5">
      <div className="text-center">
        <h1 className="flex gap-3 items-center justify-center">
          <PixelIcon name="bot" />
          Play vs AI
        </h1>
        <p>Unranked practice · 5 rounds · 20 seconds each</p>
      </div>
      {!user ? (
        <QuickPlayCard ctaLabel="Choose a mode" />
      ) : roster ? (
        <section className="rounded-2xl bg-[#11192B] p-4 sm:p-6 space-y-5 setup">
          <fieldset>
            <legend>Game mode</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {modes.map((key) => {
                const Icon = icons[key];
                return (
                  <button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>
                    <Icon size={24} />
                    {key === 'RANDOM' ? 'Random' : GAME_MODE_META[key].label}
                  </button>
                );
              })}
            </div>
            <p className="text-slate-300 text-sm mt-2">
              {mode === 'RANDOM'
                ? 'One mystery mode for all five rounds.'
                : GAME_MODE_META[mode].rules}
            </p>
          </fieldset>
          <fieldset>
            <legend>Difficulty</legend>
            <div className="grid grid-cols-4 gap-1">
              {roster.difficulties.map((d) => (
                <button
                  key={d.key}
                  aria-pressed={difficulty === d.key}
                  onClick={() => setDifficulty(d.key)}
                >
                  {d.label}
                  <small className="hidden sm:block">
                    {Math.round(d.targetAccuracyMin * 100)}–{Math.round(d.targetAccuracyMax * 100)}%
                  </small>
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block">
            Opponent
            <select
              value={botId}
              onChange={(e) => {
                setBotId(e.target.value);
                const b = roster.identities.find((x) => x.id === e.target.value);
                if (b) setDifficulty(b.difficulty);
              }}
            >
              <option value="">Random challenger</option>
              {roster.identities.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.username} · {b.personality.toLowerCase().replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          {bot && (
            <p className="flex items-center gap-2">
              <img width="32" src={bot.avatarUrl} alt="" />
              {bot.username} · Favors {GAME_MODE_META[bot.stats.favoriteMode].label}
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-blue-200">Opponent country</summary>
            <select
              aria-label="Country assignment"
              value={selection}
              onChange={(e) => setSelection(e.target.value as BotCountrySelectionMode)}
            >
              <option value="auto_weighted">Auto · regional preference</option>
              <option value="random">Random</option>
              <option value="manual">Choose a country</option>
            </select>
            {selection !== 'random' && (
              <select
                aria-label="Country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              >
                <option value="">
                  {selection === 'manual' ? 'Choose a country' : 'No preference'}
                </option>
                {roster.countries.map((c) => (
                  <option key={c.iso3} value={c.iso3}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </details>
          {selection === 'manual' && !country && <p>Choose an opponent country to start.</p>}
          <button
            className="arcade swords mx-auto w-full max-w-sm"
            onClick={start}
            disabled={
              starting || connectionStatus !== 'connected' || (selection === 'manual' && !country)
            }
          >
            <PixelIcon name="swords" />
            {starting
              ? 'Starting…'
              : connectionStatus !== 'connected'
                ? 'Connecting…'
                : 'Start Battle'}
            <i />
          </button>
          <Link href="/ai-history" className="block text-center underline">
            AI match history
          </Link>
        </section>
      ) : (
        !error && <p>Loading challengers…</p>
      )}
      {error && (
        <p role="alert" className="text-center bg-rose-950 p-3 rounded-lg">
          {error}
        </p>
      )}
    </div>
  );
}
