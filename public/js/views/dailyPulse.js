// View 2: Quick Data Entry — Daily Pulse (Express / Standard / Detailed + Multi-Session + Offline)
import { esc, localIsoDate, apiFetch, enqueueOffline } from '../api.js';

export function renderDailyPulse(root, state, app) {
  const today = localIsoDate();
  let mode = state.profile.preferred_entry_mode || 'express';
  const activeSections = (state.blueprint.sections || []).filter((s) => s.enabled !== false);
  const lastSession = state.sessions[0] || null;
  const todaySessions = state.sessions.filter((s) => s.log_date === today);
  const todayMerged = state.daily_logs.find((d) => d.log_date === today);

  function paint() {
    root.innerHTML = `
      <div class="stack">
        <div class="glass-card glow">
          <div class="row-between" style="margin-bottom:14px;">
            <div>
              <div class="kpi-label">DAILY PULSE · AUTO LOCAL DATE</div>
              <h2 style="font-family:var(--font-display);font-size:21px;">Log Today's Preparation</h2>
              <p class="small muted">Practice volume is tracked separately from accuracy. Multiple sessions on the same day merge automatically without overwriting.</p>
            </div>
            <div class="tab-bar" role="tablist">
              <button class="tab-btn ${mode === 'express' ? 'active' : ''}" data-mode="express">Express (30s)</button>
              <button class="tab-btn ${mode === 'standard' ? 'active' : ''}" data-mode="standard">Standard</button>
              <button class="tab-btn ${mode === 'detailed' ? 'active' : ''}" data-mode="detailed">Detailed</button>
            </div>
          </div>

          <form id="pulse-form" class="stack">
            <div class="grid grid-3">
              <div>
                <label>Date (Auto Local Timezone)</label>
                <input type="date" name="log_date" value="${today}" required />
              </div>
              <div>
                <label>Session Slot</label>
                <select name="session_label">
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening" selected>Evening</option>
                  <option value="Night">Night</option>
                  <option value="Custom">Custom</option>
                </select>
              </div>
              <div>
                <label>Count Meaning</label>
                <select name="count_unit">
                  <option value="questions_attempted">Questions Attempted</option>
                  <option value="sets_completed">Sets / Passages Completed</option>
                </select>
              </div>
            </div>

            <div class="row-between">
              <span class="kpi-label">SECTION COUNTS</span>
              <div class="row">
                ${
                  lastSession
                    ? `<button type="button" class="btn btn-outline btn-sm" id="use-last-btn">Use Last Values</button>`
                    : ''
                }
                <button type="button" class="btn btn-outline btn-sm" id="quick-clear-btn">Reset to 0</button>
              </div>
            </div>

            <div class="grid grid-5">
              ${activeSections
                .map(
                  (sec) => `
                <div class="stepper-card">
                  <div style="font-weight:600;font-size:13px;">${esc(sec.label)}</div>
                  <div class="stepper-controls">
                    <button type="button" class="step-btn" data-step="${esc(sec.key)}" data-delta="-5">-5</button>
                    <input type="number" min="0" max="500" value="0" name="sec_${esc(sec.key)}" data-sec-input="${esc(sec.key)}" />
                    <button type="button" class="step-btn" data-step="${esc(sec.key)}" data-delta="5">+5</button>
                  </div>
                </div>`
                )
                .join('')}
            </div>

            <div class="row-between glass-card" style="padding:12px 16px;">
              <div>
                <span class="kpi-label">SESSION TOTAL</span>
                <div id="pulse-total" class="kpi-value text-cyan" style="margin:0;">0</div>
              </div>
              <div style="width:200px;">
                <label>Approx. Time (minutes)</label>
                <input type="number" min="0" max="960" name="duration_minutes" value="45" />
              </div>
            </div>

            ${
              mode !== 'express'
                ? `
              <div class="grid grid-2">
                <div>
                  <label>Source / Book / Provider (Optional)</label>
                  <input type="text" name="source_provider" placeholder="e.g., LegalEdge Sectional, PYQ 2024, RS Aggarwal" />
                </div>
                <div>
                  <label>Topic / Focus Area (Optional)</label>
                  <input type="text" name="topic" placeholder="e.g., Percentage & Ratios, Inference Passages" />
                </div>
              </div>`
                : ''
            }

            ${
              mode === 'detailed'
                ? `
              <div class="grid grid-3">
                <div>
                  <label>Correct Count (Optional)</label>
                  <input type="number" min="0" name="correct_count" placeholder="Leave blank if ungraded" />
                </div>
                <div>
                  <label>Wrong Count (Optional)</label>
                  <input type="number" min="0" name="wrong_count" placeholder="Leave blank if ungraded" />
                </div>
                <div>
                  <label>Difficulty (1-5)</label>
                  <select name="difficulty">
                    <option value="">Not rated</option>
                    <option value="1">1 — Easy</option>
                    <option value="2">2 — Moderate</option>
                    <option value="3">3 — CLAT Level</option>
                    <option value="4">4 — Challenging</option>
                    <option value="5">5 — Stretch</option>
                  </select>
                </div>
              </div>
              <div>
                <label>Session Notes (Optional)</label>
                <textarea name="notes" placeholder="Key observation, speed note, or focus takeaway..."></textarea>
              </div>`
                : ''
            }

            <div class="row-between">
              <span class="small muted">Daily XP cap applies automatically. Self-reported data integrity preserved.</span>
              <button type="submit" class="btn btn-primary" id="pulse-submit">Save Preparation Session</button>
            </div>
          </form>
        </div>

        <!-- Today's Merged Sessions -->
        <div class="glass-card">
          <div class="section-heading">
            <span>Today's Combined Sessions (${todaySessions.length})</span>
            <span class="badge badge-cyan">Merged Total: ${Number(todayMerged?.total_questions || 0)} Qs · ${Number(todayMerged?.duration_minutes || 0)} min</span>
          </div>
          ${
            todaySessions.length
              ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Slot</th><th>Counts</th><th>Total</th><th>Time</th><th>Source / Topic</th><th>Actions</th></tr></thead>
                <tbody>
                  ${todaySessions
                    .map(
                      (s) => `
                    <tr>
                      <td><span class="badge badge-purple">${esc(s.session_label)}</span></td>
                      <td class="mono small">${esc(
                        Object.entries(s.section_counts || {})
                          .filter(([, v]) => v > 0)
                          .map(([k, v]) => `${k.toUpperCase()}:${v}`)
                          .join(' · ')
                      )}</td>
                      <td class="mono"><strong>${s.total_questions}</strong></td>
                      <td class="mono">${s.duration_minutes}m</td>
                      <td class="small muted">${esc([s.source_provider, s.topic].filter(Boolean).join(' — ') || '—')}</td>
                      <td>
                        <button class="btn btn-danger btn-sm" data-del-session="${esc(s.id)}">Delete</button>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
              : `<p class="small muted">No sessions logged yet for ${today}. Log your morning, afternoon, or evening practice above.</p>`
          }
        </div>

        <!-- Recent Daily History -->
        <div class="glass-card">
          <div class="section-heading"><span>Recent Daily Preparation History</span></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Sessions</th><th>Total Questions</th><th>Time (min)</th><th>Section Breakdown</th></tr></thead>
              <tbody>
                ${
                  state.daily_logs.length
                    ? state.daily_logs
                        .slice(0, 14)
                        .map(
                          (d) => `
                      <tr>
                        <td class="mono">${esc(d.log_date)}</td>
                        <td class="mono">${d.session_count}</td>
                        <td class="mono text-cyan"><strong>${d.total_questions}</strong></td>
                        <td class="mono">${d.duration_minutes}m</td>
                        <td class="small mono muted">${esc(
                          Object.entries(d.section_counts || {})
                            .filter(([, v]) => v > 0)
                            .map(([k, v]) => `${k}:${v}`)
                            .join(' · ')
                        )}</td>
                      </tr>`
                        )
                        .join('')
                    : `<tr><td colspan="5" class="muted">No preparation days logged yet.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Mode switch & remember preference
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        mode = btn.dataset.mode;
        paint();
        try {
          await apiFetch('/api/profile', { method: 'PATCH', body: { preferred_entry_mode: mode } });
          state.profile.preferred_entry_mode = mode;
        } catch {
          // non-blocking preference save
        }
      });
    });

    const updateTotal = () => {
      let sum = 0;
      root.querySelectorAll('[data-sec-input]').forEach((inp) => {
        sum += Math.max(0, parseInt(inp.value, 10) || 0);
      });
      const totEl = document.getElementById('pulse-total');
      if (totEl) totEl.textContent = String(sum);
    };

    root.querySelectorAll('[data-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = root.querySelector(`[data-sec-input="${btn.dataset.step}"]`);
        if (!inp) return;
        const next = Math.max(0, Math.min(500, (parseInt(inp.value, 10) || 0) + parseInt(btn.dataset.delta, 10)));
        inp.value = String(next);
        updateTotal();
      });
    });
    root.querySelectorAll('[data-sec-input]').forEach((inp) => inp.addEventListener('input', updateTotal));

    document.getElementById('quick-clear-btn')?.addEventListener('click', () => {
      root.querySelectorAll('[data-sec-input]').forEach((inp) => (inp.value = '0'));
      updateTotal();
    });

    document.getElementById('use-last-btn')?.addEventListener('click', () => {
      if (!lastSession?.section_counts) return;
      for (const [k, v] of Object.entries(lastSession.section_counts)) {
        const inp = root.querySelector(`[data-sec-input="${k}"]`);
        if (inp) inp.value = String(v);
      }
      updateTotal();
    });

    const submitSession = async (payload) => {
      try {
        const res = await apiFetch('/api/sessions', { method: 'POST', body: payload });
        app.toast(`Saved ${payload.total_questions} questions (+${res.reward.xp_awarded} XP, +${res.reward.shards_awarded} Shards)`, 'gold');
        if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
        await app.refreshState();
      } catch (err) {
        if (err.status === 409 && err.data?.warning) {
          if (window.confirm(`${err.message}\n\nProceed anyway?`)) {
            await submitSession({ ...payload, force_duplicate: true });
          }
          return;
        }
        if (!navigator.onLine) {
          enqueueOffline('session', payload);
          app.updateOfflineBadge();
          app.toast('Offline: session saved locally and queued for auto-sync.');
          return;
        }
        app.toast(err.message, 'error');
      }
    };

    document.getElementById('pulse-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sectionCounts = {};
      let total = 0;
      for (const sec of activeSections) {
        const val = Math.max(0, parseInt(fd.get(`sec_${sec.key}`), 10) || 0);
        sectionCounts[sec.key] = val;
        total += val;
      }
      if (total <= 0) {
        app.toast('Enter at least 1 question before saving.', 'error');
        return;
      }
      const payload = {
        log_date: fd.get('log_date'),
        entry_mode: mode,
        session_label: fd.get('session_label'),
        count_unit: fd.get('count_unit'),
        section_counts: sectionCounts,
        total_questions: total,
        duration_minutes: parseInt(fd.get('duration_minutes'), 10) || 0,
        source_provider: fd.get('source_provider') || '',
        topic: fd.get('topic') || '',
        correct_count: fd.get('correct_count') !== null && fd.get('correct_count') !== '' ? parseInt(fd.get('correct_count'), 10) : null,
        wrong_count: fd.get('wrong_count') !== null && fd.get('wrong_count') !== '' ? parseInt(fd.get('wrong_count'), 10) : null,
        difficulty: fd.get('difficulty') ? parseInt(fd.get('difficulty'), 10) : null,
        notes: fd.get('notes') || ''
      };
      await submitSession(payload);
    });

    root.querySelectorAll('[data-del-session]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Delete this study session? Daily totals will be recalculated automatically.')) return;
        try {
          await apiFetch(`/api/sessions/${btn.dataset.delSession}`, { method: 'DELETE' });
          app.toast('Session deleted and daily totals updated.');
          await app.refreshState();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  }

  paint();
}
