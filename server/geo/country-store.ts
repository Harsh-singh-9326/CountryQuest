import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BorderBattleChoice,
  CountryRecord,
  GameMode,
  SilhouetteGeometry,
} from '../../src/shared/types.js';

let cachedCountries: CountryRecord[] | null = null;
let cachedSilhouettes: Record<string, SilhouetteGeometry> | null = null;

function resolveDataFile(filename: string): string {
  return path.resolve(process.cwd(), 'data', filename);
}

export function getAllCountries(): CountryRecord[] {
  if (!cachedCountries) {
    const raw = fs.readFileSync(resolveDataFile('countries.json'), 'utf8');
    cachedCountries = JSON.parse(raw) as CountryRecord[];
  }
  return cachedCountries;
}

export function getCountryByIso3(iso3: string): CountryRecord | undefined {
  const upper = iso3.trim().toUpperCase();
  return getAllCountries().find((c) => c.iso3 === upper);
}

export function getSilhouetteByIso3(iso3: string): SilhouetteGeometry | undefined {
  if (!cachedSilhouettes) {
    const raw = fs.readFileSync(resolveDataFile('silhouettes.json'), 'utf8');
    cachedSilhouettes = JSON.parse(raw) as Record<string, SilhouetteGeometry>;
  }
  return cachedSilhouettes[iso3.trim().toUpperCase()];
}

export function getEligibleCountriesForMode(mode: GameMode): CountryRecord[] {
  const all = getAllCountries();
  switch (mode) {
    case 'FLAG_ROULETTE':
      return all.filter((c) => c.eligibleFlagRoulette);
    case 'COUNTRY_HANGMAN':
      return all.filter((c) => c.eligibleCountryHangman);
    case 'BORDER_BATTLE':
      return all.filter((c) => c.eligibleBorderBattle && Boolean(getSilhouetteByIso3(c.iso3)));
  }
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickChallengeCountries(mode: GameMode, count: number): CountryRecord[] {
  const pool = getEligibleCountriesForMode(mode);
  if (pool.length < count) {
    throw new Error(`Insufficient eligible countries for mode ${mode}: ${pool.length}`);
  }
  return shuffleArray(pool).slice(0, count);
}

export interface ServerBorderChoice extends BorderBattleChoice {
  iso3: string;
  isCorrect: boolean;
}

/**
 * Generates 4 unambiguous randomized flag choices for Border Battle:
 * - Includes the correct country and 3 distinct sovereign distractors.
 * - Prefers distractors from different or varied shapes while ensuring zero duplicate flags.
 * - Uses opaque random choiceIds so client state cannot infer the correct country.
 */
export function generateBorderBattleChoices(target: CountryRecord): ServerBorderChoice[] {
  const pool = getEligibleCountriesForMode('FLAG_ROULETTE').filter(
    (c) => c.iso3 !== target.iso3 && c.flagUrl !== target.flagUrl,
  );

  // Mix 2 same-region distractors (if available) + 1 global distractor for fair challenge
  const sameRegion = shuffleArray(pool.filter((c) => c.region === target.region));
  const otherRegion = shuffleArray(pool.filter((c) => c.region !== target.region));

  const distractors: CountryRecord[] = [];
  for (const c of sameRegion) {
    if (distractors.length >= 2) break;
    distractors.push(c);
  }
  for (const c of otherRegion) {
    if (distractors.length >= 3) break;
    if (!distractors.some((d) => d.iso3 === c.iso3)) {
      distractors.push(c);
    }
  }
  for (const c of shuffleArray(pool)) {
    if (distractors.length >= 3) break;
    if (!distractors.some((d) => d.iso3 === c.iso3)) {
      distractors.push(c);
    }
  }

  const combined: ServerBorderChoice[] = [target, ...distractors].map((c) => ({
    choiceId: crypto.randomUUID(),
    flagUrl: c.flagUrl,
    iso3: c.iso3,
    isCorrect: c.iso3 === target.iso3,
  }));

  return shuffleArray(combined);
}

/**
 * Deterministic daily challenge country & mode selection based on UTC YYYY-MM-DD date string.
 */
export function deterministicDailySeed(dateKey: string): {
  mode: GameMode;
  country: CountryRecord;
  choices: ServerBorderChoice[] | null;
} {
  const hash = crypto.createHash('sha256').update(`daily:${dateKey}`).digest();
  const modes: GameMode[] = ['FLAG_ROULETTE', 'COUNTRY_HANGMAN', 'BORDER_BATTLE'];
  const mode = modes[hash[0] % modes.length];
  const pool = getEligibleCountriesForMode(mode);
  const idx = hash.readUInt32BE(1) % pool.length;
  const country = pool[idx];

  if (mode === 'BORDER_BATTLE') {
    // Deterministic distractors based on hash
    const others = getEligibleCountriesForMode('FLAG_ROULETTE').filter(
      (c) => c.iso3 !== country.iso3,
    );
    const d1 = others[hash.readUInt32BE(5) % others.length];
    const d2 = others[(hash.readUInt32BE(9) + 1) % others.length];
    const d3 = others[(hash.readUInt32BE(13) + 2) % others.length];
    const unique = [country, d1, d2, d3].filter(
      (item, pos, arr) => arr.findIndex((x) => x.iso3 === item.iso3) === pos,
    );
    let cursor = 0;
    while (unique.length < 4) {
      const candidate = others[cursor++];
      if (!unique.some((x) => x.iso3 === candidate.iso3)) unique.push(candidate);
    }
    const orderIdx = hash[17] % 4;
    const rotated = [...unique.slice(orderIdx), ...unique.slice(0, orderIdx)];
    const choices: ServerBorderChoice[] = rotated.map((c, i) => ({
      choiceId: crypto
        .createHash('sha256')
        .update(`daily-choice:${dateKey}:${i}:${c.iso3}`)
        .digest('hex')
        .slice(0, 16),
      flagUrl: c.flagUrl,
      iso3: c.iso3,
      isCorrect: c.iso3 === country.iso3,
    }));
    return { mode, country, choices };
  }

  return { mode, country, choices: null };
}

// Avoid putting an ISO code in the flag prompt's URL or top-level SVG id.
const flagCache = new Map<string, string>();
export function challengeFlag(url: string) {
  if (!/^\/flags\/[a-z]{2}\.svg$/.test(url)) throw new Error('Invalid flag path');
  if (!flagCache.has(url)) {
    const svg = fs
      .readFileSync(path.join(process.cwd(), 'public', url), 'utf8')
      .replace(/id="flag-icons-[a-z]+"/, '');
    flagCache.set(url, 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'));
  }
  return flagCache.get(url)!;
}
