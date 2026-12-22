// View 3: Mock Intelligence — Smart 5-Section Result Cards, Live Score Math, Mock Autopsy, Provider Comparison
import { esc, localIsoDate, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

export function renderMocks(root, state, app) {
  const today = localIsoDate();
  const bp = state.blueprint;
  const activeSections = (bp.sections || []).filter((s) => s.enabled !== false);
  const providerDet = state.analytics.detectors.find((d) => d.id === 'mock_provider_analysis');
  const providers = providerDet?.providers || [];

  const mocksList = state.mocks || [];
  const qLogs = state.question_logs || [];
  const mocksWithQs = new Set(qLogs.filter((q) => q.mock_id).map((q) => String(q.mock_id)));

  root.innerHTML = `
    <div class="stack">
      <!-- V9 Question-Level Mock Answer Sheet & CSV Import Centre -->
      <div class="glass-card" id="v9-mock-import-card" style="border-top:4px solid #0284c7;">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">V9 MOCK ANSWER-SHEET IMPORT CENTRE</div>
            <h3 style="font-size:18px;">Import Per-Question Answers &amp; Verified Answer Key</h3>
            <p class="small muted">Aggregate-only mocks update section totals only (never fabricated question logs). Import a CSV answer sheet here to auto-calculate every question, link mistakes, create spaced revision cards, update skill mastery, and adjust today's plan.</p>
          </div>
          <span class="badge badge-cyan">${mocksWithQs.size}/${mocksList.length} Question-Level Mocks</span>
        </div>

        ${
          mocksList.length
            ? `<form id="v9-mock-csv-form" class="stack" style="gap:10px;">
                <div class="grid grid-3" style="gap:10px;">
                  <div>
                    <label class="tiny muted">Select Existing Mock</label>
                    <select id="v9-import-mock-id" required>
                      ${mocksList
                        .map(
                          (m) =>
                            `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mock_date)})${mocksWithQs.has(String(m.id)) ? ' · Verified Qs' : ' · Aggregate-Only'}</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                  <div>
                    <label class="tiny muted">Answer Key Source</label>
                    <input type="text" id="v9-key-source" value="Official Answer Key" />
                  </div>
                  <div>
                    <label class="tiny muted">Upload CSV File (Optional)</label>
                    <input type="file" id="v9-csv-file" accept=".csv,.txt" />
                  </div>
                </div>
                <textarea id="v9-csv-text" rows="4" class="mono" style="font-size:12.5px;" placeholder="q_no,section,selected,correct,time_sec,skill_key,confidence&#10;1,english,B,B,45,en_main_idea,high&#10;2,legal,A,C,65,le_fact_application,medium&#10;3,quantitative,,B,30,qt_percentage,low"></textarea>
                <div class="row" style="gap:8px;flex-wrap:wrap;">
                  <button type="submit" id="v9-commit-answers-btn" class="btn btn-primary btn-sm">Verify &amp; Commit Answer Sheet</button>
                  <button type="button" id="v9-load-sample-csv" class="btn btn-outline btn-sm">Fill Sample CSV</button>
                </div>
              </form>
              <div id="v9-mock-receipt" style="margin-top:10px;"></div>
        <div class="card" id="v9-mock-studio-card" style="margin-top:16px;padding:18px;border:1px solid #dbeafe;background:#ffffff;">
          <div class="flex-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <h3 style="margin:0;">Side-by-Side Mock Passage &amp; Question Review Studio</h3>
              <p class="tiny muted" style="margin:3px 0 0;">Read or paste the mock passage on the left while reviewing answers, fixing keys, and running AI Question Diagnosis on the right.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <select id="v9-studio-mock-select" style="min-width:210px;">
                ${mocksList.length ? mocksList.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mock_date)})${mocksWithQs.has(String(m.id)) ? ' · Q-Logs Ready' : ''}</option>`).join('') : '<option value="">Log a mock first</option>'}
              </select>
            </div>
          </div>
          <div id="v9-mock-studio-body"></div>
        </div>`
            : '<p class="small muted">Log a mock below first, then attach its question-level CSV answer sheet here.</p>'
        }
      </div>
      <!-- Mock Registration & Smart 5-Section Result Cards -->
      <div class="glass-card glow">
        <div class="section-heading">
          <span>Record Sectional, Mini, or Full-Length Mock</span>
          <span class="badge badge-cyan">Marking: +${bp.positive_mark} / -${bp.negative_mark}</span>
        </div>

        <form id="mock-form" class="stack">
          <div class="grid grid-4">
            <div>
              <label>Mock Name / Number *</label>
              <input type="text" name="name" placeholder="e.g., LE Mock 14 / PYQ 2025" required />
            </div>
            <div>
              <label>Provider / Source</label>
              <input type="text" name="provider" placeholder="e.g., LegalEdge, CL, LPT, PYQ" />
            </div>
            <div>
              <label>Date (Auto)</label>
              <input type="date" name="mock_date" value="${today}" required />
            </div>
            <div>
              <label>Mock Type</label>
              <select name="mock_type">
                <option value="full">Full-Length Mock</option>
                <option value="sectional">Sectional Mock</option>
                <option value="mini">Mini-Mock</option>
              </select>
            </div>
          </div>

          <div class="grid grid-5">
            <div>
              <label>+ Mark</label>
              <input type="number" step="0.25" name="positive_mark" id="mk-pos" value="${bp.positive_mark}" />
            </div>
            <div>
              <label>- Penalty</label>
              <input type="number" step="0.05" name="negative_mark" id="mk-neg" value="${bp.negative_mark}" />
            </div>
            <div>
              <label>Duration (min)</label>
              <input type="number" name="duration_minutes" value="${bp.duration_minutes}" />
            </div>
            <div>
              <label>Self-Rated Difficulty (1-5)</label>
              <select name="difficulty">
                <option value="">Optional</option>
                <option value="1">1 — Easy</option>
                <option value="2">2 — Moderate</option>
                <option value="3">3 — Standard CLAT</option>
                <option value="4">4 — Hard</option>
                <option value="5">5 — Brutal</option>
              </select>
            </div>
            <div>
              <label>Cohort Percentile (Optional)</label>
              <input type="number" step="0.01" min="0" max="100" name="cohort_percentile" placeholder="e.g., 98.4" />
            </div>
          </div>

          <div class="kpi-label" style="margin-top:4px;">SMART SECTION RESULT CARDS (Skipped &amp; Score Auto-Calculated)</div>
          <div class="grid grid-5" id="mock-section-cards">
            ${activeSections
              .map(
                (s) => `
              <div class="stepper-card" data-sec-card="${esc(s.key)}">
                <div class="row-between">
                  <label class="row" style="margin:0;cursor:pointer;gap:6px;">
                    <input type="checkbox" data-field="include" checked style="width:auto;" />
                    <strong style="font-size:13px;">${esc(s.label)}</strong>
                  </label>
                </div>
                <div class="grid grid-3" style="gap:6px;">
                  <div>
                    <label style="font-size:10px;">Total</label>
                    <input type="number" min="0" max="200" value="${s.questions}" data-field="total" class="mono" />
                  </div>
                  <div>
                    <label style="font-size:10px;color:#6ee7b7;">Correct</label>
                    <input type="number" min="0" max="200" value="0" data-field="correct" class="mono" />
                  </div>
                  <div>
                    <label style="font-size:10px;color:#fda4af;">Wrong</label>
                    <input type="number" min="0" max="200" value="0" data-field="wrong" class="mono" />
                  </div>
                </div>
                <div>
                  <label style="font-size:10px;">Time Taken (min, optional)</label>
                  <input type="number" min="0" max="240" placeholder="—" data-field="time" class="mono" />
                </div>
                <div class="row-between small mono" style="padding-top:6px;border-top:1px solid var(--border-subtle);">
                  <span data-out="skipped" class="muted">Skip: ${s.questions}</span>
                  <span data-out="marks" class="text-cyan"><strong>0.00</strong></span>
                </div>
              </div>`
              )
              .join('')}
          </div>

          <!-- Live Overall Summary Strip -->
          <div class="glass-card row-between" style="padding:12px 18px;border-color:var(--border-glow);">
            <div class="row" style="gap:24px;">
              <div><div class="kpi-label">NET SCORE</div><div id="mk-live-score" class="kpi-value text-cyan" style="font-size:24px;margin:0;">0.00</div></div>
              <div><div class="kpi-label">ATTEMPTED</div><div id="mk-live-att" class="mono" style="font-size:18px;font-weight:700;">0 / ${bp.total_questions}</div></div>
              <div><div class="kpi-label">ACCURACY</div><div id="mk-live-acc" class="mono text-green" style="font-size:18px;font-weight:700;">0%</div></div>
              <div><div class="kpi-label">NEGATIVE LOST</div><div id="mk-live-neg" class="mono text-red" style="font-size:18px;font-weight:700;">0.00</div></div>
            </div>
            <button type="submit" class="btn btn-primary">Save Mock Result</button>
          </div>
        </form>
      </div>

      <!-- Provider Comparison -->
      ${
        providers.length
          ? `
        <div class="glass-card">
          <div class="section-heading"><span>Mock Provider Comparison</span></div>
          <div class="grid grid-auto">
            ${providers
              .map(
                (p) => `
              <div class="stepper-card">
                <div class="row-between"><strong>${esc(p.provider)}</strong><span class="badge badge-cyan">${p.count} mock(s)</span></div>
                <div class="mono small">Avg Score: <strong class="text-cyan">${p.avg_score}</strong> · Acc: <strong>${p.avg_accuracy}%</strong></div>
                <div class="small muted">Avg Self-Rated Difficulty: ${p.avg_difficulty ?? 'Not rated'}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>`
          : ''
      }

      <!-- Recorded Mocks Ledger -->
      <div class="glass-card">
        <div class="section-heading"><span>Recorded Mocks &amp; Autopsies (${state.mocks.length})</span></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Mock</th><th>Provider</th><th>Type</th><th>Net Score</th><th>Accuracy</th><th>Attempt Rate</th><th>Neg Marks</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${
                state.mocks.length
                  ? state.mocks
                      .map(
                        (m) => `
                    <tr>
                      <td class="mono">${esc(m.mock_date)}</td>
                      <td><strong>${esc(m.name)}</strong> ${m.autopsy_completed ? '<span class="badge badge-green">Autopsy</span>' : ''}</td>
                      <td class="small muted">${esc(m.provider)}</td>
                      <td><span class="badge badge-purple">${esc(m.mock_type)}</span></td>
                      <td class="mono text-cyan"><strong>${m.net_score} / ${m.max_marks}</strong></td>
                      <td class="mono">${m.accuracy}%</td>
                      <td class="mono">${m.attempt_rate}%</td>
                      <td class="mono text-red">-${m.negative_marks}</td>
                      <td class="row" style="gap:6px;">
                        <button class="btn btn-outline btn-sm" data-autopsy="${esc(m.id)}">Autopsy</button>
                        <button class="btn btn-danger btn-sm" data-del-mock="${esc(m.id)}">Del</button>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="9" class="muted">No mocks recorded yet. Add your first sectional or full-length mock above.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const recalc = () => {
    const pos = parseFloat(document.getElementById('mk-pos')?.value) || 1;
    const neg = parseFloat(document.getElementById('mk-neg')?.value) || 0.25;
    let totQ = 0, totAtt = 0, totCor = 0, totWrg = 0;

    root.querySelectorAll('[data-sec-card]').forEach((card) => {
      const included = card.querySelector('[data-field="include"]')?.checked !== false;
      card.style.opacity = included ? '1' : '0.42';
      if (!included) return;
      const total = Math.max(0, parseInt(card.querySelector('[data-field="total"]').value, 10) || 0);
      const correct = Math.max(0, parseInt(card.querySelector('[data-field="correct"]').value, 10) || 0);
      const wrong = Math.max(0, parseInt(card.querySelector('[data-field="wrong"]').value, 10) || 0);
      const skipped = total - correct - wrong;
      const marks = (correct * pos - wrong * neg).toFixed(2);
      const skEl = card.querySelector('[data-out="skipped"]');
      const mkEl = card.querySelector('[data-out="marks"]');
      skEl.textContent = skipped < 0 ? `OVERFLOW (${skipped})` : `Skip: ${skipped}`;
      skEl.className = skipped < 0 ? 'text-red' : 'muted';
      mkEl.innerHTML = `<strong>${marks}</strong>`;

      totQ += total;
      totAtt += correct + wrong;
      totCor += correct;
      totWrg += wrong;
    });

    const net = (totCor * pos - totWrg * neg).toFixed(2);
    const acc = totAtt > 0 ? ((totCor / totAtt) * 100).toFixed(1) : '0.0';
    document.getElementById('mk-live-score').textContent = net;
    document.getElementById('mk-live-att').textContent = `${totAtt} / ${totQ}`;
    document.getElementById('mk-live-acc').textContent = `${acc}%`;
    document.getElementById('mk-live-neg').textContent = (totWrg * neg).toFixed(2);
  };

  root.querySelectorAll('#mock-section-cards input, #mk-pos, #mk-neg').forEach((el) => {
    el.addEventListener('input', recalc);
    el.addEventListener('change', recalc);
  });

  const submitMock = async (payload) => {
    try {
      const res = await apiFetch('/api/mocks', { method: 'POST', body: payload });
      app.toast(`Mock "${payload.name}" saved (+${res.reward.xp_awarded} XP, +${res.reward.shards_awarded} Shards)`, 'gold');
      if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
      await app.refreshState();
    } catch (err) {
      if (err.status === 409 && err.data?.warning) {
        if (window.confirm(`${err.message}\n\nProceed anyway?`)) {
          await submitMock({ ...payload, force_duplicate: true });
        }
        return;
      }
      app.toast(err.message, 'error');
    }
  };

  document.getElementById('mock-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sections = [];
    for (const sec of activeSections) {
      const card = root.querySelector(`[data-sec-card="${sec.key}"]`);
      if (card.querySelector('[data-field="include"]')?.checked === false) continue;
      const total = parseInt(card.querySelector('[data-field="total"]').value, 10) || 0;
      const correct = parseInt(card.querySelector('[data-field="correct"]').value, 10) || 0;
      const wrong = parseInt(card.querySelector('[data-field="wrong"]').value, 10) || 0;
      const timeVal = card.querySelector('[data-field="time"]').value;
      if (correct + wrong > total) {
        app.toast(`${sec.label}: Correct + Wrong exceeds Total Questions.`, 'error');
        return;
      }
      if (total > 0 || correct > 0 || wrong > 0) {
        sections.push({
          section_key: sec.key,
          section_label: sec.label,
          total_questions: total,
          correct,
          wrong,
          time_minutes: timeVal !== '' ? parseInt(timeVal, 10) : null
        });
      }
    }
    const payload = {
      name: fd.get('name'),
      provider: fd.get('provider'),
      mock_date: fd.get('mock_date'),
      mock_type: fd.get('mock_type'),
      positive_mark: parseFloat(fd.get('positive_mark')) || 1,
      negative_mark: parseFloat(fd.get('negative_mark')) || 0.25,
      duration_minutes: parseInt(fd.get('duration_minutes'), 10) || 120,
      difficulty: fd.get('difficulty') ? parseInt(fd.get('difficulty'), 10) : null,
      cohort_percentile: fd.get('cohort_percentile') ? parseFloat(fd.get('cohort_percentile')) : null,
      sections
    };
    await submitMock(payload);
  });

  // Mock Autopsy Modal
  root.querySelectorAll('[data-autopsy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const data = await apiFetch(`/api/mocks/${btn.dataset.autopsy}/autopsy`);
        const m = data.mock;
        const au = data.autopsy;
        const html = `
          <div class="stack">
            <div class="grid grid-4">
              <div class="stepper-card"><div class="kpi-label">NET SCORE</div><div class="kpi-value text-cyan" style="font-size:22px;">${m.net_score}/${m.max_marks}</div></div>
              <div class="stepper-card"><div class="kpi-label">ACCURACY</div><div class="kpi-value text-green" style="font-size:22px;">${m.accuracy}%</div></div>
              <div class="stepper-card"><div class="kpi-label">C:W RATIO</div><div class="kpi-value" style="font-size:22px;">${au.correct_to_wrong_ratio}:1</div></div>
              <div class="stepper-card"><div class="kpi-label">DELTA VS PREV</div><div class="kpi-value ${au.delta_vs_prev >= 0 ? 'text-green' : 'text-red'}" style="font-size:22px;">${au.delta_vs_prev !== null ? (au.delta_vs_prev >= 0 ? '+' : '') + au.delta_vs_prev : '—'}</div></div>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Section</th><th>Att/Tot</th><th>Cor</th><th>Wrg</th><th>Skip</th><th>Time</th><th>Marks</th><th>Acc %</th></tr></thead>
                <tbody>
                  ${(m.sections || [])
                    .map(
                      (s) => `
                    <tr>
                      <td><strong>${esc(s.section_label)}</strong></td>
                      <td class="mono">${s.attempted}/${s.total_questions}</td>
                      <td class="mono text-green">${s.correct}</td>
                      <td class="mono text-red">${s.wrong}</td>
                      <td class="mono muted">${s.unattempted}</td>
                      <td class="mono">${s.time_minutes ?? '—'}m</td>
                      <td class="mono text-cyan"><strong>${s.marks}</strong></td>
                      <td class="mono">${s.accuracy}%</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="stepper-card">
              <div class="kpi-label">STRATEGIC AUTOPSY SIGNALS</div>
              <ul style="padding-left:18px;font-size:13px;color:var(--text-secondary);">
                ${au.strategic_flags.map((f) => `<li>${esc(f)}</li>`).join('')}
              </ul>
            </div>
            <div class="row-between">
              <span class="small muted">Linked mistakes in Error Vault: ${au.linked_errors_count} (${au.repeat_errors_in_mock} repeated)</span>
              ${
                !m.autopsy_completed
                  ? `<button class="btn btn-gold btn-sm" id="complete-autopsy-btn">Mark Autopsy Complete (+20 XP)</button>`
                  : `<span class="badge badge-green">Autopsy Completed</span>`
              }
            </div>
          </div>`;
        app.openModal(`Mock Autopsy — ${m.name}`, html);
        document.getElementById('complete-autopsy-btn')?.addEventListener('click', async () => {
          const r = await apiFetch(`/api/mocks/${m.id}`, { method: 'PATCH', body: { autopsy_completed: true } });
          app.toast(`Autopsy completed (+${r.reward?.xp_awarded || 0} XP)`, 'gold');
          app.closeModal();
          await app.refreshState();
        });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  root.querySelectorAll('[data-del-mock]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm('Delete this mock and its section breakdown?')) return;
      try {
        await apiFetch(`/api/mocks/${btn.dataset.delMock}`, { method: 'DELETE' });
        app.toast('Mock deleted.');
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  document.getElementById('v9-csv-file')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) document.getElementById('v9-csv-text').value = await f.text();
  });

  document.getElementById('v9-load-sample-csv')?.addEventListener('click', () => {
    document.getElementById('v9-csv-text').value =
      'q_no,section,selected,correct,time_sec,skill_key,confidence\n' +
      '1,english,B,B,42,en_main_idea,high\n' +
      '2,legal,A,C,68,le_fact_application,medium\n' +
      '3,logical,D,D,55,lr_assumption,low\n' +
      '4,quantitative,,B,30,qt_percentage,low\n' +
      '5,gk,C,A,25,gk_constitutional,high';
  });

  document.getElementById('v9-mock-csv-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mockId = document.getElementById('v9-import-mock-id')?.value;
    const csvText = document.getElementById('v9-csv-text')?.value?.trim() || '';
    const keySource = document.getElementById('v9-key-source')?.value?.trim() || 'Official Answer Key';
    if (!mockId || !csvText) {
      app.toast('Select a mock and paste or upload CSV answer rows.', 'error');
      return;
    }
    const btn = document.getElementById('v9-commit-answers-btn');
    btn.disabled = true;
    btn.textContent = 'Committing...';
    try {
      const res = await apiFetch(`/api/mocks/${encodeURIComponent(mockId)}/commit-answers`, {
        method: 'POST',
        body: {
          csv_text: csvText,
          answer_key_source: keySource,
          idempotency_key: `ui_commit_${mockId}_${csvText.length}_${Date.now()}`
        }
      });
      const r = res.receipt || {};
      const recEl = document.getElementById('v9-mock-receipt');
      if (recEl) {
        recEl.innerHTML = `<div class="stepper-card" style="border-left:4px solid #16a34a;background:#f0fdf4;">
          <strong style="color:#15803d;">${esc(r.summary_line || 'Mock answers committed!')}</strong>
          <div class="tiny muted" style="margin-top:4px;">Score: ${r.net_score}/${r.max_marks} · Accuracy: ${r.accuracy}%${r.pending_unverified ? ` · ${r.pending_unverified} pending unverified key(s)` : ''}</div>
        </div>`;
      }
      app.toast(r.summary_line || 'Mock answers committed!', 'gold');
      await app.refreshState(false);
    } catch (err) {
      app.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Verify & Commit Answer Sheet';
    }
  });

  // === V9 SIDE-BY-SIDE MOCK PASSAGE & QUESTION REVIEW STUDIO ===
  const studioSelect = document.getElementById('v9-studio-mock-select');
  const studioBody = document.getElementById('v9-mock-studio-body');
  if (studioSelect && studioBody) {
    let activeMockId = (mocksList.find((m) => mocksWithQs.has(String(m.id))) || mocksList[0])?.id || '';
    if (activeMockId) studioSelect.value = activeMockId;
    let activeQIdx = 0;
    let studioFont = 'md';
    let studioMobPane = 'passage';
    let editingPassage = false;
    let lastAiDiag = null;

    const renderStudio = () => {
      const mockQs = qLogs
        .filter((q) => String(q.mock_id || '') === String(activeMockId))
        .sort((a, b) => Number(a.question_number || 0) - Number(b.question_number || 0));

      if (!activeMockId || !mockQs.length) {
        studioBody.innerHTML = '<div class="muted" style="padding:14px;background:#f8fafc;border-radius:12px;font-size:0.88rem;">Commit an answer sheet (above) for this mock to unlock the side-by-side passage &amp; question review workspace.</div>';
        return;
      }

      if (activeQIdx >= mockQs.length) activeQIdx = 0;
      const q = mockQs[activeQIdx];
      const passageContent = q.passage_text || q.passage_ref || '';

      studioBody.innerHTML = `
        <div class="exam-split-shell">
          <div class="exam-mobile-tabs">
            <button type="button" class="exam-mobile-tab ${studioMobPane === 'passage' ? 'active' : ''}" data-smob="passage">Passage / Caselet</button>
            <button type="button" class="exam-mobile-tab ${studioMobPane === 'questions' ? 'active' : ''}" data-smob="questions">Question Q${q.question_number}</button>
          </div>
          <div class="exam-split-grid" data-mobile-pane="${studioMobPane}">
            <!-- LEFT STICKY PASSAGE PANE -->
            <div class="exam-passage-pane">
              <div class="exam-passage-toolbar">
                <span style="font-weight:700;font-size:0.88rem;">Mock Passage / Source (Q${q.question_number})</span>
                <div style="display:flex;align-items:center;gap:4px;">
                  <button type="button" class="btn ${studioFont === 'sm' ? 'btn-primary' : 'btn-ghost'} btn-sm ms-font" data-sz="sm" style="padding:2px 7px;">A-</button>
                  <button type="button" class="btn ${studioFont === 'md' ? 'btn-primary' : 'btn-ghost'} btn-sm ms-font" data-sz="md" style="padding:2px 7px;">A</button>
                  <button type="button" class="btn ${studioFont === 'lg' ? 'btn-primary' : 'btn-ghost'} btn-sm ms-font" data-sz="lg" style="padding:2px 7px;">A+</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="ms-edit-passage-btn">${editingPassage ? 'Preview' : 'Edit Passage'}</button>
                </div>
              </div>
              <div class="exam-passage-body font-${studioFont}">
                ${editingPassage || !passageContent ? `
                  <textarea id="ms-passage-input" rows="10" style="width:100%;font-family:inherit;font-size:0.92rem;line-height:1.6;" placeholder="Paste the mock passage, legal principle, or QT data table here so you can read it side-by-side with the questions...">${esc(passageContent)}</textarea>
                  <button type="button" class="btn btn-primary btn-sm" id="ms-save-passage-btn" style="margin-top:8px;">Save Passage to Q${q.question_number}</button>
                ` : renderRichMarkdown(passageContent)}
              </div>
            </div>

            <!-- RIGHT QUESTIONS & DIAGNOSIS PANE -->
            <div class="exam-questions-pane">
              <div class="q-nav-strip">
                <div class="q-nav-pills">
                  ${mockQs.map((item, idx) => {
                    let cls = 'q-nav-pill';
                    if (idx === activeQIdx) cls += ' active';
                    else if (item.outcome === 'correct') cls += ' is-correct';
                    else if (item.outcome === 'wrong') cls += ' is-wrong';
                    else if (item.outcome === 'pending') cls += ' flagged';
                    return `<button type="button" class="${cls} ms-q-pill" data-qidx="${idx}">Q${item.question_number}</button>`;
                  }).join('')}
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-ghost btn-sm" id="ms-prev" ${activeQIdx === 0 ? 'disabled' : ''}>←</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="ms-next" ${activeQIdx >= mockQs.length - 1 ? 'disabled' : ''}>→</button>
                </div>
              </div>

              <div class="exam-question-card">
                <div class="flex-between" style="gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span class="badge accent">Q${q.question_number}</span>
                    <span class="badge">${esc((q.section || 'general').toUpperCase())}</span>
                    <span class="badge ${q.outcome === 'correct' ? 'success' : q.outcome === 'wrong' ? 'danger' : 'warn'}">${esc(q.outcome || 'pending')}</span>
                    ${q.skill_key ? `<span class="badge">${esc(q.skill_key)}</span>` : ''}
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" id="ms-ai-diag-btn">AI Diagnose Question</button>
                </div>

                <label style="display:block;margin-bottom:10px;">Question Prompt (optional)
                  <textarea id="ms-q-text" rows="2" placeholder="Paste question stem here for richer AI diagnosis...">${esc(q.question_text || '')}</textarea>
                </label>

                <div class="grid-3" style="gap:10px;">
                  <label>Your Option
                    <select id="ms-sel-opt">
                      ${['', 'A', 'B', 'C', 'D'].map((o) => `<option value="${o}" ${String(q.selected_option || '') === o ? 'selected' : ''}>${o || 'Skipped'}</option>`).join('')}
                    </select>
                  </label>
                  <label>Correct Key
                    <select id="ms-corr-opt">
                      ${['', 'A', 'B', 'C', 'D'].map((o) => `<option value="${o}" ${String(q.correct_option || '') === o ? 'selected' : ''}>${o || 'Pending Key'}</option>`).join('')}
                    </select>
                  </label>
                  <label>Confidence
                    <select id="ms-conf">
                      ${['high', 'medium', 'low'].map((c) => `<option value="${c}" ${String(q.confidence_level || 'medium') === c ? 'selected' : ''}>${c}</option>`).join('')}
                    </select>
                  </label>
                </div>

                <div class="grid-2" style="gap:10px;margin-top:10px;">
                  <label>Primary Error Code
                    <input id="ms-err-code" value="${esc(q.primary_error_code || '')}" placeholder="e.g. LR01, LE03, NOT_SURE" />
                  </label>
                  <label>Student Reasoning / Notes
                    <input id="ms-notes" value="${esc(q.notes || '')}" placeholder="Why did you pick this option?" />
                  </label>
                </div>

                <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" id="ms-save-q-btn">Save &amp; Recalculate Mock</button>
                </div>

                ${lastAiDiag ? `
                  <div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:#f8fafc;border:1px solid #cbd5e1;">
                    <div style="font-size:0.82rem;font-weight:700;margin-bottom:6px;">
                      AI Question Diagnosis <span class="badge">${esc(lastAiDiag.status || 'tentative')}</span>
                    </div>
                    <div style="font-size:0.86rem;">${renderRichMarkdown(lastAiDiag.recommended_learning_action || '')}</div>
                    ${Array.isArray(lastAiDiag.diagnosis_candidates) && lastAiDiag.diagnosis_candidates.length ? `
                      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
                        ${lastAiDiag.diagnosis_candidates.map((c) => `<span class="badge accent">${esc(c.error_code)}: ${esc(c.root_cause)}</span>`).join('')}
                      </div>
                    ` : ''}
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        </div>
      `;

      studioBody.querySelectorAll('.ms-font').forEach((b) => b.addEventListener('click', () => { studioFont = b.dataset.sz; renderStudio(); }));
      studioBody.querySelectorAll('[data-smob]').forEach((b) => b.addEventListener('click', () => { studioMobPane = b.dataset.smob; renderStudio(); }));
      studioBody.querySelector('#ms-edit-passage-btn')?.addEventListener('click', () => { editingPassage = !editingPassage; renderStudio(); });
      studioBody.querySelectorAll('.ms-q-pill').forEach((b) => b.addEventListener('click', () => { activeQIdx = Number(b.dataset.qidx); lastAiDiag = null; editingPassage = false; renderStudio(); }));
      studioBody.querySelector('#ms-prev')?.addEventListener('click', () => { if (activeQIdx > 0) { activeQIdx--; lastAiDiag = null; renderStudio(); } });
      studioBody.querySelector('#ms-next')?.addEventListener('click', () => { if (activeQIdx < mockQs.length - 1) { activeQIdx++; lastAiDiag = null; renderStudio(); } });

      studioBody.querySelector('#ms-save-passage-btn')?.addEventListener('click', async () => {
        const text = studioBody.querySelector('#ms-passage-input')?.value || '';
        try {
          await apiFetch(`/api/mocks/${encodeURIComponent(activeMockId)}/questions/${encodeURIComponent(q.id)}`, {
            method: 'PATCH',
            body: { passage_text: text }
          });
          q.passage_text = text;
          editingPassage = false;
          app.toast('Passage saved to question.', 'success');
          renderStudio();
        } catch (err) {
          app.toast(err.message || 'Could not save passage.', 'error');
        }
      });

      studioBody.querySelector('#ms-save-q-btn')?.addEventListener('click', async () => {
        const sel = studioBody.querySelector('#ms-sel-opt').value;
        const corr = studioBody.querySelector('#ms-corr-opt').value;
        try {
          await apiFetch(`/api/mocks/${encodeURIComponent(activeMockId)}/questions/${encodeURIComponent(q.id)}`, {
            method: 'PATCH',
            body: {
              selected_option: sel || null,
              correct_option: corr || null,
              answer_key_status: corr ? 'verified' : 'pending',
              confidence_level: studioBody.querySelector('#ms-conf').value,
              primary_error_code: studioBody.querySelector('#ms-err-code').value.trim() || null,
              notes: studioBody.querySelector('#ms-notes').value.trim(),
              question_text: studioBody.querySelector('#ms-q-text').value.trim()
            }
          });
          app.toast('Question updated & mock totals recalculated!', 'success');
          await app.refreshState(false);
        } catch (err) {
          app.toast(err.message || 'Update failed.', 'error');
        }
      });

      studioBody.querySelector('#ms-ai-diag-btn')?.addEventListener('click', async () => {
        const btn = studioBody.querySelector('#ms-ai-diag-btn');
        btn.disabled = true;
        btn.textContent = 'Diagnosing...';
        try {
          const res = await apiFetch('/api/preparation/diagnose-question', {
            method: 'POST',
            body: {
              question_ref: `Q${q.question_number}`,
              section: q.section,
              passage_text: q.passage_text || '',
              question_text: studioBody.querySelector('#ms-q-text')?.value || q.question_text || '',
              selected_option: studioBody.querySelector('#ms-sel-opt')?.value || q.selected_option,
              correct_option: studioBody.querySelector('#ms-corr-opt')?.value || q.correct_option,
              answer_key_status: (studioBody.querySelector('#ms-corr-opt')?.value || q.correct_option) ? 'verified' : 'missing',
              confidence_level: studioBody.querySelector('#ms-conf')?.value || q.confidence_level,
              student_reasoning: studioBody.querySelector('#ms-notes')?.value || q.notes || ''
            }
          });
          lastAiDiag = res;
          renderStudio();
        } catch (err) {
          app.toast(err.message || 'Diagnosis failed.', 'error');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = 'AI Diagnose Question'; }
        }
      });
    };

    studioSelect.addEventListener('change', () => {
      activeMockId = studioSelect.value;
      activeQIdx = 0;
      lastAiDiag = null;
      editingPassage = false;
      renderStudio();
    });
    renderStudio();
  }

}
