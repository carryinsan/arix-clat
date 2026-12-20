// Zero-dependency Supabase PostgREST client (server-only)
import { CONFIG } from './config.js';

function buildHeaders(extra = {}) {
  return {
    apikey: CONFIG.supabase.secretKey,
    Authorization: `Bearer ${CONFIG.supabase.secretKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

async function request(path, options = {}) {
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
      const msg =
        (data && typeof data === 'object' && (data.message || data.error || data.details)) ||
        `Database request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = data && typeof data === 'object' ? data.code : undefined;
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
