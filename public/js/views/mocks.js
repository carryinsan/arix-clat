// View 3: V10.3 Mock Intelligence — CSV/JSON Import with Live Preview, Per-Question Studio (Skills/Difficulty/Passage/Confidence/Errors), Per-Mock Analysis & Autopsy
import { esc, localIsoDate, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';
import {
  SECTION_LABELS,
  parseQuestionImport,
  MOCK_SAMPLE_CSV,
  MOCK_SAMPLE_JSON,
  downloadSampleFile,
  computeMockQuestionAnalysis
} from '../importParser.js';

function buildMockErrorOptions(taxonomy, section, selectedCode = '', includeBlank = false) {
  const taxSec = section === 'quantitative' ? 'qt' : section;
  const all = taxonomy?.codes || [];
  const primary = all.filter((c) => c.section === taxSec);
  const universal = all.filter((c) => c.section === 'universal' || c.section === 'preparation');
  const secLabel = SECTION_LABELS[taxSec] || String(taxSec || 'GENERAL').toUpperCase();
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

function renderPerMockAnalysisHtml(analysis) {
  if (!analysis || !analysis.total_questions) {
    return '<p class="small muted">No per-question data attached to this mock yet. Import a CSV or JSON answer sheet above to unlock full Skill, Difficulty, Passage, Confidence &amp; Error analysis.</p>';
  }
  return `
    <div class="stack" style="gap:12px;">
      <div class="grid grid-4" style="gap:8px;">
        <div class="stepper-card">
          <div class="kpi-label">QUESTIONS ANALYZED</div>
          <div class="kpi-value text-cyan" style="font-size:20px;margin:2px 0 0;">${analysis.total_questions}</div>
        </div>
        <div class="stepper-card">
          <div class="kpi-label">WRONG / MISTAKES</div>
          <div class="kpi-value text-red" style="font-size:20px;margin:2px 0 0;">${analysis.wrong_count}</div>
        </div>
        <div class="stepper-card">
          <div class="kpi-label">HIGH-CONF TRAPS</div>
          <div class="kpi-value text-red" style="font-size:20px;margin:2px 0 0;">${analysis.high_conf_wrong}</div>
        </div>
        <div class="stepper-card">
          <div class="kpi-label">LOW-CONF GUESSES RIGHT</div>
          <div class="kpi-value" style="font-size:20px;margin:2px 0 0;color:#d97706;">${analysis.low_conf_correct}</div>
        </div>
      </div>

      <div class="grid grid-2" style="gap:12px;">
        <!-- Skill Breakdown -->
        <div class="stepper-card">
          <div class="kpi-label text-cyan" style="margin-bottom:6px;">SKILL ACCURACY (${analysis.by_skill.length} SKILLS)</div>
          ${
            analysis.by_skill.length
              ? `<div class="table-wrap" style="max-height:220px;overflow:auto;">
                  <table>
                    <thead><tr><th>Skill</th><th>Qs</th><th>✓</th><th>✗</th><th>Acc</th><th>Avg s</th></tr></thead>
                    <tbody>
                      ${analysis.by_skill
                        .map(
                          (s) => `
                        <tr>
                          <td class="tiny"><strong>${esc(s.label)}</strong></td>
                          <td class="mono tiny">${s.total}</td>
                          <td class="mono tiny text-green">${s.correct}</td>
                          <td class="mono tiny text-red">${s.wrong}</td>
                          <td class="mono tiny"><strong>${s.accuracy_pct !== null ? `${s.accuracy_pct}%` : '—'}</strong></td>
                          <td class="mono tiny muted">${s.avg_sec !== null ? `${s.avg_sec}s` : '—'}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : '<p class="tiny muted">No skills tagged on this mock yet.</p>'
          }
        </div>

        <!-- Difficulty & Confidence Calibration -->
        <div class="stack" style="gap:10px;">
          <div class="stepper-card">
            <div class="kpi-label text-cyan" style="margin-bottom:6px;">DIFFICULTY BREAKDOWN</div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Difficulty</th><th>Qs</th><th>✓</th><th>✗</th><th>Skip</th><th>Acc</th><th>Avg s</th></tr></thead>
                <tbody>
                  ${analysis.by_difficulty
                    .map(
                      (d) => `
                    <tr>
                      <td class="tiny"><strong>${esc(d.label)}</strong></td>
                      <td class="mono tiny">${d.total}</td>
                      <td class="mono tiny text-green">${d.correct}</td>
                      <td class="mono tiny text-red">${d.wrong}</td>
                      <td class="mono tiny muted">${d.skipped}</td>
                      <td class="mono tiny"><strong>${d.accuracy_pct !== null ? `${d.accuracy_pct}%` : '—'}</strong></td>
                      <td class="mono tiny muted">${d.avg_sec !== null ? `${d.avg_sec}s` : '—'}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="stepper-card">
            <div class="kpi-label text-cyan" style="margin-bottom:6px;">CONFIDENCE CALIBRATION</div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Confidence</th><th>Qs</th><th>✓</th><th>✗</th><th>Acc</th></tr></thead>
                <tbody>
                  ${analysis.by_confidence
                    .map(
                      (c) => `
                    <tr>
                      <td class="tiny"><strong>${esc(c.label)}</strong></td>
                      <td class="mono tiny">${c.total}</td>
                      <td class="mono tiny text-green">${c.correct}</td>
                      <td class="mono tiny text-red">${c.wrong}</td>
                      <td class="mono tiny"><strong>${c.accuracy_pct !== null ? `${c.accuracy_pct}%` : '—'}</strong></td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-2" style="gap:12px;">
        <!-- Passage Breakdown -->
        <div class="stepper-card">
          <div class="kpi-label text-cyan" style="margin-bottom:6px;">PASSAGE-LEVEL PERFORMANCE (${analysis.by_passage.length} PASSAGES)</div>
          ${
            analysis.by_passage.length
              ? `<div class="table-wrap" style="max-height:210px;overflow:auto;">
                  <table>
                    <thead><tr><th>Passage Ref</th><th>Qs</th><th>✓</th><th>✗</th><th>Skip</th><th>Acc</th><th>Avg s</th></tr></thead>
                    <tbody>
                      ${analysis.by_passage
                        .map(
                          (p) => `
                        <tr>
                          <td class="mono tiny"><strong>${esc(p.label)}</strong></td>
                          <td class="mono tiny">${p.total}</td>
                          <td class="mono tiny text-green">${p.correct}</td>
                          <td class="mono tiny text-red">${p.wrong}</td>
                          <td class="mono tiny muted">${p.skipped}</td>
                          <td class="mono tiny"><strong>${p.accuracy_pct !== null ? `${p.accuracy_pct}%` : '—'}</strong></td>
                          <td class="mono tiny muted">${p.avg_sec !== null ? `${p.avg_sec}s` : '—'}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : '<p class="tiny muted">No passage refs tagged on this mock yet.</p>'
          }
        </div>

        <!-- Primary, Secondary & Root Cause Breakdown -->
        <div class="stepper-card">
          <div class="kpi-label text-red" style="margin-bottom:6px;">WRONG-QUESTION ERROR &amp; ROOT-CAUSE BREAKDOWN</div>
          ${
            analysis.wrong_count
              ? `<div class="stack" style="gap:8px;">
                  <div>
                    <div class="tiny muted" style="font-weight:700;">Primary Mistakes</div>
                    <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px;">
                      ${analysis.primary_errors
                        .map((e) => `<span class="badge badge-red mono">${esc(e.code)} ×${e.count}</span>`)
                        .join('')}
                    </div>
                  </div>
                  ${
                    analysis.secondary_errors.length
                      ? `<div>
                          <div class="tiny muted" style="font-weight:700;">Secondary Mistakes</div>
                          <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px;">
                            ${analysis.secondary_errors
                              .map((e) => `<span class="badge badge-gold mono">${esc(e.code)} ×${e.count}</span>`)
                              .join('')}
                          </div>
                        </div>`
                      : ''
                  }
                  <div>
                    <div class="tiny muted" style="font-weight:700;">Root Causes</div>
                    <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px;">
                      ${analysis.root_causes
                        .map((r) => `<span class="badge badge-purple">${esc(r.cause)} (${r.count})</span>`)
                        .join('')}
                    </div>
                  </div>
                </div>`
              : '<p class="tiny muted">Zero wrong questions logged in this mock.</p>'
          }
        </div>
      </div>
    </div>
  `;
}

export function renderMocks(root, state, app) {
  const today = state.local_today || localIsoDate();
  const bp = state.blueprint || { sections: [], positive_mark: 1, negative_mark: 0.25, duration_minutes: 120, total_questions: 120 };
  const activeSections = (bp.sections || []).filter((s) => s.enabled !== false);
  const providerDet = (state.analytics?.detectors || []).find((d) => d.id === 'mock_provider_analysis');
  const providers = providerDet?.providers || [];
  const rootCauses = state.taxonomy?.root_causes || ['Rushed reading', 'Time pressure / panic', 'Overthinking / changed right answer', 'Not sure'];

  const mocksList = state.mocks || [];
  const qLogs = state.question_logs || [];
  const mocksWithQs = new Set(qLogs.filter((q) => q.mock_id).map((q) => String(q.mock_id)));

  // Import Centre state
  let importTarget = mocksList.length ? 'new' : 'new'; // 'new' or 'existing'
  let importFormat = 'auto';
  let importRawText = '';

  const skillsBySec = {};
  for (const s of state.skill_taxonomy || []) {
    const k = s.section === 'quantitative' ? 'quantitative' : s.section;
    if (!skillsBySec[k]) skillsBySec[k] = [];
    skillsBySec[k].push(s.key);
  }

  root.innerHTML = `
    <div class="stack">
      <!-- V10.3 Mock CSV / JSON Import Centre with Live Preview -->
      <div class="glass-card" id="v9-mock-import-card" style="border-top:4px solid #0284c7;">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">MOCK CSV / JSON IMPORT CENTRE + LIVE PREVIEW</div>
            <h3 style="font-size:19px;">Import Per-Question Mock Data (CSV or JSON)</h3>
            <p class="small muted">Select Mock Name, Date &amp; Time below while each question's <strong>Section</strong>, <strong>Skill</strong>, <strong>Difficulty</strong>, <strong>Passage Ref</strong>, <strong>Confidence</strong>, and (for wrong ones) <strong>Primary/Secondary Error &amp; Root Cause</strong> load from CSV or JSON with a live verification preview.</p>
          </div>
          <span class="badge badge-cyan">${mocksWithQs.size}/${mocksList.length} Question-Level Mocks</span>
        </div>

        <form id="v9-mock-csv-form" class="stack" style="gap:10px;">
          <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;">
            <span class="tiny muted" style="font-weight:700;">TARGET:</span>
            <button type="button" class="chip-btn active" id="mk-imp-mode-new">Create New Mock from File</button>
            ${mocksList.length ? '<button type="button" class="chip-btn" id="mk-imp-mode-existing">Attach to Existing Mock</button>' : ''}
          </div>

          <div id="mk-imp-new-fields" class="grid grid-3" style="gap:10px;">
            <div>
              <label class="tiny muted" style="font-weight:600;">Mock Name / Set Name *</label>
              <input type="text" id="mk-imp-name" placeholder="e.g., LegalEdge Mock 15" maxlength="100" />
            </div>
            <div>
              <label class="tiny muted" style="font-weight:600;">Provider / Source</label>
              <input type="text" id="mk-imp-provider" placeholder="e.g., LegalEdge, CL, LPT, PYQ" value="LegalEdge" />
            </div>
            <div>
              <label class="tiny muted" style="font-weight:600;">Date</label>
              <input type="date" id="mk-imp-date" value="${esc(today)}" max="${esc(today)}" />
            </div>
            <div>
              <label class="tiny muted" style="font-weight:600;">Mock Type</label>
              <select id="mk-imp-type">
                <option value="sectional">Sectional Mock</option>
                <option value="mini">Mini-Mock</option>
                <option value="full">Full-Length Mock</option>
              </select>
            </div>
            <div>
              <label class="tiny muted" style="font-weight:600;">Time Taken (Minutes)</label>
              <input type="number" id="mk-imp-duration" min="1" max="300" value="${bp.duration_minutes || 120}" />
            </div>
            <div class="grid grid-2" style="gap:6px;">
              <div>
                <label class="tiny muted" style="font-weight:600;">+ Mark</label>
                <input type="number" step="0.25" id="mk-imp-pos" value="${bp.positive_mark || 1}" />
              </div>
              <div>
                <label class="tiny muted" style="font-weight:600;">- Penalty</label>
                <input type="number" step="0.05" id="mk-imp-neg" value="${bp.negative_mark || 0.25}" />
              </div>
            </div>
          </div>

          <div id="mk-imp-existing-fields" class="grid grid-2" style="gap:10px;display:none;">
            <div>
              <label class="tiny muted" style="font-weight:600;">Select Existing Mock</label>
              <select id="v9-import-mock-id">
                ${mocksList
                  .map(
                    (m) =>
                      `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mock_date)})${mocksWithQs.has(String(m.id)) ? ' · Verified Qs' : ' · Aggregate-Only'}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div>
              <label class="tiny muted" style="font-weight:600;">Answer Key Source</label>
              <input type="text" id="v9-key-source" value="Official Answer Key" />
            </div>
          </div>

          <div class="row-between" style="flex-wrap:wrap;gap:8px;align-items:center;">
            <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;">
              <span class="tiny muted" style="font-weight:700;">FORMAT:</span>
              <select id="mk-imp-format" style="width:auto;padding:5px 10px;font-size:0.82rem;">
                <option value="auto">Auto-Detect (CSV / JSON)</option>
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
              </select>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;margin:0;">
                Upload .csv / .json
                <input type="file" id="v9-csv-file" accept=".csv,.json,.txt" style="display:none;" />
              </label>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              <button type="button" id="v9-load-sample-csv" class="btn btn-outline btn-sm">Load Sample CSV</button>
              <button type="button" id="v9-load-sample-json" class="btn btn-outline btn-sm">Load Sample JSON</button>
              <button type="button" id="v9-dl-sample-csv" class="btn btn-ghost btn-sm">Download CSV Sample</button>
              <button type="button" id="v11-manage-tpl-btn" class="btn btn-outline btn-sm">Saved Templates (${(state.v11?.csv_templates || []).length})</button>
              <button type="button" id="v9-dl-sample-json" class="btn btn-ghost btn-sm">Download JSON Sample</button>
            </div>
          </div>

          <textarea id="v9-csv-text" rows="6" class="mono" style="font-size:12px;line-height:1.45;" placeholder="q_no,section,selected,correct,time_sec,skill_key,difficulty,passage_ref,confidence,primary_error_code,secondary_error_code,root_cause,notes&#10;1,english,B,B,40,en_main_idea,standard,RC-P1,high,,,,Clean read&#10;2,legal,A,C,72,le_fact_application,advanced,LE-P1,high,LE03,LE02,Rushed reading,Missed proviso"></textarea>

          <details class="stepper-card" style="padding:10px 14px;">
            <summary class="small" style="cursor:pointer;font-weight:600;">View Supported Mock Columns, JSON Keys &amp; 31 Valid CLAT Skill Keys</summary>
            <div class="tiny muted" style="margin-top:8px;line-height:1.6;">
              <div><strong>Per-row fields:</strong> <code>q_no</code>/<code>question_number</code>, <code>section</code> (<code>english</code>, <code>legal</code>, <code>logical</code>, <code>qt</code>/<code>quantitative</code>, <code>gk</code>), <code>selected</code>/<code>selected_option</code> + <code>correct</code>/<code>correct_option</code> (or direct <code>outcome</code>: <code>correct</code>/<code>wrong</code>/<code>skipped</code>), <code>time_sec</code>, <code>skill_key</code>, <code>difficulty</code> (<code>easy</code>/<code>standard</code>/<code>advanced</code>), <code>passage_ref</code>, <code>confidence</code> (<code>high</code>/<code>medium</code>/<code>low</code>), <code>primary_error_code</code>, <code>secondary_error_code</code>, <code>root_cause</code>, <code>notes</code>.</div>
              <div style="margin-top:6px;"><strong>Valid Skill Keys:</strong></div>
              ${Object.entries(skillsBySec)
                .map(([sec, keys]) => `<div><strong>${esc(sec.toUpperCase())}:</strong> <code>${esc(keys.join(', '))}</code></div>`)
                .join('')}
            </div>
          </details>

          <!-- LIVE PREVIEW CONTAINER -->
          <div id="mk-imp-live-preview"></div>
        </form>
        <div id="v9-mock-receipt" style="margin-top:10px;"></div>
      </div>

      <!-- V10.3 Per-Mock Question-Level Analysis & Side-by-Side Review Studio -->
      <div class="glass-card" id="v9-mock-studio-card" style="border:1px solid #dbeafe;">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <div class="kpi-label text-cyan">PER-MOCK QUESTION ANALYSIS &amp; REVIEW STUDIO</div>
            <h3 style="margin:0;font-size:18px;">Question-Level Mock Analysis &amp; Side-by-Side Editor</h3>
            <p class="tiny muted" style="margin:3px 0 0;">Inspect Skill, Difficulty, Passage, Confidence &amp; Error breakdowns for any mock, and edit any question's tags, primary/secondary errors, and root cause.</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <select id="v9-studio-mock-select" style="min-width:220px;">
              ${mocksList.length ? mocksList.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mock_date)})${mocksWithQs.has(String(m.id)) ? ' · Q-Logs Ready' : ''}</option>`).join('') : '<option value="">Log or import a mock first</option>'}
            </select>
          </div>
        </div>
        <div id="v9-mock-analysis-body" style="margin-bottom:16px;"></div>
        <div id="v9-mock-studio-body"></div>
      </div>


      <!-- V11 Mock Review Studio 2.0 (Pre-Mock Strategy + Post-Review Improvement Record) & Exam Execution Strategy Laboratory -->
      <div class="glass-card" id="v11-execution-lab-card" style="border-top:4px solid #7c3aed;">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">MOCK REVIEW STUDIO 2.0 &amp; EXAM EXECUTION STRATEGY LABORATORY</div>
            <h3 style="margin:0;font-size:18px;">Pre-Mock Strategy, Post-Review Learning Cycle &amp; Strategy Experiments</h3>
            <p class="small muted">Plan section order, target score &amp; purpose before each mock, push corrective actions into Preparation Command, and test execution strategies strictly against ≥3 comparable mocks.</p>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="v11-mock-plan-btn">Pre/Post Mock Plan</button>
            <button type="button" class="btn btn-primary btn-sm" id="v11-new-exp-btn">+ New Strategy Experiment</button>
          </div>
        </div>
        ${state.v11?.execution_lab ? `
        <div class="grid grid-3" style="gap:10px;margin-bottom:10px;">
          <div class="stepper-card">
            <div class="kpi-label">ANSWER CHANGES (FIRST VS FINAL)</div>
            <div class="small mono" style="margin-top:4px;">Changed: <strong>${state.v11.execution_lab.answer_changes?.total_changed ?? 0}</strong> · Right: <strong class="text-green">${state.v11.execution_lab.answer_changes?.changed_to_right ?? 0}</strong> · Wrong: <strong class="text-red">${state.v11.execution_lab.answer_changes?.changed_to_wrong ?? 0}</strong></div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">HIGH-TIME ZERO-RETURN Qs (≥90s)</div>
            <div class="kpi-value ${(state.v11.execution_lab.high_time_low_return || []).length ? 'text-red' : 'text-green'}" style="font-size:20px;margin:2px 0 0;">${(state.v11.execution_lab.high_time_low_return || []).length}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">BEST EXECUTION RECORDS</div>
            <div class="tiny" style="margin-top:4px;">
              Best Net: <strong>${state.v11.execution_lab.personal_bests?.best_net ? `${state.v11.execution_lab.personal_bests.best_net.score}/${state.v11.execution_lab.personal_bests.best_net.max}` : '—'}</strong> ·
              Best Acc: <strong>${state.v11.execution_lab.personal_bests?.best_accuracy ? `${state.v11.execution_lab.personal_bests.best_accuracy.accuracy}%` : '—'}</strong>
            </div>
          </div>
        </div>
        ${(state.v11.execution_lab.experiments || []).length ? `
        <div class="stack" style="gap:6px;">
          ${state.v11.execution_lab.experiments.map((ex) => `
            <div class="stepper-card row-between" style="flex-wrap:wrap;gap:8px;">
              <div>
                <strong>${esc(ex.title)}</strong> <span class="badge badge-purple">${esc(ex.experiment_type)}</span>
                <div class="tiny muted">${esc(ex.hypothesis || ex.section_order || '')} · Started ${esc(ex.start_date)}</div>
                <div class="tiny" style="margin-top:3px;"><strong>Verdict:</strong> ${esc(ex.verdict)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" data-del-exp="${esc(ex.id)}">Remove</button>
            </div>
          `).join('')}
        </div>` : '<div class="tiny muted">No strategy experiments running yet. Click "+ New Strategy Experiment" to test a section order or time budget across upcoming mocks.</div>'}
        ` : ''}
      </div>

      <!-- Manual Aggregate Mock Registration & Smart 5-Section Result Cards -->
      <div class="glass-card glow">
        <div class="section-heading">
          <span>Record Sectional, Mini, or Full-Length Mock (Aggregate Quick Entry)</span>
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
        <div class="section-heading"><span>Recorded Mocks &amp; Autopsies (${mocksList.length})</span></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Mock</th><th>Provider</th><th>Type</th><th>Net Score</th><th>Accuracy</th><th>Attempt Rate</th><th>Neg Marks</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${
                mocksList.length
                  ? mocksList
                      .map(
                        (m) => `
                    <tr>
                      <td class="mono">${esc(m.mock_date)}</td>
                      <td>
                        <strong>${esc(m.name)}</strong>
                        ${mocksWithQs.has(String(m.id)) ? '<span class="badge badge-cyan">Q-Level</span>' : ''}
                        ${m.autopsy_completed ? '<span class="badge badge-green">Autopsy</span>' : ''}
                      </td>
                      <td class="small muted">${esc(m.provider)}</td>
                      <td><span class="badge badge-purple">${esc(m.mock_type)}</span></td>
                      <td class="mono text-cyan"><strong>${m.net_score} / ${m.max_marks}</strong></td>
                      <td class="mono">${m.accuracy}%</td>
                      <td class="mono">${m.attempt_rate}%</td>
                      <td class="mono text-red">-${m.negative_marks}</td>
                      <td class="row" style="gap:6px;">
                        <button class="btn btn-outline btn-sm" data-autopsy="${esc(m.id)}">Autopsy &amp; Analysis</button>
                        <button class="btn btn-danger btn-sm" data-del-mock="${esc(m.id)}">Del</button>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="9" class="muted">No mocks recorded yet. Import a CSV/JSON mock or record one above.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // === MOCK CSV / JSON LIVE PREVIEW ===
  const getImportMarking = () => {
    if (importTarget === 'existing') {
      const mId = document.getElementById('v9-import-mock-id')?.value;
      const mObj = mocksList.find((x) => String(x.id) === String(mId));
      return {
        positive: Number(mObj?.positive_mark ?? bp.positive_mark ?? 1),
        negative: Number(mObj?.negative_mark ?? bp.negative_mark ?? 0.25)
      };
    }
    return {
      positive: Number(document.getElementById('mk-imp-pos')?.value || bp.positive_mark || 1),
      negative: Number(document.getElementById('mk-imp-neg')?.value || bp.negative_mark || 0.25)
    };
  };

  const updateMockImportPreview = () => {
    const box = document.getElementById('mk-imp-live-preview');
    if (!box) return;
    if (!importRawText.trim()) {
      box.innerHTML = `<div class="stepper-card small muted">Paste CSV or JSON above (or click <strong>Load Sample CSV</strong> / <strong>Load Sample JSON</strong>) to inspect the live score, section breakdown, skills, difficulty, passages, confidence, and mistakes before committing.</div>`;
      return;
    }

    const parsed = parseQuestionImport({
      text: importRawText,
      format: importFormat,
      mode: 'mock',
      taxonomy: state.taxonomy,
      skillTaxonomy: state.skill_taxonomy || [],
      marking: getImportMarking()
    });

    if (parsed.errors.length && !parsed.rows.length) {
      box.innerHTML = `
        <div class="stepper-card" style="border-left:4px solid #ef4444;background:rgba(239,68,68,0.06);">
          <strong class="text-red">Could not parse mock import (${esc(parsed.format.toUpperCase())}):</strong>
          <ul class="small" style="margin:6px 0 0;padding-left:18px;">
            ${parsed.errors.slice(0, 8).map((e) => `<li>${esc(e)}</li>`).join('')}
          </ul>
        </div>`;
      return;
    }

    const s = parsed.summary;
    const hasBlocking = parsed.errors.length > 0;
    box.innerHTML = `
      <div class="stepper-card stack" style="gap:10px;border:1px solid rgba(2,132,199,0.35);">
        <div class="row-between" style="flex-wrap:wrap;gap:8px;">
          <div>
            <div class="kpi-label text-cyan">LIVE MOCK IMPORT PREVIEW (${esc(parsed.format.toUpperCase())})</div>
            <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:4px;">
              <span class="badge badge-cyan mono">Net: ${s.net_score} / ${s.max_marks}</span>
              <span class="badge badge-green mono">✓ ${s.correct} Right</span>
              <span class="badge badge-red mono">✗ ${s.wrong} Wrong (-${s.negative_marks})</span>
              <span class="badge badge-gold mono">— ${s.skipped} Skipped</span>
              ${s.pending ? `<span class="badge mono">${s.pending} Pending Key</span>` : ''}
              <span class="small">Accuracy: <strong class="mono">${s.accuracy}%</strong></span>
            </div>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <span class="badge">Skills: ${s.skillsTagged}/${s.total}</span>
            <span class="badge">Difficulty: ${s.difficultyTagged}/${s.total}</span>
            <span class="badge">Passages: ${s.passageTagged}/${s.total}</span>
            <span class="badge">Confidence: ${s.confidenceTagged}/${s.total}</span>
          </div>
        </div>

        <div class="row" style="gap:6px;flex-wrap:wrap;">
          ${s.bySection
            .map(
              (sec) =>
                `<span class="badge badge-purple mono">${esc(sec.section.toUpperCase())}: ${sec.marks} pts (✓${sec.correct} ✗${sec.wrong} —${sec.skipped} · ${sec.accuracy}%)</span>`
            )
            .join('')}
        </div>

        ${
          hasBlocking
            ? `<div class="stepper-card" style="border-left:4px solid #ef4444;background:rgba(239,68,68,0.06);padding:8px 12px;">
                <strong class="tiny text-red">Fix ${parsed.errors.length} row error(s) before committing:</strong>
                <ul class="tiny" style="margin:4px 0 0;padding-left:16px;">${parsed.errors.slice(0, 6).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
              </div>`
            : ''
        }

        ${
          parsed.warnings.length
            ? `<div class="stepper-card" style="border-left:4px solid #f59e0b;background:rgba(245,158,11,0.06);padding:8px 12px;">
                <strong class="tiny" style="color:#b45309;">${parsed.warnings.length} Notice(s):</strong>
                <ul class="tiny" style="margin:4px 0 0;padding-left:16px;">${parsed.warnings.slice(0, 6).map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
              </div>`
            : ''
        }

        <div class="table-wrap" style="max-height:320px;overflow:auto;">
          <table>
            <thead>
              <tr>
                <th>Q#</th><th>Section</th><th>Sel/Key</th><th>Outcome</th><th>Time</th><th>Skill</th><th>Difficulty</th><th>Passage Ref</th><th>Confidence</th><th>Primary Err</th><th>Secondary Err</th><th>Root Cause</th><th>Notes</th>
              </tr>
            </thead>
            <tbody>
              ${parsed.rows
                .map((r) => {
                  const oCls = r.outcome === 'correct' ? 'badge-green' : r.outcome === 'wrong' ? 'badge-red' : 'badge-gold';
                  const optStr = r.selected_option || r.correct_option ? `${r.selected_option || '—'}/${r.correct_option || '?'}` : '—';
                  return `
                    <tr>
                      <td class="mono"><strong>Q${r.question_number}</strong></td>
                      <td class="mono">${esc(r.section.toUpperCase())}</td>
                      <td class="mono tiny">${esc(optStr)}</td>
                      <td><span class="badge ${oCls}">${esc(r.outcome)}</span></td>
                      <td class="mono tiny">${r.time_seconds ? `${r.time_seconds}s` : '—'}</td>
                      <td class="mono tiny">${esc(r.skill_key || '—')}</td>
                      <td class="tiny">${esc(r.difficulty_level || '—')}</td>
                      <td class="mono tiny">${esc(r.passage_ref || '—')}</td>
                      <td class="tiny">${esc(r.confidence_level || '—')}</td>
                      <td class="mono tiny text-red">${r.outcome === 'wrong' ? esc(r.primary_error_code || 'NOT_SURE') : '—'}</td>
                      <td class="mono tiny">${r.outcome === 'wrong' ? esc(r.secondary_error_code || '—') : '—'}</td>
                      <td class="tiny">${r.outcome === 'wrong' ? esc(r.root_cause || 'Not sure') : '—'}</td>
                      <td class="tiny muted">${esc(r.notes || '—')}</td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="row-between" style="flex-wrap:wrap;gap:8px;padding-top:6px;">
          <span class="tiny muted">Committing saves all ${s.total} questions, auto-links ${s.mistakesLinked} mistake(s) &amp; spaced revision cards, and unlocks Per-Mock Analysis.</span>
          <button type="submit" id="v9-commit-answers-btn" class="btn btn-primary" ${hasBlocking || !s.total ? 'disabled' : ''}>
            ${importTarget === 'new' ? 'Create Mock & Commit' : 'Verify & Commit to Selected Mock'} (${s.total} Qs)
          </button>
        </div>
      </div>
    `;
  };

  const setImportTarget = (mode) => {
    importTarget = mode;
    const newBtn = document.getElementById('mk-imp-mode-new');
    const exBtn = document.getElementById('mk-imp-mode-existing');
    const newDiv = document.getElementById('mk-imp-new-fields');
    const exDiv = document.getElementById('mk-imp-existing-fields');
    if (newBtn) newBtn.classList.toggle('active', mode === 'new');
    if (exBtn) exBtn.classList.toggle('active', mode === 'existing');
    if (newDiv) newDiv.style.display = mode === 'new' ? '' : 'none';
    if (exDiv) exDiv.style.display = mode === 'existing' ? '' : 'none';
    updateMockImportPreview();
  };

  document.getElementById('mk-imp-mode-new')?.addEventListener('click', () => setImportTarget('new'));
  document.getElementById('mk-imp-mode-existing')?.addEventListener('click', () => setImportTarget('existing'));

  document.getElementById('mk-imp-format')?.addEventListener('change', (e) => {
    importFormat = e.target.value;
    updateMockImportPreview();
  });
  document.getElementById('mk-imp-pos')?.addEventListener('input', updateMockImportPreview);
  document.getElementById('mk-imp-neg')?.addEventListener('input', updateMockImportPreview);
  document.getElementById('v9-import-mock-id')?.addEventListener('change', updateMockImportPreview);

  document.getElementById('v9-csv-text')?.addEventListener('input', (e) => {
    importRawText = e.target.value;
    updateMockImportPreview();
  });

  document.getElementById('v9-csv-file')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    importRawText = await f.text();
    if (f.name.toLowerCase().endsWith('.json')) importFormat = 'json';
    else if (f.name.toLowerCase().endsWith('.csv')) importFormat = 'csv';
    const ta = document.getElementById('v9-csv-text');
    if (ta) ta.value = importRawText;
    const fsel = document.getElementById('mk-imp-format');
    if (fsel) fsel.value = importFormat;
    const nameEl = document.getElementById('mk-imp-name');
    if (nameEl && !nameEl.value.trim()) {
      nameEl.value = f.name.replace(/\.(csv|json|txt)$/i, '').slice(0, 100);
    }
    updateMockImportPreview();
  });

  document.getElementById('v9-load-sample-csv')?.addEventListener('click', () => {
    importFormat = 'csv';
    importRawText = MOCK_SAMPLE_CSV;
    const ta = document.getElementById('v9-csv-text');
    if (ta) ta.value = importRawText;
    const fsel = document.getElementById('mk-imp-format');
    if (fsel) fsel.value = 'csv';
    const nameEl = document.getElementById('mk-imp-name');
    if (nameEl && !nameEl.value.trim()) nameEl.value = 'Sample CLAT Mini Mock';
    updateMockImportPreview();
  });

  document.getElementById('v9-load-sample-json')?.addEventListener('click', () => {
    importFormat = 'json';
    importRawText = MOCK_SAMPLE_JSON;
    const ta = document.getElementById('v9-csv-text');
    if (ta) ta.value = importRawText;
    const fsel = document.getElementById('mk-imp-format');
    if (fsel) fsel.value = 'json';
    const nameEl = document.getElementById('mk-imp-name');
    if (nameEl && !nameEl.value.trim()) nameEl.value = 'Sample CLAT Mini Mock';
    updateMockImportPreview();
  });

  document.getElementById('v9-dl-sample-csv')?.addEventListener('click', () => {
    downloadSampleFile('arixclat-mock-sample.csv', MOCK_SAMPLE_CSV, 'text/csv;charset=utf-8');
    app.toast('Downloaded Mock CSV sample.', 'info');
  });
  document.getElementById('v9-dl-sample-json')?.addEventListener('click', () => {
    downloadSampleFile('arixclat-mock-sample.json', MOCK_SAMPLE_JSON, 'application/json;charset=utf-8');
    app.toast('Downloaded Mock JSON sample.', 'info');
  });

  updateMockImportPreview();

  document.getElementById('v9-mock-csv-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawText = document.getElementById('v9-csv-text')?.value?.trim() || '';
    const parsed = parseQuestionImport({
      text: rawText,
      format: importFormat,
      mode: 'mock',
      taxonomy: state.taxonomy,
      skillTaxonomy: state.skill_taxonomy || [],
      marking: getImportMarking()
    });
    if (parsed.errors.length || !parsed.rows.length) {
      app.toast(parsed.errors[0] || 'Paste or upload valid CSV/JSON rows first.', 'error');
      return;
    }

    const btn = document.getElementById('v9-commit-answers-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Committing...';
    }

    try {
      let targetMockId = document.getElementById('v9-import-mock-id')?.value || '';
      const keySource = document.getElementById('v9-key-source')?.value?.trim() || 'Official Answer Key';

      if (importTarget === 'new') {
        const mockName = (document.getElementById('mk-imp-name')?.value || '').trim();
        if (!mockName) {
          app.toast('Enter a Mock Name first.', 'error');
          if (btn) btn.disabled = false;
          return;
        }
        const provider = (document.getElementById('mk-imp-provider')?.value || '').trim() || 'Self';
        const mockDate = document.getElementById('mk-imp-date')?.value || today;
        const mockType = document.getElementById('mk-imp-type')?.value || 'sectional';
        const duration = Number(document.getElementById('mk-imp-duration')?.value || bp.duration_minutes || 120);
        const pos = Number(document.getElementById('mk-imp-pos')?.value || bp.positive_mark || 1);
        const neg = Number(document.getElementById('mk-imp-neg')?.value || bp.negative_mark || 0.25);

        const sections = parsed.summary.bySection.map((sec) => {
          const bpSecKey = sec.section === 'quantitative' ? 'qt' : sec.section;
          return {
            section_key: bpSecKey,
            section_label: SECTION_LABELS[bpSecKey] || bpSecKey.toUpperCase(),
            total_questions: sec.total,
            correct: sec.correct,
            wrong: sec.wrong,
            time_minutes: null
          };
        });

        const createPayload = {
          name: mockName,
          provider,
          mock_date: mockDate,
          mock_type: mockType,
          positive_mark: pos,
          negative_mark: neg,
          duration_minutes: duration,
          sections
        };

        let created;
        try {
          created = await apiFetch('/api/mocks', { method: 'POST', body: createPayload });
        } catch (err) {
          if (err.status === 409 && err.data?.warning) {
            if (!window.confirm(`${err.message}\n\nProceed anyway?`)) return;
            created = await apiFetch('/api/mocks', { method: 'POST', body: { ...createPayload, force_duplicate: true } });
          } else {
            throw err;
          }
        }
        targetMockId = created?.mock?.id;
        if (!targetMockId) throw new Error('Mock created but ID missing.');
      }

      if (!targetMockId) {
        app.toast('Select a target mock first.', 'error');
        return;
      }

      const res = await apiFetch(`/api/mocks/${encodeURIComponent(targetMockId)}/commit-answers`, {
        method: 'POST',
        body: {
          rows: parsed.rows,
          answer_key_source: keySource,
          response_source: parsed.format === 'json' ? 'json_import' : 'csv_import',
          idempotency_key: `ui_commit_${targetMockId}_${rawText.length}_${Date.now()}`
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
      importRawText = '';
      await app.refreshState(true, { fresh: true });
    } catch (err) {
      app.toast(err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        updateMockImportPreview();
      }
    }
  });


  // === V11 MOCK REVIEW 2.0 PLAN & STRATEGY EXPERIMENT HANDLERS ===
  document.getElementById('v11-mock-plan-btn')?.addEventListener('click', () => {
    const activeId = document.getElementById('v9-studio-mock-select')?.value || mocksList[0]?.id || '';
    if (!activeId) {
      app.toast('Record or import a mock first to attach a Pre/Post Mock Review Plan.', 'info');
      return;
    }
    const existingPlan = (state.v11?.mock_plans || {})[String(activeId)] || {};
    const html = `
      <form id="v11-mock-plan-form" class="stack" style="gap:10px;">
        <div class="grid grid-2" style="gap:10px;">
          <div>
            <label class="tiny muted">Mock Purpose</label>
            <select id="mp-purpose">
              ${['benchmark', 'speed', 'accuracy', 'simulation'].map((p) => `<option value="${p}" ${(existingPlan.purpose || 'benchmark') === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="tiny muted">Target Net Score</label>
            <input type="number" step="0.25" id="mp-target" value="${esc(existingPlan.target_score ?? '')}" placeholder="e.g., 98" />
          </div>
        </div>
        <div>
          <label class="tiny muted">Intended Section Order &amp; Time Budgets</label>
          <input type="text" id="mp-order" value="${esc(existingPlan.section_order || '')}" placeholder="e.g., Legal (35m) → English (25m) → Logical (25m) → GK (15m) → QT (20m)" />
        </div>
        <div class="grid grid-2" style="gap:10px;align-items:center;">
          <div>
            <label class="tiny muted">Link to Strategy Experiment (optional)</label>
            <select id="mp-exp-id">
              <option value="">— None —</option>
              ${(state.v11?.execution_lab?.experiments || []).map((ex) => `<option value="${esc(ex.id)}" ${String(existingPlan.experiment_id || '') === String(ex.id) ? 'selected' : ''}>${esc(ex.title)} (${esc(ex.experiment_type)})</option>`).join('')}
            </select>
          </div>
          <label class="row" style="gap:8px;cursor:pointer;margin-top:14px;">
            <input type="checkbox" id="mp-strategy-confirmed" style="width:auto;" ${existingPlan.strategy_confirmed ? 'checked' : ''} />
            <span class="tiny">Confirm I actually followed this strategy in this mock</span>
          </label>
        </div>
        <div>
          <label class="tiny muted">Pre-Mock Strategy Note</label>
          <textarea id="mp-strategy" rows="2" placeholder="What specific execution rule are you testing?">${esc(existingPlan.intended_strategy || '')}</textarea>
        </div>
        <div>
          <label class="tiny muted">Post-Review Corrective Actions (one per line)</label>
          <textarea id="mp-actions" rows="3" placeholder="Drill Legal proviso exceptions (20 Qs)&#10;Cap QT caselets at 4 mins before skipping">${esc((existingPlan.corrective_actions || []).join('\n'))}</textarea>
        </div>
        <label class="row" style="gap:8px;cursor:pointer;">
          <input type="checkbox" id="mp-push-cmd" style="width:auto;" checked />
          <span class="small">Push corrective actions directly into Preparation Command weekly tasks</span>
        </label>
        <button type="submit" class="btn btn-primary">Save Permanent Mock Improvement Record</button>
      </form>
    `;
    app.openModal('Mock Review Studio 2.0 — Pre/Post Learning Cycle', html);
    document.getElementById('v11-mock-plan-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const actions = document.getElementById('mp-actions').value.split('\n').map((s) => s.trim()).filter(Boolean);
      try {
        const res = await apiFetch(`/api/v11/mocks/${encodeURIComponent(activeId)}/plan`, {
          method: 'PUT',
          body: {
            purpose: document.getElementById('mp-purpose').value,
            target_score: document.getElementById('mp-target').value,
            section_order: document.getElementById('mp-order').value.trim(),
            experiment_id: document.getElementById('mp-exp-id')?.value || null,
            strategy_confirmed: Boolean(document.getElementById('mp-strategy-confirmed')?.checked),
            intended_strategy: document.getElementById('mp-strategy').value.trim(),
            corrective_actions: actions,
            push_to_command: document.getElementById('mp-push-cmd').checked,
            mark_review_complete: actions.length > 0
          }
        });
        app.closeModal();
        app.toast(`Mock improvement record saved${res.pushed_tasks ? ` + ${res.pushed_tasks} task(s) pushed to Preparation Command!` : '!'}`, 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });


  // V11 Saved CSV Import Templates Manager
  document.getElementById('v11-manage-tpl-btn')?.addEventListener('click', () => {
    const tpls = state.v11?.csv_templates || [];
    const currentText = document.getElementById('v9-csv-text')?.value?.trim() || '';
    const firstLine = currentText.split(/\r?\n/)[0] || 'q_no,section,selected,correct,time_sec,skill_key,difficulty,passage_ref,confidence,primary_error_code,secondary_error_code,root_cause,notes';
    const html = `
      <div class="stack" style="gap:12px;">
        <form id="v11-save-tpl-form" class="stack" style="gap:8px;padding-bottom:10px;border-bottom:1px solid var(--border);">
          <div class="grid grid-2" style="gap:8px;">
            <div>
              <label class="tiny muted">Template Name</label>
              <input type="text" id="tpl-name" placeholder="e.g., LegalEdge Mock CSV" required />
            </div>
            <div>
              <label class="tiny muted">Provider</label>
              <input type="text" id="tpl-provider" placeholder="e.g., LegalEdge / LPT / Career Launcher" />
            </div>
          </div>
          <div>
            <label class="tiny muted">Header Row / Column Format</label>
            <input type="text" id="tpl-header" class="mono tiny" value="${esc(firstLine)}" required />
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Save Current Format as Template</button>
        </form>
        <div class="stack" style="gap:6px;">
          <strong class="tiny muted">Saved Provider Templates (${tpls.length})</strong>
          ${tpls.map((t) => `
            <div class="row-between" style="padding:8px;border:1px solid var(--border);border-radius:8px;gap:8px;">
              <div>
                <strong class="small">${esc(t.name)}</strong> <span class="badge">${esc(t.provider || 'Custom')}</span>
                <div class="tiny mono muted">${esc(t.sample_header || '')}</div>
              </div>
              <div class="row" style="gap:6px;">
                <button type="button" class="btn btn-outline btn-xs v11-apply-tpl" data-header="${esc(t.sample_header || '')}">Apply</button>
                <button type="button" class="btn btn-ghost btn-xs v11-del-tpl" data-tpl-id="${esc(t.id)}">&times;</button>
              </div>
            </div>
          `).join('') || '<p class="tiny muted">No saved CSV templates yet.</p>'}
        </div>
      </div>
    `;
    app.openModal('Saved CSV Import Templates', html);
    document.getElementById('v11-save-tpl-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/v11/templates', {
          method: 'POST',
          body: {
            name: document.getElementById('tpl-name').value.trim(),
            provider: document.getElementById('tpl-provider').value.trim() || 'Custom',
            format: 'csv',
            sample_header: document.getElementById('tpl-header').value.trim()
          }
        });
        app.closeModal();
        app.toast('CSV import template saved!', 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
    document.querySelectorAll('.v11-apply-tpl').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ta = document.getElementById('v9-csv-text');
        if (ta) {
          ta.value = `${btn.dataset.header}\n`;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
        app.closeModal();
        app.toast('Template header loaded into CSV importer.', 'info');
      });
    });
    document.querySelectorAll('.v11-del-tpl').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/v11/templates/${encodeURIComponent(btn.dataset.tplId)}`, { method: 'DELETE' });
          app.closeModal();
          app.toast('Template deleted (undo available).', 'info');
          await app.refreshState(true, { fresh: true });
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  });

  document.getElementById('v11-new-exp-btn')?.addEventListener('click', () => {
    const html = `
      <form id="v11-exp-form" class="stack" style="gap:10px;">
        <div>
          <label class="tiny muted">Experiment Title *</label>
          <input type="text" id="ex-title" placeholder="e.g., Legal First + 35m Legal / 15m QT Split" required />
        </div>
        <div class="grid grid-2" style="gap:10px;">
          <div>
            <label class="tiny muted">Experiment Type</label>
            <select id="ex-type">
              <option value="section_order">Section Order</option>
              <option value="time_allocation">Time Allocation</option>
              <option value="attempt_strategy">Attempt / Skipping Rule</option>
            </select>
          </div>
          <div>
            <label class="tiny muted">Start Date</label>
            <input type="date" id="ex-start" value="${esc(today)}" required />
          </div>
        </div>
        <div>
          <label class="tiny muted">Hypothesis</label>
          <textarea id="ex-hyp" rows="2" placeholder="e.g., Shifting 5m from QT to Legal will raise Legal accuracy without losing net score."></textarea>
        </div>
        <button type="submit" class="btn btn-primary">Start Strategy Experiment</button>
      </form>
    `;
    app.openModal('New Exam Execution Strategy Experiment', html);
    document.getElementById('v11-exp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/v11/experiments', {
          method: 'POST',
          body: {
            title: document.getElementById('ex-title').value.trim(),
            experiment_type: document.getElementById('ex-type').value,
            start_date: document.getElementById('ex-start').value,
            hypothesis: document.getElementById('ex-hyp').value.trim()
          }
        });
        app.closeModal();
        app.toast('Strategy experiment started! Needs ≥3 comparable mocks before declaring a verdict.', 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  root.querySelectorAll('[data-del-exp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/v11/experiments/${encodeURIComponent(btn.dataset.delExp)}`, { method: 'DELETE' });
        app.toast('Experiment removed.', 'info');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  // === AGGREGATE MOCK REGISTRATION ===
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
    const scEl = document.getElementById('mk-live-score');
    if (scEl) scEl.textContent = net;
    const attEl = document.getElementById('mk-live-att');
    if (attEl) attEl.textContent = `${totAtt} / ${totQ}`;
    const accEl = document.getElementById('mk-live-acc');
    if (accEl) accEl.textContent = `${acc}%`;
    const negEl = document.getElementById('mk-live-neg');
    if (negEl) negEl.textContent = (totWrg * neg).toFixed(2);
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
      await app.refreshState(true, { fresh: true });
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

  // Mock Autopsy + Per-Question Analysis Modal
  root.querySelectorAll('[data-autopsy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const mockId = btn.dataset.autopsy;
        const data = await apiFetch(`/api/mocks/${mockId}/autopsy`);
        const m = data.mock;
        const au = data.autopsy;
        const thisMockQs = qLogs.filter((q) => String(q.mock_id || '') === String(mockId));
        const qAnalysis = computeMockQuestionAnalysis(thisMockQs, state.skill_taxonomy || [], state.taxonomy?.codes || []);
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
            ${renderPerMockAnalysisHtml(qAnalysis)}
            <div class="row-between">
              <span class="small muted">Linked mistakes in Error Vault: ${au.linked_errors_count} (${au.repeat_errors_in_mock} repeated)</span>
              ${
                !m.autopsy_completed
                  ? `<button class="btn btn-gold btn-sm" id="complete-autopsy-btn">Mark Autopsy Complete (+20 XP)</button>`
                  : `<span class="badge badge-green">Autopsy Completed</span>`
              }
            </div>
          </div>`;
        app.openModal(`Mock Autopsy & Question Analysis — ${m.name}`, html);
        document.getElementById('complete-autopsy-btn')?.addEventListener('click', async () => {
          const r = await apiFetch(`/api/mocks/${m.id}`, { method: 'PATCH', body: { autopsy_completed: true } });
          app.toast(`Autopsy completed (+${r.reward?.xp_awarded || 0} XP)`, 'gold');
          app.closeModal();
          await app.refreshState(true, { fresh: true });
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
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  // === V10.3 PER-MOCK QUESTION ANALYSIS + SIDE-BY-SIDE MOCK REVIEW STUDIO ===
  const studioSelect = document.getElementById('v9-studio-mock-select');
  const analysisBody = document.getElementById('v9-mock-analysis-body');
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

      if (analysisBody) {
        const qAnalysis = computeMockQuestionAnalysis(mockQs, state.skill_taxonomy || [], state.taxonomy?.codes || []);
        analysisBody.innerHTML = renderPerMockAnalysisHtml(qAnalysis);
      }

      if (!activeMockId || !mockQs.length) {
        studioBody.innerHTML = '<div class="muted" style="padding:14px;background:#f8fafc;border-radius:12px;font-size:0.88rem;">Import a CSV or JSON answer sheet (above) for this mock to unlock the side-by-side passage &amp; per-question editor.</div>';
        return;
      }

      if (activeQIdx >= mockQs.length) activeQIdx = 0;
      const q = mockQs[activeQIdx];
      const passageContent = q.passage_text || q.passage_ref || '';
      const qSec = q.section === 'qt' ? 'quantitative' : (q.section || 'english');
      const secSkills = (state.skill_taxonomy || []).filter((s) => s.section === qSec);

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
                    ${q.difficulty_level ? `<span class="badge">${esc(q.difficulty_level)}</span>` : ''}
                    ${q.passage_ref ? `<span class="badge">${esc(q.passage_ref)}</span>` : ''}
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" id="ms-ai-diag-btn">AI Diagnose Question</button>
                </div>

                <label style="display:block;margin-bottom:10px;">Question Prompt (optional)
                  <textarea id="ms-q-text" rows="2" placeholder="Paste question stem here for richer AI diagnosis...">${esc(q.question_text || '')}</textarea>
                </label>

                <div class="grid-4" style="gap:8px;">
                  <label>Your Option
                    <select id="ms-sel-opt">
                      ${['', 'A', 'B', 'C', 'D'].map((o) => `<option value="${o}" ${String(q.selected_option || '') === o ? 'selected' : ''}>${o || 'Skipped'}</option>`).join('')}
                    </select>
                  </label>
                  <label>Correct Key
                    <select id="ms-corr-opt">
                      ${['', 'A', 'B', 'C', 'D'].map((o) => `<option value="${o}" ${String(q.correct_option || '') === o ? 'selected' : ''}>${o || 'Pending / Direct'}</option>`).join('')}
                    </select>
                  </label>
                  <label>Direct Outcome
                    <select id="ms-outcome">
                      ${['correct', 'wrong', 'skipped'].map((o) => `<option value="${o}" ${String(q.outcome || 'skipped') === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                  </label>
                  <label>Time (sec)
                    <input type="number" id="ms-time" min="0" max="3600" value="${esc(q.time_seconds ?? '')}" placeholder="sec" />
                  </label>
                </div>

                <div class="grid-4" style="gap:8px;margin-top:10px;">
                  <label>Skill
                    <select id="ms-skill">
                      <option value="">Untagged</option>
                      ${secSkills.map((s) => `<option value="${esc(s.key)}" ${q.skill_key === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
                    </select>
                  </label>
                  <label>Difficulty
                    <select id="ms-diff">
                      <option value="">Untagged</option>
                      <option value="easy" ${q.difficulty_level === 'easy' ? 'selected' : ''}>Easy</option>
                      <option value="standard" ${q.difficulty_level === 'standard' ? 'selected' : ''}>Standard</option>
                      <option value="advanced" ${q.difficulty_level === 'advanced' ? 'selected' : ''}>Advanced</option>
                    </select>
                  </label>
                  <label>Passage Ref
                    <input type="text" id="ms-passage-ref" value="${esc(q.passage_ref || '')}" placeholder="e.g. RC-P1" maxlength="80" />
                  </label>
                  <label>Confidence
                    <select id="ms-conf">
                      <option value="">Unrecorded</option>
                      ${['high', 'medium', 'low'].map((c) => `<option value="${c}" ${String(q.confidence_level || '') === c ? 'selected' : ''}>${c}</option>`).join('')}
                    </select>
                  </label>
                </div>

                <div class="grid-3" style="gap:8px;margin-top:10px;">
                  <label>Primary Error Code (Wrong)
                    <select id="ms-err-code">
                      ${buildMockErrorOptions(state.taxonomy, q.section, q.primary_error_code || 'NOT_SURE', false)}
                    </select>
                  </label>
                  <label>Secondary Error Code (Optional)
                    <select id="ms-sec-err-code">
                      ${buildMockErrorOptions(state.taxonomy, q.section, q.secondary_error_code || '', true)}
                    </select>
                  </label>
                  <label>Root Cause (Wrong)
                    <select id="ms-root-cause">
                      ${['Not sure', ...rootCauses.filter((x) => x !== 'Not sure')].map((rc) => `<option value="${esc(rc)}" ${(q.root_cause || 'Not sure') === rc ? 'selected' : ''}>${esc(rc)}</option>`).join('')}
                    </select>
                  </label>
                </div>

                <div style="margin-top:10px;">
                  <label>Student Reasoning / Corrective Note
                    <input id="ms-notes" value="${esc(q.notes || '')}" placeholder="Why did you pick this option? What will you fix next time?" />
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
        const directOutcome = studioBody.querySelector('#ms-outcome').value;
        try {
          await apiFetch(`/api/mocks/${encodeURIComponent(activeMockId)}/questions/${encodeURIComponent(q.id)}`, {
            method: 'PATCH',
            body: {
              selected_option: sel || null,
              correct_option: corr || null,
              outcome: corr ? undefined : directOutcome,
              time_seconds: studioBody.querySelector('#ms-time').value,
              skill_key: studioBody.querySelector('#ms-skill').value || null,
              difficulty_level: studioBody.querySelector('#ms-diff').value || null,
              passage_ref: studioBody.querySelector('#ms-passage-ref').value.trim() || null,
              confidence_level: studioBody.querySelector('#ms-conf').value || null,
              primary_error_code: studioBody.querySelector('#ms-err-code').value || 'NOT_SURE',
              secondary_error_code: studioBody.querySelector('#ms-sec-err-code').value || null,
              root_cause: studioBody.querySelector('#ms-root-cause').value || 'Not sure',
              notes: studioBody.querySelector('#ms-notes').value.trim(),
              question_text: studioBody.querySelector('#ms-q-text').value.trim()
            }
          });
          app.toast('Question updated, mistakes synced & mock totals recalculated!', 'success');
          await app.refreshState(true, { fresh: true });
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
