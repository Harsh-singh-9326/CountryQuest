import type {
  BotCountryRecord,
  BotCountrySelectionMode,
} from '../../src/shared/ai-types.js';
import { getBotConfig } from './bot-config.js';

export interface BotCountrySelectionOptions {
  mode?: BotCountrySelectionMode;
  /** Optional explicit anchor country ISO3 selected by player (or bot's own country context) */
  anchorCountryIso3?: string;
  /** Explicit country ISO3 when mode === 'manual' */
  manualCountryIso3?: string;
  /** Recent bot countries to avoid repetition */
  recentIso3s?: string[];
  rng?: () => number;
}

export interface BotCountrySelectionResult {
  country: BotCountryRecord;
  strategyUsed: 'manual' | 'associated' | 'random';
}

const globalRecentHistory: string[] = [];

export function getCuratedBotCountries(): BotCountryRecord[] {
  return getBotConfig().countries;
}

export function getBotCountryByIso3(iso3: string): BotCountryRecord | undefined {
  const upper = iso3.trim().toUpperCase();
  return getBotConfig().countries.find((c) => c.iso3 === upper);
}

function recordRecentCountry(iso3: string, limit: number): void {
  if (limit <= 0) return;
  globalRecentHistory.push(iso3);
  while (globalRecentHistory.length > limit) {
    globalRecentHistory.shift();
  }
}

export function clearRecentBotCountryHistory(): void {
  globalRecentHistory.length = 0;
}

/**
 * Selects a country strictly from the curated 40-country pool using:
 * - 'manual': uses manualCountryIso3 if valid in pool
 * - 'random': uniform recognizable random selection excluding recent repeats
 * - 'auto_weighted': 40% contextual association (if anchorCountryIso3 has in-pool associations) / 60% random
 */
export function selectBotCountry(
  options: BotCountrySelectionOptions = {}
): BotCountrySelectionResult {
  const cfg = getBotConfig();
  const pool = cfg.countries;
  const poolMap = new Map(pool.map((c) => [c.iso3, c]));
  const rng = options.rng ?? Math.random;
  const mode = options.mode ?? 'auto_weighted';
  const recentSet = new Set(options.recentIso3s ?? globalRecentHistory);

  if (mode === 'manual' && options.manualCountryIso3) {
    const chosen = poolMap.get(options.manualCountryIso3.toUpperCase());
    if (chosen) {
      if (!options.recentIso3s) {
        recordRecentCountry(chosen.iso3, cfg.countrySelection.recentHistoryLimit);
      }
      return { country: chosen, strategyUsed: 'manual' };
    }
  }

  const pickNonRepeating = (candidates: BotCountryRecord[]): BotCountryRecord => {
    const fresh = candidates.filter((c) => !recentSet.has(c.iso3));
    const active = fresh.length > 0 ? fresh : candidates;
    const idx = Math.floor(rng() * active.length) % active.length;
    return active[idx];
  };

  if (mode === 'auto_weighted' && options.anchorCountryIso3) {
    const anchorUpper = options.anchorCountryIso3.toUpperCase();
    const rawAssoc = cfg.associations[anchorUpper] ?? [];
    const validAssoc = rawAssoc
      .map((iso3) => poolMap.get(iso3.toUpperCase()))
      .filter((c): c is BotCountryRecord => Boolean(c));

    const totalWeight =
      cfg.countrySelection.associationWeight + cfg.countrySelection.randomWeight;
    const assocThreshold =
      totalWeight > 0 ? cfg.countrySelection.associationWeight / totalWeight : 0.4;

    if (validAssoc.length > 0 && rng() < assocThreshold) {
      const chosen = pickNonRepeating(validAssoc);
      if (!options.recentIso3s) {
        recordRecentCountry(chosen.iso3, cfg.countrySelection.recentHistoryLimit);
      }
      return { country: chosen, strategyUsed: 'associated' };
    }
  }

  const randomCandidates = options.anchorCountryIso3
    ? pool.filter((c) => c.iso3 !== options.anchorCountryIso3!.toUpperCase())
    : pool;
  const chosen = pickNonRepeating(randomCandidates.length > 0 ? randomCandidates : pool);
  if (!options.recentIso3s) {
    recordRecentCountry(chosen.iso3, cfg.countrySelection.recentHistoryLimit);
  }
  return { country: chosen, strategyUsed: 'random' };
}
