// View 5: V8 Smart Analytics — Plain-English, Question-Connected, Deep CLAT Insights
import { esc } from '../api.js';
import { renderTrajectoryChart, renderSectionBalanceChart } from '../charts.js';

export function renderAnalytics(root, state, app) {
  const dims = state.analytics.dimensions;
  const conf = state.analytics.confidence;
  const cons = state.analytics.consistency;
  const qa = state.analytics.question_analytics || {
    totals: { logged_questions: 0, correct: 0, wrong: 0, skipped: 0, accuracy_pct: null, net_score_equivalent: 0, total_marks_lost: 0 },
    skip_discipline: { verdict: 'Log questions to measure your skipping vs. guessing habit.', status: 'neutral' },
    section_readiness: [],
    top_marks_lost_codes: [],
    top_error_pairs: [],
    speed_insight: { avg_right_seconds: null, avg_wrong_seconds: null, summary: '' },
    weekday_breakdown: [],
    best_day: null,
    action_focus: []
  };

  const t = qa.totals;
  const confBadge = conf.level === 'Strong' ? 'badge-green' : conf.level === 'Developing' ? 'badge-orange' : 'badge-red';

  root.innerHTML = `
    <div class="stack">
      <!-- Top Plain-English Focus Banner -->
      <div class="glass-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <div class="kpi-label text-cyan">YOUR SMART ANALYTICS</div>
            <h2 style="font-size:21px;">Clear Insights From Your Questions, Mocks &amp; Mistakes</h2>
            <p class="small muted">Every metric below is written in plain language and calculated directly from your logged practice, mocks, and mistakes.</p>
          </div>
          <span class="badge ${confBadge}">Data Reliability: ${esc(conf.level)}</span>
        </div>

        <div class="grid grid-3" style="gap:12px;">
          ${(qa.action_focus || [])
            .map(
              (f, idx) => `
              <div class="focus-card">
                <div class="tiny" style="font-weight:700;color:#4338ca;text-transform:uppercase;">Priority #${idx + 1}</div>
                <div style="font-weight:700;font-size:15px;margin:4px 0;color:#0f172a;">${esc(f.title)}</div>
                <div class="badge badge-cyan tiny" style="margin-bottom:6px;">${esc(f.impact)}</div>
                <p class="small muted">${esc(f.detail)}</p>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <!-- Question-Level Scorecard (V8) -->
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">QUESTIONS MARKED</div>
          <div class="kpi-value mono">${t.logged_questions}</div>
          <p class="tiny muted"><span class="text-green">✓ ${t.correct} Right</span> · <span class="text-red">✗ ${t.wrong} Wrong</span> · <span class="text-gold">— ${t.skipped} Skipped</span></p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">QUESTION ACCURACY</div>
          <div class="kpi-value mono">${t.accuracy_pct !== null ? `${t.accuracy_pct}%` : '—'}</div>
          <p class="tiny muted">Percentage of attempted questions you got right. Aim for 80%+.</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">MARKS LOST TO MISTAKES</div>
          <div class="kpi-value mono text-red">-${t.total_marks_lost}</div>
          <p class="tiny muted">Each wrong answer costs 1.25 marks (+1 missed &amp; -0.25 penalty).</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">STUDY HABIT SCORE</div>
          <div class="kpi-value mono text-cyan">${cons.weekly_consistency_pct}%</div>
          <p class="tiny muted">${cons.total_active_days} active study day(s) · ${cons.rhythm_streak_days}-day streak.</p>
        </div>
      </div>

      <!-- Section Readiness Meters (0-100) -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:12px;">
          <div>
            <h3>Section Readiness Meter (Out of 100)</h3>
            <p class="tiny muted">Combines your question accuracy and practice volume in each CLAT section.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="ana-log-btn">+ Mark More Questions</button>
        </div>
        <div class="grid grid-5" style="gap:12px;">
          ${(qa.section_readiness || [])
            .map((s) => {
              const color = s.status === 'Strong' ? '#059669' : s.status === 'Building' ? '#d97706' : s.status === 'Needs Focus' ? '#e11d48' : '#94a3b8';
              const badge = s.status === 'Strong' ? 'badge-green' : s.status === 'Building' ? 'badge-orange' : s.status === 'Needs Focus' ? 'badge-red' : 'badge-cyan';
              return `
                <div class="stepper-card">
                  <div class="row-between" style="margin-bottom:4px;">
                    <strong class="small">${esc(s.label)}</strong>
                    <span class="badge ${badge} tiny">${esc(s.status)}</span>
                  </div>
                  <div class="mono" style="font-size:20px;font-weight:700;color:${color};">${s.readiness_score}<span class="tiny muted">/100</span></div>
                  <div class="readiness-track"><div class="readiness-fill" style="width:${s.readiness_score}%;background:${color};"></div></div>
                  <div class="tiny muted">${s.total} Qs · Acc: ${s.accuracy_pct !== null ? `${s.accuracy_pct}%` : '—'}</div>
                  <div class="tiny text-red">Lost: -${s.marks_lost} marks</div>
                </div>`;
            })
            .join('')}
        </div>
      </div>

      <!-- Marks Lost by Mistake Code + Primary & Secondary Mistake Combos -->
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Biggest Mark-Loser Mistakes</h3>
          <p class="tiny muted" style="margin-bottom:12px;">Fix the top 2 mistakes here to recover the most CLAT marks fastest.</p>
          ${
            qa.top_marks_lost_codes.length
              ? `<div class="stack" style="gap:8px;">
                  ${qa.top_marks_lost_codes
                    .map(
                      (c) => `
                      <div class="stepper-card row-between">
                        <div>
                          <strong class="mono">${esc(c.code)}</strong> — <span>${esc(c.label)}</span>
                          <div class="tiny muted">Happened ${c.count} time(s)</div>
                        </div>
                        <span class="badge badge-red mono">-${c.marks_lost} marks</span>
                      </div>`
                    )
                    .join('')}
                </div>`
              : '<p class="small muted">No mistakes tagged yet. Mark wrong questions in Log Practice to see which mistakes cost you the most marks.</p>'
          }
        </div>

        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Mistake Combos (Primary + Secondary)</h3>
          <p class="tiny muted" style="margin-bottom:12px;">Shows which two reasons happen together most often on the same question.</p>
          ${
            qa.top_error_pairs.length
              ? `<div class="stack" style="gap:8px;">
                  ${qa.top_error_pairs
                    .map(
                      (p) => `
                      <div class="stepper-card">
                        <div class="row-between">
                          <strong class="mono text-purple">${esc(p.pair)}</strong>
                          <span class="badge badge-purple mono">${p.count}x together</span>
                        </div>
                        <div class="tiny muted" style="margin-top:4px;">${esc(p.primary_label)} + ${esc(p.secondary_label)}</div>
                      </div>`
                    )
                    .join('')}
                </div>`
              : '<p class="small muted">Tag both a Primary and Secondary reason on wrong questions to uncover hidden mistake combos.</p>'
          }
        </div>
      </div>

      <!-- Skip Discipline, Speed Insight & Best Study Day -->
      <div class="grid grid-3" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">SKIPPING VS. GUESSING HABIT</div>
          <h3 style="margin:6px 0;">${qa.skip_discipline.status === 'strong' ? 'Well Balanced' : qa.skip_discipline.status === 'warning' ? 'High Guessing Risk' : qa.skip_discipline.status === 'watch' ? 'Very Cautious' : 'Needs More Data'}</h3>
          <p class="small muted">${esc(qa.skip_discipline.verdict)}</p>
        </div>

        <div class="glass-card">
          <div class="kpi-label">SPEED: RIGHT VS. WRONG ANSWERS</div>
          <div class="row" style="gap:14px;margin:8px 0;">
            <div><span class="tiny muted">Avg Right</span><div class="mono" style="font-size:18px;font-weight:700;color:#059669;">${qa.speed_insight.avg_right_seconds !== null ? `${qa.speed_insight.avg_right_seconds}s` : '—'}</div></div>
            <div><span class="tiny muted">Avg Wrong</span><div class="mono" style="font-size:18px;font-weight:700;color:#e11d48;">${qa.speed_insight.avg_wrong_seconds !== null ? `${qa.speed_insight.avg_wrong_seconds}s` : '—'}</div></div>
          </div>
          <p class="tiny muted">${esc(qa.speed_insight.summary)}</p>
        </div>

        <div class="glass-card">
          <div class="kpi-label">BEST PERFORMING DAY OF WEEK</div>
          <div class="mono" style="font-size:20px;font-weight:700;margin:6px 0;color:#4f46e5;">
            ${qa.best_day ? `${esc(qa.best_day.day)} (${qa.best_day.accuracy_pct ?? 0}% acc)` : 'Not enough days yet'}
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px;">
            ${(qa.weekday_breakdown || [])
              .map((w) => `<span class="badge ${w.total > 0 ? 'badge-cyan' : ''} tiny mono">${esc(w.day)}: ${w.total}</span>`)
              .join('')}
          </div>
        </div>
      </div>

      <!-- Visual Charts: Mock Score Growth & Practice Balance -->
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Mock Test Score Trend</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Tracks your comparable full-length mock scores and accuracy over time.</p>
          <div style="height:240px;"><canvas id="ana-traj-chart"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Practice Balance Across Sections</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Shows whether you are giving enough time to all 5 CLAT sections.</p>
          <div style="height:240px;"><canvas id="ana-bal-chart"></canvas></div>
        </div>
      </div>

      <!-- Plain-English Core Numbers -->
      <div class="glass-card">
        <h3 style="margin-bottom:10px;">Key Preparation Numbers (Plain English)</h3>
        <div class="grid grid-4" style="gap:10px;">
          <div class="stepper-card">
            <div class="tiny muted">Mock Average Score</div>
            <div class="mono" style="font-size:18px;font-weight:700;">${dims.mock_average_score ?? '—'}</div>
            <div class="tiny muted">Average across comparable full mocks.</div>
          </div>
          <div class="stepper-card">
            <div class="tiny muted">Score Growth Speed</div>
            <div class="mono" style="font-size:18px;font-weight:700;">${dims.improvement_velocity > 0 ? `+${dims.improvement_velocity}` : dims.improvement_velocity ?? 0}</div>
            <div class="tiny muted">Average marks gained per mock.</div>
          </div>
          <div class="stepper-card">
            <div class="tiny muted">Repeat Mistake Rate</div>
            <div class="mono" style="font-size:18px;font-weight:700;">${dims.error_recurrence_rate ?? 0}%</div>
            <div class="tiny muted">Lower is better — means you fix mistakes permanently.</div>
          </div>
          <div class="stepper-card">
            <div class="tiny muted">Practice Balance Score</div>
            <div class="mono" style="font-size:18px;font-weight:700;">${dims.practice_balance_score ?? 0}/100</div>
            <div class="tiny muted">Higher means all 5 sections get fair practice.</div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('ana-log-btn')?.addEventListener('click', () => app.navigate('daily-pulse'));
  renderTrajectoryChart('ana-traj-chart', state.mocks || []);
  renderSectionBalanceChart('ana-bal-chart', state.daily_logs || [], state.blueprint);
}
