// View 2: V8 Smart Unified Practice & Mistake Logger (Question-by-Question + Quick Count)
import { esc, apiFetch, localIsoDate, enqueueOffline } from '../api.js';

const SECTION_LABELS = {
  english: 'English Language',
  legal: 'Legal Reasoning',
  logical: 'Logical Reasoning',
  qt: 'Quantitative Techniques',
  gk: 'Current Affairs & GK'
};

function getCodesForSection(taxonomy, section) {
  const all = taxonomy?.codes || [];
  const primary = all.filter((c) => c.section === section);
  const universal = all.filter((c) => c.section === 'universal' || c.section === 'preparation');
  return { primary, universal };
}

function buildCodeOptionsHtml(taxonomy, section, selectedCode = '', includeBlank = false) {
  const { primary, universal } = getCodesForSection(taxonomy, section);
  const secLabel = SECTION_LABELS[section] || section.toUpperCase();
  return `
    ${includeBlank ? '<option value="">None (Optional)</option>' : ''}
    <optgroup label="${esc(secLabel)} Mistakes">
      ${primary.map((c) => `<option value="${esc(c.code)}" ${selectedCode === c.code ? 'selected' : ''}>${esc(c.code)} — ${esc(c.label)}</option>`).join('')}
    </optgroup>
    <optgroup label="Exam Execution & Study Habits">
      ${universal.map((c) => `<option value="${esc(c.code)}" ${selectedCode === c.code ? 'selected' : ''}>${esc(c.code)} — ${esc(c.label)}</option>`).join('')}
    </optgroup>
  `;
}

