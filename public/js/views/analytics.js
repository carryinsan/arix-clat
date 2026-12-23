// ArixCLAT V10 — Tier-1 Advanced Analytics & Preparation Intelligence (9 Connected Modules)
import { esc, apiFetch } from '../api.js';
import {
  renderTrajectoryChart,
  renderSectionBalanceChart,
  renderScatterChart,
  renderGroupedBarChart,
  renderMultiLineChart
} from '../charts.js';

const SUB_MODULES = [
  { id: 'overview', route: 'analytics-overview', label: '01 Command Overview' },
  { id: 'skills', route: 'analytics-skills', label: '02 Skill Intelligence' },
  { id: 'errors', route: 'analytics-errors', label: '03 Error & Intel Graph' },
  { id: 'execution', route: 'analytics-execution', label: '04 Exam Execution' },
  { id: 'passages', route: 'analytics-passages', label: '05 Passage Intelligence' },
  { id: 'retention', route: 'analytics-retention', label: '06 Retention Intelligence' },
  { id: 'roi', route: 'analytics-roi', label: '07 Study ROI' },
  { id: 'mocks', route: 'analytics-mocks', label: '08 Mock Intelligence' },
  { id: 'readiness', route: 'analytics-readiness', label: '09 Readiness & Experiments' }
];

// Persist filter state, graph mode, and optional study timer across sub-module navigation
let activeFilters = {
  date_from: '',
  date_to: '',
  section: 'all',
  skill_key: 'all',
  source_mode: 'all',
  provider: 'all',
  difficulty: 'all',
  timed_mode: 'all',
  verified_only: false
};
let filteredTier1Cache = null;
let activeGraphMode = 'error_network';
let skillSectionFilter = 'all';
let timerState = { running: false, startedAt: null, elapsedSec: 0, intervalId: null };

function hasActiveFilters() {
  return Boolean(
    activeFilters.date_from ||
    activeFilters.date_to ||
    activeFilters.section !== 'all' ||
    activeFilters.skill_key !== 'all' ||
    activeFilters.source_mode !== 'all' ||
    activeFilters.provider !== 'all' ||
    activeFilters.difficulty !== 'all' ||
    activeFilters.timed_mode !== 'all' ||
    activeFilters.verified_only
  );
}

function fmtPct(v) {
  return v === null || v === undefined ? '—' : `${v}%`;
}
function fmtNum(v) {
  return v === null || v === undefined ? '—' : `${v}`;
}
function statusBadgeClass(status) {
  const s = String(status || '').toLowerCase();
  if (['strong', 'positive', 'clear', 'resolved', 'completed'].includes(s)) return 'badge-green';
  if (['weak', 'alert', 'high', 'overdue', 'abandoned'].includes(s)) return 'badge-red';
  if (['developing', 'warning', 'tentative', 'active', 'emerging_signal'].includes(s)) return 'badge-orange';
  return 'badge-cyan';
}

