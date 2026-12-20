// Main SPA Controller for ArixCLAT V6
import {
  apiFetch,
  esc,
  localIsoDate,
  formatReadableDate,
  setToken,
  getOfflineQueue,
  removeSyncedOfflineItems,
  getSavedVisualMode,
  setSavedVisualMode
} from './api.js';
import { destroyAllCharts } from './charts.js';
import { cleanup3DScenes, playLevelUpCinematic } from './scene3d.js';
import { renderDashboard } from './views/dashboard.js';
import { renderDailyPulse } from './views/dailyPulse.js';
import { renderMocks } from './views/mocks.js';
import { renderErrors } from './views/errors.js';
import { renderAnalytics } from './views/analytics.js';
import { renderAnalyst } from './views/analyst.js';
import { renderAscent } from './views/ascent.js';
import { renderVault } from './views/vault.js';
import { renderReports } from './views/reports.js';
import { renderSettings } from './views/settings.js';

const AVATAR_GLYPHS = {
  A: '◆',
  SCALES: '⚖',
  APEX: '♛',
  STAR: '✦',
  FORGE: '❖',
  SHIELD: '⬡'
};

const ROUTES = {
  dashboard: { title: 'Command Center', render: renderDashboard },
  'daily-pulse': { title: 'Daily Pulse · Quick Entry', render: renderDailyPulse },
  mocks: { title: 'Mock Intelligence', render: renderMocks },
  errors: { title: 'Error Intelligence & Vault', render: renderErrors },
  analytics: { title: 'Performance Intelligence & Twin', render: renderAnalytics },
  analyst: { title: 'AI Performance Analyst', render: renderAnalyst },
  ascent: { title: '3D Arix Universe & Campaign', render: renderAscent },
  vault: { title: '3D Hall of Fame & Reward Vault', render: renderVault },
  reports: { title: 'Reports & Premium PDF', render: renderReports },
  settings: { title: 'Blueprint, Goals & Vault Security', render: renderSettings }
};

let currentRoute = 'dashboard';
let appState = null;
let stopLevelUpFx = null;

const app = {
  getVisualMode() {
    return appState?.profile?.visual_mode || getSavedVisualMode();
  },

  navigate(route) {
    if (!ROUTES[route]) route = 'dashboard';
    currentRoute = route;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.route === route);
    });
    document.getElementById('page-title').textContent = ROUTES[route].title;
    document.getElementById('sidebar')?.classList.remove('open');
    if (appState) renderCurrentView();
  },

  async refreshState(rerender = true) {
    try {
      appState = await apiFetch('/api/bootstrap?fresh=1');
      if (appState?.profile?.visual_mode) {
        setSavedVisualMode(appState.profile.visual_mode);
      }
      applyProfileChrome(appState);
      setConnStatus(true, 'Supabase + Redis Live');
      if (rerender) renderCurrentView();
    } catch (err) {
      if (err.status === 401 && err.data?.pin_required) {
        showPinGate();
        return;
      }
      setConnStatus(false, 'Connection Issue');
      document.getElementById('view-root').innerHTML = `
        <div class="glass-card" style="max-width:620px;margin:40px auto;">
          <h2 style="margin-bottom:8px;">Backend Initialization Required</h2>
          <p class="muted small" style="margin-bottom:12px;">${esc(err.message)}</p>
          <p class="small">If this is your first launch, paste and run <code>supabase_schema.sql</code> once in your Supabase SQL Editor, then click Retry.</p>
          <button class="btn btn-primary" style="margin-top:14px;" onclick="location.reload()">Retry Connection</button>
        </div>`;
    }
  },

  toast(message, variant = 'info') {
    const stack = document.getElementById('toast-container');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${variant}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  },

  openModal(title, htmlContent) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = htmlContent;
    document.getElementById('app-modal').classList.remove('hidden');
  },

  closeModal() {
    document.getElementById('app-modal').classList.add('hidden');
  },

  showBreakthrough({ emblem = 'UNLOCKED', title = 'MILESTONE', subtitle = '', accent = '#facc15' }) {
    const overlay = document.getElementById('levelup-overlay');
    const canvas = document.getElementById('levelup-canvas');
    document.getElementById('levelup-emblem').textContent = emblem;
    document.getElementById('levelup-title').textContent = String(title || '').toUpperCase();
    document.getElementById('levelup-sub').textContent = subtitle;
    overlay.classList.remove('hidden');
    if (stopLevelUpFx) stopLevelUpFx();
    if (this.getVisualMode() !== 'reduced_motion') {
      stopLevelUpFx = playLevelUpCinematic(canvas, { accent });
    }
  },

  showLevelUp(levelInfo) {
    this.showBreakthrough({
      emblem: `LVL ${levelInfo.level}`,
      title: levelInfo.title,
      subtitle: `Rank ${levelInfo.level} (${levelInfo.title}) unlocked! Cosmetic progression updated — remember rank titles do not represent CLAT merit rank.`,
      accent: '#facc15'
    });
  },

  updateOfflineBadge() {
    const q = getOfflineQueue();
    const badge = document.getElementById('offline-badge');
    const cnt = document.getElementById('offline-count');
    if (q.length > 0) {
      cnt.textContent = String(q.length);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }
};

