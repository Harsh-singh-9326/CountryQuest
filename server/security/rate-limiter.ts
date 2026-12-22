export class SlidingWindowRateLimiter {
  private cleanupAt = 0;
  private buckets = new Map<string, number[]>();

  consume(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    if (now >= this.cleanupAt) {
      this.cleanup();
      this.cleanupAt = now + 60_000;
    }
    const cutoff = now - windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);
    if (timestamps.length >= maxRequests) {
      this.buckets.set(key, timestamps);
      return false;
    }
    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return true;
  }

  cleanup(maxAgeMs = 120_000): void {
    const cutoff = Date.now() - maxAgeMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }
}
