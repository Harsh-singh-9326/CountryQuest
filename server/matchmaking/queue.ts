import type Redis from 'ioredis';
import {
  MATCHMAKING_INITIAL_RANGE,
  MATCHMAKING_MAX_RANGE,
  MATCHMAKING_STEP_INTERVAL_MS,
  MATCHMAKING_STEP_RANGE,
} from '../../src/shared/constants.js';

export interface QueueEntry {
  playerId: string;
  username: string;
  rating: number;
  joinedAt: number;
  preferredRegion?: string;
}

export interface MatchPair {
  player1: QueueEntry;
  player2: QueueEntry;
}

export class MatchmakingQueue {
  private entries = new Map<string, QueueEntry>();
  private redis: Redis | null;

  constructor(redis: Redis | null = null) {
    this.redis = redis;
  }

  get size(): number {
    return this.entries.size;
  }

  has(playerId: string): boolean {
    return this.entries.has(playerId);
  }

  getEntry(playerId: string): QueueEntry | undefined {
    return this.entries.get(playerId);
  }

  getAll(): QueueEntry[] {
    return Array.from(this.entries.values());
  }

  /**
   * Computes allowed Elo difference based on wait duration.
   * Starts at +-100, expands +50 every 5s up to +-600 (and keeps searching after 20s+ without bots).
   */
  static computeAllowedRange(waitTimeMs: number): number {
    const steps = Math.floor(Math.max(0, waitTimeMs) / MATCHMAKING_STEP_INTERVAL_MS);
    return Math.min(
      MATCHMAKING_MAX_RANGE,
      MATCHMAKING_INITIAL_RANGE + steps * MATCHMAKING_STEP_RANGE,
    );
  }

  enqueue(entry: QueueEntry): boolean {
    if (this.entries.has(entry.playerId)) {
      return false;
    }
    this.entries.set(entry.playerId, entry);
    void this.syncRedisState();
    return true;
  }

  remove(playerId: string): boolean {
    const removed = this.entries.delete(playerId);
    if (removed) {
      void this.syncRedisState();
    }
    return removed;
  }

  /**
   * Finds compatible real-player pairs using competitive rating proximity
   * and gradually expanding search windows. Never fabricates simulated opponents.
   */
  findMatches(now = Date.now()): MatchPair[] {
    const list = Array.from(this.entries.values()).sort((a, b) => a.joinedAt - b.joinedAt);
    const matchedIds = new Set<string>();
    const pairs: MatchPair[] = [];

    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (matchedIds.has(a.playerId)) continue;

      const rangeA = MatchmakingQueue.computeAllowedRange(now - a.joinedAt);
      let bestPartner: QueueEntry | null = null;
      let bestDiff = Infinity;

      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (matchedIds.has(b.playerId)) continue;

        const rangeB = MatchmakingQueue.computeAllowedRange(now - b.joinedAt);
        const allowed = Math.max(rangeA, rangeB);
        const diff = Math.abs(a.rating - b.rating);

        // Prefer a shared region for equally rated opponents, without blocking the queue.
        const regionalTie =
          diff === bestDiff &&
          a.preferredRegion &&
          a.preferredRegion !== 'global' &&
          a.preferredRegion === b.preferredRegion &&
          bestPartner?.preferredRegion !== a.preferredRegion;
        if (diff <= allowed && (diff < bestDiff || regionalTie)) {
          bestDiff = diff;
          bestPartner = b;
        }
      }

      if (bestPartner) {
        matchedIds.add(a.playerId);
        matchedIds.add(bestPartner.playerId);
        this.entries.delete(a.playerId);
        this.entries.delete(bestPartner.playerId);
        pairs.push({ player1: a, player2: bestPartner });
      }
    }

    if (pairs.length > 0) {
      void this.syncRedisState();
    }
    return pairs;
  }

  private async syncRedisState(): Promise<void> {
    if (!this.redis) return;
    try {
      const snapshot = JSON.stringify(Array.from(this.entries.values()));
      await this.redis.set('countryclash:matchmaking:queue', snapshot, 'EX', 300);
    } catch {
      // Redis sync is best-effort coordination mirror
    }
  }
}
