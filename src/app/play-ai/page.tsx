'use client';

import {
  ChevronDown,
  ChevronUp,
  Flag,
  Globe2,
  Keyboard,
  Map as MapIcon,
  RefreshCw,
  Shuffle,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { QuickPlayCard } from '@/components/auth/QuickPlayCard';
import { useAuth } from '@/components/providers/AuthProvider';
import { useSocket } from '@/components/providers/SocketProvider';
import { GameImage } from '@/components/ui/GameImage';
import { PixelIcon } from '@/components/ui/PixelIcon';
import type {
  BotCountryRecord,
  BotDifficulty,
  BotDifficultyProfile,
  BotIdentity,
  BotPersonalityProfile,
} from '@/shared/ai-types';
import { GAME_MODE_META } from '@/shared/constants';
import type { GameMode } from '@/shared/types';

interface Roster {
  identities: BotIdentity[];
  countries: BotCountryRecord[];
  difficulties: BotDifficultyProfile[];
  personalities: BotPersonalityProfile[];
  enabledModes: GameMode[];
}

const MODE_ICONS = {
  RANDOM: Shuffle,
  FLAG_ROULETTE: Flag,
  COUNTRY_HANGMAN: Keyboard,
  BORDER_BATTLE: MapIcon,
};

const MODE_THUMB: Record<GameMode, string> = {
  FLAG_ROULETTE: '/art/mode-flag-roulette.svg',
  COUNTRY_HANGMAN: '/art/mode-country-hangman.svg',
  BORDER_BATTLE: '/art/mode-border-battle.svg',
};

function pickRandomBot(
  identities: BotIdentity[],
  diff: BotDifficulty,
  excludeId?: string,
): BotIdentity | undefined {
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
  const [countryMode, setCountryMode] = useState<'match_card' | 'auto_weighted'>('match_card');
  const [preferredCountryIso3, setPreferredCountryIso3] = useState('');
  const [showAllBots, setShowAllBots] = useState(false);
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
    return (
      roster.identities.find((b) => b.id === botId) ?? pickRandomBot(roster.identities, difficulty)
    );
  }, [roster, botId, difficulty]);

  const personalityMeta = useMemo(() => {
    if (!roster || !bot) return undefined;
    return roster.personalities?.find((p) => p.key === bot.personality);
  }, [roster, bot]);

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
    try {
      sessionStorage.setItem('cc_requested_mode', mode);
    } catch {}

    const useManualCardFlag = countryMode === 'match_card' && Boolean(bot?.countryIso3);
    const res = await startAiMatch({
      mode,
      difficulty,
      randomizeBot: !bot,
      botId: bot?.id,
      countrySelectionMode: useManualCardFlag ? 'manual' : 'auto_weighted',
      botCountryIso3: useManualCardFlag ? bot?.countryIso3 : undefined,
      preferredCountryIso3:
        !useManualCardFlag && preferredCountryIso3 ? preferredCountryIso3 : undefined,
    });
    if (!res.ok) {
      setError(res.error || 'Match could not start');
      setStarting(false);
    }
  }

  const modes: Array<GameMode | 'RANDOM'> = ['RANDOM', ...new Set(roster?.enabledModes)];

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 space-y-5">
      <div className="text-center space-y-1">
        <h1 className="flex gap-3 items-center justify-center">
          <PixelIcon name="bot" />
          Play vs AI
        </h1>
        <p className="text-sm text-slate-300">
          Unranked solo practice · 5 rounds · 20s per challenge · Safe for your Elo
        </p>
      </div>

      {!user ? (
        <QuickPlayCard ctaLabel="Enter AI Arena" />
      ) : roster ? (
        <section className="rounded-2xl bg-[#11192B] p-4 sm:p-6 space-y-5 setup">
          {/* Game Mode Selection with Visual Artwork */}
          <fieldset>
            <legend>1. Choose Challenge Mode</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {modes.map((key) => {
                const Icon = MODE_ICONS[key];
                const selected = mode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setMode(key)}
                    className="!p-2.5 !items-stretch text-left transition-all"
                  >
                    {key === 'RANDOM' ? (
                      <div className="h-16 w-full rounded-lg border border-[#3a4784] bg-gradient-to-br from-indigo-900/80 to-purple-900/60 flex flex-col items-center justify-center gap-1">
                        <Sparkles className="h-5 w-5 text-amber-300" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                          Mystery Spin
                        </span>
                      </div>
                    ) : (
                      <img
                        src={MODE_THUMB[key]}
                        alt={GAME_MODE_META[key].label}
                        className="h-16 w-full rounded-lg object-cover border border-[#35437c]"
                      />
                    )}
                    <div className="mt-1.5 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-extrabold text-white">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                      <span>{key === 'RANDOM' ? 'Mystery' : GAME_MODE_META[key].label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-slate-300 text-xs sm:text-sm mt-2">
              {mode === 'RANDOM'
                ? 'Spins the roulette wheel before Round 1 to pick one mystery mode for all five rounds.'
                : GAME_MODE_META[mode].rules}
            </p>
          </fieldset>

          {/* Difficulty Selection */}
          <fieldset>
            <legend>2. Select Difficulty</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {roster.difficulties.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  aria-pressed={difficulty === d.key}
                  onClick={() => handleDifficultyChange(d.key)}
                  className="py-2.5"
                >
                  <span className="text-sm font-extrabold">{d.label}</span>
                  <small className="block">
                    ~{Math.round(d.targetAccuracyMin * 100)}–{Math.round(d.targetAccuracyMax * 100)}%
                    acc
                  </small>
                </button>
              ))}
            </div>
          </fieldset>

          {/* AI Opponent Card + Browser */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-base sm:text-lg font-extrabold text-white">
                3. Your AI Challenger
              </span>
              <button
                type="button"
                onClick={() => setShowAllBots((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#424b87] bg-[#121844] px-3 py-1.5 text-xs font-bold text-sky-300 hover:border-white"
              >
                <Users className="h-3.5 w-3.5" />
                {showAllBots ? 'Hide Roster' : `Browse All ${roster.identities.length}`}
                {showAllBots ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {bot && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-[#424b87] bg-[#121844] p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <GameImage
                    src={bot.avatarUrl}
                    alt={bot.username}
                    fallbackKind="avatar"
                    className="h-14 w-14 rounded-xl border border-[#4b589c] bg-[#0e1438] shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                        AI · {difficulty}
                      </span>
                      {personalityMeta && (
                        <span className="text-[11px] font-semibold text-amber-300">
                          {personalityMeta.label}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-base sm:text-lg font-extrabold text-white">
                      <GameImage
                        src={bot.flagUrl}
                        alt={bot.countryName}
                        className="h-4 w-6 rounded-sm border border-[#3a4379] bg-[#0b1129] shrink-0"
                      />
                      <span className="truncate">{bot.username}</span>
                    </div>
                    <div className="text-xs text-slate-300">
                      {countryMode === 'match_card' ? bot.countryName : 'Weighted Country Mix'} ·
                      Favors {GAME_MODE_META[bot.stats.favoriteMode].label} ·{' '}
                      {personalityMeta?.description}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReroll}
                  title="Randomize challenger"
                  aria-label="New random opponent"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#424b87] bg-[#1b2461] px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-white shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Randomize
                </button>
              </div>
            )}

            {/* Expandable 24-Challenger Grid */}
            {showAllBots && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto rounded-xl border border-[#323d73] bg-[#0d1233] p-2.5">
                {roster.identities.map((cand) => {
                  const chosen = bot?.id === cand.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => {
                        setBotId(cand.id);
                        setShowAllBots(false);
                      }}
                      className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                        chosen
                          ? 'border-amber-300 bg-indigo-700/50'
                          : 'border-[#2b3469] bg-[#131943] hover:border-slate-400'
                      }`}
                    >
                      <GameImage
                        src={cand.avatarUrl}
                        alt={cand.username}
                        fallbackKind="avatar"
                        className="h-8 w-8 rounded-lg shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-bold text-white truncate">
                          <img src={cand.flagUrl} alt="" className="h-3 w-4 rounded-sm shrink-0" />
                          <span className="truncate">{cand.username}</span>
                        </div>
                        <div className="text-[10px] text-slate-300 truncate">
                          {cand.countryName} · {cand.difficulty}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Country Assignment Option */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#323d73] bg-[#121844] p-3 space-y-1.5">
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <Globe2 className="h-3.5 w-3.5 text-sky-300" />
                  Opponent Flag Assignment
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCountryMode('match_card')}
                    className={`flex-1 rounded-md border px-2 py-1.5 font-bold ${
                      countryMode === 'match_card'
                        ? 'border-sky-400 bg-blue-600/30 text-white'
                        : 'border-[#334078] bg-[#0e1338] text-slate-300'
                    }`}
                  >
                    Use Card Flag
                  </button>
                  <button
                    type="button"
                    onClick={() => setCountryMode('auto_weighted')}
                    className={`flex-1 rounded-md border px-2 py-1.5 font-bold ${
                      countryMode === 'auto_weighted'
                        ? 'border-sky-400 bg-blue-600/30 text-white'
                        : 'border-[#334078] bg-[#0e1338] text-slate-300'
                    }`}
                  >
                    40/60 Auto Mix
                  </button>
                </div>
              </div>

              {countryMode === 'auto_weighted' && (
                <div className="rounded-xl border border-[#323d73] bg-[#121844] p-3">
                  <label htmlFor="ai-focus-country" className="block !text-xs font-bold text-slate-200">
                    Optional Region Context Country
                  </label>
                  <select
                    id="ai-focus-country"
                    value={preferredCountryIso3}
                    onChange={(e) => setPreferredCountryIso3(e.target.value)}
                    className="!mt-1 !p-1.5 !text-xs"
                  >
                    <option value="">Any Country (Random)</option>
                    {roster.countries.map((c) => (
                      <option key={c.iso3} value={c.iso3}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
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

          <Link href="/ai-history" className="block text-center text-sm underline text-slate-300 hover:text-white">
            View AI match history
          </Link>
        </section>
      ) : (
        !error && <p className="text-center text-slate-300">Loading challengers…</p>
      )}

      {error && (
        <p role="alert" className="text-center bg-rose-950 p-3 rounded-lg text-rose-200">
          {error}
        </p>
      )}
    </div>
  );
}
