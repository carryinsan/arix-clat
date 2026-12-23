// View 10: Blueprint Customizer (CLAT 2028 Ready), 3-Tier Persistent Visual Modes, Timezone, Campaign Pause, Vault PIN, Full Backup Restore & Audit Trail
import { esc, apiFetch, setToken, setSavedVisualMode } from '../api.js';

export function renderSettings(root, state, app) {
  const p = state.profile;
  const bp = state.blueprint;
  const sections = bp.sections || [];
  const currentVisualMode = p.visual_mode || app.getVisualMode() || 'immersive';

  root.innerHTML = `
    <div class="stack">

      <!-- V9 AI API Keys & Smart 7-Key OpenRouter Rotation Manager -->
      <div class="glass-card" id="v9-ai-keys-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <div class="kpi-label text-purple">AI ENGINE CONFIGURATION · STRICT SEPARATION</div>
            <h3 style="font-size:18px;">Groq Key (AI Analyst Only) &amp; Up to 7 Free OpenRouter Keys (Smart Rotation)</h3>
            <p class="small muted">Your <strong>Groq API key</strong> is used <em>exclusively</em> for AI Analyst performance reports. Your up to <strong>7 free OpenRouter API keys</strong> rotate automatically (least-used + 429 cooldown) on <code>${esc(p.openrouter_model || 'nvidia/nemotron-3-ultra-550b-a55b:free')}</code> for AI Tutor, Practice Lab, Study Library, and Current Affairs.</p>
          </div>
          <div class="row" style="gap:6px;">
            <span class="badge ${p.has_custom_groq_key ? 'badge-green' : 'badge-cyan'}">Groq: ${p.has_custom_groq_key ? 'Connected' : 'Default'}</span>
            <span class="badge badge-purple">OpenRouter: ${p.openrouter_key_count || 0}/7 Keys</span>
          </div>
        </div>

        <div class="grid grid-2" style="gap:16px;align-items:start;">
          <!-- Groq Key (Analyst Only) -->
          <div class="stepper-card">
            <h4 style="margin-bottom:6px;">1. Groq API Key (AI Analyst Only)</h4>
            <p class="tiny muted" style="margin-bottom:10px;">Used strictly by AI Analyst for performance evaluation, weekly briefings, and monthly debriefs.</p>
            <form id="settings-groq-form" class="row" style="gap:8px;">
              <input type="password" id="settings-groq-key" placeholder="gsk_... (leave blank to keep current)" style="flex:1;" autocomplete="off" />
              <button type="submit" class="btn btn-primary btn-sm">Save Groq Key</button>
              ${p.has_custom_groq_key ? '<button type="button" id="settings-groq-clear" class="btn btn-outline btn-sm">Clear</button>' : ''}
            </form>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid #e2e8f0;">
              <h4 style="margin-bottom:6px;">Adaptive Planner Defaults</h4>
              <form id="settings-planner-form" class="row" style="gap:8px;align-items:end;flex-wrap:wrap;">
                <div style="flex:1;min-width:130px;">
                  <label class="tiny muted">Daily Study Minutes</label>
                  <input type="number" id="settings-daily-mins" min="15" max="240" value="${Number(p.daily_study_minutes || 60)}" />
                </div>
                <div style="flex:1;min-width:140px;">
                  <label class="tiny muted">Protected Rest Day</label>
                  <select id="settings-rest-day">
                    ${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d) => `<option value="${d}" ${(p.rest_days || ['Sunday']).includes(d) ? 'selected' : ''}>${d}</option>`).join('')}
                  </select>
                </div>
                <button type="submit" class="btn btn-outline btn-sm">Save Plan Defaults</button>
              </form>
            </div>
          </div>

          <!-- Up to 7 Free OpenRouter Keys -->
          <div class="stepper-card">
            <h4 style="margin-bottom:4px;">2. OpenRouter Free Keys (Max 7 · Smart Rotation)</h4>
            <p class="tiny muted" style="margin-bottom:10px;">Auto-rotates across fast free OpenRouter models (<code>nvidia/nemotron-3.5-lightning:free</code> &rarr; <code>nvidia/nemotron-3.5-super-vl:free</code> &rarr; <code>google/gemma-4-31b-it:free</code> &rarr; <code>openrouter/free</code>). Paste 1–7 keys below — new keys are added alongside your saved keys without erasing existing ones.</p>
            ${
              (p.openrouter_keys_status || []).length
                ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px;">
                    ${p.openrouter_keys_status
                      .map(
                        (k) =>
                          `<span class="badge ${k.status === 'ready' ? 'badge-green' : k.status === 'cooldown' ? 'badge-gold' : 'badge-red'} tiny mono" style="display:inline-flex;align-items:center;gap:6px;">Slot #${k.slot}: ${esc(k.masked)} · ${k.used_today} req${k.cooldown_seconds_left ? ` (CD ${k.cooldown_seconds_left}s)` : ''} <button type="button" class="or-remove-slot" data-remove-slot="${k.slot}" title="Remove Slot #${k.slot}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:800;padding:0 2px;line-height:1;">&times;</button></span>`
                      )
                      .join('')}
                  </div>`
                : '<p class="tiny muted" style="margin-bottom:8px;">No OpenRouter keys saved yet.</p>'
            }
            <form id="settings-or-form" class="stack" style="gap:6px;">
              ${[1, 2, 3, 4, 5, 6, 7]
                .map(
                  (n) =>
                    `<input type="password" class="or-key-slot" data-slot="${n}" placeholder="OpenRouter Key #${n} (sk-or-v1-...)" autocomplete="off" style="font-size:13px;padding:7px 10px;" />`
                )
                .join('')}
              <div class="row" style="gap:8px;margin-top:6px;">
                <button type="submit" class="btn btn-primary btn-sm">Save OpenRouter Keys (Up to 7)</button>
                ${p.openrouter_key_count ? '<button type="button" id="settings-or-clear" class="btn btn-outline btn-sm">Clear All Keys</button>' : ''}
              </div>
            </form>
          </div>
        </div>
      </div>

      <!-- Profile, Study-First Controls & 3-Tier Persistent Graphics Settings -->
      <div class="grid grid-2">
        <div class="glass-card">
          <div class="section-heading"><span>Aspirant Profile, Study-First &amp; Visual Quality</span></div>
          <form id="profile-form" class="stack" style="gap:12px;">
            <div>
              <label>Aspirant Name</label>
              <input type="text" name="aspirant_name" value="${esc(p.aspirant_name)}" required />
            </div>
            <div>
              <label>Target NLU / Programme</label>
              <input type="text" name="target_nlu" value="${esc(p.target_nlu || '')}" />
            </div>
            <div class="grid grid-3">
              <div>
                <label>Aspirational Target Score</label>
                <input type="number" step="0.5" name="target_score" value="${p.target_score}" />
              </div>
              <div>
                <label>Flexible Rest Days / Week</label>
                <input type="number" min="0" max="4" name="rest_days_per_week" value="${p.rest_days_per_week}" />
              </div>
              <div>
                <label>Local Timezone</label>
                <select name="timezone">
                  <option value="Asia/Kolkata" ${(p.timezone || 'Asia/Kolkata') === 'Asia/Kolkata' ? 'selected' : ''}>Asia/Kolkata (IST)</option>
                  <option value="UTC" ${p.timezone === 'UTC' ? 'selected' : ''}>UTC</option>
                  <option value="Asia/Dubai" ${p.timezone === 'Asia/Dubai' ? 'selected' : ''}>Asia/Dubai (GST)</option>
                  <option value="Europe/London" ${p.timezone === 'Europe/London' ? 'selected' : ''}>Europe/London</option>
                  <option value="America/New_York" ${p.timezone === 'America/New_York' ? 'selected' : ''}>America/New_York</option>
                </select>
              </div>
            </div>
            <div class="grid grid-2">
              <div>
                <label>3D Visual Quality Mode (Persists After Refresh)</label>
                <select name="visual_mode">
                  <option value="immersive" ${currentVisualMode === 'immersive' ? 'selected' : ''}>Immersive (Default — Full AAA 3D, God-Rays &amp; Particles)</option>
                  <option value="standard" ${currentVisualMode === 'standard' ? 'selected' : ''}>Standard (Lightweight 3D for Older Devices)</option>
                  <option value="reduced_motion" ${currentVisualMode === 'reduced_motion' ? 'selected' : ''}>Reduced Motion (Static 3D, Zero Animation Loops)</option>
                </select>
              </div>
              <div>
                <label>Showcase Card Presentation Style</label>
                <select name="prestige_style">
                  <option value="classic" ${p.prestige_style === 'classic' ? 'selected' : ''}>Classic Obsidian</option>
                  <option value="prestige" ${(p.prestige_style || 'prestige') === 'prestige' ? 'selected' : ''}>Prestige Sovereign Gold</option>
                  <option value="mythic" ${p.prestige_style === 'mythic' ? 'selected' : ''}>Mythic Cosmic Prism</option>
                </select>
              </div>
            </div>
            <div>
              <label>Next Planned Offline CLAT Task</label>
              <input type="text" name="next_offline_task" value="${esc(p.next_offline_task || '')}" placeholder="e.g., 2 Legal passages + 1 QT DI set" />
            </div>
            <div class="grid grid-2" style="gap:10px;">
              <label class="row" style="margin:0;cursor:pointer;">
                <input type="checkbox" name="campaign_paused" ${p.campaign_paused ? 'checked' : ''} style="width:auto;" />
                <span>Campaign Pause Mode (Boards / Illness)</span>
              </label>
              <label class="row" style="margin:0;cursor:pointer;">
                <input type="checkbox" name="simple_dashboard" ${p.simple_dashboard ? 'checked' : ''} style="width:auto;" />
                <span>Simple Data Mode (Hide 3D Core)</span>
              </label>
            </div>
            <p class="small muted">
              Campaign Pause Mode freezes consistency decay warnings during Class 12 board exams or illness without losing any history, level, or world progress.
            </p>
            <button type="submit" class="btn btn-primary">Save Profile &amp; Preferences</button>
          </form>
        </div>

        <!-- Personal Vault PIN Lock & Full Multi-Entity Backup Restore -->
        <div class="glass-card">
          <div class="section-heading">
            <span>Personal Vault Security Lock</span>
            <span class="badge ${p.pin_protected ? 'badge-green' : 'badge-orange'}">${p.pin_protected ? 'PIN Active' : 'Open Personal Mode'}</span>
          </div>
          <p class="small muted" style="margin-bottom:12px;">
            Designed for a private single-aspirant deployment. Enable a Vault PIN (rate-limited at 8 attempts/min with HMAC session tokens) to protect your deployed URL.
          </p>
          <form id="pin-set-form" class="stack" style="gap:10px;">
            <div>
              <label>Set / Change Vault PIN (4-20 chars, leave empty to disable)</label>
              <input type="password" name="pin" placeholder="Enter new PIN or leave blank to unlock" />
            </div>
            <button type="submit" class="btn btn-outline">Update Vault PIN</button>
          </form>

          <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border-subtle);">
            <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px;">
              <div>
                <div class="kpi-label text-cyan">100% FULL ACCOUNT BACKUP &amp; EXACT RESTORE (JSON)</div>
                <p class="tiny muted" style="margin-top:2px;">
                  Exports and restores <strong>literally everything</strong>: profile, XP/level, blueprint, all practice sessions, mocks, errors, question logs, skill mastery, revision cards, adaptive timetable &amp; tasks, study library, current affairs, anti-repetition history, reports, and AI chat histories. (Your login, PIN &amp; API keys stay safe.)
                </p>
              </div>
            </div>
            <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px;">
              <button type="button" id="export-full-json-btn" class="btn btn-primary btn-sm">Export Full Backup (.json)</button>
              <label for="import-json-file" class="btn btn-outline btn-sm" style="margin:0;cursor:pointer;">Import &amp; Restore Backup (.json)</label>
              <input type="file" id="import-json-file" accept=".json,application/json" style="display:none;" />
            </div>
            <div id="backup-restore-status" class="tiny muted" style="margin-top:8px;"></div>
          </div>
        </div>
      </div>

      <!-- Custom Section Blueprint (CLAT 2028 Adaptable) -->
      <div class="glass-card glow">
        <div class="section-heading">
          <span>Custom Examination Blueprint (CLAT 2028 Pattern Ready)</span>
          <span class="badge badge-cyan">Toggle GK or Adjust Question Counts Anytime</span>
        </div>
        <form id="blueprint-form" class="stack">
          <div class="grid grid-4">
            <div style="grid-column:span 2;">
              <label>Blueprint Name</label>
              <input type="text" name="name" value="${esc(bp.name)}" required />
            </div>
            <div>
              <label>Positive Mark</label>
              <input type="number" step="0.25" name="positive_mark" value="${bp.positive_mark}" />
            </div>
            <div>
              <label>Negative Penalty</label>
              <input type="number" step="0.05" name="negative_mark" value="${bp.negative_mark}" />
            </div>
          </div>
          <div class="grid grid-5">
            ${sections
              .map(
                (s, i) => `
              <div class="stepper-card">
                <label class="row" style="margin:0;cursor:pointer;">
                  <input type="checkbox" data-bp-en="${i}" ${s.enabled !== false ? 'checked' : ''} style="width:auto;" />
                  <strong>${esc(s.label)}</strong>
                </label>
                <input type="number" min="0" max="200" data-bp-q="${i}" value="${s.questions}" class="mono" />
              </div>`
              )
              .join('')}
          </div>
          <div class="row-between">
            <span class="small muted">Changes apply immediately across Daily Pulse, Mock Cards, and Practice Balance analytics.</span>
            <button type="submit" class="btn btn-primary">Save Blueprint</button>
          </div>
        </form>
      </div>

      <!-- Goal Management & Milestone Forecast -->
      <div class="glass-card">
        <div class="section-heading"><span>Personal Preparation Goals (${state.goals.length})</span></div>
        <form id="goal-form" class="grid grid-4" style="margin-bottom:14px;">
          <input type="text" name="title" placeholder="e.g., Reach 105+ median net score" required />
          <select name="metric_type">
            <option value="net_score">Net Score Target</option>
            <option value="accuracy">Accuracy % Target</option>
            <option value="volume">Total Questions Target</option>
          </select>
          <input type="number" step="0.5" name="target_value" placeholder="Target value" required />
          <button type="submit" class="btn btn-primary">Add Goal</button>
        </form>
        <div class="grid grid-3">
          ${
            state.goals.length
              ? state.goals
                  .map(
                    (g) => `
                <div class="stepper-card">
                  <div class="row-between"><strong>${esc(g.title)}</strong><button class="btn btn-danger btn-sm" data-del-goal="${esc(g.id)}">Del</button></div>
                  <div class="mono small text-cyan">Target: ${g.target_value} (${esc(g.metric_type)})</div>
                </div>`
                  )
                  .join('')
              : `<p class="small muted">No personal goals set yet.</p>`
          }
        </div>
      </div>

      <!-- Immutable Audit Trail -->
      <div class="glass-card">
        <div class="section-heading"><span>Versioned Audit &amp; Edit History (${state.audit_records.length})</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Timestamp</th><th>Entity</th><th>Action</th><th>Summary</th></tr></thead>
            <tbody>
              ${
                state.audit_records.length
                  ? state.audit_records
                      .slice(0, 25)
                      .map(
                        (a) => `
                    <tr>
                      <td class="mono small muted">${esc(String(a.created_at).slice(0, 19).replace('T', ' '))}</td>
                      <td><span class="badge badge-cyan">${esc(a.entity_type)}</span></td>
                      <td class="mono small">${esc(a.action)}</td>
                      <td class="small">${esc(a.summary)}</td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="4" class="muted">No audit entries recorded yet.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const vMode = fd.get('visual_mode') || 'immersive';
    setSavedVisualMode(vMode);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: {
          aspirant_name: fd.get('aspirant_name'),
          target_nlu: fd.get('target_nlu'),
          target_score: parseFloat(fd.get('target_score')) || 110,
          rest_days_per_week: parseInt(fd.get('rest_days_per_week'), 10) || 1,
          timezone: fd.get('timezone') || 'Asia/Kolkata',
          visual_mode: vMode,
          prestige_style: fd.get('prestige_style') || 'prestige',
          next_offline_task: fd.get('next_offline_task') || '',
          campaign_paused: fd.get('campaign_paused') === 'on',
          simple_dashboard: fd.get('simple_dashboard') === 'on'
        }
      });
      app.toast(`Preferences saved (Visual Mode: ${vMode}).`);
      await app.refreshState();
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('pin-set-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = new FormData(e.target).get('pin');
    try {
      const res = await apiFetch('/api/auth/set-pin', { method: 'POST', body: { pin } });
      if (res.token) setToken(res.token);
      else setToken('');
      app.toast(res.pin_protected ? 'Vault PIN enabled!' : 'Vault PIN disabled.');
      await app.refreshState();
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('blueprint-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const updatedSections = sections.map((s, i) => ({
      ...s,
      enabled: Boolean(root.querySelector(`[data-bp-en="${i}"]`)?.checked),
      questions: parseInt(root.querySelector(`[data-bp-q="${i}"]`)?.value, 10) || 0
    }));
    try {
      await apiFetch('/api/blueprint', {
        method: 'PUT',
        body: {
          name: fd.get('name'),
          positive_mark: parseFloat(fd.get('positive_mark')) || 1,
          negative_mark: parseFloat(fd.get('negative_mark')) || 0.25,
          sections: updatedSections
        }
      });
      app.toast('Examination blueprint updated!');
      await app.refreshState();
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('goal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: {
          title: fd.get('title'),
          metric_type: fd.get('metric_type'),
          target_value: parseFloat(fd.get('target_value'))
        }
      });
      app.toast('Goal added.');
      await app.refreshState();
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  root.querySelectorAll('[data-del-goal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/goals/${btn.dataset.delGoal}`, { method: 'DELETE' });
        app.toast('Goal removed.');
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  const backupStatusEl = document.getElementById('backup-restore-status');

  document.getElementById('export-full-json-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('export-full-json-btn');
    if (btn) btn.disabled = true;
    if (backupStatusEl) backupStatusEl.textContent = 'Preparing complete account backup...';
    try {
      const exported = await apiFetch('/api/export');
      const jsonText = JSON.stringify(exported, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `arixclat-full-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      const s = exported.summary || {};
      const msg = `Backup downloaded! Saved ${s.sessions || 0} sessions, ${s.mocks || 0} mocks, ${s.errors || 0} errors, ${s.question_logs || 0} Q-logs, ${s.revision_items || 0} revision cards, ${s.study_materials || 0} materials, ${s.current_affairs || 0} current affairs, ${s.tasks || 0} tasks, and ${s.app_state_items || 0} saved chat/state records.`;
      if (backupStatusEl) backupStatusEl.textContent = msg;
      app.toast('Full account JSON backup downloaded!', 'gold');
    } catch (err) {
      if (backupStatusEl) backupStatusEl.textContent = `Export failed: ${err.message}`;
      app.toast(`Export failed: ${err.message}`, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  document.getElementById('import-json-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const confirmed = window.confirm(
      'Exact Full Restore will replace your current study data with the exact snapshot from this backup file (your login, Vault PIN, and saved API keys will remain untouched). Continue?'
    );
    if (!confirmed) {
      e.target.value = '';
      return;
    }
    if (backupStatusEl) backupStatusEl.textContent = 'Reading backup file and restoring everything...';
    try {
      const parsed = JSON.parse(await file.text());
      const payload = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid JSON backup file.');
      }

      let res = null;
      let pass = 0;
      const maxPasses = 12;
      while (pass < maxPasses) {
        pass++;
        if (backupStatusEl && pass > 1) {
          backupStatusEl.textContent = `Restoring large backup (pass ${pass})...`;
        }
        res = await apiFetch('/api/import', {
          method: 'POST',
          body: {
            data: payload,
            replace_all: true,
            force_reimport: pass === 1
          }
        });
        if (!res || res.status !== 'partial') break;
      }

      const summaryMsg = `Exact restore complete! Restored ${res.imported_sessions || 0} sessions, ${res.imported_mocks || 0} mocks, ${res.imported_errors || 0} errors, ${res.imported_question_logs || 0} Q-logs, ${res.imported_revision_items || 0} cards, ${res.imported_study_materials || 0} library items, ${res.imported_current_affairs || 0} CA notes, ${res.imported_tasks || 0} tasks, and ${res.imported_app_state || 0} chat/state records.`;
      if (backupStatusEl) backupStatusEl.textContent = summaryMsg;
      app.toast('Full account restored identically!', 'gold');
      await app.refreshState();
    } catch (err) {
      if (backupStatusEl) backupStatusEl.textContent = `Restore failed: ${err.message}`;
      app.toast(`Restore failed: ${err.message}`, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('settings-groq-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = document.getElementById('settings-groq-key')?.value?.trim() || '';
    if (!key.startsWith('gsk_')) {
      app.toast('Groq API keys start with gsk_.', 'error');
      return;
    }
    try {
      await apiFetch('/api/profile', { method: 'PATCH', body: { custom_groq_key: key } });
      app.toast('Groq API key saved (strictly for AI Analyst).', 'gold');
      await app.refreshState(true);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('settings-groq-clear')?.addEventListener('click', async () => {
    try {
      await apiFetch('/api/profile', { method: 'PATCH', body: { custom_groq_key: '' } });
      app.toast('Personal Groq key cleared.', 'info');
      await app.refreshState(true);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  root.querySelectorAll('.or-remove-slot').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const slot = Number(btn.dataset.removeSlot);
      try {
        const res = await apiFetch('/api/profile', { method: 'PATCH', body: { remove_openrouter_slot: slot } });
        const count = res?.profile?.openrouter_key_count ?? 0;
        app.toast(`Removed key #${slot}. Active keys: ${count}/7.`, 'info');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  document.getElementById('settings-or-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawKeys = [];
    root.querySelectorAll('.or-key-slot').forEach((el) => {
      String(el.value || '')
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 12)
        .forEach((k) => {
          if (!rawKeys.includes(k)) rawKeys.push(k);
        });
    });
    if (!rawKeys.length) {
      app.toast('Paste at least 1 valid OpenRouter API key (starts with sk-or-v1-...).', 'error');
      return;
    }
    if (rawKeys.length > 7) {
      app.toast('Maximum 7 OpenRouter API keys allowed.', 'error');
      return;
    }
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PATCH',
        body: { openrouter_keys: rawKeys, openrouter_keys_mode: 'merge' }
      });
      const totalSaved = res?.profile?.openrouter_key_count ?? rawKeys.length;
      app.toast(`Saved! Now rotating ${totalSaved}/7 OpenRouter key(s).`, 'gold');
      await app.refreshState(true, { fresh: true });
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('settings-or-clear')?.addEventListener('click', async () => {
    try {
      await apiFetch('/api/profile', { method: 'PATCH', body: { openrouter_keys: [] } });
      app.toast('All OpenRouter keys cleared.', 'info');
      await app.refreshState(true);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('settings-planner-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: {
          daily_study_minutes: Number(document.getElementById('settings-daily-mins').value || 60),
          rest_days: [document.getElementById('settings-rest-day').value]
        }
      });
      app.toast('Adaptive Planner defaults saved!', 'gold');
      await app.refreshState(true);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });
}
