import crypto from 'node:crypto';
import type {
  BotCountrySelectionMode,
  BotDifficulty,
  BotIdentity,
  BotPersonality,
} from '../../src/shared/ai-types.js';
import type { GameMode } from '../../src/shared/types.js';
import { getBotConfig, type BotIdentityBlueprint } from './bot-config.js';
import {
  getBotCountryByIso3,
  selectBotCountry,
} from './bot-country-selection.js';
import { BOT_DIFFICULTIES, getDifficultyProfile } from './bot-difficulty.js';
import { BOT_PERSONALITIES, getPersonalityProfile } from './bot-personalities.js';

const NAME_PREFIXES = [
  'Atlas',
  'Geo',
  'Map',
  'Flag',
  'World',
  'Terra',
  'Border',
  'Globe',
  'Compass',
  'Meridian',
  'Horizon',
  'Summit',
];

const NAME_SUFFIXES = [
  'Hunter',
  'Ninja',
  'Master',
  'Storm',
  'Walker',
  'Knight',
  'Fox',
  'Rider',
  'Wizard',
  'Explorer',
  'Scout',
  'Falcon',
  'Wolf',
  'Sage',
  'Ace',
];

const AVATAR_POOL = [
  '/avatars/globe.svg',
  '/avatars/compass.svg',
  '/avatars/atlas.svg',
  '/avatars/peak.svg',
  '/avatars/ocean.svg',
  '/avatars/meridian.svg',
];

function seededStatsFromId(id: string, difficulty: BotDifficulty) {
  const hash = crypto.createHash('sha256').update(id).digest();
  const baseMatches = 40 + (hash[0] % 180);
  const winRate =
    difficulty === 'expert'
      ? 0.72
      : difficulty === 'hard'
      ? 0.62
      : difficulty === 'medium'
      ? 0.51
      : 0.39;
  const wins = Math.round(baseMatches * (winRate + ((hash[1] % 11) - 5) / 100));
  const losses = Math.max(0, baseMatches - wins);
  return { matchesPlayed: baseMatches, wins, losses };
}

function hydrateBlueprint(
  bp: BotIdentityBlueprint,
  overrideDifficulty?: BotDifficulty,
  countryOverride?: { iso3: string; iso2: string; name: string; flagUrl: string }
): BotIdentity {
  const difficulty = overrideDifficulty ?? bp.difficulty;
  const diffProfile = getDifficultyProfile(difficulty);
  const persProfile = getPersonalityProfile(bp.personality);

  const country =
    countryOverride ??
    getBotCountryByIso3(bp.defaultCountryIso3) ??
    selectBotCountry({ mode: 'random' }).country;

  const minMs = Math.round(diffProfile.responseMinMs * persProfile.speedMultiplier);
  const maxMs = Math.round(diffProfile.responseMaxMs * persProfile.speedMultiplier);
  const stats = seededStatsFromId(bp.id, difficulty);

  return {
    id: bp.id,
    username: bp.username,
    avatarUrl: bp.avatarUrl,
    countryIso3: country.iso3,
    countryIso2: country.iso2,
    countryName: country.name,
    flagUrl: country.flagUrl,
    difficulty,
    personality: bp.personality,
    responseSpeedProfile: {
      minMs,
      maxMs,
      label: `${(minMs / 1000).toFixed(1)}s–${(maxMs / 1000).toFixed(1)}s`,
    },
    accuracyProfile: {
      targetMin: Math.round(diffProfile.targetAccuracyMin * 100),
      targetMax: Math.round(diffProfile.targetAccuracyMax * 100),
      label: `${Math.round(diffProfile.targetAccuracyMin * 100)}–${Math.round(
        diffProfile.targetAccuracyMax * 100
      )}%`,
    },
    stats: {
      ...stats,
      favoriteMode: bp.favoriteMode,
    },
    isAi: true,
  };
}

export function listBotIdentities(): BotIdentity[] {
  const cfg = getBotConfig();
  return cfg.identities.map((bp) => hydrateBlueprint(bp));
}

