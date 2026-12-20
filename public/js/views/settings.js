// View 10: Blueprint Customizer (CLAT 2028 Ready), 3-Tier Persistent Visual Modes, Timezone, Campaign Pause, Vault PIN, Full Backup Restore & Audit Trail
import { esc, apiFetch, setToken, setSavedVisualMode } from '../api.js';

export function renderSettings(root, state, app) {
  const p = state.profile;
  const bp = state.blueprint;
  const sections = bp.sections || [];
  const currentVisualMode = p.visual_mode || app.getVisualMode() || 'immersive';

  root.innerHTML = `
    <div class="stack">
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
            <div class="kpi-label" style="margin-bottom:6px;">FULL BACKUP RESTORE (JSON — PROFILE, BLUEPRINT, SESSIONS, MOCKS, ERRORS, GOALS, REWARDS)</div>
            <input type="file" id="import-json-file" accept=".json" />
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

  document.getElementById('import-json-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const payload = parsed.data || parsed;
      const res = await apiFetch('/api/import', {
        method: 'POST',
        body: { data: payload }
      });
      app.toast(
        `Restored ${res.imported_sessions} sessions, ${res.imported_mocks} mocks, ${res.imported_errors} errors, ${res.imported_goals} goals, ${res.imported_rewards} rewards.`,
        'gold'
      );
      await app.refreshState();
    } catch (err) {
      app.toast(`Restore failed: ${err.message}`, 'error');
    }
  });
}
