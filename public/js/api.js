// Frontend API Client (V3) — Zero secrets in browser; Vault PIN, Persistent Visual Mode & Lossless Offline Queue

const TOKEN_KEY = 'arix_vault_token';
const OFFLINE_KEY = 'arix_offline_queue';
const VISUAL_MODE_KEY = 'arix_visual_mode';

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

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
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

// Lossless selective removal: ONLY removes confirmed synced client_ids (never wipes unsynced tail or failed items)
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
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal
  });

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
