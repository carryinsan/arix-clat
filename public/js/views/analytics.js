// View 5: 5-Layer Personal Intelligence Twin + 12 Deterministic Dimensions + 12 Advanced Detectors + Personal Records
import { esc } from '../api.js';
import { renderBalanceChart, renderSkillRadarChart, renderTrajectoryChart } from '../charts.js';

export function renderAnalytics(root, state) {
  const { confidence, consistency, dimensions, detectors, twin, personal_records } = state.analytics;
  const fiveLayers = twin.five_layers || [];
  const rec = personal_records || {};

  const metricCards = [
    ['Practice Volume', `${dimensions.practice_volume} Qs`, `${dimensions.total_study_minutes} min${dimensions.sets_completed ? ` · ${dimensions.sets_completed} sets` : ''}`],
    ['Attempt Accuracy', `${dimensions.attempt_accuracy}%`, 'Correct / Attempted'],
    ['Attempt Rate', `${dimensions.attempt_rate}%`, 'Attempted / Available'],
    ['Avg Net Score', `${dimensions.avg_net_score}`, `Latest: ${dimensions.latest_net_score}`],
    ['Error Density', `${dimensions.error_density}`, 'Mistakes per 100 attempts'],
    ['Repeat Error Rate', `${dimensions.repeat_error_rate}%`, 'Recurrence across vault'],
    ['Score Consistency (SD)', dimensions.section_consistency_sd === null ? 'Not enough data' : `±${dimensions.section_consistency_sd}`, 'Comparable mocks only'],
    ['Practice Balance', `${dimensions.practice_balance_score}/100`, 'Vs active blueprint'],
    ['Efficiency', `${dimensions.efficiency}`, 'Marks or Qs per minute'],
    ['Improvement Velocity', dimensions.improvement_velocity === null ? 'Not enough data' : `${dimensions.improvement_velocity >= 0 ? '+' : ''}${dimensions.improvement_velocity}`, 'Marks / comparable mock'],
    ['Error Retention', dimensions.retention_pct === null ? 'Not enough data' : `${dimensions.retention_pct}%`, 'Verified non-reopened fixes'],
    ['Execution Consistency', `${dimensions.execution_consistency_pct}%`, `${consistency.last_7_active_days}/${consistency.planned_days_per_week} planned days`]
  ];

  const layerBadgeClass = (layer) => {
    if (layer === 'Activity Intelligence') return 'badge-cyan';
    if (layer === 'Performance Intelligence') return 'badge-green';
    if (layer === 'Error Intelligence') return 'badge-red';
    if (layer === 'Strategy Intelligence') return 'badge-orange';
    return 'badge-gold';
  };

  root.innerHTML = `
    <div class="stack">
      <!-- 5-Layer Personal Intelligence Twin Architecture -->
      <div class="glass-card gold-border">
        <div class="row-between" style="margin-bottom:12px;">
          <div>
            <div class="kpi-label text-gold">THE 5-LAYER PERSONAL PERFORMANCE TWIN</div>
            <h2 style="font-family:var(--font-display);font-size:20px;">Living Statistical Representation of Your CLAT Preparation</h2>
          </div>
          <span class="badge ${confidence.level === 'Strong' ? 'badge-green' : confidence.level === 'Developing' ? 'badge-orange' : 'badge-red'}">
            Confidence: ${esc(confidence.level)} (${confidence.score}/100)
          </span>
        </div>
        <p class="small muted" style="margin-bottom:14px;">${esc(confidence.reason)}</p>

        <!-- 5 Intelligence Layers -->
        <div class="grid grid-5" style="margin-bottom:14px;">
          ${fiveLayers
            .map(
              (l) => `
            <div class="stepper-card" style="gap:5px;border-color:rgba(212,175,55,0.28);">
              <div class="row-between">
                <span class="mono text-gold" style="font-weight:800;font-size:13px;">LAYER ${esc(l.num)}</span>
              </div>
              <strong style="font-size:13px;">${esc(l.name)}</strong>
              <p class="small muted" style="line-height:1.4;">${esc(l.summary)}</p>
            </div>`
            )
            .join('')}
        </div>

        <!-- Twin Longitudinal Anchors -->
        <div class="grid grid-3">
          <div class="stepper-card">
            <div class="kpi-label">STARTING ANCHOR</div>
            <div class="small">${esc(twin.starting_anchor)}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">CURRENT STANDING</div>
            <div class="small text-cyan">${esc(twin.current_standing)}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">SELF-VS-SELF TRAJECTORY</div>
            <div class="small">${esc(twin.self_vs_self)}</div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">MOST IMPROVED SECTION</div>
            <div class="small text-green">
              ${twin.most_improved_section ? `${esc(twin.most_improved_section.label)} (${twin.most_improved_section.delta >= 0 ? '+' : ''}${twin.most_improved_section.delta} marks)` : 'Needs 2+ comparable mocks'}
            </div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">ELIMINATED VS PERSISTENT ERRORS</div>
            <div class="small">
              <strong class="text-green">${twin.eliminated_errors_count}</strong> resolved ·
              <strong class="text-red">${twin.persistent_risk_errors.length}</strong> recurring risk cluster(s)
            </div>
          </div>
          <div class="stepper-card">
            <div class="kpi-label">BEST MONTH (COMPOSITE)</div>
            <div class="small text-gold">
              ${twin.best_month ? `${esc(twin.best_month.month)} (${twin.best_month.questions} Qs, ${twin.best_month.active_days} active days)` : 'No monthly data yet'}
            </div>
          </div>
        </div>
      </div>

      <!-- My Personal Records (Self-vs-Self Benchmark) -->
      <div class="glass-card">
        <div class="section-heading">
          <span>My Personal Records (Self-vs-Self Benchmark)</span>
          <span class="badge badge-gold">Zero Public Leaderboards</span>
        </div>
        <div class="grid grid-3">
          <div class="stepper-card"><div class="kpi-label">BEST MOCK SCORE</div><div class="mono text-gold" style="font-weight:700;">${esc(rec.best_mock || 'No mock yet')}</div></div>
          <div class="stepper-card"><div class="kpi-label">BEST SECTION ACCURACY</div><div class="mono text-green" style="font-weight:700;">${esc(rec.best_section_accuracy || 'No section data yet')}</div></div>
          <div class="stepper-card"><div class="kpi-label">HIGHEST 7-DAY VOLUME</div><div class="mono text-cyan" style="font-weight:700;">${esc(rec.highest_weekly_volume || '0 questions')}</div></div>
          <div class="stepper-card"><div class="kpi-label">LONGEST SUSTAINABLE STREAK</div><div class="mono" style="font-weight:700;">${esc(rec.longest_sustainable_streak || '0 days')}</div></div>
          <div class="stepper-card"><div class="kpi-label">MOST RESOLVED ERROR TYPE</div><div class="mono text-green" style="font-weight:700;">${esc(rec.most_resolved_error || 'None resolved yet')}</div></div>
          <div class="stepper-card"><div class="kpi-label">BEST TIMED EFFICIENCY</div><div class="mono text-cyan" style="font-weight:700;">${esc(rec.best_timed_efficiency || 'Add section timings')}</div></div>
        </div>
      </div>

      <!-- All 12 Deterministic Performance Dimensions -->
      <div class="glass-card">
        <div class="section-heading"><span>All 12 Deterministic Performance Dimensions</span></div>
        <div class="grid grid-4">
          ${metricCards
            .map(
              ([label, val, sub]) => `
            <div class="stepper-card" style="gap:3px;">
              <div class="kpi-label">${esc(label)}</div>
              <div class="mono" style="font-size:21px;font-weight:700;color:var(--accent-cyan);">${esc(val)}</div>
              <div class="small muted">${esc(sub)}</div>
            </div>`
            )
            .join('')}
        </div>
      </div>

      <!-- Charts: Balance, Skill Radar, Trajectory -->
      <div class="grid grid-2">
        <div class="glass-card">
          <div class="section-heading"><span>Preparation Balance vs Blueprint</span></div>
          <div style="height:240px;"><canvas id="an-balance-chart"></canvas></div>
        </div>
        <div class="glass-card">
          <div class="section-heading"><span>Section Skill Radar (Accuracy %)</span></div>
          <div style="height:240px;"><canvas id="an-radar-chart"></canvas></div>
        </div>
      </div>

      <div class="glass-card">
        <div class="section-heading"><span>Longitudinal Mock Trajectory</span></div>
        <div style="height:230px;"><canvas id="an-traj-chart"></canvas></div>
      </div>

      <!-- All 12 Advanced Analytical Detectors -->
      <div class="glass-card">
        <div class="section-heading">
          <span>${detectors.length} Advanced Intelligence Detectors</span>
          <span class="small muted">Deterministic · Evidence-First</span>
        </div>
        <div class="grid grid-2">
          ${detectors
            .map(
              (d) => `
            <div class="stepper-card" style="gap:6px;">
              <div class="row-between">
                <div>
                  ${d.layer ? `<span class="badge ${layerBadgeClass(d.layer)}" style="margin-bottom:4px;display:inline-block;">${esc(d.layer)}</span><br/>` : ''}
                  <strong>${esc(d.title)}</strong>
                </div>
                <span class="badge ${
                  d.status === 'alert'
                    ? 'badge-red'
                    : d.status === 'warning'
                      ? 'badge-orange'
                      : d.status === 'positive'
                        ? 'badge-green'
                        : 'badge-cyan'
                }">${esc(d.status.toUpperCase())}</span>
              </div>
              <p class="small muted">${esc(d.summary)}</p>
            </div>`
            )
            .join('')}
        </div>
      </div>

      <!-- 90-Day Calendar Consistency Heatmap -->
      <div class="glass-card">
        <div class="section-heading">
          <span>90-Day Preparation Consistency Heatmap</span>
          <span class="small muted">Weekday Avg: ${consistency.weekday_avg_questions} Qs · Weekend Avg: ${consistency.weekend_avg_questions} Qs</span>
        </div>
        <div class="heatmap-grid">
          ${consistency.calendar_heatmap
            .map((cell) => {
              const lvl =
                cell.questions === 0 ? '' : cell.questions < 25 ? 'heat-1' : cell.questions < 60 ? 'heat-2' : cell.questions < 100 ? 'heat-3' : 'heat-4';
              return `<div class="heat-cell ${lvl}" title="${esc(cell.date)}: ${cell.questions} questions"></div>`;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  renderBalanceChart('an-balance-chart', dimensions.practice_balance_detail || []);
  renderSkillRadarChart('an-radar-chart', dimensions);
  renderTrajectoryChart('an-traj-chart', state.mocks);
}
