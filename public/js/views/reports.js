// View 9: Complete Analytics & Reporting Suite (10 Dedicated Reports + Real jsPDF Export + CSV/JSON Export)
import { esc, apiFetch } from '../api.js';

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderReports(root, state, app) {
  const { confidence, consistency, dimensions, detectors, twin } = state.analytics;
  const gam = state.gamification;

  const reportCards = [
    { id: 'daily_activity', title: 'Daily Activity Report', freq: 'Daily', summary: `${state.daily_logs.length} day(s) logged · ${dimensions.practice_volume} total questions.` },
    { id: 'daily_perf', title: 'Daily Performance Summary', freq: 'Daily', summary: `Avg weekday: ${consistency.weekday_avg_questions} Qs · Avg weekend: ${consistency.weekend_avg_questions} Qs.` },
    { id: 'error_dist', title: 'Error Distribution Report', freq: 'Weekly', summary: `${state.error_logs.length} error records · Repeat rate: ${dimensions.repeat_error_rate}%.` },
    { id: 'section_perf', title: 'Section Performance Report', freq: 'Weekly', summary: `${Object.keys(dimensions.section_breakdown).length} section(s) tracked across mocks.` },
    { id: 'consistency', title: 'Consistency Report', freq: 'Weekly', summary: `Weekly: ${consistency.weekly_consistency_pct}% · 30-Day Rhythm: ${consistency.monthly_rhythm_pct}%.` },
    { id: 'mock_autopsy', title: 'Mock Autopsy Archive', freq: 'Per Mock', summary: `${state.mocks.filter((m) => m.autopsy_completed).length}/${state.mocks.length} mocks with completed autopsies.` },
    { id: 'monthly_perf', title: 'Monthly Performance Report', freq: 'Monthly', summary: `${twin.monthly_series.length} active month(s) compiled.` },
    { id: 'prep_balance', title: 'Preparation Balance Report', freq: 'Monthly', summary: `Blueprint alignment score: ${dimensions.practice_balance_score}/100.` },
    { id: 'trajectory', title: 'Improvement Trajectory', freq: 'Monthly', summary: `Velocity: ${dimensions.improvement_velocity >= 0 ? '+' : ''}${dimensions.improvement_velocity} marks/mock.` },
    { id: 'final_readiness', title: 'Grand Readiness Audit (Nov)', freq: 'November', summary: `Evidence confidence: ${confidence.level} (${confidence.score}/100) · Mastery: ${gam.currencies.mastery_points}.` }
  ];

  root.innerHTML = `
    <div class="stack">
      <!-- V11 Personal Performance Portfolio + Data Accuracy & Undo Audit -->
      <div class="glass-card" style="border-top:4px solid #7c3aed;">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">PERSONAL PERFORMANCE PORTFOLIO &amp; DATA ACCURACY AUDIT</div>
            <h3 style="margin:0;">Longitudinal Preparation Portfolio &amp; Integrity Check</h3>
            <p class="small muted">Export a complete formatted HTML/Print portfolio of your preparation timeline, syllabus coverage vs mastery, mock history, mistake resolutions, and evidence reliability.</p>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="v11-export-portfolio-btn">Export Formatted Portfolio (.html)</button>
            ${(state.v11?.undo_log || []).length ? `<button type="button" class="btn btn-outline btn-sm" id="v11-undo-last-btn">Undo Last Change (${state.v11.undo_log.length})</button>` : ''}
          </div>
        </div>
        ${state.v11?.data_accuracy ? `
        <div class="grid grid-4" style="gap:8px;">
          <div class="stepper-card">
            <div class="kpi-label">QUESTION-LEVEL MOCKS</div>
            <div class="kpi-value text-cyan" style="font-size:20px;margin:0;">${state.v11.data_accuracy.question_level_mocks}/${state.v11.data_accuracy.total_mocks}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">VERIFIED ANSWER KEYS</div>
            <div class="kpi-value text-green" style="font-size:20px;margin:0;">${state.v11.data_accuracy.verified_key_questions}/${state.v11.data_accuracy.total_questions}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">MISSING Q# / MISMATCHES</div>
            <div class="kpi-value ${(state.v11.data_accuracy.missing_question_mocks?.length || state.v11.data_accuracy.reconciliation_mismatches?.length) ? 'text-red' : 'text-green'}" style="font-size:20px;margin:0;">${(state.v11.data_accuracy.missing_question_mocks?.length || 0) + (state.v11.data_accuracy.reconciliation_mismatches?.length || 0)}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">UNTAGGED SKILL Qs</div>
            <div class="kpi-value" style="font-size:20px;margin:0;">${state.v11.data_accuracy.untagged_skill_questions}</div>
          </div>
        </div>
        <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">
          <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px;">
            <div>
              <strong class="small">Bulk Question Tagging &amp; Cleanup</strong>
              <span class="tiny muted" style="margin-left:6px;">Select untagged or recent questions to assign Skill, Difficulty, Confidence, or Passage Ref in one action (with Undo).</span>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="v11-open-bulk-tag-btn">Open Bulk Question Tagger (${(state.question_logs || []).length} Qs)</button>
          </div>
        </div>` : ''}
      </div>

      <div class="glass-card glow">
        <div class="row-between">
          <div>
            <div class="kpi-label text-cyan">REPORTING &amp; EXPORT SUITE</div>
            <h2 style="font-family:var(--font-display);font-size:21px;">Premium PDF Reports &amp; Complete Data Portability</h2>
            <p class="small muted">Export your complete Monthly Performance Report as a formatted PDF, or download full CSV/JSON archives of your 8-month history.</p>
          </div>
          <div class="row">
            <button class="btn btn-gold" id="btn-export-pdf">Export Premium PDF Report</button>
            <button class="btn btn-outline" id="btn-export-csv">Export Errors CSV</button>
            <button class="btn btn-outline" id="btn-export-json">Full JSON Backup</button>
          </div>
        </div>
      </div>

      <!-- 10 Dedicated Reports Grid -->
      <div class="grid grid-2">
        ${reportCards
          .map(
            (r) => `
          <div class="glass-card">
            <div class="row-between" style="margin-bottom:6px;">
              <strong>${esc(r.title)}</strong>
              <span class="badge badge-cyan">${esc(r.freq)}</span>
            </div>
            <p class="small muted">${esc(r.summary)}</p>
          </div>`
          )
          .join('')}
      </div>

      <!-- Monthly 5-Pillar Summary Preview -->
      <div class="glass-card">
        <div class="section-heading"><span>Monthly Performance Report Preview (5 Pillars)</span></div>
        <div class="grid grid-5">
          <div class="stepper-card">
            <div class="kpi-label">1. VOLUME</div>
            <div class="mono small">${dimensions.practice_volume} Qs<br/>${state.mocks.length} Mocks<br/>${dimensions.total_study_minutes} min</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">2. QUALITY</div>
            <div class="mono small">Acc: ${dimensions.attempt_accuracy}%<br/>Err Density: ${dimensions.error_density}<br/>Repeat: ${dimensions.repeat_error_rate}%</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">3. DEVELOPMENT</div>
            <div class="mono small">Vel: ${dimensions.improvement_velocity}/mock<br/>Resolved: ${twin.eliminated_errors_count}<br/>Conf: ${confidence.level}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">4. STRATEGY</div>
            <div class="mono small">Balance: ${dimensions.practice_balance_score}/100<br/>Att Rate: ${dimensions.attempt_rate}%<br/>SD: ±${dimensions.section_consistency_sd}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">5. GAMIFICATION</div>
            <div class="mono small">LVL ${gam.level.level} ${esc(gam.level.title)}<br/>${gam.currencies.xp} XP · ${gam.currencies.arix_shards} Shards<br/>${gam.currencies.mastery_points} Mastery</div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-export-pdf')?.addEventListener('click', () => {
    if (!window.jspdf?.jsPDF) {
      app.toast('PDF engine still loading — try again in a second.', 'error');
      return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 48;
    const addLine = (text, size = 10, bold = false, color = [30, 41, 59]) => {
      if (y > 770) {
        doc.addPage();
        y = 48;
      }
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(String(text), 500);
      doc.text(lines, 48, y);
      y += lines.length * (size + 4) + 4;
    };

    // Header Banner
    doc.setFillColor(5, 10, 20);
    doc.rect(0, 0, 595, 92, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(34, 211, 238);
    doc.text('ARIXCLAT — PERFORMANCE INTELLIGENCE REPORT', 48, 44);
    doc.setFontSize(10);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Aspirant: ${state.profile.aspirant_name} | Target: ${state.profile.target_exam} | Generated: ${new Date().toISOString().slice(0, 10)} | Self-Reported Telemetry`,
      48,
      68
    );

    y = 118;
    addLine('1. EXECUTIVE TELEMETRY & EVIDENCE CONFIDENCE', 13, true, [15, 23, 42]);
    addLine(`Evidence Confidence: ${confidence.level} (${confidence.score}/100) — ${confidence.reason}`);
    addLine(`Practice Volume: ${dimensions.practice_volume} questions across ${consistency.total_active_days} active day(s) (${dimensions.total_study_minutes} min)`);
    addLine(`Mock Performance: ${state.mocks.length} mock(s) | Avg Net Score: ${dimensions.avg_net_score} | Attempt Accuracy: ${dimensions.attempt_accuracy}% | Attempt Rate: ${dimensions.attempt_rate}%`);
    addLine(`Consistency: ${consistency.weekly_consistency_pct}% Weekly | ${consistency.monthly_rhythm_pct}% 30-Day Rhythm | ${consistency.rhythm_streak_days}-day flexible streak`);
    addLine(`Gamification: Level ${gam.level.level} (${gam.level.title}) | ${gam.currencies.xp} XP | ${gam.currencies.arix_shards} Arix Shards | ${gam.currencies.mastery_points} Mastery Points`);

    y += 8;
    addLine('2. PERSONAL PERFORMANCE TWIN SUMMARY', 13, true, [15, 23, 42]);
    addLine(`Starting Anchor: ${twin.starting_anchor}`);
    addLine(`Current Standing: ${twin.current_standing}`);
    addLine(`Self-vs-Self: ${twin.self_vs_self}`);
    addLine(`Errors Resolved: ${twin.eliminated_errors_count} | Persistent Risk Clusters: ${twin.persistent_risk_errors.length}`);

    y += 8;
    addLine('3. INTELLIGENCE DETECTORS', 13, true, [15, 23, 42]);
    for (const d of detectors) {
      addLine(`[${d.status.toUpperCase()}] ${d.title}: ${d.summary}`, 9.5);
    }

    y += 8;
    addLine('4. RECENT MOCK RESULTS', 13, true, [15, 23, 42]);
    if (!state.mocks.length) {
      addLine('No mocks recorded yet.');
    } else {
      for (const m of state.mocks.slice(0, 12)) {
        addLine(`${m.mock_date} | ${m.name} (${m.provider}) | ${m.net_score}/${m.max_marks} | Acc: ${m.accuracy}% | Att: ${m.attempt_rate}%`, 9.5);
      }
    }

    doc.save(`ArixCLAT_Performance_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    app.toast('Premium PDF Report downloaded.', 'gold');
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const header = ['Date', 'Section', 'PrimaryCode', 'SecondaryCode', 'RootCause', 'Outcome', 'Confidence', 'Count', 'Status', 'Source', 'Notes'];
    const rows = state.error_logs.map((e) =>
      [e.error_date, e.section, e.primary_error_code, e.secondary_error_code || '', e.root_cause, e.outcome, e.confidence, e.occurrence_count, e.status, e.source_name, e.notes]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    downloadBlob([header.join(','), ...rows].join('\n'), `ArixCLAT_ErrorVault_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
    app.toast('Error Vault CSV downloaded.');
  });


  document.getElementById('v11-open-bulk-tag-btn')?.addEventListener('click', () => {
    const qLogs = (state.question_logs || []).slice(0, 80);
    const untaggedFirst = [...qLogs].sort((a, b) => (a.skill_key ? 1 : 0) - (b.skill_key ? 1 : 0)).slice(0, 40);
    const skills = state.skills_catalog || state.analytics?.advanced?.skills || [];
    const skillOpts = skills.map((s) => `<option value="${esc(s.key || s.skill_key)}">${esc(s.label || s.skill || s.key)}</option>`).join('');
    const html = `
      <form id="v11-bulk-tag-form" class="stack" style="gap:10px;">
        <div class="grid grid-2" style="gap:8px;">
          <div>
            <label class="tiny muted">Assign Skill (optional)</label>
            <select id="bt-skill"><option value="">— Keep unchanged —</option>${skillOpts}</select>
          </div>
          <div>
            <label class="tiny muted">Assign Difficulty (optional)</label>
            <select id="bt-diff">
              <option value="">— Keep unchanged —</option>
              <option value="easy">Easy</option>
              <option value="standard">Standard</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label class="tiny muted">Assign Confidence (optional)</label>
            <select id="bt-conf">
              <option value="">— Keep unchanged —</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label class="tiny muted">Assign Passage Ref (optional)</label>
            <input type="text" id="bt-passage" placeholder="e.g., LE-P2 or RC-P1" />
          </div>
        </div>
        <div style="max-height:240px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:8px;">
          <div class="row-between" style="margin-bottom:6px;">
            <strong class="tiny">Select Questions (${untaggedFirst.length} shown, untagged first)</strong>
            <button type="button" class="btn btn-ghost btn-xs" id="bt-select-untagged">Select All Untagged</button>
          </div>
          ${untaggedFirst.map((q) => `
            <label class="row" style="gap:8px;padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.12);cursor:pointer;">
              <input type="checkbox" class="bt-q-cb" value="${esc(q.id)}" data-untagged="${q.skill_key ? '0' : '1'}" style="width:auto;" />
              <span class="tiny mono">#${esc(q.question_number || '?')} · ${esc(q.section || '')} · ${esc(q.outcome || '')} · ${esc(q.source_name || q.logged_date || '')} · skill: <strong>${esc(q.skill_key || 'UNTAGGED')}</strong></span>
            </label>
          `).join('') || '<p class="tiny muted">No question-level records logged yet.</p>'}
        </div>
        <button type="submit" class="btn btn-primary">Apply Bulk Tags to Selected Questions</button>
      </form>
    `;
    app.openModal('Bulk Question Tagging (Reversible via Undo)', html);
    document.getElementById('bt-select-untagged')?.addEventListener('click', () => {
      document.querySelectorAll('.bt-q-cb').forEach((cb) => {
        if (cb.dataset.untagged === '1') cb.checked = true;
      });
    });
    document.getElementById('v11-bulk-tag-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ids = [...document.querySelectorAll('.bt-q-cb:checked')].map((cb) => cb.value);
      if (!ids.length) {
        app.toast('Select at least one question first.', 'error');
        return;
      }
      const body = { question_ids: ids };
      const sk = document.getElementById('bt-skill')?.value;
      const df = document.getElementById('bt-diff')?.value;
      const cf = document.getElementById('bt-conf')?.value;
      const pr = document.getElementById('bt-passage')?.value?.trim();
      if (sk) body.skill_key = sk;
      if (df) body.difficulty_level = df;
      if (cf) body.confidence_level = cf;
      if (pr) body.passage_ref = pr;
      try {
        const res = await apiFetch('/api/v11/questions/bulk-tag', { method: 'POST', body });
        app.closeModal();
        app.toast(`Updated ${res.updated || 0} question(s)${res.failed_count ? ` (${res.failed_count} failed)` : ''}. Undo available!`, 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  document.getElementById('v11-export-portfolio-btn')?.addEventListener('click', () => {
    const v11 = state.v11 || {};
    const p = state.profile || {};
    const sylSections = v11.syllabus?.sections || [];
    const sylTopics = (v11.syllabus?.topics || []).filter((t) => t.status !== 'Not Started' || t.evidence_attempts > 0);
    const certs = v11.recognition?.mastery_certificates || [];
    const proofCards = v11.recognition?.proof_of_improvement_cards || [];
    const phases = v11.countdown?.phases || [];
    const resolvedErrs = (state.error_logs || []).filter((e) => e.status === 'Resolved');
    const pb = v11.recognition?.personal_best_museum || {};

    const htmlDoc = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>ArixCLAT Personal Performance Portfolio — ${esc(p.aspirant_name || 'Aspirant')}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:980px;margin:24px auto;padding:0 18px;color:#0f172a;line-height:1.55;}h1,h2,h3{color:#0c4a6e;}h2{border-bottom:2px solid #e2e8f0;padding-bottom:4px;margin-top:26px;}table{width:100%;border-collapse:collapse;margin:12px 0;}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left;font-size:13px;}th{background:#f1f5f9;}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;}.card{border:1px solid #e2e8f0;border-radius:8px;padding:10px;background:#f8fafc;}.muted{color:#475569;font-size:12px;}</style></head><body>
<h1>ArixCLAT Personal Performance Portfolio</h1>
<p><strong>Aspirant:</strong> ${esc(p.aspirant_name || 'Aspirant')} · <strong>Target:</strong> ${esc(v11.countdown?.exam_name || 'CLAT UG 2028')} (${esc(v11.countdown?.exam_date || '')}, ${v11.countdown?.days_remaining ?? '—'} days left) · <strong>Generated:</strong> ${new Date().toISOString().slice(0, 10)}</p>
<div class="grid">
  <div class="card"><strong>Syllabus Completion</strong><br/>${v11.syllabus?.overall_completion_pct ?? 0}%</div>
  <div class="card"><strong>Verified Mastery</strong><br/>${v11.syllabus?.overall_demonstrated_mastery_pct !== null && v11.syllabus?.overall_demonstrated_mastery_pct !== undefined ? `${v11.syllabus.overall_demonstrated_mastery_pct}%` : 'Need verified Qs'}</div>
  <div class="card"><strong>Total Mocks</strong><br/>${(state.mocks || []).length}</div>
  <div class="card"><strong>Evidence Reliability</strong><br/>${esc(v11.action_centre?.reliability?.tier || 'LOW')} (${v11.action_centre?.reliability?.verified_questions || 0}/${v11.action_centre?.reliability?.total_questions || 0} verified Qs)</div>
</div>

<h2>1. Preparation Timeline &amp; Phases</h2>
<table><thead><tr><th>Phase</th><th>Target Date</th><th>Target Syllabus %</th><th>Target Mocks</th></tr></thead><tbody>
${phases.map((ph) => `<tr><td><strong>${esc(ph.name)}</strong></td><td>${esc(ph.target_date)}</td><td>${ph.target_syllabus_pct}%</td><td>${ph.target_mocks}</td></tr>`).join('') || '<tr><td colspan="4">Default preparation timeline active.</td></tr>'}
</tbody></table>

<h2>2. Detailed CLAT Syllabus History (Completion vs Verified Mastery)</h2>
<p class="muted">${esc(v11.syllabus?.honest_disclosure || '')}</p>
<table><thead><tr><th>Section</th><th>Topics</th><th>Retained</th><th>Completion %</th><th>Verified Mastery %</th></tr></thead><tbody>
${sylSections.map((s) => `<tr><td><strong>${esc(s.section.toUpperCase())}</strong></td><td>${s.topic_count}</td><td>${s.retained_count}</td><td>${s.completion_pct}%</td><td>${s.demonstrated_mastery_pct !== null ? `${s.demonstrated_mastery_pct}% (${s.evidence_topics} topics)` : '—'}</td></tr>`).join('')}
</tbody></table>
${sylTopics.length ? `<table><thead><tr><th>Topic</th><th>Section</th><th>Stage</th><th>Verified Mastery</th><th>Last Studied / Revised</th></tr></thead><tbody>
${sylTopics.map((t) => `<tr><td>${esc(t.title)}</td><td>${esc(t.section.toUpperCase())}</td><td>${esc(t.status)}</td><td>${t.demonstrated_mastery_pct !== null ? `${t.demonstrated_mastery_pct}% (n=${t.evidence_attempts})` : (t.provisional_mastery_pct !== null ? `Provisional ${t.provisional_mastery_pct}% (n=${t.provisional_attempts})` : '—')}</td><td>${esc(t.last_studied || '—')} / ${esc(t.last_revised || '—')}</td></tr>`).join('')}
</tbody></table>` : '<p class="muted">No syllabus topics updated yet.</p>'}

<h2>3. Evidence-Backed Mastery Certificates</h2>
${certs.length ? `<table><thead><tr><th>Skill</th><th>Verified Accuracy</th><th>Sample Size</th><th>Distinct Dates</th><th>Evidence Span</th></tr></thead><tbody>
${certs.map((c) => `<tr><td><strong>${esc(c.skill_label)}</strong></td><td>${c.accuracy_pct}%</td><td>${c.sample_size} verified Qs</td><td>${c.distinct_dates} dates</td><td>${esc(c.first_date)} to ${esc(c.latest_date)}</td></tr>`).join('')}
</tbody></table>` : '<p class="muted">No mastery certificates unlocked yet (requires ≥10 verified attempts across ≥2 dates at ≥75% accuracy).</p>'}

<h2>4. Proof of Improvement &amp; Personal Best Museum</h2>
<p><strong>Best Comparable Mock:</strong> ${pb.best_comparable_mock ? `${esc(pb.best_comparable_mock.name)} (${pb.best_comparable_mock.net_score}/${pb.best_comparable_mock.max_marks} on ${esc(pb.best_comparable_mock.date)})` : '—'} · <strong>Best Section (≥5 Qs):</strong> ${pb.best_section_performance ? `${esc(pb.best_section_performance.section)} (${pb.best_section_performance.accuracy}%)` : '—'} · <strong>Resolved Mistakes:</strong> ${pb.resolved_mistakes_total || 0}</p>
<ul>${proofCards.map((c) => `<li><strong>${esc(c.title)}:</strong> ${esc(c.evidence)}</li>`).join('') || '<li>In progress — keep logging verified practice &amp; mocks.</li>'}</ul>

<h2>5. Mock Performance History</h2>
<table><thead><tr><th>Date</th><th>Mock</th><th>Type</th><th>Score</th><th>Accuracy</th><th>Neg Marks</th></tr></thead><tbody>
${(state.mocks || []).map((m) => `<tr><td>${esc(m.mock_date)}</td><td>${esc(m.name)}</td><td>${esc(m.mock_type)}</td><td>${m.net_score}/${m.max_marks}</td><td>${m.accuracy}%</td><td>-${m.negative_marks}</td></tr>`).join('') || '<tr><td colspan="6">No mocks logged yet.</td></tr>'}
</tbody></table>

<h2>6. Mistake-Resolution History (${resolvedErrs.length} Resolved)</h2>
${resolvedErrs.length ? `<table><thead><tr><th>Date</th><th>Code</th><th>Section</th><th>Root Cause</th><th>Corrective Action / Notes</th></tr></thead><tbody>
${resolvedErrs.slice(0, 40).map((e) => `<tr><td>${esc(e.error_date || '')}</td><td><strong>${esc(e.primary_error_code || '')}</strong></td><td>${esc(e.section || '')}</td><td>${esc(e.root_cause || '')}</td><td>${esc(e.notes || '')}</td></tr>`).join('')}
</tbody></table>` : '<p class="muted">No resolved mistakes recorded yet.</p>'}
</body></html>`;
    downloadBlob(htmlDoc, `ArixCLAT_Performance_Portfolio_${new Date().toISOString().slice(0, 10)}.html`, 'text/html;charset=utf-8');
    app.toast('Complete Personal Performance Portfolio downloaded!', 'gold');
  });

  document.getElementById('v11-undo-last-btn')?.addEventListener('click', async () => {
    try {
      const res = await apiFetch('/api/v11/undo', { method: 'POST', body: {} });
      app.toast(`Undid last ${res.undone?.entity || 'change'}.`, 'gold');
      await app.refreshState(true, { fresh: true });
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('btn-export-json')?.addEventListener('click', async () => {
    try {
      const backup = await apiFetch('/api/export');
      downloadBlob(JSON.stringify(backup, null, 2), `ArixCLAT_FullBackup_${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
      app.toast('Complete JSON Backup downloaded.');
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });
}
