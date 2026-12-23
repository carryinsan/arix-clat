// Smart 7-Key Rotating OpenRouter Client with:
//   1. Armed AbortController across BOTH headers AND body download (fixes Node fetch OpenRouter 504 hang!)
//   2. Staggered Hedged Parallel Racing (launches backup fast free model if primary stalls >7s; first valid reply wins & aborts rest!)
//   3. Automatic Gemma role:"system"->user merge + HTTP 400 self-healing retry
//   4. Response Validation Failover (never returns unparseable or empty output)
// STRICT SEPARATION: Never uses user's Groq key (Groq is strictly reserved for AI Analyst).

export const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODEL = 'nvidia/nemotron-3.5-lightning:free';
export const OPENROUTER_FALLBACK_MODELS = [
  'nvidia/nemotron-3.5-lightning:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-26b-a4b-it:free',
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

// Merge system instructions into the first user message for models (like Google Gemma on AI Studio)
// that reject role:"system" with HTTP 400 "Developer instruction is not enabled".
export function mergeSystemIntoUserMessages(messages = []) {
  const list = Array.isArray(messages) ? messages : [];
  const sysParts = [];
  const nonSys = [];
  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    if (m.role === 'system') {
      const txt = String(m.content || '').trim();
      if (txt) sysParts.push(txt);
    } else {
      nonSys.push({ role: m.role || 'user', content: String(m.content || '') });
    }
  }
  if (!sysParts.length) return nonSys.length ? nonSys : list;
  const sysBlock = `SYSTEM INSTRUCTIONS (FOLLOW STRICTLY):\n${sysParts.join('\n\n')}`;
  if (!nonSys.length) {
    return [{ role: 'user', content: sysBlock }];
  }
  const firstUserIdx = nonSys.findIndex((m) => m.role === 'user');
  if (firstUserIdx >= 0) {
    nonSys[firstUserIdx] = {
      role: 'user',
      content: `${sysBlock}\n\n---\n\n${nonSys[firstUserIdx].content}`
    };
  } else {
    nonSys.unshift({ role: 'user', content: sysBlock });
  }
  return nonSys;
}

function extractMessageText(field) {
  if (!field) return '';
  if (typeof field === 'string') return field.trim();
  if (Array.isArray(field)) {
    return field
      .map((part) => (typeof part === 'string' ? part : String(part?.text || part?.content || '')))
      .join('\n')
      .trim();
  }
  return '';
}

