import { GAME_MODE_META } from './constants.js';
import type { GameMode } from './types.js';

export const X_CHAR_LIMIT = 280;
/** X counts every t.co URL as 23 chars; reserve 26 for spacing + safety margin. */
export const X_URL_RESERVED_CHARS = 26;

export function countXWeightedChars(text: string): number {
  let weight = 0;
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
    text,
  )) {
    for (const char of segment) {
      weight += (char.codePointAt(0) ?? 0) < 128 ? 1 : 2;
    }
  }
  return weight;
}

export function truncateToLimit(text: string, maxLen = X_CHAR_LIMIT): string {
  let weight = 0;
  let safe = '';
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
    text,
  )) {
    for (const char of segment) {
      weight += (char.codePointAt(0) ?? 0) < 128 ? 1 : 2;
    }
    if (weight > maxLen) return safe.trimEnd() + '…';
    if (weight <= maxLen - 2) safe += segment;
  }
  return text;
}

/**
 * Only attach a share URL to an X Web Intent when it resolves to a reachable public domain.
 * Localhost / raw IP:port URLs cannot be crawled for twitter:image cards and can cause X's free
 * composer to reject or fail to shorten long query strings.
 */
export function isPublicShareUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local')) return false;
    // Reject IPv4 & IPv6 literals
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return false;
    return host.includes('.');
  } catch {
    return false;
  }
}

interface MatchShareParams {
  mode: GameMode;
  myCorrect: number;
  opponentCorrect: number;
  myScore: number;
  opponentScore: number;
  decision?: string;
  opponentName: string;
  opponentCountry?: string;
  isAiMatch?: boolean;
  isDraw: boolean;
  didWin: boolean;
  accuracyPercent: number;
  ratingAfter?: number;
  ratingDelta?: number;
  leaderboardRank?: number | null;
}

export function buildMatchShareText(params: MatchShareParams): string {
  const modeName = GAME_MODE_META[params.mode].label;
  const status = params.isDraw ? 'DRAW' : params.didWin ? 'WIN' : 'LOSS';
  const countryTag = params.opponentCountry ? ` (${params.opponentCountry})` : '';
  const aiTag = params.isAiMatch ? ' [AI]' : '';
  const rankSnippet = params.leaderboardRank ? ` | Rank #${params.leaderboardRank}` : '';

  const eloSnippet =
    !params.isAiMatch && params.ratingAfter !== undefined
      ? ` | ${params.ratingAfter} Elo (${
          (params.ratingDelta ?? 0) >= 0 ? `+${params.ratingDelta ?? 0}` : params.ratingDelta
        })`
      : '';

  const base =
    `[${status}] ${params.myCorrect}-${params.opponentCorrect} correct (${params.myScore}-${params.opponentScore} pts` +
    `${params.decision ? ` · ${params.decision}` : ''}) vs ${params.opponentName}${countryTag}${aiTag} ` +
    `(${modeName}) · ${params.accuracyPercent}% acc${rankSnippet}${eloSnippet} #CountryClash`;

  return truncateToLimit(base, X_CHAR_LIMIT - X_URL_RESERVED_CHARS);
}

export function buildMatchShareQuery(params: MatchShareParams & { meName: string }): string {
  const qp = new URLSearchParams({
    type: 'match',
    status: params.isDraw ? 'DRAW' : params.didWin ? 'WIN' : 'LOSS',
    mode: GAME_MODE_META[params.mode].label,
    me: params.meName.slice(0, 24),
    myCorrect: String(params.myCorrect),
    oppCorrect: String(params.opponentCorrect),
    myScore: String(params.myScore),
    oppScore: String(params.opponentScore),
    opp: params.opponentName.slice(0, 24),
    acc: String(params.accuracyPercent),
  });
  if (params.decision) qp.set('decision', params.decision);
  if (params.opponentCountry) qp.set('oppCountry', params.opponentCountry.slice(0, 32));
  if (params.isAiMatch) qp.set('ai', '1');
  if (params.leaderboardRank) qp.set('rank', String(params.leaderboardRank));
  if (!params.isAiMatch && params.ratingAfter !== undefined) {
    qp.set('elo', String(params.ratingAfter));
    qp.set('delta', String(params.ratingDelta ?? 0));
  }
  return qp.toString();
}

export function buildDailyShareText(params: {
  challengeDate: string;
  mode: GameMode;
  isCorrect: boolean;
  score: number;
  responseTimeMs: number;
}): string {
  const modeName = GAME_MODE_META[params.mode].label;
  const status = params.isCorrect ? 'Solved' : 'Attempted';
  const secs = (params.responseTimeMs / 1000).toFixed(1);
  const text =
    `Country Clash Daily (${params.challengeDate}) · ${modeName}: ` +
    `${status} in ${secs}s (${params.score} pts) #CountryClash`;
  return truncateToLimit(text, X_CHAR_LIMIT - X_URL_RESERVED_CHARS);
}

export function buildDailyShareQuery(params: {
  challengeDate: string;
  mode: GameMode;
  isCorrect: boolean;
  score: number;
  responseTimeMs: number;
}): string {
  const qp = new URLSearchParams({
    type: 'daily',
    status: params.isCorrect ? 'SOLVED' : 'ATTEMPTED',
    date: params.challengeDate,
    mode: GAME_MODE_META[params.mode].label,
    myScore: String(params.score),
    secs: (params.responseTimeMs / 1000).toFixed(1),
  });
  return qp.toString();
}

export function buildProfileShareText(params: {
  username: string;
  rating: number;
  tier: string;
  wins: number;
  losses: number;
  winPercentage: number;
  globalRank?: number | null;
}): string {
  const rankTag = params.globalRank ? `Rank #${params.globalRank} · ` : '';
  const text =
    `${params.username} in Country Clash: ${rankTag}${params.rating} Elo (${params.tier}) · ` +
    `${params.wins}W-${params.losses}L (${params.winPercentage}% WR) #CountryClash`;
  return truncateToLimit(text, X_CHAR_LIMIT - X_URL_RESERVED_CHARS);
}

export function buildProfileShareQuery(params: {
  username: string;
  rating: number;
  tier: string;
  wins: number;
  losses: number;
  winPercentage: number;
  globalRank?: number | null;
}): string {
  const qp = new URLSearchParams({
    type: 'rank',
    me: params.username.slice(0, 24),
    elo: String(params.rating),
    tier: params.tier,
    record: `${params.wins}W-${params.losses}L`,
    acc: String(params.winPercentage),
  });
  if (params.globalRank) qp.set('rank', String(params.globalRank));
  return qp.toString();
}

export function buildXIntentUrl(text: string, url?: string): string {
  const attachUrl = url && isPublicShareUrl(url) ? url : undefined;
  const maxTextLen = attachUrl ? X_CHAR_LIMIT - X_URL_RESERVED_CHARS : X_CHAR_LIMIT;
  const safeText = truncateToLimit(text, maxTextLen);
  const params = new URLSearchParams({ text: safeText });
  if (attachUrl) params.set('url', attachUrl);
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}
