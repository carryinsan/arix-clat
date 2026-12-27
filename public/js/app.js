// Main SPA Controller for ArixCLAT V11
import {
  apiFetch,
  esc,
  localIsoDate,
  formatReadableDate,
  getToken,
  setToken,
  hasPresenceCookie,
  touchSessionActivity,
  getCachedState,
  setCachedState,
  clearCachedState,
  getOfflineQueue,
  removeSyncedOfflineItems,
  getSavedVisualMode,
  setSavedVisualMode
} from './api.js';
import { destroyAllCharts } from './charts.js';
import { cleanup3DScenes, playLevelUpCinematic } from './scene3d.js';
import { renderDashboard } from './views/dashboard.js';
import { renderCommand } from './views/command.js';
import { renderSyllabus } from './views/syllabus.js';
import { renderDailyPulse } from './views/dailyPulse.js';
import { renderMocks } from './views/mocks.js';
import { renderErrors } from './views/errors.js';
import { renderAnalytics } from './views/analytics.js';
import { renderAnalyst } from './views/analyst.js';
import { renderAscent } from './views/ascent.js';
import { renderVault } from './views/vault.js';
import { renderReports } from './views/reports.js';
import { renderSettings } from './views/settings.js';
import { renderPracticeLab } from './views/practiceLab.js';
import { renderRevision } from './views/revision.js';
import { renderCurrentAffairs } from './views/currentAffairs.js';
import { renderTutor } from './views/tutor.js';
import { renderLibrary } from './views/library.js';

const AVATAR_GLYPHS = {
  A: '◆',
  SCALES: '⚖',
  APEX: '♛',
  STAR: '✦',
  FORGE: '❖',
  SHIELD: '⬡'
};

