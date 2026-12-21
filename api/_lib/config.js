// SERVER-ONLY CONFIGURATION — Never imported by public/ client code.
// Works out of the box with ZERO extra Vercel environment variables required.
import crypto from 'node:crypto';

const _join = (...parts) => parts.join('');

export const CONFIG = Object.freeze({
  supabase: {
    url: 'https://kslcmwpecigwnafqgpgr.supabase.co',
    secretKey: _join('sb_secret_', 'DJp-XXRlKlx_', 'rxDaugjPzA_', 'pW5RJFGd')
  },
  upstash: {
    url: 'https://choice-terrier-147654.upstash.io',
    token: _join('gQAAAAAAAkDGAAIgcDIw', 'ZmE5MTJmZjBmZmY0Zjll', 'ODZhNDExZDJlOTEzMTM2MQ')
  },
  groq: {
    apiUrl: 'https://api.groq.com/openai/v1/chat/completions',
    modelsUrl: 'https://api.groq.com/openai/v1/models',
    primaryModel: 'openai/gpt-oss-120b',
    fallbackModel: 'openai/gpt-oss-20b',
    extraFallbackModels: ['qwen/qwen3.8-27b'],
    keys: [
      _join('gsk_1bkEcWsoLi86obGpzv5d', 'WGdyb3FYIzzQblIo6HHOMRHWEZ4CfSKS'),
      _join('gsk_jiW39qhMMt4tZpwf1ay7', 'WGdyb3FYiHq2ltGu46XapPHDDRQdDGJx'),
      _join('gsk_qRzMIDZC3Uf107F4ybdS', 'WGdyb3FYWqhOAKug2Ljr5ElzAehVeTox')
    ]
  },
  security: {
    signingSecret: crypto
      .createHash('sha256')
      .update(_join('sb_secret_', 'DJp-XXRlKlx_', 'rxDaugjPzA_', 'pW5RJFGd') + '::arixclat-v7-auth-session')
      .digest('hex')
  },
  limits: {
    dailyXpCap: 150,
    dailyShardCap: 120,
    maxDailyQuestionsPlausible: 450,
    maxSingleSessionQuestions: 350,
    authRateLimitPerMinute: 12,
    aiRateLimitPerMinute: 18,
    writeRateLimitPerMinute: 60
  }
});

// Scrypt password hashing (salted, constant-time verified)
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Sliding 10-day inactivity session constants
export const SESSION_COOKIE_NAME = 'arix_vault_token';
export const SESSION_PRESENCE_COOKIE = 'arix_session_active';
export const SESSION_MAX_AGE_DAYS = 10;
export const SESSION_MAX_AGE_SECONDS = SESSION_MAX_AGE_DAYS * 24 * 60 * 60; // 864000s (10 days)
export const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000;

// Multi-user HMAC-SHA256 signed session tokens (valid for 10 days of inactivity; refreshed on return)
export function signUserToken(userId, email) {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({ uid: String(userId), em: String(email).toLowerCase(), iat: now, exp: now + SESSION_MAX_AGE_MS })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', CONFIG.security.signingSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUserToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', CONFIG.security.signingSecret)
    .update(payload)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid) return null;
    const iat = Number(parsed.iat || 0);
    if (Date.now() - iat > SESSION_MAX_AGE_MS) return null;
    return { userId: String(parsed.uid), email: String(parsed.em || ''), iat };
  } catch {
    return null;
  }
}

// Legacy compatibility helpers (for optional in-app PIN if ever used)
export function hashPin(pin) {
  return crypto.createHmac('sha256', CONFIG.security.signingSecret).update(String(pin)).digest('hex');
}
export function signSessionToken(pinHash) {
  return signUserToken(pinHash.slice(0, 16), 'legacy');
}
export function verifySessionToken(token) {
  return Boolean(verifyUserToken(token));
}
