import type { MatchState } from './types.js';

const ALLOWED_TRANSITIONS: Record<MatchState, ReadonlySet<MatchState>> = {
  WAITING: new Set<MatchState>(['MATCHED', 'CANCELLED']),
  MATCHED: new Set<MatchState>(['READY', 'CANCELLED', 'ABANDONED']),
  READY: new Set<MatchState>(['COUNTDOWN', 'CANCELLED', 'ABANDONED']),
  COUNTDOWN: new Set<MatchState>(['ACTIVE', 'CANCELLED', 'ABANDONED']),
  ACTIVE: new Set<MatchState>(['ROUND_COMPLETED', 'MATCH_COMPLETED', 'ABANDONED']),
  ROUND_COMPLETED: new Set<MatchState>(['ACTIVE', 'MATCH_COMPLETED', 'ABANDONED']),
  MATCH_COMPLETED: new Set<MatchState>([]),
  ABANDONED: new Set<MatchState>([]),
  CANCELLED: new Set<MatchState>([]),
};

export function canTransitionMatchState(from: MatchState, to: MatchState): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].has(to);
}

export function assertMatchStateTransition(from: MatchState, to: MatchState): void {
  if (!canTransitionMatchState(from, to)) {
    throw new Error(`Invalid match state transition: ${from} -> ${to}`);
  }
}

export function isTerminalMatchState(state: MatchState): boolean {
  return state === 'MATCH_COMPLETED' || state === 'ABANDONED' || state === 'CANCELLED';
}