function renderGlobalFilterBar(tier1, skillTaxonomy = []) {
  const providers = tier1?.filter_options?.providers || [];
  const activeCount = [
    activeFilters.date_from,
    activeFilters.date_to,
    activeFilters.section !== 'all',
    activeFilters.skill_key !== 'all',
    activeFilters.source_mode !== 'all',
    activeFilters.provider !== 'all',
    activeFilters.difficulty !== 'all',
    activeFilters.timed_mode !== 'all',
    activeFilters.verified_only
  ].filter(Boolean).length;

  return `
    <div class="glass-card" style="padding:12px 14px;">
      <div class="row-between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px;">
        <div class="row" style="gap:8px;align-items:center;">
          <strong class="small" style="color:#1e1b4b;">Global Investigation Filters</strong>
          ${activeCount ? `<span class="badge badge-cyan tiny">${activeCount} active</span>` : '<span class="tiny muted">Showing full history</span>'}
        </div>
        <div class="row" style="gap:6px;">
          <button type="button" class="btn btn-primary btn-sm" id="gf-apply-btn">Apply Filters</button>
          <button type="button" class="btn btn-outline btn-sm" id="gf-reset-btn">Reset</button>
        </div>
      </div>
      <div class="global-filter-bar">
        <div>
          <label for="gf-from">From Date</label>
          <input type="date" id="gf-from" value="${esc(activeFilters.date_from)}" />
        </div>
        <div>
          <label for="gf-to">To Date</label>
          <input type="date" id="gf-to" value="${esc(activeFilters.date_to)}" />
        </div>
        <div>
          <label for="gf-section">Section</label>
          <select id="gf-section">
            <option value="all" ${activeFilters.section === 'all' ? 'selected' : ''}>All Sections</option>
            <option value="english" ${activeFilters.section === 'english' ? 'selected' : ''}>English</option>
            <option value="legal" ${activeFilters.section === 'legal' ? 'selected' : ''}>Legal Reasoning</option>
            <option value="logical" ${activeFilters.section === 'logical' ? 'selected' : ''}>Logical Reasoning</option>
            <option value="qt" ${activeFilters.section === 'qt' ? 'selected' : ''}>QT</option>
            <option value="gk" ${activeFilters.section === 'gk' ? 'selected' : ''}>Current Affairs &amp; GK</option>
          </select>
        </div>
        <div>
          <label for="gf-skill">Skill (31)</label>
          <select id="gf-skill">
            <option value="all">All 31 Skills</option>
            ${skillTaxonomy.map((s) => `<option value="${esc(s.key)}" ${activeFilters.skill_key === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="gf-source">Source</label>
          <select id="gf-source">
            <option value="all" ${activeFilters.source_mode === 'all' ? 'selected' : ''}>Mocks + Practice</option>
            <option value="mock" ${activeFilters.source_mode === 'mock' ? 'selected' : ''}>Mocks Only</option>
            <option value="practice" ${activeFilters.source_mode === 'practice' ? 'selected' : ''}>Practice Only</option>
          </select>
        </div>
        <div>
          <label for="gf-provider">Mock Provider</label>
          <select id="gf-provider">
            <option value="all">All Providers</option>
            ${providers.map((p) => `<option value="${esc(p.toLowerCase())}" ${activeFilters.provider === p.toLowerCase() ? 'selected' : ''}>${esc(p)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="gf-diff">Difficulty</label>
          <select id="gf-diff">
            <option value="all" ${activeFilters.difficulty === 'all' ? 'selected' : ''}>All Levels</option>
            <option value="easy" ${activeFilters.difficulty === 'easy' ? 'selected' : ''}>Easy</option>
            <option value="standard" ${activeFilters.difficulty === 'standard' ? 'selected' : ''}>Standard</option>
            <option value="advanced" ${activeFilters.difficulty === 'advanced' ? 'selected' : ''}>Advanced</option>
          </select>
        </div>
        <div>
          <label for="gf-timed">Timing</label>
          <select id="gf-timed">
            <option value="all" ${activeFilters.timed_mode === 'all' ? 'selected' : ''}>Timed + Untimed</option>
            <option value="timed" ${activeFilters.timed_mode === 'timed' ? 'selected' : ''}>Timed Only</option>
            <option value="untimed" ${activeFilters.timed_mode === 'untimed' ? 'selected' : ''}>Untimed Only</option>
          </select>
        </div>
        <div style="display:flex;align-items:flex-end;padding-bottom:4px;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;text-transform:none;font-size:0.78rem;color:#0f172a;">
            <input type="checkbox" id="gf-verified" ${activeFilters.verified_only ? 'checked' : ''} style="width:auto;" />
            Verified Keys Only
          </label>
        </div>
      </div>
    </div>
  `;
}

// Interactive SVG Network Graph Renderer (Error Network / Skill Network / GK Network)
function renderIntelligenceGraphSvg(graphData, mode) {
  const payload = graphData?.[mode] || { nodes: [], edges: [] };
  const nodes = (payload.nodes || []).slice(0, 22);
  const edges = payload.edges || [];

  if (!nodes.length) {
    return `<div style="padding:48px 20px;text-align:center;" class="muted small">Not enough tagged observations for this network mode yet. Log wrong questions with root causes, skills, or Current Affairs topics to populate the interactive graph.</div>`;
  }

  const width = 820;
  const height = 370;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 310;
  const ry = 135;

  const posById = new Map();
  nodes.forEach((n, i) => {
    const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    const ringScale = i % 2 === 0 ? 1.0 : 0.64;
    posById.set(n.id, {
      x: Math.round(cx + rx * ringScale * Math.cos(angle)),
      y: Math.round(cy + ry * ringScale * Math.sin(angle)),
      node: n
    });
  });

  const colorForKind = (kind) => {
    if (kind === 'error_code') return '#e11d48';
    if (kind === 'root_cause') return '#d97706';
    if (kind === 'skill') return '#4f46e5';
    if (kind === 'gk_theme') return '#059669';
    return '#0284c7';
  };

  const edgeLines = edges
    .filter((e) => posById.has(e.source) && posById.has(e.target))
    .map((e) => {
      const a = posById.get(e.source);
      const b = posById.get(e.target);
      const sw = Math.min(5, Math.max(1.2, Number(e.weight || 1) * 0.9));
      const stroke = e.cross_section ? '#7c3aed' : 'rgba(71,85,105,0.38)';
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${e.cross_section ? '5 3' : ''}">
        <title>${esc(e.relation)} (n=${e.weight}) — ${esc(e.disclaimer || 'Observed association')}</title>
      </line>`;
    })
    .join('');

  const nodeCircles = nodes
    .map((n, idx) => {
      const p = posById.get(n.id);
      const r = Math.min(24, Math.max(11, 9 + Math.sqrt(Number(n.weight || 1)) * 3.5));
      const fill = colorForKind(n.kind);
      const shortLbl = String(n.label || n.id).slice(0, 18);
      return `
        <g class="graph-node" data-graph-node-idx="${idx}">
          <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" fill-opacity="0.88" stroke="#ffffff" stroke-width="2"></circle>
          <text x="${p.x}" y="${p.y + r + 13}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#1e293b">${esc(shortLbl)}</text>
        </g>`;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Preparation Intelligence Association Graph">
      ${edgeLines}
      ${nodeCircles}
    </svg>
  `;
}

// MODULE 01: COMMAND OVERVIEW
function renderModuleOverview(tier1, state) {
  const co = tier1.command_overview;
  const dims = co.dimensions || state.analytics.dimensions || {};
  const conf = co.confidence || state.analytics.confidence || { level: 'Low', score: 0 };
  const cons = co.consistency || state.analytics.consistency || {};
  const twin = co.twin || {};
  const detectors = co.detectors || [];
  const priorities = co.priority_engine || [];
  const qa = state.analytics.question_analytics || { totals: { logged_questions: 0, correct: 0, wrong: 0, skipped: 0, accuracy_pct: null, total_marks_lost: 0 } };

  return `
    <div class="stack">
      <!-- Top Scorecard (Fixed Property Names: avg_net_score, repeat_error_rate) -->
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">COMPARABLE MOCK AVG</div>
          <div class="kpi-value mono">${dims.comparable_mock_count > 0 ? dims.avg_net_score : '—'}</div>
          <p class="tiny muted">${dims.comparable_mock_count || 0} comparable ${esc(dims.comparable_mock_type || 'mock')}(s) · Velocity: ${dims.improvement_velocity !== null && dims.improvement_velocity !== undefined ? `${dims.improvement_velocity > 0 ? '+' : ''}${dims.improvement_velocity}/mock` : 'needs 2+'}</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">QUESTION ACCURACY</div>
          <div class="kpi-value mono">${fmtPct(qa.totals?.accuracy_pct)}</div>
          <p class="tiny muted">${qa.totals?.logged_questions || 0} logged Qs (✓${qa.totals?.correct || 0} · ✗${qa.totals?.wrong || 0} · —${qa.totals?.skipped || 0})</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">REPEAT MISTAKE RATE</div>
          <div class="kpi-value mono text-red">${dims.repeat_error_rate ?? 0}%</div>
          <p class="tiny muted">Recurring errors: ${co.mistake_recurrence?.recurring_count || 0} · Practice Balance: ${dims.practice_balance_score ?? 0}/100</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">EVIDENCE RELIABILITY</div>
          <div class="kpi-value mono text-cyan">${esc(conf.level)} (${conf.score}/100)</div>
          <p class="tiny muted">${cons.total_active_days || 0} active days · ${cons.weekly_consistency_pct || 0}% weekly rhythm</p>
        </div>
      </div>

      <!-- 5-Factor Priority Engine -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <div>
            <div class="kpi-label text-purple">5-FACTOR PRIORITY ENGINE</div>
            <h3>What to Fix First for Maximum Score Gain</h3>
            <p class="tiny muted">Ranked by marks lost (-0.25 penalty &amp; -1.25 opportunity cost), recurrence, cross-section spillover, evidence strength, and recovery leverage.</p>
          </div>
          ${co.weakness_of_week ? `<span class="badge badge-red">Weakness of Week: ${esc(co.weakness_of_week.title)} (${co.weakness_of_week.estimate_pct}%, n=${co.weakness_of_week.sample_size})</span>` : ''}
        </div>
        <div class="grid grid-3" style="gap:10px;">
          ${priorities.slice(0, 6).map((p, i) => `
            <div class="focus-card">
              <div class="row-between">
                <span class="tiny" style="font-weight:700;color:#4338ca;">PRIORITY #${i + 1} · ${esc(p.target_type.toUpperCase())}</span>
                <span class="badge badge-purple mono tiny">Score ${p.priority_score}</span>
              </div>
              <div style="font-weight:700;font-size:14.5px;margin:4px 0;color:#0f172a;">${esc(p.title)}</div>
              <div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="badge badge-red tiny mono">-${p.factors.marks_lost_opp} opp (-${p.factors.marks_lost_neg} neg)</span>
                <span class="badge badge-cyan tiny">n=${p.factors.sample_size}</span>
                ${p.factors.cross_section_spillover ? '<span class="badge badge-orange tiny">Cross-Section</span>' : ''}
              </div>
              <p class="tiny muted">${esc(p.factors.leverage_note)}</p>
            </div>`).join('') || '<p class="small muted">Log practice questions or mocks with skill/error tags to generate 5-factor priorities.</p>'}
        </div>
      </div>

      <!-- 12 Evidence-Backed Analytical Detectors (Click Any Card to Investigate) -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">12 INVESTIGATION FINDINGS</div>
            <h3>Analytical Detectors (Click Any Finding for Evidence Breakdown)</h3>
            <p class="tiny muted">Every finding discloses sample size, observation span, confidence strength, and how to confirm or disprove it.</p>
          </div>
        </div>
        <div class="grid grid-3" style="gap:10px;">
          ${detectors.map((d, idx) => `
            <div class="stepper-card clickable-detector" data-detector-idx="${idx}" style="cursor:pointer;">
              <div class="row-between" style="margin-bottom:4px;gap:6px;">
                <span class="tiny muted" style="font-weight:700;">${esc(d.layer)}</span>
                <span class="badge ${statusBadgeClass(d.status)} tiny">${esc(d.strength)} · ${esc(d.lifecycle_status)}</span>
              </div>
              <strong style="font-size:13.5px;display:block;margin-bottom:4px;">${esc(d.title)}</strong>
              <p class="tiny muted" style="margin-bottom:6px;">${esc(d.summary)}</p>
              <div class="row-between tiny" style="color:#4f46e5;font-weight:600;">
                <span>n=${d.sample_size}</span>
                <span>Inspect Evidence →</span>
              </div>
            </div>`).join('')}
        </div>
      </div>

      <!-- 5-Layer Personal Performance Twin + Weekly Discovery & Personal Records -->
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label text-purple">5-LAYER PERSONAL PERFORMANCE TWIN</div>
          <h3 style="margin-bottom:8px;">Longitudinal Preparation Profile</h3>
          <div class="stack" style="gap:8px;">
            ${(twin.five_layers || []).map((l) => `
              <div class="stepper-card">
                <div class="row" style="gap:8px;align-items:center;">
                  <span class="badge badge-cyan mono tiny">${esc(l.num)}</span>
                  <strong class="small">${esc(l.name)}</strong>
                </div>
                <p class="tiny muted" style="margin-top:4px;">${esc(l.summary)}</p>
              </div>`).join('')}
            <div class="stepper-card" style="background:#f8fafc;">
              <div class="tiny"><strong>Baseline:</strong> ${esc(twin.starting_anchor || '—')}</div>
              <div class="tiny" style="margin-top:3px;"><strong>Current:</strong> ${esc(twin.current_standing || '—')}</div>
              <div class="tiny" style="margin-top:3px;"><strong>Self vs Self:</strong> ${esc(twin.self_vs_self || '—')}</div>
              ${twin.most_improved_section ? `<div class="tiny text-green" style="margin-top:3px;"><strong>Most Improved (Comparable):</strong> ${esc(twin.most_improved_section.label)} (${twin.most_improved_section.delta >= 0 ? '+' : ''}${twin.most_improved_section.delta} marks)</div>` : ''}
              ${twin.most_declining_section ? `<div class="tiny text-red" style="margin-top:3px;"><strong>Watch Section (Comparable):</strong> ${esc(twin.most_declining_section.label)} (${twin.most_declining_section.delta >= 0 ? '+' : ''}${twin.most_declining_section.delta} marks)</div>` : ''}
            </div>
          </div>
        </div>

        <div class="stack" style="gap:12px;">
          <div class="glass-card">
            <div class="kpi-label text-cyan">WEEKLY DISCOVERY &amp; RECORDS</div>
            <h3 style="margin-bottom:6px;">${esc(co.weekly_discovery?.headline || 'Baseline Discovery')}</h3>
            <p class="small muted" style="margin-bottom:10px;">${esc(co.weekly_discovery?.detail || '')}</p>
            <div class="grid grid-2" style="gap:8px;">
              ${Object.entries(co.personal_records || {}).map(([k, v]) => `
                <div class="stepper-card">
                  <div class="tiny muted">${esc(k.replace(/_/g, ' ').toUpperCase())}</div>
                  <div class="small" style="font-weight:700;margin-top:2px;">${esc(v)}</div>
                </div>`).join('')}
            </div>
          </div>
          <div class="glass-card">
            <h3 style="margin-bottom:6px;">Practice Question Share vs CLAT Blueprint</h3>
            <p class="tiny muted" style="margin-bottom:8px;">Compares actual logged question share (%) across all 5 sections (normalized qt/quantitative) against blueprint targets.</p>
            <div style="height:210px;"><canvas id="t1-balance-chart"></canvas></div>
          </div>
        </div>
      </div>

      <!-- Journey Archive -->
      ${(co.journey_archive || []).length ? `
      <div class="glass-card">
        <h3 style="margin-bottom:8px;">Journey Milestones Archive</h3>
        <div class="grid grid-3" style="gap:8px;">
          ${co.journey_archive.slice(0, 6).map((j) => `
            <div class="stepper-card">
              <div class="row-between"><span class="badge badge-purple tiny">${esc(j.tag)}</span><span class="tiny muted mono">${esc(j.date)}</span></div>
              <strong class="small" style="display:block;margin-top:4px;">${esc(j.title)}</strong>
              <p class="tiny muted" style="margin-top:2px;">${esc(j.evidence)}</p>
            </div>`).join('')}
        </div>
      </div>` : ''}
    </div>
  `;
}

// MODULE 02: 31-SKILL INTELLIGENCE
function renderModuleSkills(tier1) {
  const skills = tier1.skill_intelligence.skills || [];
  const shown = skillSectionFilter === 'all' ? skills : skills.filter((s) => s.section === skillSectionFilter);
  const measuredCount = skills.filter((s) => s.attempts > 0).length;

  return `
    <div class="stack">
      <div class="glass-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <div class="kpi-label text-purple">31-SKILL MASTERY LABORATORY</div>
            <h3>All ${skills.length} CLAT Skills (${measuredCount} Measured · Click Any Row to Investigate)</h3>
            <p class="tiny muted">Bayesian-shrunk estimates with 95% uncertainty intervals, timed vs untimed, mock vs practice, retention, and marks lost. Zero hidden skills.</p>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            ${['all', 'english', 'legal', 'logical', 'qt', 'gk'].map((sec) => `
              <button type="button" class="ana-pill ${skillSectionFilter === sec ? 'active' : ''}" data-skill-sec="${sec}">${sec === 'all' ? `All (${skills.length})` : sec.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead>
              <tr>
                <th>Skill</th>
                <th>Section</th>
                <th>Bayesian ± CI</th>
                <th>Raw Acc</th>
                <th>✓ / ✗ / —</th>
                <th>Sample / Days</th>
                <th>Timed vs Untimed</th>
                <th>Mock vs Practice</th>
                <th>Retention</th>
                <th>Lost (Opp / Neg)</th>
                <th>Status &amp; Trend</th>
              </tr>
            </thead>
            <tbody>
              ${shown.map((s) => `
                <tr class="clickable-row" data-inspect-skill="${esc(s.skill_key)}">
                  <td><strong>${esc(s.skill_label)}</strong></td>
                  <td><span class="badge badge-cyan tiny">${esc(s.section.toUpperCase())}</span></td>
                  <td class="mono">${s.bayesian_estimate_pct !== null ? `<strong>${s.bayesian_estimate_pct}%</strong> <span class="tiny muted">±${s.confidence_interval}%</span>` : '—'}</td>
                  <td class="mono">${fmtPct(s.raw_accuracy_pct)}</td>
                  <td class="mono tiny"><span class="text-green">${s.correct}</span> / <span class="text-red">${s.wrong}</span> / ${s.skipped}</td>
                  <td class="mono tiny">n=${s.attempts} · ${s.distinct_dates}d</td>
                  <td class="mono tiny">${fmtPct(s.timed_accuracy_pct)} / ${fmtPct(s.untimed_accuracy_pct)}</td>
                  <td class="mono tiny">${fmtPct(s.mock_accuracy_pct)} / ${fmtPct(s.practice_accuracy_pct)}</td>
                  <td class="mono tiny">${fmtPct(s.retention_rate_pct)}</td>
                  <td class="mono tiny text-red">-${s.marks_lost_opp} / -${s.marks_lost_neg}</td>
                  <td><span class="badge ${statusBadgeClass(s.status_label)} tiny">${esc(s.status_label)}</span> <span class="tiny muted">${esc(s.trend)}</span></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 03: ERROR INVESTIGATION & 3-MODE PREPARATION INTELLIGENCE GRAPH
function renderModuleErrors(tier1) {
  const { matrix, graph } = tier1.error_investigation;
  const crossDiscoveries = graph.skill_network?.cross_section_discoveries || [];

  return `
    <div class="stack">
      <!-- Signature Feature: Interactive 3-Mode Preparation Intelligence Graph -->
      <div class="glass-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-purple">SIGNATURE FEATURE · PREPARATION INTELLIGENCE GRAPH</div>
            <h3>Interactive Association &amp; Co-Occurrence Network (Click Any Node to Inspect)</h3>
            <p class="tiny muted">Edges represent <strong>observed co-occurrence / association</strong> in your logs — never unproven causal claims. Dashed purple edges indicate cross-section links.</p>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <button type="button" class="ana-pill ${activeGraphMode === 'error_network' ? 'active' : ''}" data-graph-mode="error_network">1. Error Network</button>
            <button type="button" class="ana-pill ${activeGraphMode === 'skill_network' ? 'active' : ''}" data-graph-mode="skill_network">2. Skill &amp; Cross-Section Network</button>
            <button type="button" class="ana-pill ${activeGraphMode === 'gk_network' ? 'active' : ''}" data-graph-mode="gk_network">3. GK Knowledge Network</button>
          </div>
        </div>
        <div class="intel-graph-box" id="intel-graph-container">
          ${renderIntelligenceGraphSvg(graph, activeGraphMode)}
        </div>
        <div class="row" style="gap:12px;margin-top:8px;flex-wrap:wrap;">
          <span class="tiny"><strong style="color:#e11d48;">●</strong> Error Code</span>
          <span class="tiny"><strong style="color:#d97706;">●</strong> Root Cause</span>
          <span class="tiny"><strong style="color:#4f46e5;">●</strong> CLAT Skill</span>
          <span class="tiny"><strong style="color:#059669;">●</strong> GK Theme</span>
          <span class="tiny"><strong style="color:#0284c7;">●</strong> GK Topic</span>
        </div>
      </div>

      <!-- Cross-Section Weakness Discovery Panel -->
      <div class="glass-card">
        <h3 style="margin-bottom:6px;">Cross-Section Weakness Discovery</h3>
        <p class="tiny muted" style="margin-bottom:10px;">Highlights shared root causes observed across 2+ different CLAT sections.</p>
        ${crossDiscoveries.length ? `
          <div class="grid grid-2" style="gap:10px;">
            ${crossDiscoveries.map((d) => `
              <div class="stepper-card">
                <div class="row-between">
                  <strong>${esc(d.shared_factor)}</strong>
                  <span class="badge badge-purple tiny">${d.sections.map((x) => x.toUpperCase()).join(' + ')}</span>
                </div>
                <p class="tiny muted" style="margin:4px 0;">${esc(d.note)}</p>
                <div class="row" style="gap:4px;flex-wrap:wrap;">
                  ${d.skills.map((sk) => `<span class="badge badge-cyan tiny">${esc(sk.skill_label)} (${sk.count}x)</span>`).join('')}
                </div>
              </div>`).join('')}
          </div>` : '<p class="small muted">No cross-section shared root-cause pattern detected in the active filter window yet.</p>'}
      </div>

      <!-- Clickable Error Investigation Matrix -->
      <div class="glass-card">
        <h3 style="margin-bottom:6px;">Error Investigation Matrix (${matrix.length} Active Codes · Click Row to Inspect)</h3>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Description</th>
                <th>Count</th>
                <th>Neg Penalty (-0.25)</th>
                <th>Opp Cost (-1.25)</th>
                <th>Recurrence</th>
                <th>Sections</th>
                <th>Top Root Cause</th>
                <th>Avg Time</th>
              </tr>
            </thead>
            <tbody>
              ${matrix.length ? matrix.map((e, idx) => `
                <tr class="clickable-row" data-inspect-error-idx="${idx}">
                  <td class="mono"><strong>${esc(e.code)}</strong></td>
                  <td>${esc(e.label)}</td>
                  <td class="mono">${e.occurrences}</td>
                  <td class="mono text-red">-${e.marks_lost_neg}</td>
                  <td class="mono text-red"><strong>-${e.marks_lost_opp}</strong></td>
                  <td class="mono">${e.recurrence_rate_pct}%</td>
                  <td class="tiny">${e.top_sections.map((s) => `${s.key.toUpperCase()}(${s.count})`).join(', ')}</td>
                  <td class="tiny">${esc(e.top_root_causes[0]?.label || '—')}</td>
                  <td class="mono tiny">${e.avg_time_seconds !== null ? `${e.avg_time_seconds}s` : '—'}</td>
                </tr>`).join('') : '<tr><td colspan="9" class="muted">No errors recorded in this filter window.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 04: EXAM EXECUTION
function renderModuleExecution(tier1) {
  const ex = tier1.exam_execution;
  const pacing = tier1.command_overview?.pacing_analysis || [];
  const fvf = ex.first_vs_final;

  return `
    <div class="stack">
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Speed–Accuracy Frontier (By Skill)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Each point is a skill with timed attempts (X = avg seconds, Y = raw accuracy %, bubble size = sample size).</p>
          <div style="height:240px;"><canvas id="t1-speed-scatter"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Time Bucket Accuracy</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Checks whether rushing (&lt;30s) or getting stuck (&gt;120s) lowers accuracy.</p>
          <div style="height:240px;"><canvas id="t1-timebucket-bar"></canvas></div>
        </div>
      </div>

      <div class="grid grid-2" style="gap:12px;">
        <!-- Observed Confidence Matrix (Honest Unrecorded Disclosure) -->
        <div class="glass-card">
          <div class="row-between" style="margin-bottom:6px;">
            <h3>Observed Confidence vs Outcome Matrix</h3>
            <span class="badge badge-gold tiny">${ex.unrecorded_confidence_count} Unrecorded</span>
          </div>
          <p class="tiny muted" style="margin-bottom:10px;">Only includes questions where confidence was explicitly recorded. Missing confidence is NEVER defaulted to Medium.</p>
          <div class="intel-table-wrap">
            <table class="intel-table">
              <thead><tr><th>Confidence</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Accuracy</th></tr></thead>
              <tbody>
                ${ex.observed_confidence_matrix.map((c) => `
                  <tr>
                    <td><strong>${esc(c.level)}</strong></td>
                    <td class="mono text-green">${c.correct}</td>
                    <td class="mono text-red">${c.wrong}</td>
                    <td class="mono">${c.skipped}</td>
                    <td class="mono"><strong>${fmtPct(c.accuracy_pct)}</strong> (n=${c.attempts})</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Difficulty vs Accuracy -->
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Difficulty vs Accuracy</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Performance split by tagged difficulty level.</p>
          <div class="intel-table-wrap">
            <table class="intel-table">
              <thead><tr><th>Difficulty</th><th>Correct / Wrong / Skip</th><th>Accuracy</th><th>Avg Time</th></tr></thead>
              <tbody>
                ${ex.difficulty_vs_accuracy.map((d) => `
                  <tr>
                    <td><strong>${esc(d.label)}</strong></td>
                    <td class="mono tiny">${d.correct} / ${d.wrong} / ${d.skipped}</td>
                    <td class="mono"><strong>${fmtPct(d.accuracy_pct)}</strong> (n=${d.attempts})</td>
                    <td class="mono tiny">${d.avg_seconds !== null ? `${d.avg_seconds}s` : '—'}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="grid grid-3" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Section Time Share vs Question Share</h3>
          ${pacing.length ? pacing.map((p) => `
            <div class="stepper-card" style="margin-bottom:6px;">
              <div class="row-between"><strong>${esc(p.section.toUpperCase())}</strong><span class="mono tiny">${p.avg_seconds}s/Q</span></div>
              <div class="tiny muted">Time Share: <strong>${p.time_share_pct}%</strong> vs Q Share: <strong>${p.question_share_pct}%</strong> (n=${p.timed_questions})</div>
            </div>`).join('') : '<p class="small muted">Add per-question timings to measure time share vs question share.</p>'}
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Question-Order Performance</h3>
          ${ex.question_order.map((o) => `
            <div class="stepper-card" style="margin-bottom:6px;">
              <div class="row-between"><strong>${esc(o.label)}</strong><span class="mono">${fmtPct(o.accuracy_pct)}</span></div>
              <div class="tiny muted">Sample: n=${o.attempts} attempted</div>
            </div>`).join('')}
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">First vs Final Answer Changes</h3>
          ${fvf.recorded > 0 ? `
            <div class="stack" style="gap:6px;">
              <div class="stepper-card tiny">Recorded: <strong class="mono">${fvf.recorded}</strong></div>
              <div class="stepper-card tiny text-green">Changed → Right: <strong class="mono">${fvf.changed_to_right}</strong></div>
              <div class="stepper-card tiny text-red">Changed Right → Wrong: <strong class="mono">${fvf.changed_to_wrong}</strong></div>
            </div>` : '<p class="small muted">No first-selected option changes recorded yet (optional column <code>first_selected_option</code>).</p>'}
        </div>
      </div>
    </div>
  `;
}

// MODULE 05: PASSAGE INTELLIGENCE
function renderModulePassages(tier1) {
  const pi = tier1.passage_intelligence;
  return `
    <div class="stack">
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Within-Passage Position Decay (Q1 → Q5+)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Checks whether accuracy drops on later questions inside a passage.</p>
          <div style="height:220px;"><canvas id="t1-posdecay-bar"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Distractor &amp; Close-Option Intelligence</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Tracks close-option and option-elimination error codes across passages.</p>
          ${pi.distractor_intelligence.length ? `
            <div class="stack" style="gap:6px;">
              ${pi.distractor_intelligence.slice(0, 6).map((d) => `
                <div class="stepper-card row-between">
                  <div><strong class="mono">${esc(d.code)}</strong> <span class="small">${esc(d.label)}</span></div>
                  <span class="badge badge-red mono tiny">${d.count}x (-${d.marks_lost_opp} opp)</span>
                </div>`).join('')}
            </div>` : '<p class="small muted">No close-option distractor error codes tagged yet.</p>'}
        </div>
      </div>

      <div class="glass-card">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <h3>Passage Performance Register (${pi.register.length} Passages · Click Row to Inspect)</h3>
            <p class="tiny muted">Combines passage-tagged questions with ${pi.fingerprints_count} anti-repetition practice fingerprint(s).</p>
          </div>
        </div>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead>
              <tr><th>Passage / Source</th><th>Section</th><th>Words / WPM</th><th>Qs (✓/✗/—)</th><th>Accuracy</th><th>Opp Lost</th><th>Top Errors</th></tr>
            </thead>
            <tbody>
              ${pi.register.length ? pi.register.map((p, idx) => `
                <tr class="clickable-row" data-inspect-passage-idx="${idx}">
                  <td><strong>${esc(p.passage_ref)}</strong>${p.theme ? `<div class="tiny muted">${esc(p.theme)}</div>` : ''}</td>
                  <td><span class="badge badge-cyan tiny">${esc(p.section.toUpperCase())}</span></td>
                  <td class="mono tiny">${p.word_count ? `${p.word_count}w` : '—'} ${p.reading_wpm ? `· ${p.reading_wpm} WPM` : ''}</td>
                  <td class="mono tiny">${p.questions_count} (${p.correct}/${p.wrong}/${p.skipped})</td>
                  <td class="mono"><strong>${fmtPct(p.accuracy_pct)}</strong></td>
                  <td class="mono text-red">-${p.marks_lost_opp}</td>
                  <td class="tiny mono">${p.top_error_codes.map((c) => `${c.code}(${c.count})`).join(', ') || '—'}</td>
                </tr>`).join('') : '<tr><td colspan="7" class="muted">Log passage-tagged questions in Practice Lab or Smart Question Grid to populate the Passage Register.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 06: RETENTION INTELLIGENCE
function renderModuleRetention(tier1) {
  const ret = tier1.retention_intelligence;
  return `
    <div class="stack">
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">REVISION REVIEWS LOGGED</div>
          <div class="kpi-value mono">${ret.total_reviews}</div>
          <p class="tiny muted">Actual spaced-repetition review outcomes.</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">REPEAT MISTAKE AFTER REVISION</div>
          <div class="kpi-value mono text-red">${fmtPct(ret.repeat_after_revision_pct)}</div>
          <p class="tiny muted">From ${ret.revised_error_items_n} error-fix revision item(s).</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">GK RECALL ACCURACY</div>
          <div class="kpi-value mono text-cyan">${fmtPct(ret.gk_recall.recall_accuracy_pct)}</div>
          <p class="tiny muted">${ret.gk_recall.recall_correct}/${ret.gk_recall.recall_attempts} attempts across ${ret.gk_recall.total_items} GK items.</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">OVERDUE GK REVISIONS</div>
          <div class="kpi-value mono text-red">${ret.gk_recall.overdue_count}</div>
          <p class="tiny muted">Current Affairs items past due date.</p>
        </div>
      </div>

      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Actual 1 / 3 / 7 / 14 / 30-Day Retention Curve</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Computed strictly from logged <code>revision_reviews</code> (empty buckets remain blank rather than fabricated).</p>
          <div style="height:230px;"><canvas id="t1-retention-curve"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Forgetting Rate by Skill</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Skills with highest lapse or failed-recall rates.</p>
          <div class="intel-table-wrap">
            <table class="intel-table">
              <thead><tr><th>Skill</th><th>Reviews</th><th>Forgetting %</th><th>Lapses</th></tr></thead>
              <tbody>
                ${ret.forgetting_by_skill.length ? ret.forgetting_by_skill.slice(0, 8).map((f) => `
                  <tr>
                    <td><strong>${esc(f.skill_label)}</strong></td>
                    <td class="mono">${f.total}</td>
                    <td class="mono text-red">${fmtPct(f.forgetting_rate_pct)}</td>
                    <td class="mono">${f.lapses}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="muted">Complete spaced-repetition reviews to measure skill forgetting rates.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="glass-card">
        <h3 style="margin-bottom:8px;">Revision Effectiveness Register (${ret.register.length} Cards)</h3>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead><tr><th>Section</th><th>Skill</th><th>Prompt</th><th>Due Date</th><th>Interval / Ease</th><th>Reviews / Recall</th><th>Lapses</th></tr></thead>
            <tbody>
              ${ret.register.length ? ret.register.slice(0, 35).map((r) => `
                <tr>
                  <td><span class="badge badge-cyan tiny">${esc(r.section.toUpperCase())}</span></td>
                  <td class="tiny">${esc(r.skill_label)}</td>
                  <td class="tiny">${esc(r.prompt)}</td>
                  <td class="mono tiny ${r.is_overdue ? 'text-red' : ''}">${esc(r.due_date || '—')}${r.is_overdue ? ' (Overdue)' : ''}</td>
                  <td class="mono tiny">${r.interval_days}d · EF ${r.ease_factor}</td>
                  <td class="mono tiny">${r.reviews_n} · ${fmtPct(r.recall_pct)}</td>
                  <td class="mono tiny ${r.lapses >= 2 ? 'text-red' : ''}">${r.lapses}</td>
                </tr>`).join('') : '<tr><td colspan="7" class="muted">No active revision cards in this filter window.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 07: STUDY ROI & OPTIONAL TIMER
function renderModuleRoi(tier1, state) {
  const roi = tier1.study_roi;
  const heatmap = state.analytics?.consistency?.calendar_heatmap || [];
  const mins = String(Math.floor(timerState.elapsedSec / 60)).padStart(2, '0');
  const secs = String(timerState.elapsedSec % 60).padStart(2, '0');

  return `
    <div class="stack">
      <!-- Optional Study Timer Widget -->
      <div class="glass-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;">
          <div>
            <div class="kpi-label text-cyan">OPTIONAL STUDY ROI TIMER</div>
            <h3>Track Live Study Blocks &amp; Time-of-Day Effectiveness</h3>
            <p class="tiny muted">${roi.timer_sessions_count} timer block(s) logged (${roi.timer_total_minutes} min total).</p>
          </div>
          <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="timer-section" style="padding:6px 8px;border-radius:8px;font-size:0.82rem;">
              <option value="english">English</option>
              <option value="legal">Legal Reasoning</option>
              <option value="logical">Logical Reasoning</option>
              <option value="qt">QT</option>
              <option value="gk">Current Affairs &amp; GK</option>
              <option value="general">General / Revision</option>
            </select>
            <span id="timer-display" class="mono" style="font-size:20px;font-weight:800;color:#4f46e5;min-width:66px;text-align:center;">${mins}:${secs}</span>
            <button type="button" class="btn btn-primary btn-sm" id="timer-start-btn">${timerState.running ? 'Pause' : 'Start Timer'}</button>
            <button type="button" class="btn btn-outline btn-sm" id="timer-save-btn">Stop &amp; Save</button>
          </div>
        </div>
      </div>

      <!-- Delayed Observational Chain -->
      <div class="glass-card">
        <h3 style="margin-bottom:4px;">Study-to-Mock Progression Checkpoints</h3>
        <p class="tiny muted" style="margin-bottom:10px;">${esc(roi.delayed_chain.disclaimer)}</p>
        <div class="grid grid-4" style="gap:10px;">
          ${roi.delayed_chain.stages.map((st) => `
            <div class="stepper-card">
              <div class="tiny muted" style="font-weight:700;">${esc(st.stage)}</div>
              <div class="mono" style="font-size:18px;font-weight:800;margin:4px 0;color:#1e1b4b;">${esc(st.value)}</div>
              <div class="tiny muted">${esc(st.sample)}</div>
            </div>`).join('')}
        </div>
      </div>

      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Time-of-Day Effectiveness (IST)</h3>
          <div style="height:220px;"><canvas id="t1-tod-chart"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Planned vs Completed Tasks</h3>
          <div class="grid grid-2" style="gap:8px;margin-top:8px;">
            <div class="stepper-card"><div class="tiny muted">Completion Rate</div><div class="mono" style="font-size:20px;font-weight:800;color:#059669;">${fmtPct(roi.planned_vs_completed.completion_rate_pct)}</div></div>
            <div class="stepper-card"><div class="tiny muted">Completed / Total</div><div class="mono" style="font-size:20px;font-weight:800;">${roi.planned_vs_completed.completed} / ${roi.planned_vs_completed.total}</div></div>
            <div class="stepper-card"><div class="tiny muted">Pending</div><div class="mono">${roi.planned_vs_completed.pending}</div></div>
            <div class="stepper-card"><div class="tiny muted">Skipped</div><div class="mono">${roi.planned_vs_completed.skipped}</div></div>
          </div>
        </div>
      </div>

      <div class="glass-card">
        <h3 style="margin-bottom:6px;">90-Day Study Volume Heatmap</h3>
        <div class="heatmap-grid" style="margin-top:8px;">
          ${heatmap.map((h) => {
            const q = Number(h.questions || 0);
            const lvl = q === 0 ? '' : q < 15 ? 'lvl-1' : q < 35 ? 'lvl-2' : q < 60 ? 'lvl-3' : 'lvl-4';
            return `<div class="heatmap-cell ${lvl}" title="${esc(h.date)}: ${q} Qs"></div>`;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

// MODULE 08: MOCK INTELLIGENCE
function renderModuleMocks(tier1) {
  const mi = tier1.mock_intelligence;
  const wf = mi.waterfall;
  return `
    <div class="stack">
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">COMPARABLE MOCKS</div>
          <div class="kpi-value mono">${mi.comparable_count}</div>
          <p class="tiny muted">${esc(mi.comparable_type || 'none')} · ${mi.excluded_count} excluded (non-comparable)</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">SCORE VOLATILITY (SD)</div>
          <div class="kpi-value mono">${mi.volatility.sd !== null ? `±${mi.volatility.sd}` : '—'}</div>
          <p class="tiny muted">${esc(mi.volatility.label)}</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">AVG NEGATIVE PENALTY (-0.25)</div>
          <div class="kpi-value mono text-red">-${wf.negative_penalty_marks}</div>
          <p class="tiny muted">Direct wrong-answer deduction per comparable mock.</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">AVG OPPORTUNITY COST (+1.25)</div>
          <div class="kpi-value mono text-red">-${wf.missed_opportunity_marks}</div>
          <p class="tiny muted">Total swing (+1 missed &amp; -0.25 penalty) per comparable mock.</p>
        </div>
      </div>

      ${mi.limitations.length ? `<div class="glass-card" style="border-left:4px solid #d97706;"><strong class="small">Comparability Guardrail Active:</strong> <span class="small muted">${esc(mi.limitations.join(' '))}</span></div>` : ''}

      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Comparable Mock Trajectory &amp; 3-Mock Rolling Avg</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Strictly isolates identical mock type, blueprint, mark scale, and section structure.</p>
          <div style="height:240px;"><canvas id="t1-mock-traj"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Score Decomposition Waterfall (Avg Comparable Mock)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Distinguishes Gross Correct (+1.0), Negative Penalty (-0.25), Missed Opportunity (-1.25), and Net Score.</p>
          <div style="height:240px;"><canvas id="t1-waterfall-bar"></canvas></div>
        </div>
      </div>

      <div class="glass-card">
        <h3 style="margin-bottom:8px;">Mock Comparison Ledger (${mi.ledger.length} Total · Click Any Mock for Autopsy)</h3>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead>
              <tr><th>Mock</th><th>Date</th><th>Type / Provider</th><th>Net / Max</th><th>Accuracy</th><th>Attempt %</th><th>Neg / Opp Cost</th><th>Comparability</th></tr>
            </thead>
            <tbody>
              ${mi.ledger.length ? mi.ledger.map((m, idx) => `
                <tr class="clickable-row" data-inspect-mock-idx="${idx}">
                  <td><strong>${esc(m.name)}</strong></td>
                  <td class="mono tiny">${esc(m.mock_date)}</td>
                  <td class="tiny">${esc(m.mock_type.toUpperCase())} · ${esc(m.provider)}</td>
                  <td class="mono"><strong>${m.net_score}</strong>/${m.max_marks}</td>
                  <td class="mono">${m.accuracy}%</td>
                  <td class="mono">${m.attempt_rate}%</td>
                  <td class="mono tiny text-red">-${m.negative_marks} / -${m.opportunity_cost}</td>
                  <td><span class="badge ${m.is_comparable ? 'badge-green' : 'badge-gold'} tiny">${m.is_comparable ? 'Comparable' : 'Excluded'}</span></td>
                </tr>`).join('') : '<tr><td colspan="8" class="muted">No mocks recorded yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 09: READINESS FORECAST, INTERVENTIONS, EVIDENCE INTEGRITY & QUESTION LEDGER
function renderModuleReadiness(tier1, state) {
  const re = tier1.readiness_and_experiments;
  const ei = re.evidence_integrity;
  const pos = Number(tier1.marking_scheme?.positive ?? 1);
  const neg = Number(tier1.marking_scheme?.negative ?? 0.25);
  const base = Number(re.baseline_mock_avg ?? 0);

  return `
    <div class="stack">
      <!-- Advanced What-If Simulator (Zero Fabricated AIR) -->
      <div class="glass-card">
        <div class="kpi-label text-purple">MARKING-SCHEME WHAT-IF SIMULATOR (NO FABRICATED AIR)</div>
        <h3 style="margin-bottom:4px;">Conservative / Expected / Optimistic Score Projection</h3>
        <p class="tiny muted" style="margin-bottom:10px;">${esc(re.disclaimer)} Baseline: <strong>${re.baseline_mock_avg !== null ? `${re.baseline_mock_avg}` : 'No comparable mock yet'}</strong> (Target: ${re.target_score}).</p>
        <div class="grid grid-3" style="gap:10px;align-items:end;">
          <div>
            <label class="tiny muted">Extra Correct Answers (+${pos} each)</label>
            <input type="number" id="t1-sim-ec" min="0" max="50" value="6" />
          </div>
          <div>
            <label class="tiny muted">Wrong Answers Avoided / Skipped (+${neg} each)</label>
            <input type="number" id="t1-sim-cw" min="0" max="50" value="4" />
          </div>
          <div class="stepper-card" style="background:#eef2ff;">
            <div class="tiny muted">Projected Bands (Conservative / Expected / Optimistic)</div>
            <div id="t1-sim-bands" class="mono" style="font-size:15px;font-weight:800;color:#4338ca;margin-top:2px;">
              ${(base + (6 * pos + 4 * neg) * 0.65).toFixed(2)} / ${(base + (6 * pos + 4 * neg)).toFixed(2)} / ${(base + (6 * pos + 4 * neg) * 1.2).toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      <!-- Personal Intervention Experiments Tracker -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <div>
            <div class="kpi-label text-cyan">PERSONAL INTERVENTION EXPERIMENTS</div>
            <h3>Hypothesis &amp; Action Tracker (${re.interventions.length})</h3>
            <p class="tiny muted">Test one preparation change at a time and track baseline vs live metric.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="t1-new-iv-btn">+ New Experiment</button>
        </div>
        <form id="t1-iv-form" class="hidden stepper-card" style="margin-bottom:12px;background:#f8fafc;">
          <div class="grid grid-3" style="gap:8px;">
            <input type="text" id="iv-title" placeholder="Experiment title (e.g., 3-sec pause on CR weaken)" required />
            <select id="iv-target-type">
              <option value="skill">Target: Skill</option>
              <option value="error_code">Target: Error Code</option>
              <option value="section">Target: Section</option>
              <option value="execution">Target: Execution</option>
            </select>
            <input type="text" id="iv-target-key" placeholder="Target key (optional, e.g., lr_weaken or LR03)" />
          </div>
          <div class="grid grid-2" style="gap:8px;margin-top:8px;">
            <input type="text" id="iv-hypothesis" placeholder="Hypothesis: what do you expect to change?" />
            <input type="text" id="iv-action" placeholder="Action plan for next 7 days" />
          </div>
          <div class="row" style="gap:8px;margin-top:8px;">
            <input type="number" step="0.1" id="iv-baseline" placeholder="Baseline metric (optional)" style="max-width:180px;" />
            <input type="number" step="0.1" id="iv-target-metric" placeholder="Target metric (optional)" style="max-width:180px;" />
            <button type="submit" class="btn btn-primary btn-sm">Save Experiment</button>
          </div>
        </form>
        <div class="stack" style="gap:8px;">
          ${re.interventions.length ? re.interventions.map((iv) => `
            <div class="stepper-card">
              <div class="row-between" style="flex-wrap:wrap;gap:6px;">
                <div>
                  <strong>${esc(iv.title)}</strong>
                  <span class="badge ${statusBadgeClass(iv.status)} tiny" style="margin-left:6px;">${esc(iv.status)}</span>
                  <div class="tiny muted">${esc(iv.hypothesis || iv.action_plan || '')}</div>
                </div>
                <div class="row" style="gap:6px;align-items:center;">
                  <span class="mono tiny">Base: ${fmtNum(iv.baseline_metric)} → Live: ${fmtNum(iv.live_metric)} (n=${iv.live_sample_size || 0})</span>
                  <select class="iv-status-sel" data-iv-id="${esc(iv.id)}" style="font-size:0.75rem;padding:3px 6px;">
                    ${['active', 'completed', 'inconclusive', 'abandoned'].map((st) => `<option value="${st}" ${iv.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                  <button type="button" class="link-btn tiny text-red" data-del-iv="${esc(iv.id)}">Delete</button>
                </div>
              </div>
            </div>`).join('') : '<p class="small muted">No intervention experiments logged yet. Start one to measure whether a study change actually improves your accuracy.</p>'}
        </div>
      </div>

      <!-- Evidence & Data Integrity Register -->
      <div class="glass-card">
        <h3 style="margin-bottom:8px;">Evidence &amp; Data Integrity Register</h3>
        <div class="grid grid-4" style="gap:8px;">
          <div class="stepper-card"><div class="tiny muted">Verified / Total Qs</div><div class="mono" style="font-weight:800;">${ei.verified_questions} / ${ei.total_questions}</div></div>
          <div class="stepper-card"><div class="tiny muted">Unrecorded Confidence</div><div class="mono" style="font-weight:800;">${ei.unrecorded_confidence_questions}</div></div>
          <div class="stepper-card"><div class="tiny muted">Untagged Skill Qs</div><div class="mono" style="font-weight:800;">${ei.untagged_skill_questions}</div></div>
          <div class="stepper-card"><div class="tiny muted">Missing Time Qs</div><div class="mono" style="font-weight:800;">${ei.missing_time_questions}</div></div>
          <div class="stepper-card"><div class="tiny muted">Evidenced Skills</div><div class="mono" style="font-weight:800;">${ei.evidenced_skills_count} / ${ei.total_skills_catalog}</div></div>
          <div class="stepper-card"><div class="tiny muted">Aggregate-Only Mocks</div><div class="mono" style="font-weight:800;">${ei.aggregate_only_mocks}</div></div>
          <div class="stepper-card"><div class="tiny muted">Excluded Mocks</div><div class="mono" style="font-weight:800;">${ei.excluded_mocks}</div></div>
          <div class="stepper-card"><div class="tiny muted">Revision Reviews</div><div class="mono" style="font-weight:800;">${ei.revision_reviews_count}</div></div>
        </div>
      </div>

      <!-- Complete Clickable Question Ledger -->
      <div class="glass-card">
        <h3 style="margin-bottom:8px;">Complete Question Ledger (${re.question_ledger.length} Shown · Click Row to Inspect)</h3>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead><tr><th>Date</th><th>Source</th><th>Q#</th><th>Section</th><th>Skill</th><th>Outcome</th><th>Confidence</th><th>Time</th><th>Error</th></tr></thead>
            <tbody>
              ${re.question_ledger.length ? re.question_ledger.slice(0, 60).map((q, idx) => `
                <tr class="clickable-row" data-inspect-q-idx="${idx}">
                  <td class="mono tiny">${esc(q.logged_date)}</td>
                  <td class="tiny">${esc(q.source_name)}</td>
                  <td class="mono tiny">Q${q.question_number || '?'}</td>
                  <td><span class="badge badge-cyan tiny">${esc(q.section.toUpperCase())}</span></td>
                  <td class="tiny">${esc(q.skill_label)}</td>
                  <td><span class="badge ${q.outcome === 'correct' ? 'badge-green' : q.outcome === 'wrong' ? 'badge-red' : 'badge-gold'} tiny">${esc(q.outcome)}</span></td>
                  <td class="tiny">${esc(q.confidence_level)}</td>
                  <td class="mono tiny">${q.time_seconds ? `${q.time_seconds}s` : '—'}</td>
                  <td class="mono tiny text-red">${esc(q.primary_error_code || '—')}</td>
                </tr>`).join('') : '<tr><td colspan="9" class="muted">No questions match the current filter.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderAnalytics(root, state, app, subModule = 'overview') {
  const tier1 = (hasActiveFilters() && filteredTier1Cache) ? filteredTier1Cache : state.analytics?.tier1;
  if (!tier1) {
    root.innerHTML = `<div class="glass-card"><p class="small muted">Analytics data is loading. Please refresh.</p></div>`;
    return;
  }

  let moduleHtml = '';
  if (subModule === 'overview') moduleHtml = renderModuleOverview(tier1, state);
  else if (subModule === 'skills') moduleHtml = renderModuleSkills(tier1);
  else if (subModule === 'errors') moduleHtml = renderModuleErrors(tier1);
  else if (subModule === 'execution') moduleHtml = renderModuleExecution(tier1);
  else if (subModule === 'passages') moduleHtml = renderModulePassages(tier1);
  else if (subModule === 'retention') moduleHtml = renderModuleRetention(tier1);
  else if (subModule === 'roi') moduleHtml = renderModuleRoi(tier1, state);
  else if (subModule === 'mocks') moduleHtml = renderModuleMocks(tier1);
  else moduleHtml = renderModuleReadiness(tier1, state);

  root.innerHTML = `
    <div class="stack">
      <div class="ana-subnav-pills">
        ${SUB_MODULES.map((m) => `<button type="button" class="ana-pill ${subModule === m.id ? 'active' : ''}" data-ana-nav="${esc(m.route)}">${esc(m.label)}</button>`).join('')}
      </div>
      ${renderGlobalFilterBar(tier1, state.skill_taxonomy || [])}
      ${moduleHtml}
    </div>
  `;

  // Sub-nav pill clicks
  root.querySelectorAll('[data-ana-nav]').forEach((btn) => {
    btn.addEventListener('click', () => app.navigate(btn.dataset.anaNav));
  });

  // Global Filter Bar handlers
  document.getElementById('gf-apply-btn')?.addEventListener('click', async () => {
    activeFilters = {
      date_from: document.getElementById('gf-from')?.value || '',
      date_to: document.getElementById('gf-to')?.value || '',
      section: document.getElementById('gf-section')?.value || 'all',
      skill_key: document.getElementById('gf-skill')?.value || 'all',
      source_mode: document.getElementById('gf-source')?.value || 'all',
      provider: document.getElementById('gf-provider')?.value || 'all',
      difficulty: document.getElementById('gf-diff')?.value || 'all',
      timed_mode: document.getElementById('gf-timed')?.value || 'all',
      verified_only: Boolean(document.getElementById('gf-verified')?.checked)
    };
    try {
      const res = await apiFetch('/api/analytics/investigate', { method: 'POST', body: { filters: activeFilters } });
      filteredTier1Cache = res.tier1;
      renderAnalytics(root, state, app, subModule);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('gf-reset-btn')?.addEventListener('click', () => {
    activeFilters = { date_from: '', date_to: '', section: 'all', skill_key: 'all', source_mode: 'all', provider: 'all', difficulty: 'all', timed_mode: 'all', verified_only: false };
    filteredTier1Cache = null;
    renderAnalytics(root, state, app, subModule);
  });

  // Render charts & module-specific click handlers
  if (subModule === 'overview') {
    renderSectionBalanceChart('t1-balance-chart', state.daily_logs || [], state.blueprint);
    root.querySelectorAll('[data-detector-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const d = tier1.command_overview.detectors[Number(el.dataset.detectorIdx)];
        if (!d) return;
        app.openModal(`Investigation: ${d.title}`, `
          <div class="stack" style="gap:10px;">
            <div class="row" style="gap:8px;flex-wrap:wrap;">
              <span class="badge ${statusBadgeClass(d.status)}">${esc(d.strength)} Evidence</span>
              <span class="badge badge-purple">${esc(d.lifecycle_status)}</span>
              <span class="badge badge-cyan">Sample Size: n=${d.sample_size}</span>
              <span class="tiny muted">Dates: ${esc(d.observation_dates)}</span>
            </div>
            <p class="small">${esc(d.summary)}</p>
            <div class="stepper-card">
              <strong class="tiny">HOW TO CONFIRM OR DISPROVE</strong>
              <p class="small muted" style="margin-top:4px;">${esc(d.confirm_or_disprove)}</p>
            </div>
            ${d.supporting_items?.length ? `
              <div>
                <strong class="tiny">SUPPORTING EVIDENCE (${d.supporting_items.length})</strong>
                <div class="stack" style="gap:4px;margin-top:6px;">
                  ${d.supporting_items.map((it) => `<div class="stepper-card tiny row-between"><span>${esc(it.label)}</span><span class="mono muted">${esc(it.date || '')}</span></div>`).join('')}
                </div>
              </div>` : ''}
          </div>
        `);
      });
    });
  }

  if (subModule === 'skills') {
    root.querySelectorAll('[data-skill-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        skillSectionFilter = btn.dataset.skillSec;
        renderAnalytics(root, state, app, subModule);
      });
    });
    root.querySelectorAll('[data-inspect-skill]').forEach((row) => {
      row.addEventListener('click', () => {
        const sk = tier1.skill_intelligence.skills.find((x) => x.skill_key === row.dataset.inspectSkill);
        if (!sk) return;
        app.openModal(`Skill Investigation: ${sk.skill_label}`, `
          <div class="stack" style="gap:10px;">
            <div class="grid grid-3" style="gap:8px;">
              <div class="stepper-card"><div class="tiny muted">Bayesian Estimate</div><div class="mono" style="font-size:18px;font-weight:800;">${fmtPct(sk.bayesian_estimate_pct)} ±${sk.confidence_interval}%</div></div>
              <div class="stepper-card"><div class="tiny muted">Raw Accuracy</div><div class="mono" style="font-size:18px;font-weight:800;">${fmtPct(sk.raw_accuracy_pct)} (n=${sk.attempts})</div></div>
              <div class="stepper-card"><div class="tiny muted">Difficulty-Adjusted</div><div class="mono" style="font-size:18px;font-weight:800;">${fmtPct(sk.difficulty_adjusted_pct)}</div></div>
            </div>
            <div class="grid grid-2" style="gap:8px;">
              <div class="stepper-card tiny">Timed: <strong>${fmtPct(sk.timed_accuracy_pct)}</strong> (n=${sk.timed_n}) · Untimed: <strong>${fmtPct(sk.untimed_accuracy_pct)}</strong> (n=${sk.untimed_n})</div>
              <div class="stepper-card tiny">Mock: <strong>${fmtPct(sk.mock_accuracy_pct)}</strong> (n=${sk.mock_n}) · Practice: <strong>${fmtPct(sk.practice_accuracy_pct)}</strong> (n=${sk.practice_n})</div>
            </div>
            <div class="stepper-card tiny">Top Error Codes: ${sk.top_error_codes.length ? sk.top_error_codes.map((e) => `<strong>${esc(e.code)}</strong> (${e.count}x)`).join(' · ') : 'None tagged yet'}</div>
            <div class="stepper-card tiny">Marks Lost: <strong class="text-red">-${sk.marks_lost_opp} opp</strong> (<strong class="text-red">-${sk.marks_lost_neg} neg penalty</strong>) · Avg Time: ${sk.avg_time_seconds ? `${sk.avg_time_seconds}s` : '—'}</div>
          </div>
        `);
      });
    });
  }

  if (subModule === 'errors') {
    root.querySelectorAll('[data-graph-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGraphMode = btn.dataset.graphMode;
        renderAnalytics(root, state, app, subModule);
      });
    });
    const activeNodes = (tier1.error_investigation.graph?.[activeGraphMode]?.nodes || []).slice(0, 22);
    const activeEdges = tier1.error_investigation.graph?.[activeGraphMode]?.edges || [];
    root.querySelectorAll('[data-graph-node-idx]').forEach((g) => {
      g.addEventListener('click', () => {
        const node = activeNodes[Number(g.dataset.graphNodeIdx)];
        if (!node) return;
        const connected = activeEdges.filter((e) => e.source === node.id || e.target === node.id);
        app.openModal(`Graph Node: ${node.full_label || node.label}`, `
          <div class="stack" style="gap:10px;">
            <div class="row" style="gap:8px;flex-wrap:wrap;">
              <span class="badge badge-purple">${esc(node.kind)}</span>
              <span class="badge badge-cyan">Sample Size: n=${node.sample_size || node.weight}</span>
              ${node.marks_lost_opp ? `<span class="badge badge-red">-${node.marks_lost_opp} opp marks</span>` : ''}
            </div>
            <p class="tiny muted"><strong>Association Note:</strong> Connected edges below show observed co-occurrence in your records, not proven causation.</p>
            <div class="stack" style="gap:6px;">
              ${connected.length ? connected.map((e) => `<div class="stepper-card tiny"><strong>${esc(e.relation)}</strong> (n=${e.weight}) · ${esc(e.source === node.id ? e.target : e.source)}</div>`).join('') : '<p class="small muted">No connected edges for this node yet.</p>'}
            </div>
          </div>
        `);
      });
    });
    root.querySelectorAll('[data-inspect-error-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const e = tier1.error_investigation.matrix[Number(row.dataset.inspectErrorIdx)];
        if (!e) return;
        app.openModal(`Error Investigation: ${e.code}`, `
          <div class="stack" style="gap:8px;">
            <p class="small"><strong>${esc(e.label)}</strong></p>
            <div class="stepper-card tiny">Occurrences: <strong>${e.occurrences}</strong> · Recurrence: <strong>${e.recurrence_rate_pct}%</strong> · Neg Penalty: <strong class="text-red">-${e.marks_lost_neg}</strong> · Opp Cost: <strong class="text-red">-${e.marks_lost_opp}</strong></div>
            <div class="stepper-card tiny">Root Causes: ${e.top_root_causes.map((r) => `${esc(r.label)} (${r.count}x)`).join(', ') || 'None tagged'}</div>
            <div class="stepper-card tiny">Linked Skills: ${e.top_skills.map((s) => `${esc(s.label)} (${s.count}x)`).join(', ') || 'None tagged'}</div>
          </div>
        `);
      });
    });
  }

  if (subModule === 'execution') {
    const ex = tier1.exam_execution;
    renderScatterChart('t1-speed-scatter', ex.skill_speed_scatter);
    renderGroupedBarChart(
      't1-timebucket-bar',
      ex.speed_frontier.map((b) => `${b.bucket} (n=${b.attempts})`),
      [{ label: 'Accuracy %', data: ex.speed_frontier.map((b) => b.accuracy_pct ?? 0), backgroundColor: '#4f46e5', borderRadius: 6 }],
      { maxY: 100 }
    );
  }

  if (subModule === 'passages') {
    const pi = tier1.passage_intelligence;
    renderGroupedBarChart(
      't1-posdecay-bar',
      pi.position_decay.map((p) => `${p.position} (n=${p.attempts})`),
      [{ label: 'Accuracy %', data: pi.position_decay.map((p) => p.accuracy_pct ?? 0), backgroundColor: '#0284c7', borderRadius: 6 }],
      { maxY: 100 }
    );
    root.querySelectorAll('[data-inspect-passage-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const p = pi.register[Number(row.dataset.inspectPassageIdx)];
        if (!p) return;
        app.openModal(`Passage Investigation: ${p.passage_ref}`, `
          <div class="stack" style="gap:8px;">
            <div class="stepper-card tiny">Section: <strong>${esc(p.section.toUpperCase())}</strong> · Accuracy: <strong>${fmtPct(p.accuracy_pct)}</strong> · Opp Lost: <strong class="text-red">-${p.marks_lost_opp}</strong></div>
            <div class="stepper-card tiny">Word Count: ${p.word_count || '—'} · Reading Speed: ${p.reading_wpm ? `${p.reading_wpm} WPM` : '—'} · Avg Q Time: ${p.avg_q_seconds ? `${p.avg_q_seconds}s` : '—'}</div>
            <div class="stepper-card tiny">Top Error Codes: ${p.top_error_codes.map((c) => `${c.code} (${c.count}x)`).join(', ') || 'None'}</div>
          </div>
        `);
      });
    });
  }

  if (subModule === 'retention') {
    const rc = tier1.retention_intelligence.retention_curve;
    renderMultiLineChart(
      't1-retention-curve',
      rc.map((b) => `${b.label} (n=${b.reviews})`),
      [{ label: 'Observed Retention %', data: rc.map((b) => b.retention_pct), borderColor: '#059669', backgroundColor: 'rgba(5,150,105,0.14)', fill: true, spanGaps: true, tension: 0.3 }],
      { minY: 0, maxY: 100 }
    );
  }

  if (subModule === 'roi') {
    const tod = tier1.study_roi.time_of_day;
    renderGroupedBarChart(
      't1-tod-chart',
      tod.map((t) => t.label),
      [
        { label: 'Study Minutes', data: tod.map((t) => t.minutes), backgroundColor: '#6366f1', borderRadius: 6 },
        { label: 'Accuracy %', data: tod.map((t) => t.accuracy_pct ?? 0), backgroundColor: '#10b981', borderRadius: 6 }
      ]
    );
    const updateTimerText = () => {
      const el = document.getElementById('timer-display');
      if (!el) return;
      el.textContent = `${String(Math.floor(timerState.elapsedSec / 60)).padStart(2, '0')}:${String(timerState.elapsedSec % 60).padStart(2, '0')}`;
    };
    document.getElementById('timer-start-btn')?.addEventListener('click', () => {
      if (timerState.running) {
        clearInterval(timerState.intervalId);
        timerState.running = false;
      } else {
        if (!timerState.startedAt) timerState.startedAt = new Date().toISOString();
        timerState.running = true;
        timerState.intervalId = setInterval(() => {
          timerState.elapsedSec++;
          updateTimerText();
        }, 1000);
      }
      renderAnalytics(root, state, app, subModule);
    });
    document.getElementById('timer-save-btn')?.addEventListener('click', async () => {
      if (timerState.intervalId) clearInterval(timerState.intervalId);
      const sec = timerState.elapsedSec;
      const startedAt = timerState.startedAt || new Date(Date.now() - Math.max(1, sec) * 1000).toISOString();
      timerState = { running: false, startedAt: null, elapsedSec: 0, intervalId: null };
      if (sec < 5) {
        app.toast('Run the timer for at least 5 seconds before saving.', 'info');
        renderAnalytics(root, state, app, subModule);
        return;
      }
      try {
        await apiFetch('/api/analytics/timer-sessions', {
          method: 'POST',
          body: { section: document.getElementById('timer-section')?.value || 'general', duration_seconds: sec, started_at: startedAt }
        });
        app.toast(`Saved ${Math.round(sec / 60)}m study block!`, 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  }

  if (subModule === 'mocks') {
    const mi = tier1.mock_intelligence;
    renderTrajectoryChart('t1-mock-traj', mi.comparable_mocks, { rollingAvg: mi.rolling_avg, alreadyComparable: true });
    renderGroupedBarChart(
      't1-waterfall-bar',
      ['Gross Correct (+1)', 'Neg Penalty (-0.25)', 'Opp Cost (-1.25)', 'Net Score'],
      [{
        label: 'Marks (Avg Comparable Mock)',
        data: [mi.waterfall.gross_correct_marks, -mi.waterfall.negative_penalty_marks, -mi.waterfall.missed_opportunity_marks, mi.waterfall.net_score ?? 0],
        backgroundColor: ['#059669', '#f59e0b', '#e11d48', '#4f46e5'],
        borderRadius: 6
      }]
    );
    root.querySelectorAll('[data-inspect-mock-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const m = mi.ledger[Number(row.dataset.inspectMockIdx)];
        if (!m) return;
        app.openModal(`Mock Autopsy: ${m.name}`, `
          <div class="stack" style="gap:8px;">
            <div class="stepper-card tiny">Score: <strong>${m.net_score}/${m.max_marks}</strong> · Accuracy: <strong>${m.accuracy}%</strong> · Attempt Rate: <strong>${m.attempt_rate}%</strong></div>
            <div class="stepper-card tiny">Delta vs Prev Comparable: <strong>${m.autopsy.delta_vs_prev !== null ? `${m.autopsy.delta_vs_prev >= 0 ? '+' : ''}${m.autopsy.delta_vs_prev} vs ${esc(m.autopsy.prev_mock_name)}` : 'First comparable mock'}</strong></div>
            <div class="stepper-card tiny">Negative Penalty (-0.25): <strong class="text-red">-${m.negative_marks}</strong> · Total Opportunity Cost (-1.25): <strong class="text-red">-${m.opportunity_cost}</strong></div>
            <div class="stepper-card tiny"><strong>Strategic Flags:</strong><ul style="margin:4px 0 0 16px;">${(m.autopsy.strategic_flags || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>
          </div>
        `);
      });
    });
  }

  if (subModule === 'readiness') {
    const pos = Number(tier1.marking_scheme?.positive ?? 1);
    const neg = Number(tier1.marking_scheme?.negative ?? 0.25);
    const base = Number(tier1.readiness_and_experiments.baseline_mock_avg ?? 0);
    const updateSim = () => {
      const ec = Math.max(0, Number(document.getElementById('t1-sim-ec')?.value || 0));
      const cw = Math.max(0, Number(document.getElementById('t1-sim-cw')?.value || 0));
      const gain = ec * pos + cw * neg;
      const el = document.getElementById('t1-sim-bands');
      if (el) el.textContent = `${(base + gain * 0.65).toFixed(2)} / ${(base + gain).toFixed(2)} / ${(base + gain * 1.2).toFixed(2)}`;
    };
    document.getElementById('t1-sim-ec')?.addEventListener('input', updateSim);
    document.getElementById('t1-sim-cw')?.addEventListener('input', updateSim);

    document.getElementById('t1-new-iv-btn')?.addEventListener('click', () => {
      document.getElementById('t1-iv-form')?.classList.toggle('hidden');
    });
    document.getElementById('t1-iv-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        await apiFetch('/api/analytics/interventions', {
          method: 'POST',
          body: {
            title: document.getElementById('iv-title')?.value,
            target_type: document.getElementById('iv-target-type')?.value,
            target_key: document.getElementById('iv-target-key')?.value,
            hypothesis: document.getElementById('iv-hypothesis')?.value,
            action_plan: document.getElementById('iv-action')?.value,
            baseline_metric: document.getElementById('iv-baseline')?.value,
            target_metric: document.getElementById('iv-target-metric')?.value
          }
        });
        app.toast('Experiment created!', 'gold');
        await app.refreshState(true, { fresh: true });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
    root.querySelectorAll('.iv-status-sel').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await apiFetch(`/api/analytics/interventions/${sel.dataset.ivId}`, { method: 'PATCH', body: { status: sel.value } });
          app.toast('Experiment status updated.', 'info');
          await app.refreshState(true, { fresh: true });
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
    root.querySelectorAll('[data-del-iv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/analytics/interventions/${btn.dataset.delIv}`, { method: 'DELETE' });
          app.toast('Experiment removed.', 'info');
          await app.refreshState(true, { fresh: true });
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
    root.querySelectorAll('[data-inspect-q-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const q = tier1.readiness_and_experiments.question_ledger[Number(row.dataset.inspectQIdx)];
        if (!q) return;
        app.openModal(`Question Inspection · Q${q.question_number || '?'} (${q.section.toUpperCase()})`, `
          <div class="stack" style="gap:8px;">
            <div class="stepper-card tiny">Date: <strong>${esc(q.logged_date)}</strong> · Source: <strong>${esc(q.source_name)}</strong> · Outcome: <strong>${esc(q.outcome)}</strong></div>
            <div class="stepper-card tiny">Skill: <strong>${esc(q.skill_label)}</strong> · Difficulty: <strong>${esc(q.difficulty_level)}</strong> · Confidence: <strong>${esc(q.confidence_level)}</strong></div>
            <div class="stepper-card tiny">Passage Ref: ${esc(q.passage_ref || '—')} · Time: ${q.time_seconds ? `${q.time_seconds}s` : '—'}</div>
            <div class="stepper-card tiny">Errors: ${esc(q.primary_error_code || 'None')} ${q.secondary_error_code ? `+ ${esc(q.secondary_error_code)}` : ''} · Root Cause: ${esc(q.root_cause || '—')}</div>
            ${q.notes ? `<div class="stepper-card tiny">Notes: ${esc(q.notes)}</div>` : ''}
          </div>
        `);
      });
    });
  }
}
