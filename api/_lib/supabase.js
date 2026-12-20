// Zero-dependency Supabase PostgREST client (server-only)
// Properly supports BOTH new-format Supabase Secret Keys (`sb_secret_...` via `apikey` header ONLY)
// and legacy JWT `service_role` keys (`eyJ...` via `apikey` + `Authorization: Bearer`).
import { CONFIG } from './config.js';

function buildHeaders(extra = {}) {
  const key = String(CONFIG.supabase.secretKey || '').trim();
  const isLegacyJwt = key.startsWith('eyJ') && key.split('.').length === 3;
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    'User-Agent': 'ArixCLAT-Server/5.0 (Node.js)',
    ...extra
  };
  // Per official Supabase docs: `sb_secret_...` keys are NOT JWTs and MUST NOT be sent
  // in `Authorization: Bearer`, which causes PostgREST/Gateway 401/403 rejections.
  if (isLegacyJwt) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(path, options = {}, attempt = 0) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 8000);
  try {
    const url = `${CONFIG.supabase.url}/rest/v1/${path}`;
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: buildHeaders(options.headers),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    if (!res.ok) {
      const code = data && typeof data === 'object' ? data.code : undefined;
      // Retry once on transient Supabase gateway clock-skew during sb_secret_ -> JWT exchange
      if (attempt === 0 && (code === 'PGRST303' || res.status === 502 || res.status === 503)) {
        await sleep(350);
        return request(path, options, 1);
      }
      const msg =
        (data && typeof data === 'object' && (data.message || data.error || data.details)) ||
        `Database request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = code;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export const db = {
  async select(table, query = '') {
    const qs = query ? `?${query}` : '';
    const rows = await request(`${table}${qs}`, { method: 'GET' });
    return Array.isArray(rows) ? rows : [];
  },

  async insert(table, payload, { returning = true } = {}) {
    const headers = returning ? { Prefer: 'return=representation' } : { Prefer: 'return=minimal' };
    return request(table, { method: 'POST', body: payload, headers });
  },

  async upsert(table, payload, onConflict = '') {
    const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
    return request(`${table}${qs}`, {
      method: 'POST',
      body: payload,
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' }
    });
  },

  async update(table, filterQuery, payload) {
    return request(`${table}?${filterQuery}`, {
      method: 'PATCH',
      body: payload,
      headers: { Prefer: 'return=representation' }
    });
  },

  async remove(table, filterQuery) {
    return request(`${table}?${filterQuery}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' }
    });
  },

  async health() {
    try {
      const rows = await this.select('profile', 'select=id,aspirant_name,level,xp&limit=1');
      return { ok: true, initialized: rows.length > 0 };
    } catch (err) {
      return { ok: false, initialized: false, error: err.message };
    }
  }
};
