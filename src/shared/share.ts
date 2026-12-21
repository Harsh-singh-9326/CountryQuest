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
  isAiMatch?: boolean;
  isDraw: boolean;
  didWin: boolean;
  accuracyPercent: number;
  ratingAfter?: number;
  ratingDelta?: number;
}): string {
  const modeName = GAME_MODE_META[params.mode].label;
  const outcome = params.isDraw ? 'Drew' : params.didWin ? 'Won' : 'Battled';
  const vsTag = params.isAiMatch ? `${params.opponentName} (AI)` : params.opponentName;

  const eloSnippet =
    !params.isAiMatch && params.ratingAfter !== undefined
      ? ` | ${params.ratingAfter} Elo (${
          (params.ratingDelta ?? 0) >= 0 ? `+${params.ratingDelta ?? 0}` : params.ratingDelta
        })`
      : '';

  const base =
    `${outcome} ${params.myScore}-${params.opponentScore} vs ${vsTag} in Country Clash (${modeName})! ` +
    `${params.accuracyPercent}% accuracy${eloSnippet}. #CountryClash`;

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
}): string {
  const text =
    `${params.username} on Country Clash: ${params.rating} Elo (${params.tier}) • ` +
    `${params.wins}W-${params.losses}L (${params.winPercentage}% win rate). #CountryClash`;
  return truncateToLimit(text, X_CHAR_LIMIT);
}

export function buildXIntentUrl(text: string, url?: string): string {
  const safeText = truncateToLimit(text, X_CHAR_LIMIT);
  const params = new URLSearchParams({ text: safeText });
  if (url) params.set('url', url);
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}
