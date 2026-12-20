// Frontend API Client (V8) — Sliding 10-day inactivity cookie/token, Instant SWR Cache & Lossless Offline Queue

const TOKEN_KEY = 'arix_vault_token';
const LAST_ACTIVE_KEY = 'arix_last_active_at';
const STATE_CACHE_KEY = 'arix_state_cache_v8';
const OFFLINE_KEY = 'arix_offline_queue';
const VISUAL_MODE_KEY = 'arix_visual_mode';
const INACTIVITY_MAX_MS = 10 * 24 * 60 * 60 * 1000; // 10 days of inactivity

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function localIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(iso) {
  try {
    const dt = new Date(`${iso}T12:00:00`);
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(dt);
  } catch {
    return iso;
  }
}

export function hasPresenceCookie() {
  try {
    return /(?:^|;\s*)arix_session_active=1(?:;|$)/.test(document.cookie || '');
  } catch {
    return false;
  }
}

export function touchSessionActivity() {
  try {
    localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
  } catch {}
}

export function getToken() {
  try {
    const token = localStorage.getItem(TOKEN_KEY) || '';
    if (!token) return '';
    const lastActive = Number(localStorage.getItem(LAST_ACTIVE_KEY) || 0);
    if (lastActive && Date.now() - lastActive > INACTIVITY_MAX_MS) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LAST_ACTIVE_KEY);
      localStorage.removeItem(STATE_CACHE_KEY);
      return '';
    }
    return token;
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      touchSessionActivity();
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LAST_ACTIVE_KEY);
      localStorage.removeItem(STATE_CACHE_KEY);
    }
  } catch {}
}

export function getCachedState() {
  try {
    const lastActive = Number(localStorage.getItem(LAST_ACTIVE_KEY) || 0);
    if (lastActive && Date.now() - lastActive > INACTIVITY_MAX_MS) {
      localStorage.removeItem(STATE_CACHE_KEY);
      return null;
    }
    const raw = localStorage.getItem(STATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.data && parsed.saved_at ? parsed.data : null;
  } catch {
    return null;
  }
}

export function setCachedState(data) {
  try {
    if (!data || typeof data !== 'object') return;
    localStorage.setItem(STATE_CACHE_KEY, JSON.stringify({ saved_at: Date.now(), data }));
  } catch {}
}

export function clearCachedState() {
  try {
    localStorage.removeItem(STATE_CACHE_KEY);
  } catch {}
}

export function getSavedVisualMode() {
  const m = localStorage.getItem(VISUAL_MODE_KEY);
  return ['immersive', 'standard', 'reduced_motion'].includes(m) ? m : 'immersive';
}

export function setSavedVisualMode(mode) {
  if (['immersive', 'standard', 'reduced_motion'].includes(mode)) {
    localStorage.setItem(VISUAL_MODE_KEY, mode);
  }
}

export function getOfflineQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFLINE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function enqueueOffline(type, payload) {
  const q = getOfflineQueue();
  const clientId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `off_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  q.push({ client_id: clientId, type, payload, queued_at: new Date().toISOString() });
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(q));
  return q.length;
}

export function removeSyncedOfflineItems(syncedIds = []) {
  const syncedSet = new Set(syncedIds);
  const remaining = getOfflineQueue().filter((item) => !syncedSet.has(item.client_id));
  if (remaining.length === 0) localStorage.removeItem(OFFLINE_KEY);
  else localStorage.setItem(OFFLINE_KEY, JSON.stringify(remaining));
  return remaining.length;
}

export function clearOfflineQueue() {
  localStorage.removeItem(OFFLINE_KEY);
}

export async function apiFetch(path, { method = 'GET', body, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['X-Arix-Token'] = token;

  const res = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal
  });

  // Sync sliding 10-day token renewal from server on every authenticated request
  const refreshedToken = res.headers?.get?.('X-Arix-Refresh-Token');
  if (refreshedToken) {
    setToken(refreshedToken);
  }

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
