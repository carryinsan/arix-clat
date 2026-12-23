// Practice Lab: 100% Live Weakness-Targeted ~450-Word CLAT Passage Generator + Side-by-Side Split-Pane Exam Reader
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

const SECTIONS = [
  { key: 'legal', label: 'Legal Reasoning (~450 words)' },
  { key: 'english', label: 'English Language (~450 words)' },
  { key: 'logical', label: 'Logical Reasoning (~450 words)' },
  { key: 'qt', label: 'Quantitative Techniques (Caselet)' },
  { key: 'gk', label: 'Current Affairs & GK' }
];

export function renderPracticeLab(root, state, app) {
  let activeSet = null;
  let answers = {}; // q_no -> { selected, confidence, marked, timeSec, response_order, first_selected_option }
  let responseOrderCounter = 0;
  let passageReadSeconds = null;
  let lastInteractionSec = 0;
  let currentIdx = 0;
  let timerId = null;
  let elapsedSeconds = 0;
  let submittedReceipt = null;
  let weaknessTargets = [];
  let topMistakes = [];
  let recentThemes = [];
  let isGenerating = false;
  let generatingLabel = '';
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

  const startSet = (setObj) => {
    stopTimer();
    isGenerating = false;
    activeSet = setObj;
    answers = {}; responseOrderCounter = 0; passageReadSeconds = null; lastInteractionSec = 0;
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

  const runLiveGeneration = async (opts = {}) => {
    if (isGenerating) return;
    isGenerating = true;
    const secLabel = (opts.section || 'weakest section').toUpperCase();
    generatingLabel = opts.focus_note
      ? `Creating a fresh ~450-word hard passage for: ${opts.focus_note}...`
      : `Creating a fresh ~450-word hard ${secLabel} passage with close CLAT options...`;
    renderShell();
    try {
      const res = await apiFetch('/api/practice/generate', {
        method: 'POST',
        body: {
          section: opts.section || '',
          skill_key: opts.skill_key || null,
          difficulty: opts.difficulty || 'hard',
          count: Number(opts.count || 5),
          auto_target: Boolean(opts.auto_target),
          focus_note: opts.focus_note || ''
        }
      });
      if (res.generated && res.set) {
        const wc = res.set.word_count ? ` · ${res.set.word_count} words` : '';
        app.toast(`Fresh live passage ready (${(res.set.section || '').toUpperCase()}${wc})!`, 'success');
        startSet(res.set);
      } else {
        isGenerating = false;
        app.toast(res.fallback_reason || 'Add your free Study AI keys in Settings to generate live passages.', 'info');
        renderShell();
      }
    } catch (err) {
      isGenerating = false;
      app.toast(err.message || 'Could not generate a live passage right now. Please try again.', 'error');
      renderShell();
    }
  };

  const renderQuestionCard = (q) => {
    const a = answers[q.q_no] || { selected: '', confidence: null, marked: false };
    const isSubmitted = Boolean(submittedReceipt);
    const isCorrect = isSubmitted && a.selected && a.selected === q.correct_option;
    const isWrong = isSubmitted && a.selected && a.selected !== q.correct_option;

    return `
      <div class="exam-question-card" data-q-card="${q.q_no}">
        <div class="flex-between" style="gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge accent">Q${q.q_no}</span>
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
              <span class="muted" style="font-size:0.78rem;font-weight:600;">How sure are you?</span>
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
              ${a.confidence === 'low' && isCorrect ? ' · <span class="badge warn">Added to Revision Queue</span>' : ''}
            </div>
            <div style="font-size:0.88rem;line-height:1.6;">
              ${renderRichMarkdown(q.explanation || 'Review the passage lines that prove the correct option.')}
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
    const wordCount = activeSet.word_count || String(activeSet.passage || '').split(/\s+/).filter(Boolean).length;

    root.innerHTML = `
      <div class="exam-split-shell">
        <div class="card" style="padding:14px 18px;">
          <div class="flex-between" style="gap:12px;flex-wrap:wrap;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-ghost btn-sm" id="plBackBtn">← Practice Home</button>
                <span class="badge accent">${esc((activeSet.section || 'CLAT').toUpperCase())}</span>
                <span class="badge">${wordCount} words</span>
                <strong style="font-size:1.05rem;">${esc(activeSet.title)}</strong>
              </div>
              <div class="muted" style="font-size:0.82rem;margin-top:4px;">
                Side-by-Side Reader · Answered <strong>${answeredCount}/${qs.length}</strong>${flaggedCount ? ` · Flagged ${flaggedCount}` : ''}${activeSet.targeted_skill ? ` · Focus: ${esc(activeSet.targeted_skill)}` : ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="badge mono" id="plTimerBadge" style="font-size:0.88rem;padding:6px 10px;">${formatTimer(elapsedSeconds)}</span>
              <button type="button" class="btn btn-ghost btn-sm" id="plModeToggle">
                ${viewMode === 'single' ? 'Show All Questions' : 'One-by-One View'}
              </button>
              ${!isSubmitted ? `
                <button type="button" class="btn btn-primary btn-sm" id="plSubmitBtn">Submit &amp; Save</button>
              ` : `
                <button type="button" class="btn btn-primary btn-sm" id="plNextFreshBtn">Generate Next Hard Passage →</button>
              `}
            </div>
          </div>

          ${isSubmitted ? `
            <div style="margin-top:12px;padding:12px 14px;border-radius:12px;background:#f0fdf4;border:1px solid #bbf7d0;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div>
                <strong style="color:#15803d;">Saved &amp; Updated!</strong>
                <span style="font-size:0.88rem;color:#166534;margin-left:8px;">
                  Score: <strong>${submittedReceipt.net_score ?? '-'}</strong> · Right: <strong>${submittedReceipt.correct ?? 0}</strong> · Wrong: <strong>${submittedReceipt.wrong ?? 0}</strong> · Skipped: <strong>${submittedReceipt.skipped ?? 0}</strong>
                  ${submittedReceipt.revision_items_scheduled ? ` · ${submittedReceipt.revision_items_scheduled} revision card(s) added` : ''}
                </span>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" id="plGoRevision">Open Revision Queue →</button>
            </div>
          ` : ''}
        </div>

        <div class="exam-mobile-tabs">
          <button type="button" class="exam-mobile-tab ${mobilePane === 'passage' ? 'active' : ''}" data-mob-pane="passage">Passage (${wordCount}w)</button>
          <button type="button" class="exam-mobile-tab ${mobilePane === 'questions' ? 'active' : ''}" data-mob-pane="questions">Questions (${answeredCount}/${qs.length})</button>
        </div>

        <div class="exam-split-grid" data-mobile-pane="${mobilePane}">
          <div class="exam-passage-pane">
            <div class="exam-passage-toolbar">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-weight:700;font-size:0.9rem;color:#0f172a;">Passage</span>
                <span class="badge">${wordCount} words</span>
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="btn ${fontSize === 'sm' ? 'btn-primary' : 'btn-ghost'} btn-sm pl-font-btn" data-size="sm" style="padding:2px 8px;">A-</button>
                <button type="button" class="btn ${fontSize === 'md' ? 'btn-primary' : 'btn-ghost'} btn-sm pl-font-btn" data-size="md" style="padding:2px 8px;">A</button>
                <button type="button" class="btn ${fontSize === 'lg' ? 'btn-primary' : 'btn-ghost'} btn-sm pl-font-btn" data-size="lg" style="padding:2px 8px;">A+</button>
              </div>
            </div>
            <div class="exam-passage-body font-${fontSize}">
              ${renderRichMarkdown(activeSet.passage || 'Read the questions on the right.')}
            </div>
          </div>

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
              ? (qs[currentIdx] ? renderQuestionCard(qs[currentIdx]) : '')
              : qs.map((q) => renderQuestionCard(q)).join('')}
          </div>
        </div>
      </div>
    `;

    root.querySelector('#plBackBtn')?.addEventListener('click', () => {
      stopTimer();
      activeSet = null;
      submittedReceipt = null;
      renderShell();
    });
    root.querySelector('#plNextFreshBtn')?.addEventListener('click', () => {
      const sec = activeSet?.section || '';
      stopTimer();
      activeSet = null;
      submittedReceipt = null;
      runLiveGeneration({ section: sec, difficulty: 'hard', count: 5, auto_target: true });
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
        renderActiveSession();
        if (viewMode === 'all') {
          const qNo = qs[idx]?.q_no;
          root.querySelector(`[data-q-card="${qNo}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        if (passageReadSeconds === null && elapsedSeconds > 0) passageReadSeconds = elapsedSeconds;
        const deltaSec = Math.max(1, elapsedSeconds - lastInteractionSec);
        lastInteractionSec = elapsedSeconds;
        const prevAns = answers[qNo] || { confidence: null, marked: false, timeSec: 0 };
        const nextOrder = prevAns.response_order || (++responseOrderCounter);
        const firstOpt = prevAns.first_selected_option || opt;
        answers[qNo] = { ...prevAns, selected: opt, first_selected_option: firstOpt, response_order: nextOrder, timeSec: (prevAns.timeSec || 0) + deltaSec };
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
        const prev = answers[qNo] || { selected: '', confidence: null, marked: false };
        answers[qNo] = { ...prev, marked: !prev.marked };
        renderActiveSession();
      });
    });
    root.querySelectorAll('.pl-clear-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qNo = Number(btn.dataset.q);
        const prev = answers[qNo] || { confidence: null, marked: false };
        answers[qNo] = { ...prev, selected: '' };
        renderActiveSession();
      });
    });

    root.querySelector('#plSubmitBtn')?.addEventListener('click', async () => {
      const btn = root.querySelector('#plSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      stopTimer();
      try {
        const normDiff = (d) => {
          const s = String(d || '').toLowerCase();
          if (s === 'easy') return 'easy';
          if (s === 'standard' || s === 'medium') return 'standard';
          if (s === 'advanced' || s === 'hard') return 'advanced';
          return null;
        };
        const passageWordCount = activeSet.passage ? String(activeSet.passage).trim().split(/\s+/).filter(Boolean).length : null;
        const stablePassageRef = activeSet.id ? `passage:${activeSet.id}` : (activeSet.title ? `passage:${activeSet.title}` : null);
        const payload = {
          idempotency_key: activeIdemKey || `prac_${activeSet.id}_${Date.now()}`,
          set_title: activeSet.title,
          section: activeSet.section,
          difficulty: normDiff(activeSet.difficulty) || 'advanced',
          skill_key: qs[0]?.skill_key || null,
          total_time_seconds: Math.max(10, elapsedSeconds),
          answers: qs.map((q) => {
            const a = answers[q.q_no] || {};
            return {
              question_number: q.q_no,
              section: activeSet.section,
              skill_key: q.skill_key || null,
              topic_key: activeSet.topic || activeSet.theme || null,
              passage_ref: stablePassageRef,
              passage_word_count: passageWordCount,
              passage_read_seconds: passageReadSeconds,
              response_order: a.response_order || null,
              first_selected_option: a.first_selected_option || null,
              difficulty_level: normDiff(q.difficulty || activeSet.difficulty),
              selected_option: a.selected || '',
              correct_option: q.correct_option,
              answer_key_status: 'ai_generated',
              time_seconds: a.timeSec > 0 ? a.timeSec : null,
              confidence_level: a.confidence || null,
              prompt: q.prompt || '',
              explanation: q.explanation || ''
            };
          })
        };
        const res = await apiFetch('/api/practice/submit', { method: 'POST', body: payload });
        submittedReceipt = res.receipt || { correct: 0, wrong: 0, skipped: 0, net_score: 0 };
        viewMode = 'all';
        app.toast('Practice saved! Your skill scores, mistakes, and timetable updated.', 'success');
        app.refreshState(false, { fresh: true });
        renderActiveSession();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Submit & Save';
        app.toast(err.message || 'Could not save practice session.', 'error');
      }
    });
  };

  const renderShell = () => {
    const skills = state.skill_taxonomy || [];
    const hasKeys = Number(state.profile?.openrouter_key_count || 0) > 0;

    root.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="flex-between" style="flex-wrap:wrap;gap:12px;">
            <div>
              <h2 style="margin:0;">Practice Lab (Live 450-Word Passages)</h2>
              <p class="muted" style="margin:4px 0 0;">Every passage is freshly generated to target your weak areas with close CLAT options — zero repeated passages, zero pre-saved sets.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="badge ${hasKeys ? 'success' : 'warn'}">
                ${hasKeys ? `Study AI Active (${state.profile.openrouter_key_count}/7 keys)` : 'Add Study AI Keys in Settings'}
              </span>
              <button type="button" class="btn btn-primary btn-sm" id="plSmartAutoBtn" ${isGenerating ? 'disabled' : ''}>
                ${isGenerating ? 'Generating...' : 'Auto-Target My Weakest Area →'}
              </button>
            </div>
          </div>
        </div>

        ${isGenerating ? `
          <div class="card" style="border-left:4px solid #4f46e5;background:#eef2ff;">
            <div style="display:flex;align-items:center;gap:12px;">
              <span class="badge accent">LIVE GENERATION</span>
              <strong>${esc(generatingLabel)}</strong>
            </div>
            <p class="muted small" style="margin:6px 0 0;">Building a unique ~450-word passage with close, tough options and checking your past topics so nothing repeats...</p>
          </div>
        ` : ''}

        <div class="card">
          <h3 style="margin:0 0 12px;">Generate Custom Practice Passage</h3>
          <form id="plGenForm" class="grid-4" style="align-items:end;gap:12px;">
            <label>Section
              <select id="plGenSection">
                ${SECTIONS.map((s) => `<option value="${s.key}">${esc(s.label)}</option>`).join('')}
              </select>
            </label>
            <label>Target Skill
              <select id="plGenSkill">
                <option value="">Auto-pick weakest skill in section</option>
                ${skills.map((sk) => `<option value="${esc(sk.key)}" data-sec="${esc(sk.section)}">${esc(sk.label)}</option>`).join('')}
              </select>
            </label>
            <label>Difficulty &amp; Questions
              <div style="display:flex;gap:6px;">
                <select id="plGenDiff" style="flex:1;">
                  <option value="standard">Standard</option>
                  <option value="hard" selected>Hard (CLAT Topper)</option>
                </select>
                <select id="plGenCount" style="width:74px;">
                  <option value="4">4 Qs</option>
                  <option value="5" selected>5 Qs</option>
                  <option value="6">6 Qs</option>
                </select>
              </div>
            </label>
            <div>
              <button type="submit" class="btn btn-primary" id="plGenBtn" style="width:100%;" ${isGenerating ? 'disabled' : ''}>
                ${isGenerating ? 'Generating...' : 'Generate Practice Passage'}
              </button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="flex-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px;">
            <div>
              <h3 style="margin:0;">Live Weakness Radar (One-Tap Hard Drills)</h3>
              <p class="muted small" style="margin:4px 0 0;">Monitored continuously from your practice &amp; mock mistakes. Tap any card to generate a brand-new ~450-word passage.</p>
            </div>
            ${recentThemes.length ? `<span class="badge">${recentThemes.length} past theme(s) blocked from repeating</span>` : ''}
          </div>
          <div class="grid-3" style="gap:12px;">
            ${weaknessTargets.length
              ? weaknessTargets.map((w) => `
                  <div class="subcard" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
                    <div>
                      <div class="flex-between">
                        <span class="badge accent">${esc((w.section || '').toUpperCase())}</span>
                        <span class="badge danger">${w.estimate_pct}% accuracy</span>
                      </div>
                      <h4 style="margin:8px 0 4px;">${esc(w.skill_label)}</h4>
                      <p class="muted" style="font-size:0.82rem;margin:0;">${w.evidence_count} questions logged · Hard ~450-word targeted drill</p>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm pl-weak-btn" data-sec="${esc(w.section)}" data-skill="${esc(w.skill_key)}" data-label="${esc(w.skill_label)}" ${isGenerating ? 'disabled' : ''}>
                      Generate Hard Passage →
                    </button>
                  </div>
                `).join('')
              : [
                  { sec: 'legal', skill: 'le_fact_application', title: 'Legal Principle & Fact Application', desc: '450-word legal passage with close rule-exception traps' },
                  { sec: 'logical', skill: 'lr_assumption', title: 'Logical Assumptions & Weakening', desc: '450-word argument passage with subtle scope-shift options' },
                  { sec: 'english', skill: 'rc_inference', title: 'English Inference & Author Tone', desc: '450-word editorial passage with tight comprehension choices' }
                ].map((d) => `
                  <div class="subcard" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
                    <div>
                      <span class="badge accent">${esc(d.sec.toUpperCase())}</span>
                      <h4 style="margin:8px 0 4px;">${esc(d.title)}</h4>
                      <p class="muted" style="font-size:0.82rem;margin:0;">${esc(d.desc)}</p>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm pl-weak-btn" data-sec="${esc(d.sec)}" data-skill="${esc(d.skill)}" data-label="${esc(d.title)}" ${isGenerating ? 'disabled' : ''}>
                      Generate Live Passage →
                    </button>
                  </div>
                `).join('')}
          </div>
          ${topMistakes.length ? `
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <span class="muted small"><strong>Top Recent Mistakes:</strong></span>
              ${topMistakes.map((m) => `<span class="badge warn">${esc(m.section.toUpperCase())} · ${esc(m.error_code)} (${m.count}x)</span>`).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    root.querySelector('#plSmartAutoBtn')?.addEventListener('click', () => {
      runLiveGeneration({ auto_target: true, difficulty: 'hard', count: 5 });
    });

    root.querySelectorAll('.pl-weak-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        runLiveGeneration({
          section: btn.dataset.sec,
          skill_key: btn.dataset.skill || null,
          difficulty: 'hard',
          count: 5,
          focus_note: btn.dataset.label || ''
        });
      });
    });

    root.querySelector('#plGenForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runLiveGeneration({
        section: root.querySelector('#plGenSection').value,
        skill_key: root.querySelector('#plGenSkill').value || null,
        difficulty: root.querySelector('#plGenDiff').value,
        count: Number(root.querySelector('#plGenCount').value || 5)
      });
    });
  };

  renderShell();

  // Check if launched directly from Today's Timetable on Dashboard -> auto-generate immediately!
  const pending = typeof app.consumePendingLiveTask === 'function' ? app.consumePendingLiveTask() : null;
  if (pending && pending.auto_generate) {
    runLiveGeneration(pending);
  }

  apiFetch('/api/practice/sets')
    .then((res) => {
      weaknessTargets = res.weakness_targets || [];
      topMistakes = res.top_mistakes || [];
      recentThemes = res.recent_themes || [];
      if (!activeSet) renderShell();
    })
    .catch(() => {});
}