async function safeReadJson(res) {
  if (typeof res.text === 'function') {
    const raw = await res.text();
    const trimmed = String(raw || '').trim();
    if (!trimmed) return {};
    return JSON.parse(trimmed);
  }
  if (typeof res.json === 'function') {
    return await res.json();
  }
  return {};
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
  timeoutMs = 75000,
  deadlineMs = Date.now() + timeoutMs,
  models = OPENROUTER_FALLBACK_MODELS,
  validateResponse = null,
  hedgeDelayMs = 7000,
  fetchImpl = globalThis.fetch
}) {
  const ranked = await rankOpenRouterKeys(keys, redis);
  if (!ranked.length) {
    return { ok: false, error: 'No OpenRouter API keys configured. Add up to 7 free keys in Settings.', model: OPENROUTER_MODEL };
  }

  const modelChain = Array.isArray(models) && models.length ? models : OPENROUTER_FALLBACK_MODELS;
  const healthyKeys = ranked.filter((r) => !r.inCooldown);
  const activeKeys = healthyKeys.length ? healthyKeys : ranked;

  // Build ordered attempt plan: primary model across active keys, then diverse fast free fallback models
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

  const attemptedSlots = [];
  const attemptsLog = [];
  let lastError = 'Study AI unavailable';
  let lastStatus = 0;

  // Single-attempt runner with AbortController armed through BOTH headers AND full body read
  const runSingleAttempt = async ({ candidate, model }, externalSignal = null) => {
    const remaining = deadlineMs - Date.now();
    if (remaining < 2000) {
      return { ok: false, status: 0, error: 'Execution budget reached', fatalAuth: false };
    }

    if (!attemptedSlots.includes(candidate.index + 1)) {
      attemptedSlots.push(candidate.index + 1);
    }

    const controller = new AbortController();
    const perTryMs = Math.max(8000, Math.min(35000, remaining - 500));
    const timeout = setTimeout(() => controller.abort(), perTryMs);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeout);
        return { ok: false, status: 0, error: 'Cancelled (faster model won)', fatalAuth: false };
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const reqHeaders = {
        Authorization: `Bearer ${candidate.key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://arixclat.vercel.app',
        'X-Title': 'ArixCLAT V9 Adaptive Preparation System'
      };
      const needsSystemMerge = /gemma/i.test(model);
      const preparedMessages = needsSystemMerge ? mergeSystemIntoUserMessages(messages) : messages;

      const reqBody = {
        model,
        messages: preparedMessages,
        temperature,
        max_tokens: maxTokens
      };
      if (/nemotron/i.test(model)) {
        reqBody.reasoning = { effort: 'low', exclude: true };
      }

      let res = await fetchImpl(OPENROUTER_API_URL, {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(reqBody),
        signal: controller.signal
      });

      // Self-heal ANY HTTP 400 (unsupported reasoning field OR unsupported system role)
      if (res.status === 400) {
        const retryBody = {
          model,
          messages: mergeSystemIntoUserMessages(messages),
          temperature,
          max_tokens: maxTokens
        };
        res = await fetchImpl(OPENROUTER_API_URL, {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify(retryBody),
          signal: controller.signal
        });
      }

      if (!res.ok) {
        let errMsg = `HTTP ${res.status}`;
        try {
          const ej = await safeReadJson(res);
          if (ej?.error?.message) errMsg = `HTTP ${res.status}: ${String(ej.error.message).slice(0, 160)}`;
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
        attemptsLog.push(`${model}@slot${candidate.index + 1}:${errMsg}`);
        return {
          ok: false,
          status: res.status,
          error: errMsg,
          fatalAuth: (res.status === 401 || res.status === 403) && activeKeys.length === 1
        };
      }

      // CRITICAL: Read body WHILE AbortController timeout is STILL ARMED!
      const json = await safeReadJson(res);
      const msgObj = json?.choices?.[0]?.message || {};
      const primaryContent = extractMessageText(msgObj.content);
      const reasoningContent = extractMessageText(msgObj.reasoning || msgObj.reasoning_content);

      let chosenContent = primaryContent;
      if (typeof validateResponse === 'function') {
        if (chosenContent && validateResponse(chosenContent)) {
          // valid
        } else if (reasoningContent && validateResponse(reasoningContent)) {
          chosenContent = reasoningContent;
        } else {
          const reason = chosenContent ? `Unparseable output from ${model}` : `Empty content from ${model}`;
          attemptsLog.push(`${model}@slot${candidate.index + 1}:${reason}`);
          return { ok: false, status: 200, error: reason, fatalAuth: false };
        }
      } else if (!chosenContent) {
        if (reasoningContent) {
          chosenContent = reasoningContent;
        } else {
          const reason = `Empty content from ${model}`;
          attemptsLog.push(`${model}@slot${candidate.index + 1}:empty`);
          return { ok: false, status: 200, error: reason, fatalAuth: false };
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
        content: chosenContent,
        model: json?.model || model,
        keySlot: candidate.index + 1,
        attemptedSlots,
        usage: json?.usage || null
      };
    } catch (err) {
      const msg = err?.name === 'AbortError' ? `Timeout on ${model}` : err?.message || 'Request failed';
      attemptsLog.push(`${model}@slot${candidate.index + 1}:${msg}`);
      if (err?.name !== 'AbortError') {
        await writeKeyHealth(redis, candidate.fp, {
          ...candidate.health,
          consecutive_errors: Number(candidate.health.consecutive_errors || 0) + 1,
          cooldown_until: Date.now() + 15 * 1000,
          last_used_at: Date.now(),
          last_status: 0,
          last_error: msg
        });
      }
      return { ok: false, status: 0, error: msg, fatalAuth: false };
    } finally {
      clearTimeout(timeout);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };

  // Staggered Hedged Execution:
  // Starts Attempt #1 immediately. If it completes fast (or fails fast), zero wasted parallel calls!
  // If an in-flight model stalls > hedgeDelayMs (7s), automatically launches the next model in parallel (up to 3 concurrent)
  // so the fastest healthy free provider wins immediately and aborts all slower requests!
  const winnerController = new AbortController();
  const maxConcurrent = Math.min(3, attempts.length);
  let nextIdx = 0;
  let winner = null;
  const inFlight = new Set();

  const launchNext = () => {
    if (winner || nextIdx >= attempts.length) return null;
    if (deadlineMs - Date.now() < 2000) return null;
    const item = attempts[nextIdx++];
    const p = runSingleAttempt(item, winnerController.signal).then((r) => {
      inFlight.delete(p);
      if (r.ok && !winner) {
        winner = r;
        winnerController.abort();
      } else if (!r.ok) {
        lastError = r.error || lastError;
        if (r.status) lastStatus = r.status;
        if (r.fatalAuth) {
          nextIdx = attempts.length;
        }
      }
      return r;
    });
    inFlight.add(p);
    return p;
  };

  // Launch first attempt immediately
  launchNext();

  while (!winner && (inFlight.size > 0 || nextIdx < attempts.length)) {
    if (deadlineMs - Date.now() < 2000) {
      lastError = 'Execution budget reached';
      winnerController.abort();
      break;
    }

    if (inFlight.size === 0 && nextIdx < attempts.length) {
      launchNext();
      continue;
    }

    // Wait for EITHER any in-flight attempt to settle OR hedgeDelayMs to elapse (to launch a parallel backup model)
    const canHedge = hedgeDelayMs > 0 && nextIdx < attempts.length && inFlight.size < maxConcurrent;
    if (canHedge) {
      let timerId = null;
      const timerPromise = new Promise((resolve) => {
        timerId = setTimeout(() => resolve('HEDGE_TICK'), hedgeDelayMs);
      });
      const raceRes = await Promise.race([...inFlight, timerPromise]);
      clearTimeout(timerId);
      if (winner) break;
      if (raceRes === 'HEDGE_TICK') {
        launchNext();
      } else if (inFlight.size === 0 && nextIdx < attempts.length) {
        launchNext();
      }
    } else {
      await Promise.race([...inFlight]);
    }
  }

  if (winner) return winner;
  return { ok: false, error: lastError, status: lastStatus, model: OPENROUTER_MODEL, attemptedSlots, attemptsLog };
}

export function resetOpenRouterMemoryHealth() {
  memoryKeyHealth.clear();
}
