// View V11-A: Preparation Command System + Configurable Exam Countdown & Phases
import { esc, apiFetch, localIsoDate } from '../api.js';

const STATUS_LABELS = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  partially_completed: 'Partially Completed',
  skipped: 'Skipped'
};

const STATUS_BADGE = {
  not_started: 'badge',
  in_progress: 'badge-cyan',
  completed: 'badge-green',
  partially_completed: 'badge-gold',
  skipped: 'badge-red'
};

export function renderCommand(root, state, app) {
  const today = state.local_today || localIsoDate();
  const v11 = state.v11 || {};
  const cmd = v11.command || {
    week_calendar: [],
    overdue_tasks: [],
    repeatedly_postponed: [],
    section_allocation: { planned_week_minutes: {}, actual_past_7d_minutes: {} },
    completion_history: { total_recent_tasks: 0, completed: 0, partially_completed: 0, skipped: 0, completion_rate_pct: null, actual_minutes_7d: 0 }
  };
  const cd = v11.countdown || {
    exam_name: 'CLAT UG 2028',
    exam_date: '2027-12-05',
    days_remaining: null,
    weeks_remaining: null,
    weekly_mock_target: 2,
    daily_minutes_target: 180,
    current_phase: { name: 'Phase 1' },
    phases: [],
    progress: { syllabus_completion_pct: 0, mocks_completed: 0 }
  };

  root.innerHTML = `
    <div class="stack">
      <!-- Configurable Exam Countdown & Preparation Phases -->
      <div class="glass-card" style="border-top:4px solid #0284c7;">
        <div class="row-between" style="flex-wrap:wrap;gap:12px;">
          <div>
            <div class="kpi-label text-cyan">CONFIGURABLE EXAM COUNTDOWN &amp; PREPARATION PHASES</div>
            <h2 style="font-size:21px;margin:2px 0;">${esc(cd.exam_name)} · ${cd.days_remaining !== null ? `${cd.days_remaining} Days Left` : 'Set Exam Date'}</h2>
            <p class="small muted">Active Phase: <strong>${esc(cd.current_phase?.name || 'Custom')}</strong> · Target Date: <span class="mono">${esc(cd.exam_date)}</span> · Weekly Mock Target: <strong>${cd.weekly_mock_target}</strong> · Daily Study Budget: <strong>${cd.daily_minutes_target} min</strong></p>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap;">
            <span class="badge badge-cyan mono">Syllabus: ${cd.progress?.syllabus_completion_pct ?? 0}%</span>
            <span class="badge badge-purple mono">Mocks: ${cd.progress?.mocks_completed ?? 0}</span>
            <button type="button" class="btn btn-outline btn-sm" id="v11-edit-exam-plan">Configure Exam &amp; Phases</button>
          </div>
        </div>
        <div class="grid grid-4" style="gap:8px;margin-top:12px;">
          ${(cd.phases || [])
            .map((p) => {
              const isActive = cd.current_phase && cd.current_phase.key === p.key;
              return `
                <div class="stepper-card" style="${isActive ? 'border:1px solid #0284c7;background:rgba(2,132,199,0.06);' : ''}">
                  <div class="row-between">
                    <strong class="tiny">${esc(p.name)}</strong>
                    ${isActive ? '<span class="badge badge-cyan">Active</span>' : ''}
                  </div>
                  <div class="tiny muted mono" style="margin-top:4px;">By ${esc(p.target_date)} · Syl ${p.target_syllabus_pct}% · ${p.target_mocks} Mocks</div>
                </div>`;
            })
            .join('')}
        </div>
      </div>

      <!-- Command Summary & Smart Reschedule Bar -->
      <div class="grid grid-4" style="gap:10px;">
        <div class="glass-card">
          <div class="kpi-label">14-DAY COMPLETION</div>
          <div class="kpi-value text-cyan" style="font-size:24px;">${cmd.completion_history.completion_rate_pct !== null ? `${cmd.completion_history.completion_rate_pct}%` : '—'}</div>
          <div class="tiny muted">${cmd.completion_history.completed} done · ${cmd.completion_history.partially_completed} partial · ${cmd.completion_history.skipped} skipped</div>
        </div>
        <div class="glass-card">
          <div class="kpi-label">ACTUAL STUDY (7D)</div>
          <div class="kpi-value text-green" style="font-size:24px;">${cmd.completion_history.actual_minutes_7d || 0}m</div>
          <div class="tiny muted">From logged sessions &amp; timers</div>
        </div>
        <div class="glass-card">
          <div class="kpi-label">UNFINISHED OVERDUE</div>
          <div class="kpi-value ${cmd.overdue_tasks.length ? 'text-red' : 'text-green'}" style="font-size:24px;">${cmd.overdue_tasks.length}</div>
          <div class="tiny muted">${cmd.overdue_tasks.length ? 'Spread safely across upcoming days' : 'Clean slate'}</div>
        </div>
        <div class="glass-card">
          <div class="kpi-label">REPEATEDLY POSTPONED</div>
          <div class="kpi-value ${cmd.repeatedly_postponed.length ? 'text-red' : ''}" style="font-size:24px;">${cmd.repeatedly_postponed.length}</div>
          <div class="tiny muted">Moved ≥2 times — break into smaller steps</div>
        </div>
      </div>

      ${
        cmd.overdue_tasks.length
          ? `<div class="glass-card row-between" style="flex-wrap:wrap;gap:10px;border-left:4px solid #f59e0b;">
              <div>
                <strong>${cmd.overdue_tasks.length} Unfinished Task(s) from Earlier Days</strong>
                <div class="tiny muted">Smart Reschedule spreads them across the lightest upcoming days without overloading your ${cd.daily_minutes_target}m daily budget.</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="v11-smart-reschedule-btn">Smart Reschedule Unfinished</button>
            </div>`
          : ''
      }

      <!-- Add Custom Study Block -->
      <div class="glass-card">
        <div class="section-heading"><span>Add Custom Study Block (Coaching, Newspaper, Books, Lectures, Offline Study)</span></div>
        <form id="v11-add-block-form" class="grid grid-5" style="gap:8px;align-items:end;">
          <div style="grid-column:span 2;">
            <label class="tiny muted">Task / Study Block Title *</label>
            <input type="text" id="cb-title" placeholder="e.g., The Hindu Editorial + Legal Compendium Ch.4" maxlength="120" required />
          </div>
          <div>
            <label class="tiny muted">Date</label>
            <input type="date" id="cb-date" value="${esc(today)}" required />
          </div>
          <div>
            <label class="tiny muted">Section</label>
            <select id="cb-section">
              <option value="general">General / Mixed</option>
              <option value="english">English</option>
              <option value="legal">Legal Reasoning</option>
              <option value="logical">Logical Reasoning</option>
              <option value="qt">Quantitative Techniques</option>
              <option value="gk">Current Affairs &amp; GK</option>
            </select>
          </div>
          <div>
            <label class="tiny muted">Category &amp; Minutes</label>
            <div class="row" style="gap:6px;">
              <select id="cb-category" style="flex:1;">
                <option value="self_study">Self Study</option>
                <option value="newspaper">Newspaper</option>
                <option value="coaching">Coaching</option>
                <option value="book_drill">Book / Drill</option>
                <option value="lecture">Lecture</option>
                <option value="mock_correction">Mock Fix</option>
              </select>
              <input type="number" id="cb-minutes" min="5" max="480" value="45" style="width:72px;" required />
            </div>
          </div>
          <div style="grid-column:1 / -1;" class="row-between">
            <input type="text" id="cb-notes" placeholder="Optional note or book/page reference..." style="max-width:460px;" />
            <button type="submit" class="btn btn-primary btn-sm">+ Add to Weekly Calendar</button>
          </div>
        </form>
      </div>

      <!-- 7-Day Weekly Preparation Calendar -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <div>
            <div class="kpi-label text-cyan">7-DAY WEEKLY PREPARATION CALENDAR</div>
            <h3 style="margin:0;">Planned vs Actual &amp; Task Lifecycle</h3>
          </div>
          <span class="tiny muted">Click any task status to update (Not Started → In Progress → Completed / Partial / Skipped)</span>
        </div>
        <div class="stack" style="gap:10px;">
          ${(cmd.week_calendar || [])
            .map((day) => {
              const pct = day.planned_minutes > 0 ? Math.min(100, Math.round((day.actual_minutes / day.planned_minutes) * 100)) : 0;
              return `
                <div class="stepper-card" style="${day.is_today ? 'border-left:4px solid #0284c7;' : ''}">
                  <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                    <div class="row" style="gap:8px;align-items:center;">
                      <strong class="mono">${esc(day.weekday)} · ${esc(day.date)}</strong>
                      ${day.is_today ? '<span class="badge badge-cyan">TODAY</span>' : ''}
                      ${day.due_revisions ? `<span class="badge badge-gold">${day.due_revisions} Due Revisions</span>` : ''}
                      ${(day.mocks || []).map((m) => `<span class="badge badge-purple">Mock: ${esc(m.name)}</span>`).join('')}
                    </div>
                    <div class="tiny mono">
                      Planned: <strong>${day.planned_minutes}m</strong> · Actual: <strong class="text-green">${day.actual_minutes}m</strong> ${day.planned_minutes ? `(${pct}%)` : ''}
                    </div>
                  </div>
                  ${
                    day.tasks.length
                      ? `<div class="stack" style="gap:6px;">
                          ${day.tasks
                            .map(
                              (t) => `
                            <div class="row-between" style="flex-wrap:wrap;gap:8px;padding:6px 10px;border-radius:8px;background:rgba(148,163,184,0.08);">
                              <div>
                                <strong>${esc(t.title)}</strong>
                                <span class="badge" style="margin-left:6px;">${esc(t.section.toUpperCase())}</span>
                                <span class="tiny muted" style="margin-left:6px;">${esc(t.category)} · ${t.planned_minutes}m${t.postpone_count ? ` · postponed ${t.postpone_count}×` : ''}</span>
                              </div>
                              <div class="row" style="gap:6px;align-items:center;">
                                <select class="v11-task-status" data-task-id="${esc(t.id)}" data-task-source="${esc(t.source)}" style="width:auto;padding:4px 8px;font-size:0.78rem;">
                                  ${Object.entries(STATUS_LABELS)
                                    .map(([k, lbl]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${lbl}</option>`)
                                    .join('')}
                                </select>
                                ${t.source === 'custom_block' ? `<button type="button" class="btn btn-ghost btn-sm v11-del-block" data-block-id="${esc(t.id)}">Del</button>` : ''}
                              </div>
                            </div>`
                            )
                            .join('')}
                        </div>`
                      : '<div class="tiny muted">No tasks scheduled for this day yet.</div>'
                  }
                </div>`;
            })
            .join('')}
        </div>
      </div>

      <!-- Section-Wise Time Allocation (Planned Week vs Actual Past 7d) -->
      <div class="glass-card">
        <div class="section-heading"><span>Section-Wise Time Allocation (Minutes)</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Section</th><th>Planned (Next 7 Days)</th><th>Actual Logged (Past 7 Days)</th></tr></thead>
            <tbody>
              ${['english', 'legal', 'logical', 'qt', 'gk', 'general']
                .map((sec) => {
                  const pl = cmd.section_allocation?.planned_week_minutes?.[sec] || 0;
                  const ac = cmd.section_allocation?.actual_past_7d_minutes?.[sec] || 0;
                  return `<tr><td><strong>${esc(sec.toUpperCase())}</strong></td><td class="mono">${pl} min</td><td class="mono text-cyan">${ac} min</td></tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // Wire Add Study Block
  document.getElementById('v11-add-block-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v11/command/blocks', {
        method: 'POST',
        body: {
          title: document.getElementById('cb-title').value.trim(),
          date: document.getElementById('cb-date').value,
          section: document.getElementById('cb-section').value,
          category: document.getElementById('cb-category').value,
          planned_minutes: Number(document.getElementById('cb-minutes').value || 45),
          notes: document.getElementById('cb-notes').value.trim()
        }
      });
      app.toast('Study block added to Weekly Calendar!', 'gold');
      await app.refreshState(true, { fresh: true });
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  // Wire Task Status Lifecycle Updates (works for both V11 blocks and V9 preparation_tasks!)
  root.querySelectorAll('.v11-task-status').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const id = sel.dataset.taskId;
      const src = sel.dataset.taskSource;
      const status = sel.value;
      try {
        if (src === 'custom_block') {
          await apiFetch(`/api/v11/command/blocks/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: { status }
          });
        } else {
          await apiFetch(`/api/preparation/tasks/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: { status }
          });
        }
        app.toast(`Task marked "${STATUS_LABELS[status] || status}".`, 'success');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  // Wire Delete Custom Block
  root.querySelectorAll('.v11-del-block').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/v11/command/blocks/${encodeURIComponent(btn.dataset.blockId)}`, { method: 'DELETE' });
        app.toast('Study block removed (undo available in Reports & Data Audit).', 'info');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  // Wire Smart Reschedule
  document.getElementById('v11-smart-reschedule-btn')?.addEventListener('click', async () => {
    try {
      const res = await apiFetch('/api/v11/command/reschedule', {
        method: 'POST',
        body: { daily_budget: cd.daily_minutes_target || 180 }
      });
      const ovCount = (res.overflow_deferred || []).length;
      const msg = ovCount > 0
        ? `Rescheduled ${res.rescheduled || 0} task(s). ${ovCount} task(s) deferred to protect your ${cd.daily_minutes_target || 180}m/day budget.`
        : `Smart-rescheduled ${res.rescheduled || 0} unfinished task(s) across upcoming days.`;
      app.toast(msg, ovCount > 0 ? 'info' : 'gold');
      await app.refreshState(true, { fresh: true });
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  // Wire Exam Countdown & Editable Preparation Phases Configuration Modal
  document.getElementById('v11-edit-exam-plan')?.addEventListener('click', () => {
    const phaseRowsHtml = (cd.phases || []).map((p, idx) => `
      <div class="grid grid-4 v11-phase-row" data-phase-key="${esc(p.key || `phase_${idx + 1}`)}" style="gap:6px;align-items:center;padding:6px;border:1px solid var(--border);border-radius:8px;">
        <input type="text" class="ep-phase-name" value="${esc(p.name)}" placeholder="Phase name" required />
        <input type="date" class="ep-phase-date" value="${esc(p.target_date || cd.exam_date)}" required />
        <input type="number" class="ep-phase-syl" min="0" max="100" value="${esc(p.target_syllabus_pct ?? 100)}" title="Target Syllabus %" />
        <input type="number" class="ep-phase-mocks" min="0" max="200" value="${esc(p.target_mocks ?? 10)}" title="Target Mocks" />
      </div>
    `).join('');

    const html = `
      <form id="v11-exam-plan-form" class="stack" style="gap:12px;">
        <div class="grid grid-2" style="gap:10px;">
          <div>
            <label class="tiny muted">Target Exam Name</label>
            <input type="text" id="ep-name" value="${esc(cd.exam_name)}" required />
          </div>
          <div>
            <label class="tiny muted">Exam Date</label>
            <input type="date" id="ep-date" value="${esc(cd.exam_date)}" required />
          </div>
          <div>
            <label class="tiny muted">Weekly Mock Target</label>
            <input type="number" id="ep-mocks" min="0" max="14" value="${esc(cd.weekly_mock_target)}" required />
          </div>
          <div>
            <label class="tiny muted">Daily Study Budget (Minutes)</label>
            <input type="number" id="ep-mins" min="30" max="720" value="${esc(cd.daily_minutes_target)}" required />
          </div>
        </div>
        <div class="stack" style="gap:6px;">
          <div class="tiny muted" style="font-weight:700;">Preparation Phases (Name · Target Date · Syllabus % · Mocks Target)</div>
          ${phaseRowsHtml}
        </div>
        <button type="submit" class="btn btn-primary">Save Exam Plan &amp; Custom Phases</button>
      </form>
    `;
    app.openModal('Configure Exam Countdown & Preparation Phases', html);
    document.getElementById('v11-exam-plan-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const phases = [...document.querySelectorAll('.v11-phase-row')].map((row, idx) => ({
          key: row.dataset.phaseKey || `phase_${idx + 1}`,
          name: row.querySelector('.ep-phase-name')?.value?.trim() || `Phase ${idx + 1}`,
          target_date: row.querySelector('.ep-phase-date')?.value || document.getElementById('ep-date').value,
          target_syllabus_pct: Number(row.querySelector('.ep-phase-syl')?.value || 100),
          target_mocks: Number(row.querySelector('.ep-phase-mocks')?.value || 10)
        }));
        await apiFetch('/api/v11/exam-plan', {
          method: 'PUT',
          body: {
            exam_name: document.getElementById('ep-name').value.trim(),
            exam_date: document.getElementById('ep-date').value,
            weekly_mock_target: Number(document.getElementById('ep-mocks').value || 2),
            daily_minutes_target: Number(document.getElementById('ep-mins').value || 180),
            phases
          }
        });
        app.closeModal();
        app.toast('Exam countdown and preparation phases updated!', 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });
}
