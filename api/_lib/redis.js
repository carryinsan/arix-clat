// Zero-dependency Upstash Redis REST client with owner-token compare-and-delete locks
// Redis accelerates contention control; PostgreSQL unique ledgers/RPCs remain the financial authority.
import crypto from 'node:crypto';
import { CONFIG } from './config.js';

const memRateLimits = new Map();
const memLocks = new Map(); // lockKey -> { token, expiresAt }

const RELEASE_LUA =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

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

  // Owner-token concurrency lock (returns opaque lock token string on success, or null if busy)
  async acquireLock(lockKey, ttlSeconds = 15) {
    const now = Date.now();
    const existingMem = memLocks.get(lockKey);
    if (existingMem && existingMem.expiresAt > now) return null;
    const token = crypto.randomBytes(12).toString('hex');
    memLocks.set(lockKey, { token, expiresAt: now + ttlSeconds * 1000 });

    const res = await command(['SET', `arix:lock:${lockKey}`, token, 'NX', 'EX', String(ttlSeconds)]);
    if (res === null) {
      // Redis unavailable: process-local lock acquired (PostgreSQL unique constraints enforce cross-instance safety)
      return token;
    }
    if (res !== 'OK') {
      memLocks.delete(lockKey);
      return null;
    }
    return token;
  },

  // Safe compare-and-delete release: never deletes another request's lock if TTL expired
  async releaseLock(lockKey, token) {
    const existingMem = memLocks.get(lockKey);
    if (existingMem && (!token || existingMem.token === token)) {
      memLocks.delete(lockKey);
    }
    if (!token) return;
    await command(['EVAL', RELEASE_LUA, '1', `arix:lock:${lockKey}`, token]);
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
