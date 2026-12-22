// Smart 7-Key Rotating OpenRouter Client — Model: nvidia/nemotron-3-ultra-550b-a55b:free
// Used for: AI Tutor, Practice Lab Generation, Study Library Q&A, Current Affairs, Question Diagnosis
// STRICT SEPARATION: Never uses user's Groq key (Groq is strictly reserved for AI Analyst).

export const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b:free';
export const MAX_OPENROUTER_KEYS = 7;

// In-memory per-process health tracker (complemented by Redis when available)
const memoryKeyHealth = new Map();

function keyFingerprint(key) {
  const s = String(key || '').trim();
  if (s.length <= 10) return 'invalid';
  return `${s.slice(0, 8)}...${s.slice(-4)}`;
}

export function sanitizeOpenRouterKeys(rawKeys) {
  if (!Array.isArray(rawKeys)) return [];
  const seen = new Set();
  const clean = [];
  for (const k of rawKeys) {
    const trimmed = String(k || '').trim();
    if (!trimmed || trimmed.length < 12) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
    if (clean.length >= MAX_OPENROUTER_KEYS) break;
  }
  return clean;
}

export function maskOpenRouterKeys(keys = [], healthMap = {}) {
  return sanitizeOpenRouterKeys(keys).map((k, idx) => {
    const fp = keyFingerprint(k);
    const h = healthMap[fp] || memoryKeyHealth.get(fp) || {};
    const now = Date.now();
    const inCooldown = Number(h.cooldown_until || 0) > now;
    return {
      slot: idx + 1,
      masked: fp,
      status: inCooldown ? 'cooldown' : h.last_status === 401 || h.last_status === 403 ? 'invalid' : 'ready',
      used_today: Number(h.used_today || 0),
      cooldown_seconds_left: inCooldown ? Math.ceil((Number(h.cooldown_until) - now) / 1000) : 0,
      last_error: h.last_error || ''
    };
  });
}

function getTodayBucket() {
  return new Date().toISOString().slice(0, 10);
}

async function readKeyHealth(redis, fp) {
  const today = getTodayBucket();
  const mem = memoryKeyHealth.get(fp);
  if (redis && typeof redis.getJson === 'function') {
    try {
      const remote = await redis.getJson(`or:key:${today}:${fp}`);
      if (remote) {
        memoryKeyHealth.set(fp, remote);
        return remote;
      }
    } catch {}
  }
  if (mem && mem.day === today) return mem;
  return { day: today, used_today: 0, cooldown_until: 0, consecutive_errors: 0, last_used_at: 0, last_status: 200, last_error: '' };
}

async function writeKeyHealth(redis, fp, health) {
  const today = getTodayBucket();
  const next = { ...health, day: today };
  memoryKeyHealth.set(fp, next);
  if (redis && typeof redis.setJson === 'function') {
    try {
      await redis.setJson(`or:key:${today}:${fp}`, next, 86400);
    } catch {}
  }
}

// Smart least-used + health-aware + cooldown-respecting key ordering
export async function rankOpenRouterKeys(keys = [], redis = null) {
  const clean = sanitizeOpenRouterKeys(keys);
  const now = Date.now();
  const scored = await Promise.all(
    clean.map(async (key, index) => {
      const fp = keyFingerprint(key);
      const h = await readKeyHealth(redis, fp);
      const inCooldown = Number(h.cooldown_until || 0) > now;
      return { key, index, fp, health: h, inCooldown };
    })
  );

  // Healthy keys first: sorted by fewest used_today, then oldest last_used_at (even distribution!)
  // Cooldown keys last: sorted by soonest cooldown expiry
  scored.sort((a, b) => {
    if (a.inCooldown !== b.inCooldown) return a.inCooldown ? 1 : -1;
    if (!a.inCooldown) {
      if (a.health.used_today !== b.health.used_today) return a.health.used_today - b.health.used_today;
      return Number(a.health.last_used_at || 0) - Number(b.health.last_used_at || 0);
    }
    return Number(a.health.cooldown_until || 0) - Number(b.health.cooldown_until || 0);
  });

  return scored;
}

