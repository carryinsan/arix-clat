// V9 View: Adaptive Spaced Repetition & Revision Engine
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

export function renderRevision(root, state, app) {
  const today = state.local_today || new Date().toISOString().slice(0, 10);
  let items = (state.revision_items || []).filter((r) => r.state !== 'withdrawn');
  let revealed = false;
  let sessionCap = 999; // 7 (10m), 14 (20m), 22 (30m), or 999 (All)
  const ri = state.v11?.revision_intel || null;

  const draw = () => {
    const allDue = items.filter((r) => String(r.due_date || today) <= today);
    const due = allDue.slice(0, sessionCap);
    const activeCard = due[0] || null;
    const upcoming = items.filter((r) => String(r.due_date || today) > today);

    root.innerHTML = `
      <div class="stack">

        <!-- V11 Revision Intelligence 2.0 -->
        <div class="glass-card" style="border-top:3px solid #0284c7;">
          <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <div>
              <div class="kpi-label text-cyan">REVISION INTELLIGENCE 2.0 · TIMED SESSIONS &amp; 3-STAGE RETENTION</div>
              <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px;">
                <button type="button" class="chip-btn ${sessionCap === 7 ? 'active' : ''}" data-rev-cap="7">10m Session (${Math.min(7, allDue.length)} cards)</button>
                <button type="button" class="chip-btn ${sessionCap === 14 ? 'active' : ''}" data-rev-cap="14">20m Session (${Math.min(14, allDue.length)} cards)</button>
                <button type="button" class="chip-btn ${sessionCap === 22 ? 'active' : ''}" data-rev-cap="22">30m Session (${Math.min(22, allDue.length)} cards)</button>
                <button type="button" class="chip-btn ${sessionCap === 999 ? 'active' : ''}" data-rev-cap="999">All Due (${allDue.length})</button>
              </div>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              ${activeCard ? `<button type="button" class="btn btn-outline btn-sm" id="v11-snooze-one">Snooze Card +2d</button>` : ''}
              ${allDue.length > 5 ? `<button type="button" class="btn btn-outline btn-sm" id="v11-snooze-overdue">Reschedule Excess Overdue +3d</button>` : ''}
            </div>
          </div>
          ${ri ? `
          <div class="grid grid-3" style="gap:8px;margin-bottom:10px;">
            <div class="stepper-card">
              <div class="kpi-label">1. REVIEWED</div>
              <div class="kpi-value text-cyan" style="font-size:20px;margin:0;">${ri.three_stage_mastery?.stage_1_reviewed ?? 0}</div>
              <div class="tiny muted">Cards reviewed at least once</div>
            </div>
            <div class="stepper-card">
              <div class="kpi-label">2. RECALLED</div>
              <div class="kpi-value text-green" style="font-size:20px;margin:0;">${ri.three_stage_mastery?.stage_2_recalled ?? 0}</div>
              <div class="tiny muted">Stable recall (≥6d interval or 2+ clean reps)</div>
            </div>
            <div class="stepper-card">
              <div class="kpi-label">3. APPLIED IN TEST</div>
              <div class="kpi-value" style="font-size:20px;margin:0;color:#7c3aed;">${ri.three_stage_mastery?.stage_3_applied_later ?? 0}</div>
              <div class="tiny muted">Later scored question on same skill answered right</div>
            </div>
          </div>
          <div class="grid grid-2" style="gap:8px;">
            <div class="stepper-card">
              <div class="tiny muted" style="font-weight:700;margin-bottom:4px;">7-Day Workload Forecast</div>
              <div class="row" style="gap:6px;flex-wrap:wrap;">
                ${(ri.workload_forecast_7d || []).map((f) => `<span class="badge mono">${esc(f.date.slice(5))}: ${f.due_count} (${f.est_minutes}m)</span>`).join('')}
              </div>
            </div>
            <div class="stepper-card">
              <div class="tiny muted" style="font-weight:700;margin-bottom:4px;">Retention Effectiveness (7d / 14d / 30d) &amp; Tough Cards</div>
              <div class="row" style="gap:6px;flex-wrap:wrap;">
                ${(ri.effectiveness_windows || []).map((w) => `<span class="badge badge-cyan mono">${w.horizon_days}d: ${w.retained_pct !== null ? `${w.retained_pct}%` : '—'} (n=${w.cards_reached})</span>`).join('')}
                <span class="badge ${ri.difficult_cards?.length ? 'badge-red' : 'badge-green'} mono">${ri.difficult_cards?.length || 0} Difficult/Lapsed</span>
              </div>
            </div>
          </div>` : ''}
        </div>

        <div class="glass-card">
          <div class="row-between" style="flex-wrap:wrap;gap:10px;">
            <div>
              <div class="kpi-label text-cyan">ADAPTIVE SPACED REPETITION ENGINE</div>
              <h2 style="font-size:21px;">Revision Queue (${due.length} Due Today · ${items.length} Total)</h2>
              <p class="small muted">Wrong questions, low-confidence guesses, Current Affairs, and Tutor lessons enter this queue automatically. Intervals adapt to your recall grade (1, 3, 7, 14, 30+ days).</p>
            </div>
            <div class="row" style="gap:8px;">
              <span class="badge ${due.length ? 'badge-red' : 'badge-green'}">${due.length} Due Now</span>
              <span class="badge badge-cyan">${upcoming.length} Scheduled Later</span>
            </div>
          </div>
        </div>

        ${
          activeCard
            ? `<div class="glass-card" style="border-top:4px solid #4f46e5;">
                <div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
                  <div class="row" style="gap:6px;">
                    <span class="badge badge-purple">${esc(activeCard.item_type)}</span>
                    <span class="badge badge-cyan">${esc((activeCard.section || 'general').toUpperCase())}</span>
                    ${activeCard.skill_key ? `<span class="badge badge-gold">${esc(activeCard.skill_key)}</span>` : ''}
                  </div>
                  <span class="tiny muted mono">Due: ${esc(activeCard.due_date)} · Interval: ${activeCard.interval_days}d · Reps: ${activeCard.repetitions || 0}</span>
                </div>

                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px;margin-bottom:14px;">
                  <div class="tiny muted" style="font-weight:700;margin-bottom:6px;">RECALL PROMPT</div>
                  <div style="font-size:16px;font-weight:600;color:#0f172a;line-height:1.55;">${renderRichMarkdown(activeCard.prompt)}</div>
                  ${activeCard.source_ref ? `<div class="tiny muted" style="margin-top:8px;">Source: ${esc(activeCard.source_ref)}</div>` : ''}
                </div>

                ${
                  !revealed
                    ? `<button type="button" id="rev-reveal-btn" class="btn btn-primary btn-full">Reveal Answer &amp; Explanation</button>`
                    : `<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;margin-bottom:14px;">
                        <div class="tiny" style="font-weight:700;color:#15803d;margin-bottom:6px;">EXPECTED ANSWER</div>
                        <div style="font-weight:700;color:#0f172a;margin-bottom:8px;">${esc(activeCard.expected_answer || 'See explanation below')}</div>
                        <div class="small">${renderRichMarkdown(activeCard.explanation || 'No extra explanation recorded.')}</div>
                      </div>
                      <div class="tiny muted" style="margin-bottom:8px;text-align:center;">How well did you recall this?</div>
                      <div class="grid grid-4" style="gap:8px;">
                        <button type="button" data-grade="again" class="btn btn-outline" style="border-color:#dc2626;color:#b91c1c;">Again (1d)</button>
                        <button type="button" data-grade="hard" class="btn btn-outline" style="border-color:#d97706;color:#b45309;">Hard</button>
                        <button type="button" data-grade="good" class="btn btn-primary">Good</button>
                        <button type="button" data-grade="easy" class="btn btn-gold">Easy</button>
                      </div>`
                }
              </div>`
            : `<div class="glass-card" style="text-align:center;padding:28px;">
                <h3 style="margin-bottom:6px;">All Due Revisions Cleared!</h3>
                <p class="small muted">You have no overdue revision cards right now. Add a custom card below, or take a Practice Lab set to build new targeted cards.</p>
              </div>`
        }

        <!-- Create Manual Revision Card -->
        <div class="glass-card">
          <h3 style="margin-bottom:10px;">Add Custom Revision Card</h3>
          <form id="rev-add-form" class="stack" style="gap:10px;">
            <div class="grid grid-2" style="gap:10px;">
              <div>
                <label class="tiny muted">Section</label>
                <select id="rev-sec">
                  <option value="legal">Legal Reasoning</option>
                  <option value="english">English</option>
                  <option value="logical">Logical Reasoning</option>
                  <option value="quantitative">Quantitative Techniques</option>
                  <option value="gk">Current Affairs &amp; GK</option>
                </select>
              </div>
              <div>
                <label class="tiny muted">Source Reference</label>
                <input type="text" id="rev-src" placeholder="e.g., Constitution Notes / Mock 4 Q19" />
              </div>
            </div>
            <div>
              <label class="tiny muted">Prompt / Question</label>
              <input type="text" id="rev-prompt" placeholder="What question or rule should you recall?" required />
            </div>
            <div>
              <label class="tiny muted">Expected Answer</label>
              <input type="text" id="rev-ans" placeholder="Concise correct answer" required />
            </div>
            <div>
              <label class="tiny muted">Explanation (Optional)</label>
              <textarea id="rev-exp" rows="2" placeholder="Why this answer holds or what trap to avoid..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Save Revision Card</button>
          </form>
        </div>

        <!-- All Revision Cards -->
        <div class="glass-card">
          <h3 style="margin-bottom:10px;">All Active Revision Cards (${items.length})</h3>
          <div class="stack" style="gap:8px;">
            ${
              items.length
                ? items
                    .slice(0, 40)
                    .map(
                      (c) => `
                  <div class="stepper-card">
                    <div class="row-between" style="gap:8px;flex-wrap:wrap;">
                      <div>
                        <span class="badge badge-cyan tiny">${esc((c.section || 'general').toUpperCase())}</span>
                        <strong style="margin-left:6px;font-size:14px;">${esc(c.prompt.slice(0, 110))}</strong>
                      </div>
                      <div class="row" style="gap:8px;align-items:center;">
                        <span class="tiny mono muted">Due ${esc(c.due_date)} (${c.interval_days}d)</span>
                        <button type="button" class="btn btn-outline btn-sm" data-del-rev="${esc(c.id)}">Delete</button>
                      </div>
                    </div>
                  </div>`
                    )
                    .join('')
                : '<p class="small muted">No revision cards yet.</p>'
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('rev-reveal-btn')?.addEventListener('click', () => {
      revealed = true;
      draw();
    });

    root.querySelectorAll('[data-grade]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!activeCard) return;
        try {
          const res = await apiFetch(`/api/revision/${encodeURIComponent(activeCard.id)}/review`, {
            method: 'POST',
            body: { recall_grade: btn.dataset.grade }
          });
          items = items.map((x) => (x.id === activeCard.id ? res.item : x));
          revealed = false;
          app.toast(`Scheduled next review in ${res.schedule.interval_days} day(s) (${res.schedule.due_date}).`, 'gold');
          await app.refreshState(false);
          draw();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });

    document.getElementById('rev-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/revision/items', {
          method: 'POST',
          body: {
            section: document.getElementById('rev-sec').value,
            source_ref: document.getElementById('rev-src').value.trim(),
            prompt: document.getElementById('rev-prompt').value.trim(),
            expected_answer: document.getElementById('rev-ans').value.trim(),
            explanation: document.getElementById('rev-exp').value.trim()
          }
        });
        items = [res.item, ...items];
        app.toast('Revision card added to your due queue!', 'gold');
        await app.refreshState(false);
        draw();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });


    root.querySelectorAll('[data-rev-cap]').forEach((b) => {
      b.addEventListener('click', () => {
        sessionCap = Number(b.dataset.revCap || 999);
        revealed = false;
        draw();
      });
    });

    document.getElementById('v11-snooze-one')?.addEventListener('click', async () => {
      if (!activeCard) return;
      try {
        await apiFetch('/api/v11/revision/snooze', { method: 'POST', body: { item_ids: [activeCard.id], days: 2 } });
        app.toast('Card snoozed +2 days.', 'info');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    document.getElementById('v11-snooze-overdue')?.addEventListener('click', async () => {
      const excessIds = allDue.slice(5, 35).map((x) => x.id);
      if (!excessIds.length) return;
      try {
        const res = await apiFetch('/api/v11/revision/snooze', { method: 'POST', body: { item_ids: excessIds, days: 3 } });
        app.toast(`Rescheduled ${res.snoozed || 0} excess overdue card(s) to ${res.new_due_date}.`, 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-del-rev]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delRev;
        try {
          await apiFetch(`/api/revision/${encodeURIComponent(id)}`, { method: 'DELETE' });
          items = items.filter((x) => String(x.id) !== String(id));
          app.toast('Revision card deleted.', 'info');
          await app.refreshState(false);
          draw();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  };

  draw();
}
