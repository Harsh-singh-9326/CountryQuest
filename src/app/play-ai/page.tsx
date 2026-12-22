'use client';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Flag, Shuffle, Map, Keyboard, RefreshCw } from 'lucide-react';
import { QuickPlayCard } from '@/components/auth/QuickPlayCard';
import { useAuth } from '@/components/providers/AuthProvider';
import { useSocket } from '@/components/providers/SocketProvider';
import { PixelIcon } from '@/components/ui/PixelIcon';
import { GAME_MODE_META } from '@/shared/constants';
import type {
  BotCountryRecord,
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

function pickRandomBot(identities: BotIdentity[], diff: BotDifficulty, excludeId?: string): BotIdentity | undefined {
  if (identities.length === 0) return undefined;
  const matching = identities.filter((b) => b.difficulty === diff && b.id !== excludeId);
  const pool = matching.length > 0 ? matching : identities.filter((b) => b.id !== excludeId);
  const list = pool.length > 0 ? pool : identities;
  return list[Math.floor(Math.random() * list.length)];
}

export default function PlayAI() {
  const { user, loading } = useAuth();
  const { connectionStatus, startAiMatch } = useSocket();
  const [roster, setRoster] = useState<Roster>();
  const [mode, setMode] = useState<GameMode | 'RANDOM'>('RANDOM');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [botId, setBotId] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/ai/opponents')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data: Roster) => {
        setRoster(data);
        const initial = pickRandomBot(data.identities, 'medium');
        if (initial) setBotId(initial.id);
      })
      .catch(() => setError('Unable to load challengers. Refresh to retry.'));
  }, []);

  const bot = useMemo(() => {
    if (!roster) return undefined;
    return roster.identities.find((b) => b.id === botId) ?? pickRandomBot(roster.identities, difficulty);
  }, [roster, botId, difficulty]);

  if (loading) return null;

  function handleDifficultyChange(nextDiff: BotDifficulty) {
    setDifficulty(nextDiff);
    if (roster) {
      const nextBot = pickRandomBot(roster.identities, nextDiff);
      if (nextBot) setBotId(nextBot.id);
    }
  }

  function handleReroll() {
    if (!roster) return;
    const nextBot = pickRandomBot(roster.identities, difficulty, bot?.id);
    if (nextBot) setBotId(nextBot.id);
  }

  async function start() {
    setStarting(true);
    setError('');
    const res = await startAiMatch({
      mode,
      difficulty,
      randomizeBot: !bot,
      botId: bot?.id,
      countrySelectionMode: 'auto_weighted',
    });
    if (!res.ok) {
      setError(res.error || 'Match could not start');
      setStarting(false);
    }
  }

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
                ? 'Spins a mystery mode for all five rounds.'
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
                  onClick={() => handleDifficultyChange(d.key)}
                >
                  {d.label}
                  <small className="hidden sm:block">
                    {Math.round(d.targetAccuracyMin * 100)}–{Math.round(d.targetAccuracyMax * 100)}%
                  </small>
                </button>
              ))}
            </div>
          </fieldset>

          {bot && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#424b87] bg-[#121844] p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <img src={bot.avatarUrl} alt="" className="h-12 w-12 rounded-lg shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wider text-emerald-300 font-bold">
                    Matched AI Opponent
                  </div>
                  <div className="flex items-center gap-1.5 text-base font-extrabold text-white truncate">
                    <img src={bot.flagUrl} alt={bot.countryName} className="h-3.5 w-5 rounded-sm object-cover shrink-0" />
                    <span className="truncate">{bot.username}</span>
                  </div>
                  <div className="text-xs text-slate-300">
                    {bot.countryName} · Favors {GAME_MODE_META[bot.stats.favoriteMode].label}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleReroll}
                title="Match a different random opponent"
                aria-label="New random opponent"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#424b87] bg-[#1b2461] px-3 py-2 text-xs font-bold text-slate-200 hover:border-white shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reroll
              </button>
            </div>
          )}

          <button
            className="arcade swords mx-auto w-full max-w-sm"
            onClick={start}
            disabled={starting || connectionStatus !== 'connected'}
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