export async function callOpenRouterSmart({
  keys = [],
  messages = [],
  redis = null,
  temperature = 0.35,
  maxTokens = 1400,
  timeoutMs = 24000,
  deadlineMs = Date.now() + timeoutMs,
  fetchImpl = globalThis.fetch
}) {
  const ranked = await rankOpenRouterKeys(keys, redis);
  if (!ranked.length) {
    return { ok: false, error: 'No OpenRouter API keys configured. Add up to 7 free OpenRouter keys in Settings.', model: OPENROUTER_MODEL };
  }

  let lastError = 'OpenRouter unavailable';
  const attemptedSlots = [];

  for (const candidate of ranked) {
    const now = Date.now();
    // Skip keys that are strictly in cooldown if we still have time or other keys
    if (candidate.inCooldown && ranked.some((r) => !r.inCooldown)) continue;

    const remaining = deadlineMs - now;
    if (remaining < 1300) {
      lastError = 'Execution budget reached';
      break;
    }

    attemptedSlots.push(candidate.index + 1);
    const controller = new AbortController();
    const perTryMs = Math.max(6000, Math.min(44000, remaining - 500));
    const timeout = setTimeout(() => controller.abort(), perTryMs);

    try {
      const reqHeaders = {
        Authorization: `Bearer ${candidate.key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://arixclat.vercel.app',
        'X-Title': 'ArixCLAT V9 Adaptive Preparation System'
      };
      let res = await fetchImpl(OPENROUTER_API_URL, {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify({
          model: OPENROUTER_MODEL,
          messages,
          temperature,
          max_tokens: maxTokens,
          include_reasoning: false,
          reasoning: { effort: 'low', exclude: true }
        }),
        signal: controller.signal
      });
      // If upstream rejects optional reasoning fields with HTTP 400, retry cleanly with standard body
      if (res.status === 400) {
        res = await fetchImpl(OPENROUTER_API_URL, {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify({
            model: OPENROUTER_MODEL,
            messages,
            temperature,
            max_tokens: maxTokens
          }),
          signal: controller.signal
        });
      }
      clearTimeout(timeout);

      if (!res.ok) {
        let errMsg = `OpenRouter HTTP ${res.status}`;
        try {
          const ej = await res.json();
          if (ej?.error?.message) errMsg = `HTTP ${res.status}: ${String(ej.error.message).slice(0, 140)}`;
        } catch {}

        const retryAfterSec = Number(res.headers?.get?.('retry-after') || 0);
        let cooldownMs = 30 * 1000;
        if (res.status === 429) {
          cooldownMs = retryAfterSec > 0 ? retryAfterSec * 1000 : 90 * 1000; // Smart 90s rate-limit cooldown
        } else if (res.status === 402) {
          cooldownMs = 15 * 60 * 1000; // Quota/credit exhausted -> 15 min cooldown
        } else if (res.status === 401 || res.status === 403) {
          cooldownMs = 30 * 60 * 1000; // Invalid key -> 30 min cooldown
        }

        await writeKeyHealth(redis, candidate.fp, {
          ...candidate.health,
          consecutive_errors: Number(candidate.health.consecutive_errors || 0) + 1,
          cooldown_until: Date.now() + cooldownMs,
          last_used_at: Date.now(),
          last_status: res.status,
          last_error: errMsg
        });
        lastError = errMsg;
        continue;
      }

      const json = await res.json();
      const msgObj = json?.choices?.[0]?.message || {};
      let content = String(msgObj.content || '').trim();
      if (!content) {
        const alt = String(msgObj.reasoning || msgObj.reasoning_content || '').trim();
        if (alt) content = alt;
      }
      if (!content) {
        lastError = 'Empty OpenRouter completion';
        continue;
      }

      await writeKeyHealth(redis, candidate.fp, {
        ...candidate.health,
        used_today: Number(candidate.health.used_today || 0) + 1,
        consecutive_errors: 0,
        cooldown_until: 0,
        last_used_at: Date.now(),
        last_status: 200,
        last_error: ''
      });

      return {
        ok: true,
        content,
        model: OPENROUTER_MODEL,
        keySlot: candidate.index + 1,
        attemptedSlots,
        usage: json?.usage || null
      };
    } catch (err) {
      clearTimeout(timeout);
      lastError = err?.name === 'AbortError' ? 'OpenRouter timeout' : err?.message || 'OpenRouter request failed';
      await writeKeyHealth(redis, candidate.fp, {
        ...candidate.health,
        consecutive_errors: Number(candidate.health.consecutive_errors || 0) + 1,
        cooldown_until: Date.now() + 25 * 1000,
        last_used_at: Date.now(),
        last_status: 0,
        last_error: lastError
      });
    }
  }

  return { ok: false, error: lastError, model: OPENROUTER_MODEL, attemptedSlots };
}

export function resetOpenRouterMemoryHealth() {
  memoryKeyHealth.clear();
}