function renderCurrentView() {
  destroyAllCharts();
  cleanup3DScenes();
  const root = document.getElementById('view-root');
  if (!root || !appState) return;
  ROUTES[currentRoute].render(root, appState, app);
}

function applyProfileChrome(state) {
  const gam = state.gamification;
  const conf = state.analytics.confidence;
  const p = state.profile;

  const titleItem = (gam.reward_catalog || []).find((c) => c.code === p.active_title);
  const displayTitle = titleItem ? titleItem.name.replace(/^Title:\s*/i, '') : gam.level.title;
  const sigil = AVATAR_GLYPHS[p.active_avatar] || 'A';
  const sigilEl = document.querySelector('.brand-sigil');
  if (sigilEl) sigilEl.textContent = sigil;

  document.getElementById('nav-rank-title').textContent = `LVL ${gam.level.level} · ${displayTitle.toUpperCase()}`;
  const confEl = document.getElementById('nav-confidence');
  confEl.textContent = `${conf.level.toUpperCase()} DATA`;
  confEl.className = `confidence-pill conf-${conf.level.toLowerCase()}`;

  document.getElementById('nav-xp-fill').style.width = `${gam.level.progress_pct}%`;
  document.getElementById('nav-xp').textContent = String(gam.currencies.xp);
  document.getElementById('nav-shards').textContent = String(gam.currencies.arix_shards);
  document.getElementById('nav-mastery').textContent = String(gam.currencies.mastery_points);

  document.body.classList.remove('theme-cyber-navy', 'theme-observatory', 'theme-summit-gold');
  if (p.active_theme === 'THEME_OBSERVATORY') document.body.classList.add('theme-observatory');
  else if (p.active_theme === 'THEME_SUMMIT_GOLD') document.body.classList.add('theme-summit-gold');
  else document.body.classList.add('theme-cyber-navy');

  const vMode = p.visual_mode || getSavedVisualMode();
  document.body.classList.toggle('reduced-motion', vMode === 'reduced_motion');
}

function setConnStatus(ok, label) {
  const dot = document.getElementById('conn-dot');
  const txt = document.getElementById('conn-label');
  if (dot) dot.className = `status-dot ${ok ? 'ok' : 'err'}`;
  if (txt) txt.textContent = label;
}

function showPinGate() {
  document.getElementById('pin-gate').classList.remove('hidden');
  document.getElementById('pin-gate-input')?.focus();
}

// Lossless chunked offline sync (handles > 50 queued entries in batches without ever discarding unsynced/failed items)
async function syncOfflineQueue() {
  if (!navigator.onLine) return;
  let totalSynced = 0;
  let totalFailed = 0;
  let safetyLoops = 0;

  while (safetyLoops < 20) {
    safetyLoops++;
    const q = getOfflineQueue();
    if (!q.length) break;
    const chunk = q.slice(0, 50);
    try {
      const res = await apiFetch('/api/sync', { method: 'POST', body: { queue: chunk } });
      const syncedIds = Array.isArray(res.synced_ids) ? res.synced_ids : [];
      if (syncedIds.length > 0) {
        removeSyncedOfflineItems(syncedIds);
        totalSynced += syncedIds.length;
      }
      totalFailed += (res.failed_items || []).length;
      if (syncedIds.length === 0) break; // stop looping if remaining items all failed validation
    } catch {
      break;
    }
  }

  app.updateOfflineBadge();
  if (totalSynced > 0) {
    app.toast(
      totalFailed > 0
        ? `Synced ${totalSynced} record(s). ${totalFailed} invalid item(s) kept in queue for review.`
        : `Synced ${totalSynced} offline record(s) to Supabase.`,
      'gold'
    );
    await app.refreshState();
  }
}

function wireChromeEvents() {
  document.getElementById('page-date').textContent = `${formatReadableDate(localIsoDate())} · Auto Local Timezone`;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => app.navigate(btn.dataset.route));
  });
  document.querySelectorAll('[data-quick-route]').forEach((btn) => {
    btn.addEventListener('click', () => app.navigate(btn.dataset.quickRoute));
  });

  document.getElementById('menu-toggle')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });
  document.getElementById('sidebar-close')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
  });

  document.getElementById('modal-close')?.addEventListener('click', () => app.closeModal());
  document.getElementById('app-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'app-modal') app.closeModal();
  });

  document.getElementById('levelup-close')?.addEventListener('click', () => {
    document.getElementById('levelup-overlay').classList.add('hidden');
    if (stopLevelUpFx) {
      stopLevelUpFx();
      stopLevelUpFx = null;
    }
  });

  document.getElementById('pin-gate-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = document.getElementById('pin-gate-input').value;
    const errEl = document.getElementById('pin-gate-error');
    errEl.classList.add('hidden');
    try {
      const res = await apiFetch('/api/auth/verify', { method: 'POST', body: { pin } });
      if (res.token) setToken(res.token);
      document.getElementById('pin-gate').classList.add('hidden');
      await app.refreshState();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('sync-now-btn')?.addEventListener('click', syncOfflineQueue);
  window.addEventListener('online', syncOfflineQueue);
}

wireChromeEvents();
app.updateOfflineBadge();
app.refreshState().then(() => syncOfflineQueue());
