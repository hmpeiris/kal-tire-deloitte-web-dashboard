import "server-only";

/**
 * Small per-instance TTL cache. Serverless instances are reused while warm, so this saves
 * repeated ADO calls without needing external storage; a cold start simply starts empty.
 */
export class TtlCache<T> {
  private entries = new Map<string, { loaded: number; value: Promise<T> }>();

  constructor(private ttlMs: number, private maxEntries = 500) {}

  /** `notBefore` (epoch ms) forces a reload when the cached value is older, e.g. after "Refresh data". */
  get(key: string, load: () => Promise<T>, notBefore = 0): Promise<T> {
    const now = Date.now();
    const hit = this.entries.get(key);
    if (hit && now - hit.loaded < this.ttlMs && hit.loaded >= Math.min(notBefore, now)) return hit.value;
    const value = load();
    this.entries.delete(key);
    this.entries.set(key, { loaded: now, value });
    value.catch(() => this.entries.get(key)?.value === value && this.entries.delete(key));
    while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!);
    return value;
  }
}