const ROUTES = {
  dashboard: { title: 'Preparation Home', render: renderDashboard },
  command: { title: 'Preparation Command System', render: renderCommand },
  syllabus: { title: 'CLAT Syllabus Intelligence', render: renderSyllabus },
  'practice-lab': { title: 'CLAT Practice Lab', render: renderPracticeLab },
  'daily-pulse': { title: 'Smart Input & Practice Log', render: renderDailyPulse },
  mocks: { title: 'Mock & Answer Import Centre', render: renderMocks },
  revision: { title: 'Spaced Repetition Revision', render: renderRevision },
  'current-affairs': { title: 'Current Affairs Command Centre', render: renderCurrentAffairs },
  tutor: { title: 'AI Study Helper', render: renderTutor },
  analytics: { title: 'Advanced Analytics — Command Overview', render: (r, s, a) => renderAnalytics(r, s, a, 'overview') },
  'analytics-overview': { title: 'Advanced Analytics — Command Overview', render: (r, s, a) => renderAnalytics(r, s, a, 'overview') },
  'analytics-skills': { title: 'Advanced Analytics — 31-Skill Intelligence', render: (r, s, a) => renderAnalytics(r, s, a, 'skills') },
  'analytics-errors': { title: 'Advanced Analytics — Error & Intelligence Graph', render: (r, s, a) => renderAnalytics(r, s, a, 'errors') },
  'analytics-execution': { title: 'Advanced Analytics — Exam Execution', render: (r, s, a) => renderAnalytics(r, s, a, 'execution') },
  'analytics-passages': { title: 'Advanced Analytics — Passage Intelligence', render: (r, s, a) => renderAnalytics(r, s, a, 'passages') },
  'analytics-retention': { title: 'Advanced Analytics — Retention Intelligence', render: (r, s, a) => renderAnalytics(r, s, a, 'retention') },
  'analytics-roi': { title: 'Advanced Analytics — Study ROI & Timer', render: (r, s, a) => renderAnalytics(r, s, a, 'roi') },
  'analytics-mocks': { title: 'Advanced Analytics — Mock Intelligence', render: (r, s, a) => renderAnalytics(r, s, a, 'mocks') },
  'analytics-readiness': { title: 'Advanced Analytics — Readiness & Experiments', render: (r, s, a) => renderAnalytics(r, s, a, 'readiness') },
  library: { title: 'Study Library', render: renderLibrary },
  errors: { title: 'Mistake Tracker', render: renderErrors },
  analyst: { title: 'AI Analyst (Groq)', render: renderAnalyst },
  ascent: { title: '3D Journey', render: renderAscent },
  vault: { title: '3D Trophies & Rewards', render: renderVault },
  reports: { title: 'Reports & PDF', render: renderReports },
  settings: { title: 'Settings, AI Keys & Backup', render: renderSettings }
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
    const normalizedRoute = route === 'analytics' ? 'analytics-overview' : route;
    const isAna = normalizedRoute.startsWith('analytics-');
    const anaGroup = document.getElementById('nav-group-analytics');
    const anaToggle = document.getElementById('nav-analytics-toggle');
    if (anaGroup && isAna) {
      anaGroup.classList.add('expanded');
      anaToggle?.setAttribute('aria-expanded', 'true');
    }
    document.querySelectorAll('.nav-item').forEach((btn) => {
      if (btn.id === 'nav-analytics-toggle') {
        btn.classList.toggle('active', isAna);
      } else {
        btn.classList.toggle('active', btn.dataset.route === normalizedRoute);
      }
    });
    document.getElementById('page-title').textContent = ROUTES[route].title;
    document.getElementById('sidebar')?.classList.remove('open');
    if (appState) renderCurrentView();
  },

  pendingLiveTask: null,

  launchLiveTask(taskConfig) {
    this.pendingLiveTask = taskConfig || null;
    this.navigate((taskConfig && taskConfig.view) || 'practice-lab');
  },

  consumePendingLiveTask() {
    const task = this.pendingLiveTask;
    this.pendingLiveTask = null;
    return task;
  },

  async refreshState(rerender = true, { fresh = false } = {}) {
    try {
      const endpoint = fresh ? '/api/bootstrap?fresh=1' : '/api/bootstrap';
      appState = await apiFetch(endpoint);
      setCachedState(appState);
      touchSessionActivity();
      if (appState?.profile?.visual_mode) {
        setSavedVisualMode(appState.profile.visual_mode);
      }
      applyProfileChrome(appState);
      setConnStatus(true, 'Synced · 10d Session');
      if (rerender) renderCurrentView();
    } catch (err) {
      if (err.status === 401 && (err.data?.auth_required || err.data?.pin_required)) {
        setToken('');
        setConnStatus(false, 'Sign In Required');
        showAuthGate('login');
        return;
      }
      setConnStatus(false, 'Connection Issue');
      document.getElementById('view-root').innerHTML = `
        <div class="glass-card" style="max-width:620px;margin:40px auto;">
          <h2 style="margin-bottom:8px;">Backend Initialization Required</h2>
          <p class="muted small" style="margin-bottom:12px;">${esc(err.message)}</p>
          <p class="small">Paste and run <code>supabase_v9_patch.sql</code> (or <code>supabase_schema.sql</code>) once in your Supabase SQL Editor to grant <code>service_role</code> privileges and initialize multi-user isolation, then click Retry.</p>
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

  const acctBar = document.getElementById('account-bar');
  const acctEmail = document.getElementById('nav-account-email');
  if (acctBar && acctEmail && p.account_email) {
    acctEmail.textContent = p.account_email;
    acctBar.classList.remove('hidden');
  }
}

function setConnStatus(ok, label) {
  const dot = document.getElementById('conn-dot');
  const txt = document.getElementById('conn-label');
  if (dot) dot.className = `status-dot ${ok ? 'ok' : 'err'}`;
  if (txt) txt.textContent = label;
}

let currentAuthMode = 'login';

function setAuthMode(mode) {
  currentAuthMode = mode === 'signup' ? 'signup' : 'login';
  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.authMode === currentAuthMode);
  });
  const isSignup = currentAuthMode === 'signup';
  document.getElementById('auth-name-wrap')?.classList.toggle('hidden', !isSignup);
  const heading = document.getElementById('auth-heading');
  const submitBtn = document.getElementById('auth-submit-btn');
  const pwdInput = document.getElementById('auth-password-input');
  if (heading) heading.textContent = isSignup ? 'Create Your ArixCLAT Vault' : 'Sign In to Your Command Center';
  if (submitBtn) submitBtn.textContent = isSignup ? 'Create Account & Enter' : 'Sign In';
  if (pwdInput) pwdInput.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  document.getElementById('auth-gate-error')?.classList.add('hidden');
}

function showAuthGate(mode = 'login') {
  setAuthMode(mode);
  document.getElementById('auth-gate')?.classList.remove('hidden');
  document.getElementById('auth-email-input')?.focus();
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
    btn.addEventListener('click', () => {
      if (btn.id === 'nav-analytics-toggle') {
        const grp = document.getElementById('nav-group-analytics');
        if (grp) {
          const willOpen = !grp.classList.contains('expanded');
          grp.classList.toggle('expanded', willOpen);
          btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        }
        if (!currentRoute.startsWith('analytics')) {
          app.navigate('analytics-overview');
        }
        return;
      }
      app.navigate(btn.dataset.route);
    });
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

  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode));
  });

  document.getElementById('auth-gate-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email-input')?.value?.trim() || '';
    const password = document.getElementById('auth-password-input')?.value || '';
    const aspirant_name = document.getElementById('auth-name-input')?.value?.trim() || '';
    const errEl = document.getElementById('auth-gate-error');
    const submitBtn = document.getElementById('auth-submit-btn');
    errEl?.classList.add('hidden');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const endpoint = currentAuthMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload = currentAuthMode === 'signup' ? { email, password, aspirant_name } : { email, password };
      const res = await apiFetch(endpoint, { method: 'POST', body: payload });
      if (res.token) setToken(res.token);
      document.getElementById('auth-gate')?.classList.add('hidden');
      document.getElementById('auth-gate-form')?.reset();
      app.toast(currentAuthMode === 'signup' ? 'Private ArixCLAT vault created!' : 'Signed in to your vault.', 'gold');
      await app.refreshState();
      await syncOfflineQueue();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('signout-btn')?.addEventListener('click', () => {
    apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken('');
    clearCachedState();
    appState = null;
    destroyAllCharts();
    cleanup3DScenes();
    document.getElementById('account-bar')?.classList.add('hidden');
    document.getElementById('view-root').innerHTML = `
      <div class="loading-state">
        <p class="muted">Signed out safely. Sign in to resume your CLAT 2028 command center.</p>
      </div>`;
    showAuthGate('login');
  });

  document.getElementById('sync-now-btn')?.addEventListener('click', syncOfflineQueue);
  window.addEventListener('online', syncOfflineQueue);
}

wireChromeEvents();
app.updateOfflineBadge();

// V11 PWA Service Worker Registration (app shell offline cache; never caches /api/*)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const initialToken = getToken();
const hasCookie = hasPresenceCookie();

if (!initialToken && !hasCookie) {
  setConnStatus(false, 'Sign In Required');
  showAuthGate('login');
} else {
  // Instant smart render from local cache (Stale-While-Revalidate) while fresh data loads
  const cached = getCachedState();
  if (cached) {
    try {
      appState = cached;
      if (cached?.profile?.visual_mode) setSavedVisualMode(cached.profile.visual_mode);
      applyProfileChrome(cached);
      setConnStatus(true, 'Refreshing...');
      renderCurrentView();
    } catch {
      clearCachedState();
    }
  }
  touchSessionActivity();
  app.refreshState(true, { fresh: false })
    .then(() => syncOfflineQueue())
    .catch(() => {
      setConnStatus(false, 'Sign In Required');
      showAuthGate('login');
    });
}
