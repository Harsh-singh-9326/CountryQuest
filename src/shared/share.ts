import { GAME_MODE_META } from './constants.js';
import type { GameMode } from './types.js';

export const X_CHAR_LIMIT = 280;

function truncateToLimit(text: string, maxLen = X_CHAR_LIMIT): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, Math.max(0, maxLen - 1)).trimEnd() + '…';
}

export function buildMatchShareText(params: {
  mode: GameMode;
  myScore: number;
  opponentScore: number;
  opponentName: string;
  opponentCountry?: string;
  isAiMatch?: boolean;
  isDraw: boolean;
  didWin: boolean;
  accuracyPercent: number;
  ratingAfter?: number;
  ratingDelta?: number;
  leaderboardRank?: number | null;
}): string {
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
    `[${status}] ${params.myScore}-${params.opponentScore} vs ${params.opponentName}${countryTag}${aiTag} ` +
    `in Country Clash (${modeName})! ${params.accuracyPercent}% accuracy${rankSnippet}${eloSnippet} #CountryClash`;

  return truncateToLimit(base, X_CHAR_LIMIT);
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

export function buildXIntentUrl(text: string, url?: string): string {
  // Reserve 25 chars for X's t.co shortened link when a URL is attached
  const maxTextLen = url ? X_CHAR_LIMIT - 25 : X_CHAR_LIMIT;
  const safeText = truncateToLimit(text, maxTextLen);
  const params = new URLSearchParams({ text: safeText });
  if (url) params.set('url', url);
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}
