// 24h source cache using @upstash/redis when configured, with an in-memory TTL Map fallback.
// All keys are strictly prefixed with "jl:".

import { Redis } from '@upstash/redis';

export const CACHE_TTL_SECONDS = 86400;
export const CACHE_KEY_PREFIX = 'jl:';

export interface CachedEnvelope<T> {
  value: T;
  cachedAt: string;
  expiresAtMs: number;
}

export interface CacheReadResult<T> {
  hit: boolean;
  value: T | null;
  cachedAt: string | null;
  ageSeconds: number | null;
  backend: 'redis' | 'memory';
}

const memoryStore = new Map<string, CachedEnvelope<unknown>>();
let upstreamCallsCounter = 0;

function assertServerOnly(): void {
  if (typeof window !== 'undefined') {
    throw new Error('Source cache is server-only');
  }
}

export function assertJlKey(key: string): void {
  if (!key.startsWith(CACHE_KEY_PREFIX)) {
    throw new Error(`Cache key must start with "${CACHE_KEY_PREFIX}": received "${key}"`);
  }
}

export function todayUtcDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function screenCacheKey(plotId: string, date: string = todayUtcDate()): string {
  const key = `jl:screen:${plotId}:${date}`;
  assertJlKey(key);
  return key;
}

export function diagCacheKey(date: string = todayUtcDate()): string {
  const key = `jl:diag:${date}`;
  assertJlKey(key);
  return key;
}

function getRedisClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim() ?? '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? '';
  if (!url || !token) return null;
  return new Redis({ url, token });
}

export function getCacheBackend(): 'redis' | 'memory' {
  return getRedisClient() ? 'redis' : 'memory';
}

export function incrementUpstreamCalls(count = 1): number {
  upstreamCallsCounter += count;
  return upstreamCallsCounter;
}

export function getUpstreamCalls(): number {
  return upstreamCallsCounter;
}

export function resetUpstreamCalls(): void {
  upstreamCallsCounter = 0;
}

export function clearMemoryCacheForTests(): void {
  memoryStore.clear();
  upstreamCallsCounter = 0;
}

function computeAgeSeconds(cachedAt: string, nowMs: number): number {
  const parsed = Date.parse(cachedAt);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((nowMs - parsed) / 1000));
}

export async function getCached<T>(key: string): Promise<CacheReadResult<T>> {
  assertServerOnly();
  assertJlKey(key);

  const nowMs = Date.now();
  const redis = getRedisClient();

  if (redis) {
    try {
      const raw = await redis.get<CachedEnvelope<T>>(key);
      if (raw && typeof raw === 'object' && 'value' in raw && 'cachedAt' in raw) {
        if (typeof raw.expiresAtMs !== 'number' || nowMs <= raw.expiresAtMs) {
          return {
            hit: true,
            value: raw.value,
            cachedAt: raw.cachedAt,
            ageSeconds: computeAgeSeconds(raw.cachedAt, nowMs),
            backend: 'redis',
          };
        }
      }
      return {
        hit: false,
        value: null,
        cachedAt: null,
        ageSeconds: null,
        backend: 'redis',
      };
    } catch {
      // Fall back to memory cache if Redis is unreachable (e.g. offline/airplane mode).
    }
  }

  const entry = memoryStore.get(key) as CachedEnvelope<T> | undefined;
  if (!entry) {
    return {
      hit: false,
      value: null,
      cachedAt: null,
      ageSeconds: null,
      backend: 'memory',
    };
  }

  if (nowMs > entry.expiresAtMs) {
    memoryStore.delete(key);
    return {
      hit: false,
      value: null,
      cachedAt: null,
      ageSeconds: null,
      backend: 'memory',
    };
  }

  return {
    hit: true,
    value: entry.value,
    cachedAt: entry.cachedAt,
    ageSeconds: computeAgeSeconds(entry.cachedAt, nowMs),
    backend: 'memory',
  };
}

export async function setCached<T>(
  key: string,
  value: T,
  ttlSeconds: number = CACHE_TTL_SECONDS
): Promise<{ cachedAt: string; backend: 'redis' | 'memory' }> {
  assertServerOnly();
  assertJlKey(key);

  const nowMs = Date.now();
  const cachedAt = new Date(nowMs).toISOString();
  const envelope: CachedEnvelope<T> = {
    value,
    cachedAt,
    expiresAtMs: nowMs + ttlSeconds * 1000,
  };

  // Always keep memory copy updated for deterministic offline fallback within the process.
  memoryStore.set(key, envelope);

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(key, envelope, { ex: ttlSeconds });
      return { cachedAt, backend: 'redis' };
    } catch {
      // Fall back to memory cache silently.
    }
  }

  return { cachedAt, backend: 'memory' };
}