export function renderDailyPulse(root, state, app) {
  const today = state.local_today || localIsoDate();
  const enabledSections = (state.blueprint?.sections || []).filter((s) => s.enabled !== false);
  const sectionKeys = enabledSections.length ? enabledSections.map((s) => s.key) : ['english', 'legal', 'logical', 'qt', 'gk'];
  const rootCauses = state.taxonomy?.root_causes || ['Rushed reading', 'Time pressure / panic', 'Overthinking / changed right answer', 'Not sure'];

  let entryMode = 'smart_grid';
  let gridSection = sectionKeys[0] || 'english';
  let showAdvancedFields = false;
  const makeBlankQ = (n) => ({
    question_number: n,
    outcome: 'unclassified',
    time_seconds: '',
    skill_key: '',
    topic_key: '',
    difficulty_level: '',
    confidence_level: '',
    passage_ref: '',
    primary_error_code: 'NOT_SURE',
    secondary_error_code: '',
    root_cause: 'Not sure',
    notes: ''
  });
  let questions = Array.from({ length: 5 }, (_, i) => makeBlankQ(i + 1));

  function renderPage() {
    const recentSessions = (state.sessions || []).slice(0, 10);
    const recentQuestions = (state.question_logs || []).slice(0, 12);
    const qa = state.analytics?.question_analytics?.totals || { logged_questions: 0, correct: 0, wrong: 0, skipped: 0, accuracy_pct: null };

    root.innerHTML = `
      <div class="stack">
        <div class="glass-card">
          <div class="row-between" style="flex-wrap:wrap;gap:12px;margin-bottom:14px;">
            <div>
              <div class="kpi-label text-cyan">SEAMLESS PRACTICE + MISTAKE LOGGER</div>
              <h2 style="font-size:21px;">Log Your Practice &amp; Mark Every Question</h2>
              <p class="small muted">Mark each question Right, Wrong, or Skipped. Any Wrong question automatically logs its Primary &amp; Secondary mistake into your Mistake Tracker and updates all analytics.</p>
            </div>
            <div class="mode-switch" role="tablist">
              <button type="button" class="mode-switch-btn ${entryMode === 'smart_grid' ? 'active' : ''}" data-mode="smart_grid">Smart Question Grid</button>
              <button type="button" class="mode-switch-btn ${entryMode === 'quick_count' ? 'active' : ''}" data-mode="quick_count">Quick Count (30s)</button>
            </div>
          </div>

          ${entryMode === 'smart_grid' ? renderSmartGridForm() : renderQuickCountForm()}
        </div>

        <!-- Connected Question & Mistake Snapshot -->
        <div class="grid grid-2">
          <div class="glass-card">
            <div class="row-between" style="margin-bottom:10px;">
              <h3>Recent Practice Sessions (${recentSessions.length})</h3>
              <span class="badge badge-cyan">${qa.logged_questions} Questions Tracked</span>
            </div>
            <div class="stack" style="gap:8px;">
              ${
                recentSessions.length
                  ? recentSessions
                      .map((s) => {
                        const secSummary = Object.entries(s.section_counts || {})
                          .filter(([, v]) => Number(v) > 0)
                          .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
                          .join(' · ');
                        return `
                          <div class="stepper-card">
                            <div class="row-between">
                              <div>
                                <strong>${esc(s.session_label || 'Practice Session')}</strong>
                                <div class="tiny muted">${esc(s.log_date)} · ${esc(secSummary || `${s.total_questions} Qs`)} · ${s.duration_minutes || 0} min</div>
                              </div>
                              <div class="row" style="gap:6px;">
                                <span class="badge badge-green mono">${s.total_questions} Qs</span>
                                <button type="button" class="btn btn-outline btn-sm" data-del-session="${esc(s.id)}">Delete</button>
                              </div>
                            </div>
                          </div>`;
                      })
                      .join('')
                  : '<p class="small muted">No practice sessions logged yet. Start with the Smart Question Grid above!</p>'
              }
            </div>
          </div>

          <div class="glass-card">
            <div class="row-between" style="margin-bottom:10px;">
              <h3>Latest Marked Questions</h3>
              <button type="button" class="btn btn-outline btn-sm" id="goto-mistakes-btn">Open Mistake Tracker →</button>
            </div>
            <div class="stack" style="gap:8px;">
              ${
                recentQuestions.length
                  ? recentQuestions
                      .map((q) => {
                        const badgeCls = q.outcome === 'correct' ? 'badge-green' : q.outcome === 'wrong' ? 'badge-red' : 'badge-gold';
                        const outcomeLabel = q.outcome === 'correct' ? '✓ Right' : q.outcome === 'wrong' ? '✗ Wrong' : '— Skipped';
                        return `
                          <div class="stepper-card">
                            <div class="row-between">
                              <div>
                                <strong class="mono">Q${q.question_number}</strong> · <span>${esc(q.source_name || 'Practice')}</span>
                                <span class="tiny muted">(${esc(String(q.section || '').toUpperCase())} · ${esc(q.logged_date)})</span>
                                ${
                                  q.outcome === 'wrong' && q.primary_error_code
                                    ? `<div class="tiny text-red" style="margin-top:3px;">Primary: <strong>${esc(q.primary_error_code)}</strong>${q.secondary_error_code ? ` · Secondary: <strong>${esc(q.secondary_error_code)}</strong>` : ''}${q.root_cause ? ` · ${esc(q.root_cause)}` : ''}</div>`
                                    : ''
                                }
                              </div>
                              <span class="badge ${badgeCls}">${outcomeLabel}</span>
                            </div>
                          </div>`;
                      })
                      .join('')
                  : '<p class="small muted">Questions marked in the Smart Question Grid appear here and sync automatically with Mistake Tracker &amp; Smart Analytics.</p>'
              }
            </div>
          </div>
        </div>
      </div>
    `;

    wireEvents();
    if (entryMode === 'smart_grid') updateGridSummary();
  }

  function renderSmartGridForm() {
    const defaultPrimary = getCodesForSection(state.taxonomy, gridSection).primary[0]?.code || 'NOT_SURE';
    return `
      <form id="smart-grid-form">
        <div class="grid grid-4" style="gap:10px;">
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Section</label>
            <select id="sg-section">
              ${sectionKeys.map((k) => `<option value="${esc(k)}" ${gridSection === k ? 'selected' : ''}>${esc(SECTION_LABELS[k] || k.toUpperCase())}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Book / Passage / Set Name</label>
            <input type="text" id="sg-source" placeholder="e.g., LegalEdge RC Set 4" value="" maxlength="100" required />
          </div>
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Date</label>
            <input type="date" id="sg-date" value="${esc(today)}" max="${esc(today)}" required />
          </div>
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Total Minutes</label>
            <input type="number" id="sg-minutes" min="1" max="600" value="20" required />
          </div>
        </div>

        <div class="row-between" style="margin-top:14px;flex-wrap:wrap;gap:8px;">
          <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;">
            <span class="small muted" style="font-weight:600;">Number of Questions:</span>
            ${[5, 6, 10, 12, 15, 24]
              .map((n) => `<button type="button" class="chip-btn ${questions.length === n ? 'active' : ''}" data-set-count="${n}">${n} Qs</button>`)
              .join('')}
            <button type="button" class="btn btn-outline btn-sm" id="sg-add-q">+ Add Q${questions.length + 1}</button>
          </div>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" id="sg-adv-toggle">${showAdvancedFields ? 'Hide Advanced Tags' : '+ Advanced Tags (Skill / Confidence / Passage)'}</button>
            <button type="button" class="btn btn-outline btn-sm" id="sg-all-right">Mark All Right</button>
          </div>
        </div>

        <div class="q-grid" id="sg-question-grid">
          ${questions
            .map((q, idx) => {
              const cardCls = q.outcome === 'correct' ? 'is-correct' : q.outcome === 'wrong' ? 'is-wrong' : q.outcome === 'skipped' ? 'is-skipped' : 'is-unclassified';
              return `
                <div class="q-card ${cardCls}" data-q-idx="${idx}">
                  <div class="q-card-top">
                    <span class="q-num-badge">Q${q.question_number}</span>
                    <div class="q-outcome-group">
                      <button type="button" class="q-outcome-btn correct ${q.outcome === 'correct' ? 'active' : ''}" data-q-idx="${idx}" data-outcome="correct">✓ Right</button>
                      <button type="button" class="q-outcome-btn wrong ${q.outcome === 'wrong' ? 'active' : ''}" data-q-idx="${idx}" data-outcome="wrong">✗ Wrong</button>
                      <button type="button" class="q-outcome-btn skipped ${q.outcome === 'skipped' ? 'active' : ''}" data-q-idx="${idx}" data-outcome="skipped">— Skip</button>
                    </div>
                  </div>
                  <div class="row" style="margin-top:8px;gap:6px;align-items:center;">
                    <input type="number" class="q-time-input" data-q-idx="${idx}" min="1" max="3600" placeholder="Seconds (optional)" value="${esc(q.time_seconds)}" style="padding:5px 8px;font-size:0.78rem;max-width:140px;" />
                    ${q.outcome === 'unclassified' ? '<span class="badge badge-gold tiny">Select outcome</span>' : ''}
                    ${questions.length > 1 ? `<button type="button" class="link-btn tiny" style="margin-left:auto;color:#64748b;" data-remove-q="${idx}">Remove</button>` : ''}
                  </div>
                  ${showAdvancedFields ? `
                  <div class="grid grid-2" style="gap:6px;margin-top:8px;padding-top:8px;border-top:1px dashed rgba(148,163,184,0.3);">
                    <select class="q-skill-select" data-q-idx="${idx}" style="font-size:0.76rem;padding:4px 6px;">
                      <option value="">Skill (Optional)</option>
                      ${(state.skill_taxonomy || []).filter((s) => s.section === gridSection || (gridSection === 'qt' && s.section === 'quantitative')).map((s) => `<option value="${esc(s.key)}" ${q.skill_key === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
                    </select>
                    <select class="q-conf-select" data-q-idx="${idx}" style="font-size:0.76rem;padding:4px 6px;">
                      <option value="">Confidence (Unrecorded)</option>
                      <option value="high" ${q.confidence_level === 'high' ? 'selected' : ''}>High Confidence</option>
                      <option value="medium" ${q.confidence_level === 'medium' ? 'selected' : ''}>Medium Confidence</option>
                      <option value="low" ${q.confidence_level === 'low' ? 'selected' : ''}>Low / Guessed</option>
                    </select>
                    <select class="q-diff-select" data-q-idx="${idx}" style="font-size:0.76rem;padding:4px 6px;">
                      <option value="">Difficulty (Optional)</option>
                      <option value="easy" ${q.difficulty_level === 'easy' ? 'selected' : ''}>Easy</option>
                      <option value="standard" ${q.difficulty_level === 'standard' ? 'selected' : ''}>Standard</option>
                      <option value="advanced" ${q.difficulty_level === 'advanced' ? 'selected' : ''}>Advanced</option>
                    </select>
                    <input type="text" class="q-passage-input" data-q-idx="${idx}" placeholder="Passage Ref / Topic (optional)" value="${esc(q.passage_ref)}" style="font-size:0.76rem;padding:4px 6px;" />
                  </div>` : ''}
                  ${
                    q.outcome === 'wrong'
                      ? `
                        <div class="q-error-drawer">
                          <div>
                            <label>Primary Mistake (Required)</label>
                            <select class="q-primary-select" data-q-idx="${idx}">
                              ${buildCodeOptionsHtml(state.taxonomy, gridSection, q.primary_error_code || defaultPrimary, false)}
                            </select>
                          </div>
                          <div>
                            <label>Secondary Mistake (Optional)</label>
                            <select class="q-secondary-select" data-q-idx="${idx}">
                              ${buildCodeOptionsHtml(state.taxonomy, gridSection, q.secondary_error_code || '', true)}
                            </select>
                          </div>
                          <div>
                            <label>Why did it happen? (Root Cause)</label>
                            <select class="q-root-select" data-q-idx="${idx}">
                              ${['Not sure', ...rootCauses.filter((x) => x !== 'Not sure')].map((rc) => `<option value="${esc(rc)}" ${(q.root_cause || 'Not sure') === rc ? 'selected' : ''}>${esc(rc === 'Not sure' ? 'Not sure / Unclassified (Default)' : rc)}</option>`).join('')}
                            </select>
                          </div>
                          <div>
                            <label>Quick Fix Note (Optional)</label>
                            <input type="text" class="q-note-input" data-q-idx="${idx}" placeholder="What will you check next time?" value="${esc(q.notes)}" maxlength="300" />
                          </div>
                        </div>`
                      : ''
                  }
                </div>`;
            })
            .join('')}
        </div>

        <div class="summary-bar" id="sg-summary-bar"></div>
      </form>
    `;
  }

  function renderQuickCountForm() {
    return `
      <form id="quick-count-form" class="stack" style="gap:12px;">
        <div class="grid grid-3" style="gap:10px;">
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Session Name</label>
            <input type="text" id="qc-label" placeholder="e.g., Evening Legal Practice" value="Daily Practice" required />
          </div>
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Date</label>
            <input type="date" id="qc-date" value="${esc(today)}" max="${esc(today)}" required />
          </div>
          <div>
            <label class="tiny muted" style="display:block;margin-bottom:4px;font-weight:600;">Duration (Minutes)</label>
            <input type="number" id="qc-minutes" min="1" max="600" value="45" required />
          </div>
        </div>
        <div class="grid grid-5" style="gap:10px;">
          ${sectionKeys
            .map(
              (k) => `
              <div class="stepper-card">
                <label class="tiny muted" style="display:block;font-weight:700;margin-bottom:4px;">${esc(SECTION_LABELS[k] || k.toUpperCase())}</label>
                <input type="number" min="0" max="200" value="0" data-qc-sec="${esc(k)}" />
              </div>`
            )
            .join('')}
        </div>
        <div class="row-between">
          <span class="small muted">Use Quick Count for fast volume tracking, or switch to Smart Question Grid to log Right/Wrong + Mistakes together.</span>
          <button type="submit" class="btn btn-primary">Save Quick Session</button>
        </div>
      </form>
    `;
  }

  function updateGridSummary() {
    const bar = document.getElementById('sg-summary-bar');
    if (!bar) return;
    const right = questions.filter((q) => q.outcome === 'correct').length;
    const wrong = questions.filter((q) => q.outcome === 'wrong').length;
    const skipped = questions.filter((q) => q.outcome === 'skipped').length;
    const unclassified = questions.filter((q) => q.outcome === 'unclassified').length;
    const attempted = right + wrong;
    const acc = attempted > 0 ? Math.round((right / attempted) * 100) : 0;
    const net = (right * 1.0 - wrong * 0.25).toFixed(2);
    bar.innerHTML = `
      <div class="row" style="gap:12px;flex-wrap:wrap;align-items:center;">
        <span class="badge badge-green mono">✓ ${right} Right</span>
        <span class="badge badge-red mono">✗ ${wrong} Wrong (${wrong} auto-mistake${wrong === 1 ? '' : 's'})</span>
        <span class="badge badge-gold mono">— ${skipped} Skipped</span>${unclassified > 0 ? `<span class="badge badge-red mono">${unclassified} Unclassified</span>` : ''}
        <span class="small">Accuracy: <strong class="mono">${acc}%</strong></span>
        <span class="small">Est. Score: <strong class="mono">${net} / ${questions.length}</strong></span>
      </div>
      <button type="submit" class="btn btn-primary" id="sg-submit-btn">Save Practice &amp; ${wrong} Mistake${wrong === 1 ? '' : 's'} Together</button>
    `;
  }

  function wireEvents() {
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        entryMode = btn.dataset.mode;
        renderPage();
      });
    });

    document.getElementById('goto-mistakes-btn')?.addEventListener('click', () => app.navigate('errors'));

    root.querySelectorAll('[data-del-session]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delSession;
        if (!confirm('Delete this practice session?')) return;
        try {
          await apiFetch(`/api/sessions/${id}`, { method: 'DELETE' });
          app.toast('Session deleted.', 'info');
          await app.refreshState(true);
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });

    if (entryMode === 'smart_grid') {
      const secEl = document.getElementById('sg-section');
      secEl?.addEventListener('change', () => {
        gridSection = secEl.value;
        const defCode = 'NOT_SURE';
        questions = questions.map((q) => ({ ...q, primary_error_code: defCode, secondary_error_code: '' }));
        renderPage();
      });

      root.querySelectorAll('[data-set-count]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = Number(btn.dataset.setCount);
          const defCode = 'NOT_SURE';
          const next = [];
          for (let i = 0; i < target; i++) {
            next.push(questions[i] || makeBlankQ(i + 1));
          }
          questions = next.map((q, i) => ({ ...q, question_number: i + 1 }));
          renderPage();
        });
      });

      document.getElementById('sg-add-q')?.addEventListener('click', () => {
        const defCode = 'NOT_SURE';
        questions.push(makeBlankQ(questions.length + 1));
        renderPage();
      });

      document.getElementById('sg-adv-toggle')?.addEventListener('click', () => {
        showAdvancedFields = !showAdvancedFields;
        renderPage();
      });
      document.getElementById('sg-all-right')?.addEventListener('click', () => {
        questions = questions.map((q) => ({ ...q, outcome: 'correct' }));
        renderPage();
      });

      root.querySelectorAll('.q-outcome-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.qIdx);
          questions[idx].outcome = btn.dataset.outcome;
          renderPage();
        });
      });

      root.querySelectorAll('[data-remove-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.removeQ);
          questions.splice(idx, 1);
          questions = questions.map((q, i) => ({ ...q, question_number: i + 1 }));
          renderPage();
        });
      });

      root.querySelectorAll('.q-time-input').forEach((inp) => {
        inp.addEventListener('input', () => {
          questions[Number(inp.dataset.qIdx)].time_seconds = inp.value;
        });
      });
      root.querySelectorAll('.q-primary-select').forEach((sel) => {
        sel.addEventListener('change', () => {
          questions[Number(sel.dataset.qIdx)].primary_error_code = sel.value;
        });
      });
      root.querySelectorAll('.q-secondary-select').forEach((sel) => {
        sel.addEventListener('change', () => {
          questions[Number(sel.dataset.qIdx)].secondary_error_code = sel.value;
        });
      });
      root.querySelectorAll('.q-root-select').forEach((sel) => {
        sel.addEventListener('change', () => {
          questions[Number(sel.dataset.qIdx)].root_cause = sel.value;
        });
      });
      root.querySelectorAll('.q-note-input').forEach((inp) => {
        inp.addEventListener('input', () => {
          questions[Number(inp.dataset.qIdx)].notes = inp.value;
        });
      });
      root.querySelectorAll('.q-skill-select').forEach((sel) => {
        sel.addEventListener('change', () => { questions[Number(sel.dataset.qIdx)].skill_key = sel.value; });
      });
      root.querySelectorAll('.q-conf-select').forEach((sel) => {
        sel.addEventListener('change', () => { questions[Number(sel.dataset.qIdx)].confidence_level = sel.value; });
      });
      root.querySelectorAll('.q-diff-select').forEach((sel) => {
        sel.addEventListener('change', () => { questions[Number(sel.dataset.qIdx)].difficulty_level = sel.value; });
      });
      root.querySelectorAll('.q-passage-input').forEach((inp) => {
        inp.addEventListener('input', () => { questions[Number(inp.dataset.qIdx)].passage_ref = inp.value; });
      });

      document.getElementById('smart-grid-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const unclassifiedList = questions.filter((q) => !['correct', 'wrong', 'skipped'].includes(q.outcome));
        if (unclassifiedList.length > 0) {
          app.toast(`Please classify all questions first (${unclassifiedList.length} still unclassified: Q${unclassifiedList.map((x) => x.question_number).join(', Q')}).`, 'error');
          return;
        }
        const source = document.getElementById('sg-source')?.value?.trim() || `${SECTION_LABELS[gridSection]} Set`;
        const log_date = document.getElementById('sg-date')?.value || today;
        const duration_minutes = Number(document.getElementById('sg-minutes')?.value || 20);
        const submitBtn = document.getElementById('sg-submit-btn');
        if (submitBtn) submitBtn.disabled = true;

        const payload = {
          log_date,
          session_label: source,
          duration_minutes,
          questions: questions.map((q) => ({
            question_number: q.question_number,
            section: gridSection,
            source_name: source,
            outcome: q.outcome,
            time_seconds: q.time_seconds ? Number(q.time_seconds) : null,
            skill_key: q.skill_key || null,
            confidence_level: q.confidence_level || null,
            difficulty_level: q.difficulty_level || null,
            passage_ref: q.passage_ref ? q.passage_ref.trim() : null,
            primary_error_code: q.outcome === 'wrong' ? q.primary_error_code : null,
            secondary_error_code: q.outcome === 'wrong' && q.secondary_error_code ? q.secondary_error_code : null,
            root_cause: q.outcome === 'wrong' ? q.root_cause : null,
            notes: q.notes || ''
          }))
        };

        try {
          const res = await apiFetch('/api/sessions', { method: 'POST', body: payload });
          const msg = `Saved ${res.questions_logged} question(s)${res.errors_auto_logged ? ` + ${res.errors_auto_logged} mistake(s) linked!` : '!'} (+${res.reward?.xp_awarded || 0} XP)`;
          app.toast(msg, 'gold');
          if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
          await app.refreshState(true);
        } catch (err) {
          if (err.status === 409 && err.data?.code === 'DUPLICATE_SESSION') {
            if (confirm(`${err.message}\n\nSave anyway?`)) {
              const res = await apiFetch('/api/sessions', { method: 'POST', body: { ...payload, confirm_duplicate: true } });
              app.toast(`Saved ${res.questions_logged} question(s) + ${res.errors_auto_logged || 0} mistake(s)!`, 'gold');
              await app.refreshState(true);
              return;
            }
          }
          app.toast(err.message, 'error');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    } else {
      document.getElementById('quick-count-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const section_counts = {};
        let total = 0;
        root.querySelectorAll('[data-qc-sec]').forEach((inp) => {
          const val = Math.max(0, Number(inp.value || 0));
          if (val > 0) {
            section_counts[inp.dataset.qcSec] = val;
            total += val;
          }
        });
        if (total === 0) {
          app.toast('Enter at least 1 question in any section.', 'error');
          return;
        }
        const payload = {
          log_date: document.getElementById('qc-date')?.value || today,
          session_label: document.getElementById('qc-label')?.value?.trim() || 'Daily Practice',
          duration_minutes: Number(document.getElementById('qc-minutes')?.value || 30),
          section_counts
        };
        try {
          const res = await apiFetch('/api/sessions', { method: 'POST', body: payload });
          app.toast(`Saved ${total} questions (+${res.reward?.xp_awarded || 0} XP)`, 'gold');
          if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
          await app.refreshState(true);
        } catch (err) {
          if (!navigator.onLine) {
            enqueueOffline('session', payload);
            app.updateOfflineBadge();
            app.toast('Saved offline — will sync automatically when back online.', 'info');
          } else {
            app.toast(err.message, 'error');
          }
        }
      });
    }
  }

  renderPage();
}
