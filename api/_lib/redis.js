// Zero-dependency Upstash Redis REST client with in-memory fallback rate limiter & distributed locks
import { CONFIG } from './config.js';

// In-memory fallback stores (protect rate limits & reward locks even when Redis is unreachable)
const memRateLimits = new Map();
const memLocks = new Map();

function memRateLimitCheck(bucket, maxRequests, windowSeconds) {
  const now = Date.now();
  const entry = memRateLimits.get(bucket);
  if (!entry || now > entry.expiresAt) {
    memRateLimits.set(bucket, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), fallback: true };
  }
  entry.count += 1;
  return {
    allowed: entry.count <= maxRequests,
    remaining: Math.max(0, maxRequests - entry.count),
    fallback: true
  };
}

async function command(args, timeoutMs = 2500) {
  if (!CONFIG.upstash.url || !CONFIG.upstash.token) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(CONFIG.upstash.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${CONFIG.upstash.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args),
      signal: controller.signal
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const redis = {
  async getJson(key) {
    const raw = await command(['GET', key]);
    if (!raw || typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  async setJson(key, value, ttlSeconds = 120) {
    const serialized = JSON.stringify(value);
    return command(['SET', key, serialized, 'EX', String(ttlSeconds)]);
  },

  async del(...keys) {
    if (!keys.length) return null;
    return command(['DEL', ...keys]);
  },

  async rateLimit(bucket, maxRequests, windowSeconds = 60) {
    const key = `arix:rl:${bucket}`;
    const count = await command(['INCR', key]);
    if (count === null) {
      // Never fail open: enforce local in-memory rate limit when Redis is down
      return memRateLimitCheck(bucket, maxRequests, windowSeconds);
    }
    if (count === 1) {
      await command(['EXPIRE', key, String(windowSeconds)]);
    }
    return {
      allowed: Number(count) <= maxRequests,
      remaining: Math.max(0, maxRequests - Number(count)),
      fallback: false
    };
  },

  // Concurrency lock for idempotent XP/Shard transactions & reward claims
  async acquireLock(lockKey, ttlSeconds = 8) {
    const now = Date.now();
    const existingMem = memLocks.get(lockKey);
    if (existingMem && existingMem > now) return false;
    memLocks.set(lockKey, now + ttlSeconds * 1000);

    const res = await command(['SET', `arix:lock:${lockKey}`, '1', 'NX', 'EX', String(ttlSeconds)]);
    if (res === null) {
      // Redis unavailable: rely on local in-memory lock already acquired
      return true;
    }
    if (res !== 'OK') {
      memLocks.delete(lockKey);
      return false;
    }
    return true;
  },

  async releaseLock(lockKey) {
    memLocks.delete(lockKey);
    await command(['DEL', `arix:lock:${lockKey}`]);
  },

  async invalidateAnalyticsCache() {
    await this.del(
      'arix:cache:bootstrap',
      'arix:cache:analytics',
      'arix:cache:twin',
      'arix:cache:reports:weekly',
      'arix:cache:reports:monthly'
    );
  },

  async health() {
    const pong = await command(['PING'], 2500);
    return { ok: pong === 'PONG' };
  }
};
