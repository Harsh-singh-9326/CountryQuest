import { GAME_MODE_META } from './constants.js';
import type { GameMode } from './types.js';

export const X_CHAR_LIMIT = 280;

function truncateToLimit(text: string, maxLen = X_CHAR_LIMIT): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, Math.max(0, maxLen - 1)).trimEnd() + '…';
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
    `in Country Clash (${modeName})! ${params.accuracyPercent}% accuracy${rankSnippet}${eloSnippet} #CountryClash`;

  return truncateToLimit(base, X_CHAR_LIMIT);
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
    `Country Clash Daily (${params.challengeDate}) — ${modeName}: ` +
    `${status} in ${secs}s for ${params.score} pts! #CountryClash`;
  return truncateToLimit(text, X_CHAR_LIMIT);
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
  const rankTag = params.globalRank ? `Rank #${params.globalRank} • ` : '';
  const text =
    `${params.username} on Country Clash: ${rankTag}${params.rating} Elo (${params.tier}) • ` +
    `${params.wins}W-${params.losses}L (${params.winPercentage}% win rate). #CountryClash`;
  return truncateToLimit(text, X_CHAR_LIMIT);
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
  // Reserve 25 chars for X's t.co shortened link when a URL is attached
  const maxTextLen = url ? X_CHAR_LIMIT - 25 : X_CHAR_LIMIT;
  const safeText = truncateToLimit(text, maxTextLen);
  const params = new URLSearchParams({ text: safeText });
  if (url) params.set('url', url);
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}
