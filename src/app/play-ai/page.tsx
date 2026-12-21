'use client';

import { Bot, Check, Flag, Globe2, MapPin, Shuffle, Sparkles, Swords } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '../../components/providers/AuthProvider';
import { useSocket } from '../../components/providers/SocketProvider';
import type {
  BotCountryRecord,
  BotCountrySelectionMode,
  BotDifficulty,
  BotDifficultyProfile,
  BotIdentity,
  BotPersonalityProfile,
} from '../../shared/ai-types';
import type { GameMode } from '../../shared/types';

export default function PlayAiPage() {
  const { user, loading } = useAuth();
  const { connectionStatus, startAiMatch } = useSocket();
  const router = useRouter();

  const [identities, setIdentities] = useState<BotIdentity[]>([]);
  const [countries, setCountries] = useState<BotCountryRecord[]>([]);
  const [difficulties, setDifficulties] = useState<BotDifficultyProfile[]>([]);
  const [personalities, setPersonalities] = useState<Record<string, BotPersonalityProfile>>({});

  const [randomizeBot, setRandomizeBot] = useState(true);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [countryMode, setCountryMode] = useState<BotCountrySelectionMode>('auto_weighted');
  const [preferredCountryIso3, setPreferredCountryIso3] = useState<string>('');
  const [gameMode, setGameMode] = useState<'RANDOM' | GameMode>('RANDOM');

  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/ai/opponents', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setIdentities(data.identities ?? []);
        setCountries(data.countries ?? []);
        setDifficulties(data.difficulties ?? []);
        const pMap: Record<string, BotPersonalityProfile> = {};
        for (const p of data.personalities ?? []) {
          pMap[p.key] = p;
        }
        setPersonalities(pMap);
      });
  }, []);

  const handleSelectOpponent = (bot: BotIdentity) => {
    setRandomizeBot(false);
    setSelectedBotId(bot.id);
    setDifficulty(bot.difficulty);
  };

  const handleRandomize = () => {
    setRandomizeBot(true);
    setSelectedBotId(null);
  };

  const handleStartBattle = async () => {
    setError(null);
    setStarting(true);
    const res = await startAiMatch({
      randomizeBot,
      botId: !randomizeBot && selectedBotId ? selectedBotId : undefined,
      difficulty,
      countrySelectionMode: countryMode,
      preferredCountryIso3: preferredCountryIso3 || undefined,
      mode: gameMode,
    });
    setStarting(false);
    if (!res.ok || !res.matchId) {
      setError(res.error ?? 'Failed to start AI match');
      return;
    }
    router.push(`/match/${res.matchId}`);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-400">
        Loading AI Arena...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <Bot className="mx-auto h-10 w-10 text-emerald-400" />
        <h1 className="text-2xl font-bold text-white">Sign in to Battle AI Opponents</h1>
        <p className="text-sm text-slate-400">
          Your AI match scores and statistics are saved separately to your account.
        </p>
        <div className="flex justify-center gap-3">
          <Link
            href="/auth/login"
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign In
          </Link>
          <Link
            href="/auth/register"
            className="rounded-lg border border-[#25334F] bg-[#11192B] px-5 py-2.5 text-sm font-medium text-slate-200"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  const selectedBot = identities.find((b) => b.id === selectedBotId) ?? null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Bot className="h-4 w-4" /> Solo Arena • Unranked Practice
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-white">
            Play Against AI
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Select an AI personality, difficulty, country context, and game mode.
          </p>
        </div>

        <Link
          href="/ai-history"
          className="rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#182238] w-fit"
        >
          View AI Match History
        </Link>
      </div>

      {/* Battle Configuration Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Controls & Start */}
        <div className="lg:col-span-4 space-y-5">
          {/* Difficulty Selector */}
          <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">1. AI Difficulty</h2>
            <div className="grid grid-cols-2 gap-2">
              {(['easy', 'medium', 'hard', 'expert'] as const).map((lvl) => {
                const prof = difficulties.find((d) => d.key === lvl);
                const active = difficulty === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-[#25334F] bg-[#0B111E] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider">
                      {lvl}
                    </div>
                    {prof && (
                      <div className="mt-0.5 text-[11px] font-mono text-slate-400">
                        {Math.round(prof.targetAccuracyMin * 100)}–
                        {Math.round(prof.targetAccuracyMax * 100)}% acc
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Game Mode Selector */}
          <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">2. Game Mode</h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'RANDOM', label: 'Random Mode', icon: Shuffle },
                { key: 'FLAG_ROULETTE', label: 'Flag Roulette', icon: Flag },
                { key: 'COUNTRY_HANGMAN', label: 'Country Hangman', icon: Globe2 },
                { key: 'BORDER_BATTLE', label: 'Border Battle', icon: MapPin },
              ].map((m) => {
                const Icon = m.icon;
                const active = gameMode === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setGameMode(m.key as 'RANDOM' | GameMode)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all ${
                      active
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-[#25334F] bg-[#0B111E] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Country Selection */}
          <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">3. Opponent Country</h2>
            <div className="space-y-2">
              <select
                value={countryMode}
                onChange={(e) =>
                  setCountryMode(e.target.value as BotCountrySelectionMode)
                }
                className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="auto_weighted">
                  Auto Assign (40% Contextual / 60% Random)
                </option>
                <option value="random">Random Recognizable Country</option>
                <option value="manual">Manual Country Selection</option>
              </select>

              {countryMode !== 'random' && (
                <select
                  value={preferredCountryIso3}
                  onChange={(e) => setPreferredCountryIso3(e.target.value)}
                  className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">
                    {countryMode === 'manual'
                      ? 'Select specific country...'
                      : 'Optional: Your preferred country context'}
                  </option>
                  {countries.map((c) => (
                    <option key={c.iso3} value={c.iso3}>
                      {c.name} ({c.region})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Start Battle CTA */}
          <div className="rounded-2xl border border-[#25334F] bg-[#182238] p-5 space-y-3">
            <div className="text-xs text-slate-300">
              Opponent:{' '}
              <span className="font-semibold text-white">
                {randomizeBot
                  ? 'Random AI Challenger'
                  : selectedBot?.username ?? 'Selected AI'}
              </span>{' '}
              • <span className="uppercase font-mono">{difficulty}</span>
            </div>
            <button
              type="button"
              disabled={starting || connectionStatus !== 'connected'}
              onClick={() => void handleStartBattle()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Swords className="h-4 w-4" />
              {connectionStatus !== 'connected'
                ? 'Connecting...'
                : starting
                ? 'Launching Battle...'
                : 'Start Battle'}
            </button>
            {error && <p className="text-xs text-rose-300">{error}</p>}
          </div>
        </div>

        {/* Right: Random Card + 24 AI Opponents Grid */}
        <div className="lg:col-span-8 space-y-4">
          {/* Random AI Card */}
          <button
            type="button"
            onClick={handleRandomize}
            className={`w-full rounded-2xl border p-4 text-left transition-all flex items-center justify-between gap-4 ${
              randomizeBot
                ? 'border-blue-500 bg-blue-600/15 ring-1 ring-blue-500/40'
                : 'border-[#25334F] bg-[#11192B] hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-600/20 text-blue-300">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-white">
                    Random AI Opponent
                  </span>
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    AI
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Automatically selects a challenger and assigns a country using the
                  40/60 weighted regional system.
                </p>
              </div>
            </div>
            {randomizeBot && <Check className="h-5 w-5 text-blue-400 shrink-0" />}
          </button>

          {/* Individual AI Opponent Roster */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {identities.map((bot) => {
              const selected = !randomizeBot && selectedBotId === bot.id;
              const persLabel =
                personalities[bot.personality]?.label ?? bot.personality;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => handleSelectOpponent(bot)}
                  className={`rounded-xl border p-3.5 text-left transition-all space-y-2.5 ${
                    selected
                      ? 'border-blue-500 bg-blue-600/15 ring-1 ring-blue-500/40'
                      : 'border-[#25334F] bg-[#11192B] hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={bot.avatarUrl}
                        alt={bot.username}
                        className="h-10 w-10 rounded-lg border border-[#25334F] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-white">
                            {bot.username}
                          </span>
                          <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold uppercase text-emerald-300">
                            AI
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <img
                            src={bot.flagUrl}
                            alt={bot.countryName}
                            className="h-3 w-4 rounded-sm object-cover"
                          />
                          <span className="truncate">{bot.countryName}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] border-t border-[#25334F] pt-2">
                    <span className="text-slate-300 truncate">{persLabel}</span>
                    <span className="font-mono uppercase text-blue-300 shrink-0">
                      {bot.difficulty}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                    <span>
                      {bot.stats.wins}W-{bot.stats.losses}L
                    </span>
                    <span>{bot.responseSpeedProfile.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
