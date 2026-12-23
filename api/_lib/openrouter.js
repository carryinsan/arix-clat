// Smart 7-Key Rotating OpenRouter Client with Automatic Fast Free-Tier Model Cascade & Response Validation Failover
// Primary: google/gemma-4-31b-it:free (fast, zero hidden reasoning-token waste, high CLAT reading/reasoning rigor)
// Cascade: google/gemma-4-31b-it:free -> google/gemma-4-26b-a4b-it:free -> nvidia/nemotron-3.5-lightning:free -> nvidia/nemotron-3.5-super-vl:free -> openrouter/free
// STRICT SEPARATION: Never uses user's Groq key (Groq is strictly reserved for AI Analyst).

export const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODEL = 'google/gemma-4-31b-it:free';
export const OPENROUTER_FALLBACK_MODELS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'openrouter/free'
];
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
  for (const item of rawKeys) {
    const parts = String(item || '').split(/[\s,;]+/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed || trimmed.length < 12) continue;
      if (seen.has(trimmed)) continue;
      seen.add(trimmed);
      clean.push(trimmed);
      if (clean.length >= MAX_OPENROUTER_KEYS) return clean;
    }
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
  maxTokens = 1600,
  timeoutMs = 36000,
  deadlineMs = Date.now() + timeoutMs,
  models = OPENROUTER_FALLBACK_MODELS,
  validateResponse = null,
  fetchImpl = globalThis.fetch
}) {
  const ranked = await rankOpenRouterKeys(keys, redis);
  if (!ranked.length) {
    return { ok: false, error: 'No OpenRouter API keys configured. Add up to 7 free keys in Settings.', model: OPENROUTER_MODEL };
  }

  const modelChain = Array.isArray(models) && models.length ? models : OPENROUTER_FALLBACK_MODELS;
  let lastError = 'Study AI unavailable';
  const attemptedSlots = [];

  const healthyKeys = ranked.filter((r) => !r.inCooldown);
  const activeKeys = healthyKeys.length ? healthyKeys : ranked;

  // Smart interleaved attempt plan:
  // Try primary model on healthiest key, then if rate-limited try next key, else cascade quickly across fast free models!
  const attempts = [];
  for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
    const model = modelChain[mIdx];
    if (mIdx === 0) {
      for (const candidate of activeKeys) {
        attempts.push({ candidate, model });
      }
    } else {
      const candidate = activeKeys[mIdx % activeKeys.length];
      attempts.push({ candidate, model });
    }
  }

  for (let aIdx = 0; aIdx < attempts.length; aIdx++) {
    const { candidate, model } = attempts[aIdx];
    const now = Date.now();
    const remaining = deadlineMs - now;
    if (remaining < 2000) {
      lastError = 'Execution budget reached';
      break;
    }

    if (!attemptedSlots.includes(candidate.index + 1)) {
      attemptedSlots.push(candidate.index + 1);
    }

    const controller = new AbortController();
    // Cap each attempt at 18s so up to 2-3 models can be tried cleanly inside Vercel's 52s budget
    const perTryMs = Math.max(5000, Math.min(18000, remaining - 500));
    const timeout = setTimeout(() => controller.abort(), perTryMs);

    try {
      const reqHeaders = {
        Authorization: `Bearer ${candidate.key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://arixclat.vercel.app',
        'X-Title': 'ArixCLAT V9 Adaptive Preparation System'
      };
      const reqBody = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens
      };
      // For NVIDIA Nemotron reasoning models, suppress hidden reasoning burn so tokens go directly into the answer
      if (model.includes('nemotron')) {
        reqBody.reasoning = { effort: 'low', exclude: true };
      }

      let res = await fetchImpl(OPENROUTER_API_URL, {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(reqBody),
        signal: controller.signal
      });

      // If upstream rejects optional reasoning field with 400, retry cleanly without it
      if (res.status === 400 && reqBody.reasoning) {
        delete reqBody.reasoning;
        res = await fetchImpl(OPENROUTER_API_URL, {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify(reqBody),
          signal: controller.signal
        });
      }
      clearTimeout(timeout);

      if (!res.ok) {
        let errMsg = `HTTP ${res.status}`;
        try {
          const ej = await res.json();
          if (ej?.error?.message) errMsg = `HTTP ${res.status}: ${String(ej.error.message).slice(0, 140)}`;
        } catch {}

        if ([401, 402, 403, 429].includes(res.status)) {
          const retryAfterSec = Number(res.headers?.get?.('retry-after') || 0);
          let cooldownMs = 30 * 1000;
          if (res.status === 429) {
            cooldownMs = retryAfterSec > 0 ? retryAfterSec * 1000 : 90 * 1000;
          } else if (res.status === 402) {
            cooldownMs = 15 * 60 * 1000;
          } else if (res.status === 401 || res.status === 403) {
            cooldownMs = 30 * 60 * 1000;
          }
          await writeKeyHealth(redis, candidate.fp, {
            ...candidate.health,
            consecutive_errors: Number(candidate.health.consecutive_errors || 0) + 1,
            cooldown_until: Date.now() + cooldownMs,
            last_used_at: Date.now(),
            last_status: res.status,
            last_error: errMsg
          });
        }
        lastError = errMsg;
        continue;
      }

      const json = await res.json();
      const msgObj = json?.choices?.[0]?.message || {};
      const content = String(msgObj.content || '').trim();
      if (!content) {
        lastError = `Empty content from ${model}`;
        continue;
      }

      // If caller provided a response validator (e.g. practice set must contain passage + questions),
      // fail over automatically to the next model if this model returned unusable output!
      if (typeof validateResponse === 'function') {
        const isValid = validateResponse(content);
        if (!isValid) {
          lastError = `Unparseable output from ${model}`;
          continue;
        }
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
        model: json?.model || model,
        keySlot: candidate.index + 1,
        attemptedSlots,
        usage: json?.usage || null
      };
    } catch (err) {
      clearTimeout(timeout);
      lastError = err?.name === 'AbortError' ? `Timeout on ${model}` : err?.message || 'Request failed';
      if (err?.name !== 'AbortError') {
        await writeKeyHealth(redis, candidate.fp, {
          ...candidate.health,
          consecutive_errors: Number(candidate.health.consecutive_errors || 0) + 1,
          cooldown_until: Date.now() + 15 * 1000,
          last_used_at: Date.now(),
          last_status: 0,
          last_error: lastError
        });
      }
    }
  }

  return { ok: false, error: lastError, model: OPENROUTER_MODEL, attemptedSlots };
}

export function resetOpenRouterMemoryHealth() {
  memoryKeyHealth.clear();
}
