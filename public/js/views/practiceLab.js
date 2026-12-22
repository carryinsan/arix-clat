// V9 Hardened View: Side-by-Side CLAT Practice Lab (Split-Pane Passage + Questions, Font Controls, Timer, Navigator, OpenRouter Generator & Auto-Sync)
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

const SECTIONS = [
  { key: 'english', label: 'English Language' },
  { key: 'legal', label: 'Legal Reasoning' },
  { key: 'logical', label: 'Logical Reasoning' },
  { key: 'quantitative', label: 'Quantitative Techniques' },
  { key: 'gk', label: 'Current Affairs & GK' }
];

export function renderPracticeLab(root, state, app) {
  let activeSet = null;
  let answers = {}; // q_no -> { selected, confidence, marked, timeSec }
  let currentIdx = 0;
  let timerId = null;
  let elapsedSeconds = 0;
  let submittedReceipt = null;
  let loadedSets = [];
  let fontSize = 'md'; // sm | md | lg
  let viewMode = 'single'; // single | all
  let mobilePane = 'passage'; // passage | questions
  let activeIdemKey = null;

  const stopTimer = () => {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const renderQuestionCard = (q, idx) => {
    const a = answers[q.q_no] || { selected: '', confidence: 'medium', marked: false };
    const isSubmitted = Boolean(submittedReceipt);
    const isCorrect = isSubmitted && a.selected && a.selected === q.correct_option;
    const isWrong = isSubmitted && a.selected && a.selected !== q.correct_option;

    return `
      <div class="exam-question-card" data-q-card="${q.q_no}">
        <div class="flex-between" style="gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge accent">Q${q.q_no}</span>
            ${q.skill_key ? `<span class="badge">${esc(q.skill_key)}</span>` : ''}
            ${q.difficulty ? `<span class="badge">${esc(q.difficulty)}</span>` : ''}
            ${isSubmitted ? (isCorrect ? '<span class="badge success">Correct</span>' : isWrong ? '<span class="badge danger">Wrong</span>' : '<span class="badge">Skipped</span>') : ''}
          </div>
          ${!isSubmitted ? `
            <button type="button" class="btn ${a.marked ? 'btn-primary' : 'btn-ghost'} btn-sm pl-flag-btn" data-q="${q.q_no}">
              ${a.marked ? 'Flagged' : 'Flag for Review'}
            </button>
          ` : ''}
        </div>

        <div style="font-size:1rem;font-weight:600;color:#0f172a;line-height:1.6;">
          ${renderRichMarkdown(q.prompt || '')}
        </div>

        <div class="exam-option-list">
          ${['A', 'B', 'C', 'D'].map((letter) => {
            const optText = q.options?.[letter] || '';
            if (!optText) return '';
            const isSel = a.selected === letter;
            let cls = 'exam-option-btn';
            if (isSubmitted) {
              if (letter === q.correct_option) cls += ' correct';
              else if (isSel && letter !== q.correct_option) cls += ' wrong';
            } else if (isSel) {
              cls += ' selected';
            }
            return `
              <button type="button" class="${cls} pl-opt-btn" data-q="${q.q_no}" data-opt="${letter}" ${isSubmitted ? 'disabled' : ''}>
                <span class="exam-option-badge">${letter}</span>
                <span>${esc(optText)}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${!isSubmitted ? `
          <div class="flex-between" style="margin-top:12px;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid #f1f5f9;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="muted" style="font-size:0.78rem;font-weight:600;">Confidence:</span>
              ${['high', 'medium', 'low'].map((lvl) => `
                <button type="button" class="btn ${a.confidence === lvl ? 'btn-primary' : 'btn-ghost'} btn-sm pl-conf-btn" data-q="${q.q_no}" data-conf="${lvl}" style="padding:3px 10px;font-size:0.76rem;text-transform:capitalize;">
                  ${lvl}
                </button>
              `).join('')}
            </div>
            ${a.selected ? `<button type="button" class="btn btn-ghost btn-sm pl-clear-btn" data-q="${q.q_no}" style="font-size:0.76rem;">Clear Answer</button>` : ''}
          </div>
        ` : `
          <div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">
            <div style="font-size:0.8rem;font-weight:700;color:#1e293b;margin-bottom:6px;">
              Correct Option: <span class="badge success">${esc(q.correct_option)}</span>
              ${a.selected ? ` · Your Choice: <span class="badge ${isCorrect ? 'success' : 'danger'}">${esc(a.selected)}</span>` : ' · Skipped'}
              ${a.confidence === 'low' && isCorrect ? ' · <span class="badge warn">Queued for Confidence Revision</span>' : ''}
            </div>
            <div style="font-size:0.88rem;line-height:1.6;">
              ${renderRichMarkdown(q.explanation || 'Review the passage evidence for this item.')}
            </div>
          </div>
        `}
      </div>
    `;
  };

  const renderActiveSession = () => {
    const qs = activeSet.questions || [];
    const answeredCount = qs.filter((q) => answers[q.q_no]?.selected).length;
    const flaggedCount = qs.filter((q) => answers[q.q_no]?.marked).length;
    const isSubmitted = Boolean(submittedReceipt);

    root.innerHTML = `
      <div class="exam-split-shell">
        <div class="card" style="padding:14px 18px;">
          <div class="flex-between" style="gap:12px;flex-wrap:wrap;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-ghost btn-sm" id="plBackBtn">← All Sets</button>
                <span class="badge accent">${esc((activeSet.section || 'CLAT').toUpperCase())}</span>
                <strong style="font-size:1.05rem;">${esc(activeSet.title)}</strong>
              </div>
              <div class="muted" style="font-size:0.82rem;margin-top:4px;">
                Side-by-Side Exam View · Answered <strong>${answeredCount}/${qs.length}</strong>${flaggedCount ? ` · Flagged ${flaggedCount}` : ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="badge mono" id="plTimerBadge" style="font-size:0.88rem;padding:6px 10px;">${formatTimer(elapsedSeconds)}</span>
              <button type="button" class="btn btn-ghost btn-sm" id="plModeToggle">
                ${viewMode === 'single' ? 'Show All Questions' : 'Focus One-by-One'}
              </button>
              ${!isSubmitted ? `
                <button type="button" class="btn btn-primary btn-sm" id="plSubmitBtn">Submit & Sync</button>
              ` : `
                <button type="button" class="btn btn-primary btn-sm" id="plNewSetBtn">Practice Another Set</button>
              `}
            </div>
          </div>

          ${isSubmitted ? `
            <div style="margin-top:12px;padding:12px 14px;border-radius:12px;background:#f0fdf4;border:1px solid #bbf7d0;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div>
                <strong style="color:#15803d;">Synced to ArixCLAT!</strong>
                <span style="font-size:0.88rem;color:#166534;margin-left:8px;">
                  Score: <strong>${submittedReceipt.net_score ?? '-'}</strong> · Correct: <strong>${submittedReceipt.correct ?? 0}</strong> · Wrong: <strong>${submittedReceipt.wrong ?? 0}</strong> · Skipped: <strong>${submittedReceipt.skipped ?? 0}</strong>
                  ${submittedReceipt.revision_items_queued ? ` · ${submittedReceipt.revision_items_queued} revision card(s) queued` : ''}
                </span>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" id="plGoRevision">Open Revision Queue →</button>
            </div>
          ` : ''}
        </div>

        <!-- Mobile Pane Switcher -->
        <div class="exam-mobile-tabs">
          <button type="button" class="exam-mobile-tab ${mobilePane === 'passage' ? 'active' : ''}" data-mob-pane="passage">Passage / Caselet</button>
          <button type="button" class="exam-mobile-tab ${mobilePane === 'questions' ? 'active' : ''}" data-mob-pane="questions">Questions (${answeredCount}/${qs.length})</button>
        </div>

        <!-- Side-by-Side Split-Pane Exam Layout -->
        <div class="exam-split-grid" data-mobile-pane="${mobilePane}">
          <!-- LEFT PANE: Sticky Scrollable Passage -->
          <div class="exam-passage-pane">
            <div class="exam-passage-toolbar">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-weight:700;font-size:0.9rem;color:#0f172a;">Passage & Source Material</span>
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="btn ${fontSize === 'sm' ? 'btn-primary' : 'btn-ghost'} btn-sm pl-font-btn" data-size="sm" style="padding:2px 8px;">A-</button>
                <button type="button" class="btn ${fontSize === 'md' ? 'btn-primary' : 'btn-ghost'} btn-sm pl-font-btn" data-size="md" style="padding:2px 8px;">A</button>
                <button type="button" class="btn ${fontSize === 'lg' ? 'btn-primary' : 'btn-ghost'} btn-sm pl-font-btn" data-size="lg" style="padding:2px 8px;">A+</button>
              </div>
            </div>
            <div class="exam-passage-body font-${fontSize}">
              ${renderRichMarkdown(activeSet.passage || 'Read the question prompts carefully on the right.')}
            </div>
          </div>

          <!-- RIGHT PANE: Navigator + Questions -->
          <div class="exam-questions-pane">
            <div class="q-nav-strip">
              <div class="q-nav-pills">
                ${qs.map((q, idx) => {
                  const a = answers[q.q_no] || {};
                  let cls = 'q-nav-pill';
                  if (viewMode === 'single' && idx === currentIdx) cls += ' active';
                  else if (isSubmitted && a.selected === q.correct_option) cls += ' is-correct';
                  else if (isSubmitted && a.selected && a.selected !== q.correct_option) cls += ' is-wrong';
                  else if (a.marked) cls += ' flagged';
                  else if (a.selected) cls += ' answered';
                  return `<button type="button" class="${cls} pl-nav-pill" data-idx="${idx}">Q${q.q_no}</button>`;
                }).join('')}
              </div>
              ${viewMode === 'single' && qs.length > 1 ? `
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-ghost btn-sm" id="plPrevQ" ${currentIdx === 0 ? 'disabled' : ''}>← Prev</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="plNextQ" ${currentIdx >= qs.length - 1 ? 'disabled' : ''}>Next →</button>
                </div>
              ` : ''}
            </div>

            ${viewMode === 'single'
              ? (qs[currentIdx] ? renderQuestionCard(qs[currentIdx], currentIdx) : '')
              : qs.map((q, idx) => renderQuestionCard(q, idx)).join('')}
          </div>
        </div>
      </div>
    `;

    // Bind active session events
    root.querySelector('#plBackBtn')?.addEventListener('click', () => {
      stopTimer();
      activeSet = null;
      submittedReceipt = null;
      renderShell();
    });
    root.querySelector('#plNewSetBtn')?.addEventListener('click', () => {
      stopTimer();
      activeSet = null;
      submittedReceipt = null;
      renderShell();
    });
    root.querySelector('#plGoRevision')?.addEventListener('click', () => {
      stopTimer();
      app.navigate('revision');
    });
    root.querySelector('#plModeToggle')?.addEventListener('click', () => {
      viewMode = viewMode === 'single' ? 'all' : 'single';
      renderActiveSession();
    });
    root.querySelectorAll('.pl-font-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        fontSize = btn.dataset.size || 'md';
        renderActiveSession();
      });
    });
    root.querySelectorAll('.exam-mobile-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        mobilePane = btn.dataset.mobPane || 'passage';
        renderActiveSession();
      });
    });
    root.querySelectorAll('.pl-nav-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        currentIdx = idx;
        mobilePane = 'questions';
        if (viewMode === 'all') {
          renderActiveSession();
          const qNo = qs[idx]?.q_no;
          root.querySelector(`[data-q-card="${qNo}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          renderActiveSession();
        }
      });
    });
    root.querySelector('#plPrevQ')?.addEventListener('click', () => {
      if (currentIdx > 0) { currentIdx--; renderActiveSession(); }
    });
    root.querySelector('#plNextQ')?.addEventListener('click', () => {
      if (currentIdx < qs.length - 1) { currentIdx++; renderActiveSession(); }
    });
    root.querySelectorAll('.pl-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qNo = Number(btn.dataset.q);
        const opt = btn.dataset.opt;
        answers[qNo] = { ...(answers[qNo] || { confidence: 'medium', marked: false }), selected: opt };
        renderActiveSession();
      });
    });
    root.querySelectorAll('.pl-conf-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qNo = Number(btn.dataset.q);
        answers[qNo] = { ...(answers[qNo] || { selected: '', marked: false }), confidence: btn.dataset.conf };
        renderActiveSession();
      });
    });
    root.querySelectorAll('.pl-flag-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qNo = Number(btn.dataset.q);
        const prev = answers[qNo] || { selected: '', confidence: 'medium', marked: false };
        answers[qNo] = { ...prev, marked: !prev.marked };
        renderActiveSession();
      });
    });
    root.querySelectorAll('.pl-clear-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qNo = Number(btn.dataset.q);
        const prev = answers[qNo] || { confidence: 'medium', marked: false };
        answers[qNo] = { ...prev, selected: '' };
        renderActiveSession();
      });
    });

    root.querySelector('#plSubmitBtn')?.addEventListener('click', async () => {
      const btn = root.querySelector('#plSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Syncing...';
      stopTimer();
      try {
        const payload = {
          idempotency_key: activeIdemKey || `prac_${activeSet.id}_${Date.now()}`,
          set_title: activeSet.title,
          section: activeSet.section,
          total_time_seconds: Math.max(10, elapsedSeconds),
          answers: qs.map((q) => {
            const a = answers[q.q_no] || {};
            return {
              question_number: q.q_no,
              section: activeSet.section,
              skill_key: q.skill_key || null,
              difficulty_level: q.difficulty || 'standard',
              selected_option: a.selected || '',
              correct_option: q.correct_option,
              answer_key_status: 'verified',
              confidence_level: a.confidence || 'medium',
              passage_text: activeSet.passage || '',
              question_text: q.prompt || ''
            };
          })
        };
        const res = await apiFetch('/api/practice/submit', { method: 'POST', body: JSON.stringify(payload) });
        submittedReceipt = res.receipt || { correct: 0, wrong: 0, skipped: 0, net_score: 0 };
        viewMode = 'all';
        app.toast('Practice set graded & synced to skill mastery and revision queue.', 'success');
        app.refresh(true);
        renderActiveSession();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Submit & Sync';
        app.toast(err.message || 'Could not submit practice set.', 'error');
      }
    });
  };

  const startSet = (setObj) => {
    stopTimer();
    activeSet = setObj;
    answers = {};
    currentIdx = 0;
    elapsedSeconds = 0;
    submittedReceipt = null;
    mobilePane = 'passage';
    activeIdemKey = `prac_${setObj.id || Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    timerId = setInterval(() => {
      elapsedSeconds++;
      const badge = root.querySelector('#plTimerBadge');
      if (badge) badge.textContent = formatTimer(elapsedSeconds);
    }, 1000);
    renderActiveSession();
  };

  const renderShell = () => {
    const skills = state.skill_taxonomy || [];
    const hasOR = Number(state.profile?.openrouter_key_count || 0) > 0;

    root.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="flex-between" style="flex-wrap:wrap;gap:12px;">
            <div>
              <h2 style="margin:0;">Practice Lab (Side-by-Side Exam Reader)</h2>
              <p class="muted" style="margin:4px 0 0;">Read passages on the left and answer questions on the right with live timing, confidence tagging, and automatic skill &amp; revision syncing.</p>
            </div>
            <span class="badge ${hasOR ? 'success' : 'warn'}">
              ${hasOR ? `OpenRouter Ready (${state.profile.openrouter_key_count}/7 keys · Nemotron Ultra)` : 'Curated Starter Mode (Add OpenRouter keys in Settings for unlimited AI drills)'}
            </span>
          </div>
        </div>

        <div class="card">
          <h3 style="margin:0 0 12px;">Generate Targeted AI Practice Set</h3>
          <form id="plGenForm" class="grid-4" style="align-items:end;gap:12px;">
            <label>Section
              <select id="plGenSection">
                ${SECTIONS.map((s) => `<option value="${s.key}">${esc(s.label)}</option>`).join('')}
              </select>
            </label>
            <label>Target Skill
              <select id="plGenSkill">
                <option value="">Auto-select section skill</option>
                ${skills.map((sk) => `<option value="${esc(sk.key)}" data-sec="${esc(sk.section)}">${esc(sk.label)}</option>`).join('')}
              </select>
            </label>
            <label>Difficulty &amp; Count
              <div style="display:flex;gap:6px;">
                <select id="plGenDiff" style="flex:1;">
                  <option value="easy">Easy</option>
                  <option value="standard" selected>Standard</option>
                  <option value="advanced">Advanced</option>
                </select>
                <select id="plGenCount" style="width:74px;">
                  <option value="3" selected>3 Qs</option>
                  <option value="4">4 Qs</option>
                  <option value="5">5 Qs</option>
                </select>
              </div>
            </label>
            <div>
              <button type="submit" class="btn btn-primary" id="plGenBtn" style="width:100%;">Generate Split-Pane Drill</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h3 style="margin:0 0 12px;">Curated Original Starter Sets (All 5 CLAT Sections)</h3>
          <div id="plSetsGrid" class="grid-3" style="gap:12px;">
            ${loadedSets.length
              ? loadedSets.map((s) => `
                  <div class="subcard" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
                    <div>
                      <span class="badge accent">${esc((s.section || '').toUpperCase())}</span>
                      <h4 style="margin:8px 0 4px;">${esc(s.title)}</h4>
                      <p class="muted" style="font-size:0.84rem;margin:0;">${(s.questions || []).length} Questions · ~${s.suggested_minutes || 6} min</p>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm pl-start-btn" data-set-id="${esc(s.id)}">Open Side-by-Side →</button>
                  </div>
                `).join('')
              : '<p class="muted">Loading curated CLAT sets...</p>'}
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('.pl-start-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = loadedSets.find((s) => s.id === btn.dataset.setId);
        if (found) startSet(found);
      });
    });

    root.querySelector('#plGenForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = root.querySelector('#plGenBtn');
      btn.disabled = true;
      btn.textContent = 'Generating...';
      try {
        const res = await apiFetch('/api/practice/generate', {
          method: 'POST',
          body: JSON.stringify({
            section: root.querySelector('#plGenSection').value,
            skill_key: root.querySelector('#plGenSkill').value || null,
            difficulty: root.querySelector('#plGenDiff').value,
            count: Number(root.querySelector('#plGenCount').value || 3)
          })
        });
        if (!res.generated && res.fallback_reason) {
          app.toast(`Using curated starter set (${res.fallback_reason})`, 'info');
        } else {
          app.toast(`Generated original drill via ${res.model || 'OpenRouter'}${res.healed ? ' (auto-verified)' : ''}.`, 'success');
        }
        if (res.set) startSet(res.set);
      } catch (err) {
        app.toast(err.message || 'Could not generate practice set.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Generate Split-Pane Drill';
      }
    });
  };

  renderShell();
  apiFetch('/api/practice/sets')
    .then((res) => {
      loadedSets = res.sets || [];
      if (!activeSet) renderShell();
    })
    .catch(() => {});
}