export function getBotIdentityById(
  botId: string,
  options?: {
    difficulty?: BotDifficulty;
    countrySelectionMode?: BotCountrySelectionMode;
    preferredCountryIso3?: string;
    botCountryIso3?: string;
    rng?: () => number;
  }
): BotIdentity | null {
  const cfg = getBotConfig();
  const bp = cfg.identities.find((i) => i.id === botId);
  if (!bp) return null;

  let country = getBotCountryByIso3(bp.defaultCountryIso3);
  if (options?.botCountryIso3) {
    country = getBotCountryByIso3(options.botCountryIso3) ?? country;
  } else if (options?.countrySelectionMode) {
    country = selectBotCountry({
      mode: options.countrySelectionMode,
      anchorCountryIso3: options.preferredCountryIso3 ?? bp.defaultCountryIso3,
      manualCountryIso3: options.preferredCountryIso3,
      rng: options.rng,
    }).country;
  }

  return hydrateBlueprint(bp, options?.difficulty, country);
}

export function generateRandomBotIdentity(options?: {
  difficulty?: BotDifficulty;
  personality?: BotPersonality;
  countrySelectionMode?: BotCountrySelectionMode;
  preferredCountryIso3?: string;
  botCountryIso3?: string;
  excludeCountryIso3s?: string[];
  useProceduralName?: boolean;
  rng?: () => number;
}): BotIdentity {
  const rng = options?.rng ?? Math.random;
  const cfg = getBotConfig();

  const difficulty =
    options?.difficulty ??
    BOT_DIFFICULTIES[Math.floor(rng() * BOT_DIFFICULTIES.length) % BOT_DIFFICULTIES.length];

  if (!options?.useProceduralName && cfg.identities.length > 0 && rng() < 0.7) {
    const bp = cfg.identities[Math.floor(rng() * cfg.identities.length) % cfg.identities.length];
    const selectedCountry = options?.botCountryIso3
      ? getBotCountryByIso3(options.botCountryIso3) ??
        selectBotCountry({ mode: 'random', excludeIso3s: options?.excludeCountryIso3s, rng }).country
      : selectBotCountry({
          mode: options?.countrySelectionMode ?? 'auto_weighted',
          anchorCountryIso3: options?.preferredCountryIso3 ?? bp.defaultCountryIso3,
          manualCountryIso3: options?.preferredCountryIso3,
          excludeIso3s: options?.excludeCountryIso3s,
          rng,
        }).country;

    return hydrateBlueprint(bp, difficulty, selectedCountry);
  }

  const existingNames = new Set(cfg.identities.map((i) => i.username.toLowerCase()));
  let username = 'AtlasExplorer';
  for (let attempt = 0; attempt < 20; attempt++) {
    const p = NAME_PREFIXES[Math.floor(rng() * NAME_PREFIXES.length) % NAME_PREFIXES.length];
    const s = NAME_SUFFIXES[Math.floor(rng() * NAME_SUFFIXES.length) % NAME_SUFFIXES.length];
    const candidate = `${p}${s}`;
    if (!existingNames.has(candidate.toLowerCase())) {
      username = candidate;
      break;
    }
  }

  const personality =
    options?.personality ??
    BOT_PERSONALITIES[Math.floor(rng() * BOT_PERSONALITIES.length) % BOT_PERSONALITIES.length];
  const avatarUrl =
    AVATAR_POOL[Math.floor(rng() * AVATAR_POOL.length) % AVATAR_POOL.length];
  const modes: GameMode[] = cfg.enabledModes;
  const favoriteMode = modes[Math.floor(rng() * modes.length) % modes.length];

  const country = options?.botCountryIso3
    ? getBotCountryByIso3(options.botCountryIso3) ??
      selectBotCountry({ mode: 'random', excludeIso3s: options?.excludeCountryIso3s, rng }).country
    : selectBotCountry({
        mode: options?.countrySelectionMode ?? 'auto_weighted',
        anchorCountryIso3: options?.preferredCountryIso3,
        manualCountryIso3: options?.preferredCountryIso3,
        excludeIso3s: options?.excludeCountryIso3s,
        rng,
      }).country;

  const id = `bot-gen-${username.toLowerCase()}-${Math.floor(rng() * 10000)}`;
  return hydrateBlueprint(
    {
      id,
      username,
      avatarUrl,
      defaultCountryIso3: country.iso3,
      difficulty,
      personality,
      favoriteMode,
    },
    difficulty,
    country
  );
}
