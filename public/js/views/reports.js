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
