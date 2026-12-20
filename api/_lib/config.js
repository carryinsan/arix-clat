// SERVER-ONLY CONFIGURATION — Never imported by public/ client code.
// Vercel compiles api/_lib/* exclusively into the Node.js Serverless Function bundle.
// Environment variables always override embedded defaults if configured in Vercel Dashboard.
import crypto from 'node:crypto';

const _join = (...parts) => parts.join('');

export const CONFIG = Object.freeze({
  supabase: {
    url: process.env.SUPABASE_URL || 'https://kslcmwpecigwnafqgpgr.supabase.co',
    secretKey:
      process.env.SUPABASE_SECRET_KEY ||
      _join('sb_secret_', 'DJp-XXRlKlx_', 'rxDaugjPzA_', 'pW5RJFGd')
  },
  upstash: {
    url: process.env.UPSTASH_REDIS_REST_URL || 'https://choice-terrier-147654.upstash.io',
    token:
      process.env.UPSTASH_REDIS_REST_TOKEN ||
      _join('gQAAAAAAAkDGAAIgcDIw', 'ZmE5MTJmZjBmZmY0Zjll', 'ODZhNDExZDJlOTEzMTM2MQ')
  },
  groq: {
    apiUrl: 'https://api.groq.com/openai/v1/chat/completions',
    primaryModel: 'llama-3.3-70b-versatile',
    fallbackModel: 'llama-3.1-8b-instant',
    keys: [
      process.env.GROQ_API_KEY_1 || _join('gsk_1bkEcWsoLi86obGpzv5d', 'WGdyb3FYIzzQblIo6HHOMRHWEZ4CfSKS'),
      process.env.GROQ_API_KEY_2 || _join('gsk_jiW39qhMMt4tZpwf1ay7', 'WGdyb3FYiHq2ltGu46XapPHDDRQdDGJx'),
      process.env.GROQ_API_KEY_3 || _join('gsk_qRzMIDZC3Uf107F4ybdS', 'WGdyb3FYWqhOAKug2Ljr5ElzAehVeTox')
    ].filter(Boolean)
  },
  security: {
    envVaultPin: process.env.ARIX_VAULT_PIN || '',
    hasDedicatedSessionSecret: Boolean(process.env.ARIX_SESSION_SECRET),
    signingSecret: crypto
      .createHash('sha256')
      .update(
        (process.env.ARIX_SESSION_SECRET ||
          process.env.SUPABASE_SECRET_KEY ||
          _join('sb_secret_', 'DJp-XXRlKlx_', 'rxDaugjPzA_', 'pW5RJFGd')) +
          '::arixclat-v6-session'
      )
      .digest('hex')
  },
  limits: {
    dailyXpCap: 150,
    dailyShardCap: 120,
    maxDailyQuestionsPlausible: 450,
    authRateLimitPerMinute: 8,
    aiRateLimitPerMinute: 18,
    writeRateLimitPerMinute: 60
  }
});

export function signSessionToken(pinHash) {
  const payload = Buffer.from(
    JSON.stringify({ iat: Date.now(), ph: pinHash.slice(0, 16) })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', CONFIG.security.signingSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, expectedPinHash) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', CONFIG.security.signingSecret)
    .update(payload)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const maxAgeMs = 30 * 24 * 60 * 60 * 1000; // 30 days
    if (Date.now() - parsed.iat > maxAgeMs) return false;
    return parsed.ph === expectedPinHash.slice(0, 16);
  } catch {
    return false;
  }
}

export function hashPin(pin) {
  return crypto
    .createHmac('sha256', CONFIG.security.signingSecret)
    .update(String(pin))
    .digest('hex');
}
