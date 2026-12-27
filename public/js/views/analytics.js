// ArixCLAT V10.1 — Tier-1 Advanced Analytics & Preparation Intelligence (Data-Integrity Hardened)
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

// Persist filter state, graph view controls, and optional study timer across sub-module navigation
let activeFilters = {
  date_from: '',
  date_to: '',
  section: 'all',
  skill_key: 'all',
  topic_key: 'all',
  source_mode: 'all',
  provider: 'all',
  difficulty: 'all',
  timed_mode: 'all',
  verified_only: false
};
let filteredTier1Cache = null;
let activeGraphMode = 'error_network';
let graphSearchQuery = '';
let graphSectionCluster = 'all';
let graphZoom = 1.0;
let skillSectionFilter = 'all';
let ledgerPage = 0;
let passagePage = 0;
let revisionPage = 0;
const PAGE_SIZE = 25;
let timerState = { running: false, startedAt: null, elapsedSec: 0, intervalId: null };

function hasActiveFilters() {
  return Boolean(
    activeFilters.date_from ||
    activeFilters.date_to ||
    activeFilters.section !== 'all' ||
    activeFilters.skill_key !== 'all' ||
    activeFilters.topic_key !== 'all' ||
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
  if (['strong', 'positive', 'clear', 'resolved', 'completed', 'verified_key', 'official_key', 'human_verified'].includes(s)) return 'badge-green';
  if (['weak', 'alert', 'high', 'overdue', 'abandoned', 'reopened'].includes(s)) return 'badge-red';
  if (['developing', 'warning', 'tentative', 'active', 'emerging_signal', 'self_reported', 'ai_generated', 'monitoring'].includes(s)) return 'badge-orange';
  return 'badge-cyan';
}

function renderGlobalFilterBar(tier1, skillTaxonomy = []) {
  const providers = tier1?.filter_options?.providers || [];
  const topics = tier1?.filter_options?.topics || [];
  const cov = tier1?.dataset_coverage || {};
  const activeCount = [
    activeFilters.date_from,
    activeFilters.date_to,
    activeFilters.section !== 'all',
    activeFilters.skill_key !== 'all',
    activeFilters.topic_key !== 'all',
    activeFilters.source_mode !== 'all',
    activeFilters.provider !== 'all',
    activeFilters.difficulty !== 'all',
    activeFilters.timed_mode !== 'all',
    activeFilters.verified_only
  ].filter(Boolean).length;

  return `
    <div class="glass-card" style="padding:12px 14px;">
      <div class="row-between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px;">
        <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;">
          <strong class="small" style="color:#1e1b4b;">Global Investigation Filters</strong>
          <span class="badge badge-cyan tiny" title="Exact active scope across every chart and table">${esc(tier1.active_scope_summary || 'Full History')}</span>
          ${activeCount ? `<span class="badge badge-purple tiny">${activeCount} filter(s)</span>` : ''}
          ${cov.date_span ? `<span class="tiny muted">Span: ${esc(cov.date_span)}</span>` : ''}
          ${cov.question_logs_truncated ? `<span class="badge badge-red tiny">Truncated at ${cov.question_logs_loaded} Qs</span>` : ''}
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
          <label for="gf-topic">Topic</label>
          <select id="gf-topic">
            <option value="all">All Topics</option>
            ${topics.map((t) => `<option value="${esc(t)}" ${activeFilters.topic_key === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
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
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;text-transform:none;font-size:0.78rem;color:#0f172a;" title="Strictly includes only rows with answer_key_status = verified (excludes self-reported & pending)">
            <input type="checkbox" id="gf-verified" ${activeFilters.verified_only ? 'checked' : ''} style="width:auto;" />
            Verified Keys Only
          </label>
        </div>
      </div>
    </div>
  `;
}

// Compute filtered graph view (NO 22-node truncation; supports search + section cluster + zoom + clickable edges)
function getFilteredGraphView(graphData, mode) {
  const payload = graphData?.[mode] || { nodes: [], edges: [] };
  const q = graphSearchQuery.trim().toLowerCase();
  const sec = graphSectionCluster;

  const nodes = (payload.nodes || []).filter((n) => {
    if (sec !== 'all' && n.section && n.section !== sec) return false;
    if (q) {
      const hay = `${n.label || ''} ${n.full_label || ''} ${n.id || ''} ${n.kind || ''} ${n.section || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = (payload.edges || []).filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));
  return { nodes, edges, totalNodes: (payload.nodes || []).length };
}

function renderIntelligenceGraphSvg(graphData, mode) {
  const { nodes, edges } = getFilteredGraphView(graphData, mode);

  if (!nodes.length) {
    return `<div style="padding:48px 20px;text-align:center;" class="muted small">No nodes match this graph mode / search filter. Log tagged mistakes, skills, or Current Affairs items (or clear the graph search) to inspect connections.</div>`;
  }

  const width = 920;
  const height = Math.max(400, nodes.length > 24 ? 500 : 400);
  const cx = width / 2;
  const cy = height / 2;

  const posById = new Map();
  // Place nodes across concentric rings so all 31+ nodes remain readable without overlap
  const ringCount = nodes.length > 24 ? 3 : nodes.length > 12 ? 2 : 1;
  nodes.forEach((n, i) => {
    const ringIdx = i % ringCount;
    const posInRing = Math.floor(i / ringCount);
    const totalInRing = Math.ceil((nodes.length - ringIdx) / ringCount);
    const angle = (2 * Math.PI * posInRing) / Math.max(1, totalInRing) - Math.PI / 2 + ringIdx * 0.25;
    const scale = ringCount === 1 ? 0.85 : ringCount === 2 ? (ringIdx === 0 ? 0.98 : 0.56) : (ringIdx === 0 ? 1.0 : ringIdx === 1 ? 0.68 : 0.36);
    posById.set(n.id, {
      x: Math.round(cx + (width * 0.41) * scale * Math.cos(angle)),
      y: Math.round(cy + (height * 0.40) * scale * Math.sin(angle)),
      node: n
    });
  });

  const colorForKind = (kind) => {
    if (kind === 'error_code') return '#e11d48';
    if (kind === 'root_cause') return '#d97706';
    if (kind === 'skill') return '#4f46e5';
    if (kind === 'gk_theme') return '#059669';
    if (kind === 'gk_event') return '#0f766e';
    return '#0284c7';
  };

  const edgeLines = edges
    .map((e, eIdx) => {
      const a = posById.get(e.source);
      const b = posById.get(e.target);
      if (!a || !b) return '';
      const sw = Math.min(5, Math.max(1.5, Number(e.weight || 1) * 0.9));
      const stroke = e.cross_section ? '#7c3aed' : 'rgba(71,85,105,0.45)';
      return `<g class="graph-edge" data-graph-edge-idx="${eIdx}" style="cursor:pointer;">
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="transparent" stroke-width="12"></line>
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${e.cross_section ? '5 3' : ''}">
          <title>Click to inspect edge: ${esc(e.relation)} (n=${e.weight}) — ${esc(e.disclaimer || 'Observed association')}</title>
        </line>
      </g>`;
    })
    .join('');

  const nodeCircles = nodes
    .map((n, idx) => {
      const p = posById.get(n.id);
      const r = Math.min(22, Math.max(9, 8 + Math.sqrt(Number(n.weight || 0)) * 3.0));
      const fill = colorForKind(n.kind);
      const shortLbl = String(n.label || n.id).slice(0, 18);
      return `
        <g class="graph-node" data-graph-node-idx="${idx}" style="cursor:pointer;">
          <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" fill-opacity="${Number(n.weight || 0) > 0 ? '0.9' : '0.42'}" stroke="#ffffff" stroke-width="2"></circle>
          <text x="${p.x}" y="${p.y + r + 12}" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">${esc(shortLbl)}</text>
        </g>`;
    })
    .join('');

  const vbW = Math.round(width / graphZoom);
  const vbH = Math.round(height / graphZoom);
  const vbX = Math.round((width - vbW) / 2);
  const vbY = Math.round((height - vbH) / 2);

  return `
    <svg viewBox="${vbX} ${vbY} ${vbW} ${vbH}" role="img" aria-label="Preparation Intelligence Association Graph">
      ${edgeLines}
      ${nodeCircles}
    </svg>
  `;
}

// MODULE 01: COMMAND OVERVIEW (100% Filtered Scope)
function renderModuleOverview(tier1) {
  const co = tier1.command_overview;
  const dims = co.dimensions || {};
  const conf = co.confidence || { level: 'Low', score: 0 };
  const cons = co.consistency || {};
  const twin = co.twin || {};
  const detectors = co.detectors || [];
  const priorities = co.priority_engine || [];
  const qa = co.question_analytics || { totals: { logged_questions: 0, correct: 0, wrong: 0, skipped: 0, accuracy_pct: null, total_marks_lost: 0 } };

  return `
    <div class="stack">
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">COMPARABLE MOCK AVG</div>
          <div class="kpi-value mono">${dims.comparable_mock_count > 0 ? dims.avg_net_score : '—'}</div>
          <p class="tiny muted">${dims.comparable_mock_count || 0} comparable ${esc(dims.comparable_mock_type || 'mock')}(s) · Velocity: ${dims.improvement_velocity !== null && dims.improvement_velocity !== undefined ? `${dims.improvement_velocity > 0 ? '+' : ''}${dims.improvement_velocity}/mock` : 'needs 2+'}</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">QUESTION ACCURACY (IN SCOPE)</div>
          <div class="kpi-value mono">${fmtPct(qa.totals?.accuracy_pct)}</div>
          <p class="tiny muted">${qa.totals?.logged_questions || 0} logged Qs (✓${qa.totals?.correct || 0} · ✗${qa.totals?.wrong || 0} · —${qa.totals?.skipped || 0})</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">REPEAT MISTAKE RATE</div>
          <div class="kpi-value mono text-red">${dims.repeat_error_rate ?? 0}%</div>
          <p class="tiny muted">Recurring errors: ${co.mistake_recurrence?.recurring_count || 0} · Balance: ${dims.practice_balance_score ?? 0}/100</p>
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

      <!-- 12 Evidence-Backed Analytical Detectors -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">12 INVESTIGATION FINDINGS</div>
            <h3>Analytical Detectors (Click Any Finding for Evidence Breakdown)</h3>
            <p class="tiny muted">Every finding is recomputed for the active filter scope and discloses sample size, span, strength, and confirmation criteria.</p>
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

      <!-- 5-Layer Personal Performance Twin + Weekly Discovery & Balance -->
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
            <div class="row-between" style="margin-bottom:4px;">
              <h3>Practice Question Share vs CLAT Blueprint</h3>
              <span class="tiny muted">Active scope</span>
            </div>
            <p class="tiny muted" style="margin-bottom:8px;">Compares filtered logged question share (%) across all 5 sections against CLAT blueprint targets.</p>
            <div style="height:210px;"><canvas id="t1-balance-chart"></canvas></div>
          </div>
        </div>
      </div>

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
            <h3>All ${skills.length} CLAT Skills (${measuredCount} Measured · Click Any Row for Longitudinal Mastery Chart)</h3>
            <p class="tiny muted">Heuristic Beta-Binomial shrinkage (fixed prior) with normal-approx 95% CI, weighted difficulty (0.75/1.0/1.35), and ±8pt half-split trend indicator.</p>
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

// MODULE 03: ERROR INVESTIGATION, LIFECYCLE & FULL 3-MODE GRAPH
function renderModuleErrors(tier1) {
  const ei = tier1.error_investigation;
  const { matrix, graph, lifecycle } = ei;
  const crossDiscoveries = graph.skill_network?.cross_section_discoveries || [];
  const gView = getFilteredGraphView(graph, activeGraphMode);

  return `
    <div class="stack">
      <!-- Error Lifecycle & Root-Cause Diagnosis Integrity -->
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label text-purple">ERROR LIFECYCLE &amp; RECURRENCE</div>
          <h3 style="margin-bottom:8px;">Mistake Resolution Funnel</h3>
          <div class="grid grid-3" style="gap:8px;">
            <div class="stepper-card"><div class="tiny muted">New</div><div class="mono" style="font-size:18px;font-weight:800;">${lifecycle?.new_count ?? 0}</div></div>
            <div class="stepper-card"><div class="tiny muted">Diagnosed</div><div class="mono" style="font-size:18px;font-weight:800;">${lifecycle?.diagnosed_count ?? 0}</div></div>
            <div class="stepper-card"><div class="tiny muted">Monitoring</div><div class="mono" style="font-size:18px;font-weight:800;color:#d97706;">${lifecycle?.monitoring_count ?? 0}</div></div>
            <div class="stepper-card"><div class="tiny muted">Resolved</div><div class="mono" style="font-size:18px;font-weight:800;color:#059669;">${lifecycle?.resolved_count ?? 0}</div></div>
            <div class="stepper-card"><div class="tiny muted">Reopened</div><div class="mono" style="font-size:18px;font-weight:800;color:#e11d48;">${lifecycle?.reopened_count ?? 0}</div></div>
            <div class="stepper-card"><div class="tiny muted">Avg Days to Resolve</div><div class="mono" style="font-size:18px;font-weight:800;">${lifecycle?.avg_days_to_resolve !== null && lifecycle?.avg_days_to_resolve !== undefined ? `${lifecycle.avg_days_to_resolve}d` : '—'}</div></div>
          </div>
        </div>
        <div class="glass-card">
          <div class="kpi-label text-cyan">ROOT-CAUSE DIAGNOSIS INTEGRITY</div>
          <h3 style="margin-bottom:6px;">Confirmed vs Unclassified Mistakes</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Unclassified ("Not sure") mistakes are tracked honestly and NEVER used to build cross-section discoveries or network edges.</p>
          <div class="grid grid-2" style="gap:8px;">
            <div class="stepper-card"><div class="tiny muted">Confirmed Root Causes</div><div class="mono text-green" style="font-size:20px;font-weight:800;">${ei.confirmed_root_cause_count ?? 0}</div></div>
            <div class="stepper-card"><div class="tiny muted">Unclassified ("Not sure")</div><div class="mono" style="font-size:20px;font-weight:800;color:#d97706;">${ei.unclassified_root_cause_count ?? 0}</div></div>
          </div>
        </div>
      </div>

      <!-- Signature Feature: Interactive 3-Mode Preparation Intelligence Graph -->
      <div class="glass-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-purple">SIGNATURE FEATURE · PREPARATION INTELLIGENCE GRAPH</div>
            <h3>Interactive Association Network (${gView.nodes.length}/${gView.totalNodes} Nodes · Click Any Node or Edge)</h3>
            <p class="tiny muted">Edges represent <strong>observed co-occurrence</strong> — never unproven causation. Click any node OR connecting line to inspect its exact supporting records.</p>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <button type="button" class="ana-pill ${activeGraphMode === 'error_network' ? 'active' : ''}" data-graph-mode="error_network">1. Error Network</button>
            <button type="button" class="ana-pill ${activeGraphMode === 'skill_network' ? 'active' : ''}" data-graph-mode="skill_network">2. All-31 Skill Network</button>
            <button type="button" class="ana-pill ${activeGraphMode === 'gk_network' ? 'active' : ''}" data-graph-mode="gk_network">3. GK Knowledge Network</button>
          </div>
        </div>
        <!-- Graph Search, Cluster Filter & Zoom Controls -->
        <div class="row-between" style="gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;">
            <input type="text" id="graph-search-input" placeholder="Search node (skill, error, GK theme)..." value="${esc(graphSearchQuery)}" style="max-width:240px;padding:5px 10px;font-size:0.82rem;" />
            <select id="graph-sec-filter" style="padding:5px 8px;font-size:0.82rem;max-width:160px;">
              <option value="all" ${graphSectionCluster === 'all' ? 'selected' : ''}>All Clusters</option>
              <option value="english" ${graphSectionCluster === 'english' ? 'selected' : ''}>English</option>
              <option value="legal" ${graphSectionCluster === 'legal' ? 'selected' : ''}>Legal</option>
              <option value="logical" ${graphSectionCluster === 'logical' ? 'selected' : ''}>Logical</option>
              <option value="qt" ${graphSectionCluster === 'qt' ? 'selected' : ''}>QT</option>
              <option value="gk" ${graphSectionCluster === 'gk' ? 'selected' : ''}>GK</option>
            </select>
          </div>
          <div class="row" style="gap:4px;">
            <button type="button" class="btn btn-outline btn-sm" id="graph-zoom-in">Zoom +</button>
            <button type="button" class="btn btn-outline btn-sm" id="graph-zoom-out">Zoom −</button>
            <button type="button" class="btn btn-outline btn-sm" id="graph-zoom-reset">Reset (${Math.round(graphZoom * 100)}%)</button>
          </div>
        </div>
        <div class="intel-graph-box" id="intel-graph-container">
          ${renderIntelligenceGraphSvg(graph, activeGraphMode)}
        </div>
        <div class="row" style="gap:12px;margin-top:8px;flex-wrap:wrap;">
          <span class="tiny"><strong style="color:#e11d48;">●</strong> Error Code</span>
          <span class="tiny"><strong style="color:#d97706;">●</strong> Confirmed Root Cause</span>
          <span class="tiny"><strong style="color:#4f46e5;">●</strong> CLAT Skill</span>
          <span class="tiny"><strong style="color:#059669;">●</strong> GK Theme</span>
          <span class="tiny"><strong style="color:#0f766e;">●</strong> GK Event</span>
          <span class="tiny"><strong style="color:#0284c7;">●</strong> Connected Topic</span>
        </div>
      </div>

      <!-- Cross-Section Weakness Discovery Panel -->
      <div class="glass-card">
        <h3 style="margin-bottom:6px;">Cross-Section Weakness Discovery (Confirmed Root Causes Only)</h3>
        <p class="tiny muted" style="margin-bottom:10px;">Highlights confirmed shared root causes observed across 2+ different CLAT sections.</p>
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
          </div>` : '<p class="small muted">No confirmed cross-section shared root-cause pattern detected in the active filter window yet.</p>'}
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
                <th>Top Confirmed Cause</th>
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
                  <td class="tiny">${esc(e.top_root_causes[0]?.label || 'Unclassified')}</td>
                  <td class="mono tiny">${e.avg_time_seconds !== null ? `${e.avg_time_seconds}s` : '—'}</td>
                </tr>`).join('') : '<tr><td colspan="9" class="muted">No errors recorded in this filter window.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 04: EXAM EXECUTION + ATTEMPT & SKIPPING INTELLIGENCE
function renderModuleExecution(tier1) {
  const ex = tier1.exam_execution;
  const pacing = tier1.command_overview?.pacing_analysis || [];
  const fvf = ex.first_vs_final;
  const asi = ex.attempt_skipping_intelligence || {};

  return `
    <div class="stack">
      <!-- Attempt & Skipping Intelligence -->
      <div class="glass-card">
        <div class="kpi-label text-purple">ATTEMPT &amp; SKIPPING INTELLIGENCE</div>
        <h3 style="margin-bottom:8px;">Risk Calibration &amp; Time Allocation on Wrong vs Skipped Questions</h3>
        <div class="grid grid-4" style="gap:10px;">
          <div class="stepper-card"><div class="tiny muted">High-Conf Blindspots (Wrong)</div><div class="mono text-red" style="font-size:18px;font-weight:800;">${asi.high_conf_blindspots ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Risky Low-Conf Wrong</div><div class="mono text-red" style="font-size:18px;font-weight:800;">${asi.risky_wrong_low_conf ?? 0}</div><div class="tiny muted">Low-conf right: ${asi.guessed_correct_low_conf ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Total Skipped</div><div class="mono" style="font-size:18px;font-weight:800;">${asi.skipped_total ?? 0}</div><div class="tiny muted">Avg skip time: ${asi.avg_skipped_sec !== null && asi.avg_skipped_sec !== undefined ? `${asi.avg_skipped_sec}s` : '—'}</div></div>
          <div class="stepper-card"><div class="tiny muted">Avg Right vs Wrong Time</div><div class="mono" style="font-size:18px;font-weight:800;">${asi.avg_right_sec ?? '—'}s / ${asi.avg_wrong_sec ?? '—'}s</div></div>
        </div>
      </div>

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
        <div class="glass-card">
          <div class="row-between" style="margin-bottom:6px;">
            <h3>Observed Confidence vs Outcome Matrix</h3>
            <span class="badge badge-gold tiny">${ex.unrecorded_confidence_count} Unrecorded</span>
          </div>
          <p class="tiny muted" style="margin-bottom:10px;">Strictly reflects explicitly recorded confidence. Missing confidence is preserved as unrecorded (never defaulted to Medium).</p>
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

        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Difficulty vs Accuracy (Normalized)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Standardized across Easy / Standard / Advanced (unrecorded shown separately).</p>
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
            </div>` : '<p class="small muted">Practice Lab automatically tracks first-selected option changes once you switch an answer before submitting.</p>'}
        </div>
      </div>
    </div>
  `;
}

// MODULE 05: PASSAGE INTELLIGENCE (Strict passage_ref Grouping)
function renderModulePassages(tier1) {
  const pi = tier1.passage_intelligence;
  return `
    <div class="stack">
      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:4px;">Within-Passage Position Decay (Q1 → Q5+)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Checks whether accuracy drops on later questions inside explicitly linked passages.</p>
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
        <div class="row-between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px;">
          <div>
            <h3>Passage Performance Register (${pi.register.length} Verified Passages · Click Row to Inspect)</h3>
            <p class="tiny muted">Grouped strictly by explicit <code>passage_ref</code> (${pi.fingerprints_count} anti-repetition fingerprint(s)).</p>
          </div>
          ${pi.unlinked_passage_questions > 0 ? `<span class="badge badge-gold tiny">${pi.unlinked_passage_questions} unlinked Q(s) excluded from passage grouping</span>` : ''}
        </div>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead>
              <tr><th>Passage Ref</th><th>Section</th><th>Words / WPM</th><th>Qs (✓/✗/—)</th><th>Accuracy</th><th>Opp Lost</th><th>Top Errors</th></tr>
            </thead>
            <tbody>
              ${pi.register.length ? pi.register.slice(passagePage * PAGE_SIZE, (passagePage + 1) * PAGE_SIZE).map((p, i) => `
                <tr class="clickable-row" data-inspect-passage-idx="${passagePage * PAGE_SIZE + i}">
                  <td><strong>${esc(p.passage_ref)}</strong>${p.theme ? `<div class="tiny muted">${esc(p.theme)}</div>` : ''}</td>
                  <td><span class="badge badge-cyan tiny">${esc(p.section.toUpperCase())}</span></td>
                  <td class="mono tiny">${p.word_count ? `${p.word_count}w` : '—'} ${p.reading_wpm ? `· ${p.reading_wpm} WPM` : ''}</td>
                  <td class="mono tiny">${p.questions_count} (${p.correct}/${p.wrong}/${p.skipped})</td>
                  <td class="mono"><strong>${fmtPct(p.accuracy_pct)}</strong></td>
                  <td class="mono text-red">-${p.marks_lost_opp}</td>
                  <td class="tiny mono">${p.top_error_codes.map((c) => `${c.code}(${c.count})`).join(', ') || '—'}</td>
                </tr>`).join('') : '<tr><td colspan="7" class="muted">Complete passages in Practice Lab (or tag explicit passage_ref in Smart Question Grid) to populate this register.</td></tr>'}
            </tbody>
          </table>
        </div>
        ${pi.register.length > PAGE_SIZE ? `<div class="row-between" style="margin-top:8px;"><span class="tiny muted">Showing ${passagePage * PAGE_SIZE + 1}–${Math.min((passagePage + 1) * PAGE_SIZE, pi.register.length)} of ${pi.register.length} passages</span><div class="row" style="gap:6px;"><button type="button" class="btn btn-outline btn-sm" id="p-prev" ${passagePage === 0 ? 'disabled' : ''}>← Prev</button><button type="button" class="btn btn-outline btn-sm" id="p-next" ${(passagePage + 1) * PAGE_SIZE >= pi.register.length ? 'disabled' : ''}>Next →</button></div></div>` : ''}
      </div>
    </div>
  `;
}

// MODULE 06: RETENTION INTELLIGENCE (Actual Elapsed Days + True Post-Revision Recurrence)
function renderModuleRetention(tier1) {
  const ret = tier1.retention_intelligence;
  const eb = ret.elapsed_basis || { actual_timestamps_n: 0, scheduled_fallback_n: 0 };
  return `
    <div class="stack">
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">REVISION REVIEWS LOGGED</div>
          <div class="kpi-value mono">${ret.total_reviews}</div>
          <p class="tiny muted">${eb.actual_timestamps_n} actual timestamp · ${eb.scheduled_fallback_n} scheduled fallback</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">${esc((ret.recurrence_label || 'POST-REVISION ERROR OCCURRENCE').toUpperCase())}</div>
          <div class="kpi-value mono text-red">${fmtPct(ret.true_post_revision_recurrence_pct)}</div>
          <p class="tiny muted">Confirmed same-error: ${fmtPct(ret.confirmed_same_error_recurrence_pct)} (n=${ret.confirmed_same_error_events_n ?? 0}) · Same-skill: ${fmtPct(ret.same_skill_post_revision_occurrence_pct)} (n=${ret.same_skill_post_revision_events_n ?? 0}) · Card lapses: ${fmtPct(ret.card_lapse_rate_pct)}.</p>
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
          <h3 style="margin-bottom:4px;">Actual Elapsed-Day Retention Curve (1 / 3 / 7 / 14 / 30d)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Computed from chronological elapsed days between reviews (scheduled fallback used only when prior timestamp is absent).</p>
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
              ${ret.register.length ? ret.register.slice(revisionPage * PAGE_SIZE, (revisionPage + 1) * PAGE_SIZE).map((r) => `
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
        ${ret.register.length > PAGE_SIZE ? `<div class="row-between" style="margin-top:8px;"><span class="tiny muted">Showing ${revisionPage * PAGE_SIZE + 1}–${Math.min((revisionPage + 1) * PAGE_SIZE, ret.register.length)} of ${ret.register.length} cards</span><div class="row" style="gap:6px;"><button type="button" class="btn btn-outline btn-sm" id="r-prev" ${revisionPage === 0 ? 'disabled' : ''}>← Prev</button><button type="button" class="btn btn-outline btn-sm" id="r-next" ${(revisionPage + 1) * PAGE_SIZE >= ret.register.length ? 'disabled' : ''}>Next →</button></div></div>` : ''}
      </div>
    </div>
  `;
}

// MODULE 07: STUDY ROI (True ISO Weeks, Deduplicated Minutes, Delayed Transfer, Filtered Heatmap)
function renderModuleRoi(tier1) {
  const roi = tier1.study_roi;
  const heatmap = tier1.command_overview?.consistency?.calendar_heatmap || [];
  const transfer = roi.delayed_transfer_skills || [];
  const weeks = roi.weekly_series || [];
  const mins = String(Math.floor(timerState.elapsedSec / 60)).padStart(2, '0');
  const secs = String(timerState.elapsedSec % 60).padStart(2, '0');

  return `
    <div class="stack">
      <!-- Optional Study Timer Widget -->
      <div class="glass-card">
        <div class="row-between" style="flex-wrap:wrap;gap:10px;">
          <div>
            <div class="kpi-label text-cyan">OPTIONAL STUDY ROI TIMER (DEDUPLICATED)</div>
            <h3>Track Live Study Blocks &amp; Time-of-Day Effectiveness</h3>
            <p class="tiny muted">Net Deduplicated: <strong>${roi.deduped_study_minutes ?? 0}m</strong> (Logged sessions: ${roi.logged_session_minutes ?? 0}m · Live timer: ${roi.timer_total_minutes ?? 0}m · Session-linked Qs: ${roi.session_linked_questions ?? 0}).</p>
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

      <!-- True Delayed Learning-Transfer (Practice -> Subsequent Mock on Same Skill) -->
      <div class="glass-card">
        <div class="kpi-label text-purple">TRUE DELAYED LEARNING-TRANSFER (PRACTICE → INDEPENDENT MOCK)</div>
        <h3 style="margin-bottom:6px;">Does Skill Practice Actually Hold Up in Subsequent Mocks?</h3>
        <p class="tiny muted" style="margin-bottom:10px;">Chronologically compares practice exposure against ONLY subsequent independent mock accuracy (mock date strictly after practice start) on the same skill.</p>
        ${transfer.length ? `
          <div class="intel-table-wrap">
            <table class="intel-table">
              <thead><tr><th>Skill</th><th>Practice Acc (n)</th><th>Subsequent Mock Acc (n)</th><th>Transfer Gap</th><th>Status</th></tr></thead>
              <tbody>
                ${transfer.map((t) => `
                  <tr>
                    <td><strong>${esc(t.skill_label)}</strong></td>
                    <td class="mono">${fmtPct(t.practice_accuracy_pct)} (n=${t.practice_n})</td>
                    <td class="mono">${fmtPct(t.subsequent_mock_accuracy_pct)} (n=${t.subsequent_mock_n})</td>
                    <td class="mono ${t.transfer_gap_pct < -10 ? 'text-red' : 'text-green'}">${t.transfer_gap_pct !== null ? `${t.transfer_gap_pct > 0 ? '+' : ''}${t.transfer_gap_pct}%` : '—'}</td>
                    <td><span class="badge ${t.transfer_status === 'Strong Transfer' ? 'badge-green' : t.transfer_status === 'Exam Drop' ? 'badge-red' : 'badge-cyan'} tiny">${esc(t.transfer_status)}</span></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : '<p class="small muted">Log both practice questions and later mock questions tagged with the same skill to measure delayed learning transfer.</p>'}
      </div>

      <div class="grid grid-2" style="gap:12px;">
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">Time-of-Day Effectiveness (IST)</h3>
          <div style="height:220px;"><canvas id="t1-tod-chart"></canvas></div>
        </div>
        <div class="glass-card">
          <h3 style="margin-bottom:6px;">ISO Weekly Study Volume (${weeks.length} Weeks)</h3>
          ${weeks.length ? `
            <div class="intel-table-wrap">
              <table class="intel-table">
                <thead><tr><th>ISO Week</th><th>Questions</th><th>Study Min</th><th>Mock Avg</th></tr></thead>
                <tbody>
                  ${weeks.slice(-8).reverse().map((w) => `
                    <tr>
                      <td class="mono"><strong>${esc(w.week)}</strong></td>
                      <td class="mono">${w.questions}</td>
                      <td class="mono">${w.minutes}m</td>
                      <td class="mono">${w.avg_mock_score !== null && w.avg_mock_score !== undefined ? w.avg_mock_score : '—'}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>` : '<p class="small muted">No weekly study records in the active scope yet.</p>'}
        </div>
      </div>

      <div class="glass-card">
        <div class="row-between" style="margin-bottom:6px;">
          <h3>90-Day Study Volume Heatmap (Active Filter Scope)</h3>
          <span class="tiny muted">Completion rate: ${fmtPct(roi.planned_vs_completed.completion_rate_pct)} (${roi.planned_vs_completed.completed}/${roi.planned_vs_completed.total})</span>
        </div>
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

// MODULE 08: MOCK INTELLIGENCE (Exact Score Bridge + Separate Counterfactuals)
function renderModuleMocks(tier1) {
  const mi = tier1.mock_intelligence;
  const sb = mi.score_bridge || mi.waterfall || {};
  return `
    <div class="stack">
      <div class="grid grid-4" style="gap:12px;">
        <div class="glass-card">
          <div class="kpi-label">COMPARABLE MOCKS · ${mi.analysis_mode === 'section_only' ? `SECTION-ONLY (${esc(String(mi.section_scope || '').toUpperCase())})` : 'FULL PAPER'}</div>
          <div class="kpi-value mono">${mi.comparable_count}</div>
          <p class="tiny muted">${esc(mi.comparable_type || 'none')} · ${mi.excluded_count} excluded (non-comparable)</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">SCORE VOLATILITY (SD)</div>
          <div class="kpi-value mono">${mi.volatility.sd !== null ? `±${mi.volatility.sd}` : '—'}</div>
          <p class="tiny muted">${esc(mi.volatility.label)}</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">AVG NEGATIVE PENALTY</div>
          <div class="kpi-value mono text-red">-${sb.negative_penalty_marks ?? 0}</div>
          <p class="tiny muted">Direct deduction using each mock's own marking scheme.</p>
        </div>
        <div class="glass-card">
          <div class="kpi-label">WRONG→CORRECT COUNTERFACTUAL</div>
          <div class="kpi-value mono text-purple">+${sb.wrong_to_correct_potential ?? sb.missed_opportunity_marks ?? 0}</div>
          <p class="tiny muted">Skipped potential: +${sb.skipped_question_potential ?? 0} (kept separate from net bridge).</p>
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
          <h3 style="margin-bottom:4px;">Exact Algebraic Score Bridge (Avg Comparable Mock)</h3>
          <p class="tiny muted" style="margin-bottom:10px;">Exact identity: <strong>Gross Correct − Negative Penalty = Net Score</strong> (${sb.gross_correct_marks ?? 0} − ${sb.negative_penalty_marks ?? 0} = ${sb.net_score ?? 0}).</p>
          <div style="height:240px;"><canvas id="t1-waterfall-bar"></canvas></div>
        </div>
      </div>

      <div class="glass-card">
        <h3 style="margin-bottom:8px;">Mock Comparison Ledger (${mi.ledger.length} Total · Click Any Mock for Autopsy)</h3>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead>
              <tr><th>Mock</th><th>Date</th><th>Type / Provider</th><th>Net / Max</th><th>Accuracy</th><th>Attempt %</th><th>Neg / Wrong→Right</th><th>Comparability</th></tr>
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
                  <td class="mono tiny text-red">-${m.negative_marks} / +${m.opportunity_cost}</td>
                  <td><span class="badge ${m.is_comparable ? 'badge-green' : 'badge-gold'} tiny">${m.is_comparable ? 'Comparable' : 'Excluded'}</span></td>
                </tr>`).join('') : '<tr><td colspan="8" class="muted">No mocks recorded yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// MODULE 09: READINESS, INTERVENTIONS, 3-TIER EVIDENCE INTEGRITY & QUESTION LEDGER
function renderModuleReadiness(tier1) {
  const re = tier1.readiness_and_experiments;
  const ei = re.evidence_integrity;
  const cov = tier1.dataset_coverage || {};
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

      <!-- 5-Tier Evidence Provenance & Per-Table Dataset Coverage Register -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px;">
          <h3>5-Tier Evidence Provenance &amp; Complete Dataset Coverage</h3>
          <span class="tiny muted">${cov.any_table_truncated ? '⚠️ Partial history (table truncated)' : '✓ Complete history loaded'} · Span: ${esc(cov.date_span || '—')}</span>
        </div>
        <div class="grid grid-4" style="gap:8px;">
          <div class="stepper-card"><div class="tiny muted">Official + Human Verified</div><div class="mono text-green" style="font-weight:800;">${ei.verified_key_questions ?? 0} (${ei.official_key_questions ?? 0} off · ${ei.human_verified_questions ?? 0} hum)</div></div>
          <div class="stepper-card"><div class="tiny muted">AI-Generated Keys</div><div class="mono" style="font-weight:800;color:#4f46e5;">${ei.ai_generated_questions ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Self-Reported Qs</div><div class="mono" style="font-weight:800;color:#d97706;">${ei.self_reported_questions ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Unverified Pending</div><div class="mono text-red" style="font-weight:800;">${ei.unverified_pending_questions ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Confirmed / Unclassified Causes</div><div class="mono" style="font-weight:800;">${ei.confirmed_root_causes ?? 0} / ${ei.unclassified_root_causes ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Unrecorded Confidence</div><div class="mono" style="font-weight:800;">${ei.unrecorded_confidence_questions}</div></div>
          <div class="stepper-card"><div class="tiny muted">Unlinked Passage Qs</div><div class="mono" style="font-weight:800;">${ei.unlinked_passage_questions ?? 0}</div></div>
          <div class="stepper-card"><div class="tiny muted">Evidenced Skills</div><div class="mono" style="font-weight:800;">${ei.evidenced_skills_count} / ${ei.total_skills_catalog}</div></div>
        </div>
        ${cov.tables ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px;">${Object.entries(cov.tables).map(([tbl, info]) => `<span class="badge ${info.truncated ? 'badge-red' : 'badge-cyan'} tiny">${esc(tbl)}: ${info.loaded}${info.truncated ? ' (TRUNCATED)' : ''}</span>`).join('')}</div>` : ''}
      </div>

      <!-- Complete Paginated Question Ledger -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px;">
          <h3>Complete Question Ledger (${re.question_ledger.length} Total in Scope · Click Row to Inspect)</h3>
          ${re.question_ledger.length > PAGE_SIZE ? `<span class="tiny muted">Page ${ledgerPage + 1} of ${Math.ceil(re.question_ledger.length / PAGE_SIZE)}</span>` : ''}
        </div>
        <div class="intel-table-wrap">
          <table class="intel-table">
            <thead><tr><th>Date</th><th>Source</th><th>Q#</th><th>Section</th><th>Skill</th><th>Outcome</th><th>Provenance</th><th>Confidence</th><th>Time</th><th>Error</th></tr></thead>
            <tbody>
              ${re.question_ledger.length ? re.question_ledger.slice(ledgerPage * PAGE_SIZE, (ledgerPage + 1) * PAGE_SIZE).map((q, i) => `
                <tr class="clickable-row" data-inspect-q-idx="${ledgerPage * PAGE_SIZE + i}">
                  <td class="mono tiny">${esc(q.logged_date)}</td>
                  <td class="tiny">${esc(q.source_name)}</td>
                  <td class="mono tiny">Q${q.question_number || '?'}</td>
                  <td><span class="badge badge-cyan tiny">${esc(q.section.toUpperCase())}</span></td>
                  <td class="tiny">${esc(q.skill_label)}</td>
                  <td><span class="badge ${q.outcome === 'correct' ? 'badge-green' : q.outcome === 'wrong' ? 'badge-red' : 'badge-gold'} tiny">${esc(q.outcome)}</span></td>
                  <td><span class="badge ${statusBadgeClass(q.evidence_tier)} tiny">${esc(String(q.evidence_tier || '').replace(/_/g, ' '))}</span></td>
                  <td class="tiny">${esc(q.confidence_level)}</td>
                  <td class="mono tiny">${q.time_seconds ? `${q.time_seconds}s` : '—'}</td>
                  <td class="mono tiny text-red">${esc(q.primary_error_code || '—')}</td>
                </tr>`).join('') : '<tr><td colspan="10" class="muted">No questions match the current filter.</td></tr>'}
            </tbody>
          </table>
        </div>
        ${re.question_ledger.length > PAGE_SIZE ? `<div class="row-between" style="margin-top:8px;"><span class="tiny muted">Showing ${ledgerPage * PAGE_SIZE + 1}–${Math.min((ledgerPage + 1) * PAGE_SIZE, re.question_ledger.length)} of ${re.question_ledger.length} questions</span><div class="row" style="gap:6px;"><button type="button" class="btn btn-outline btn-sm" id="ql-prev" ${ledgerPage === 0 ? 'disabled' : ''}>← Prev</button><button type="button" class="btn btn-outline btn-sm" id="ql-next" ${(ledgerPage + 1) * PAGE_SIZE >= re.question_ledger.length ? 'disabled' : ''}>Next →</button></div></div>` : ''}
      </div>
    </div>
  `;
}


function renderV11ActionCentre(ac) {
  if (!ac) return '';
  const p = ac.periods || {};
  const fmtPeriod = (w) => {
    if (!w || w.current_acc === null) return 'No data';
    const d = w.delta_acc !== null ? ` (${w.delta_acc >= 0 ? '+' : ''}${w.delta_acc}%)` : '';
    return `${w.current_acc}%${d} · n=${w.current_n}`;
  };
  return `
    <div class="glass-card" style="border-top:4px solid #0284c7;">
      <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">
        <div>
          <div class="kpi-label text-cyan">V11 ANALYTICS ACTION CENTRE</div>
          <h3 style="margin:0;font-size:18px;">What Changed, What's Costing Marks &amp; Your Top 3 Priorities</h3>
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap;">
          <span class="badge badge-cyan mono">Evidence: ${esc(ac.reliability?.tier || 'LOW')} (${ac.reliability?.total_questions || 0} Qs · ${ac.reliability?.verified_pct || 0}% verified)</span>
          <span class="badge mono">7d: ${esc(fmtPeriod(p.d7))}</span>
          <span class="badge mono">30d: ${esc(fmtPeriod(p.d30))}</span>
          <span class="badge mono">90d: ${esc(fmtPeriod(p.d90))}</span>
        </div>
      </div>

      <div class="grid grid-3" style="gap:10px;margin-bottom:12px;">
        <div class="stepper-card" style="border-left:3px solid #16a34a;">
          <div class="kpi-label text-green">WHAT IMPROVED (14D VS PRIOR 14D)</div>
          ${(ac.improved || []).length
            ? ac.improved.map((x) => `<div class="tiny" style="margin-top:4px;"><strong>${esc(x.area)}</strong>: ${esc(x.previous)} → <strong class="text-green">${esc(x.current)}</strong> (${esc(x.delta)}, n=${x.n})</div>`).join('')
            : '<div class="tiny muted" style="margin-top:4px;">Need ≥3 questions in both 14d windows to confirm a section gain.</div>'}
        </div>
        <div class="stepper-card" style="border-left:3px solid #ef4444;">
          <div class="kpi-label text-red">WHAT DETERIORATED</div>
          ${(ac.deteriorated || []).length
            ? ac.deteriorated.map((x) => `<div class="tiny" style="margin-top:4px;"><strong>${esc(x.area)}</strong>: ${esc(x.previous)} → <strong class="text-red">${esc(x.current)}</strong> (${esc(x.delta)}, n=${x.n})</div>`).join('')
            : '<div class="tiny muted" style="margin-top:4px;">No statistically noticeable 14d accuracy drop detected.</div>'}
        </div>
        <div class="stepper-card" style="border-left:3px solid #f59e0b;">
          <div class="kpi-label" style="color:#d97706;">WHAT IS COSTING MARKS</div>
          ${(ac.costing_marks || []).length
            ? ac.costing_marks.map((c) => `<div class="tiny" style="margin-top:4px;"><strong>${esc(c.label)}</strong> · <span class="muted">${esc(c.impact)}</span></div>`).join('')
            : '<div class="tiny muted" style="margin-top:4px;">No mark-drain patterns recorded yet.</div>'}
        </div>
      </div>

      <div class="grid grid-3" style="gap:10px;">
        ${(ac.top_priorities || [])
          .map(
            (pr) => `
          <div class="stepper-card row-between" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div>
              <span class="badge badge-purple">PRIORITY #${pr.rank}</span>
              <div style="font-weight:700;margin-top:4px;">${esc(pr.title)}</div>
              <div class="tiny muted" style="margin-top:2px;">${esc(pr.why)}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-v11-goto="${esc(pr.route)}">${esc(pr.action_label)} →</button>
          </div>`
          )
          .join('')}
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
  if (subModule === 'overview') moduleHtml = renderV11ActionCentre(state.v11?.action_centre) + renderModuleOverview(tier1);
  else if (subModule === 'skills') moduleHtml = renderModuleSkills(tier1);
  else if (subModule === 'errors') moduleHtml = renderModuleErrors(tier1);
  else if (subModule === 'execution') moduleHtml = renderModuleExecution(tier1);
  else if (subModule === 'passages') moduleHtml = renderModulePassages(tier1);
  else if (subModule === 'retention') moduleHtml = renderModuleRetention(tier1);
  else if (subModule === 'roi') moduleHtml = renderModuleRoi(tier1);
  else if (subModule === 'mocks') moduleHtml = renderModuleMocks(tier1);
  else moduleHtml = renderModuleReadiness(tier1);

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
  root.querySelectorAll('[data-v11-goto]').forEach((btn) => {
    btn.addEventListener('click', () => app.navigate(btn.dataset.v11Goto));
  });

  // Global Filter Bar handlers
  document.getElementById('gf-apply-btn')?.addEventListener('click', async () => {
    activeFilters = {
      date_from: document.getElementById('gf-from')?.value || '',
      date_to: document.getElementById('gf-to')?.value || '',
      section: document.getElementById('gf-section')?.value || 'all',
      skill_key: document.getElementById('gf-skill')?.value || 'all',
      topic_key: document.getElementById('gf-topic')?.value || 'all',
      source_mode: document.getElementById('gf-source')?.value || 'all',
      provider: document.getElementById('gf-provider')?.value || 'all',
      difficulty: document.getElementById('gf-diff')?.value || 'all',
      timed_mode: document.getElementById('gf-timed')?.value || 'all',
      verified_only: Boolean(document.getElementById('gf-verified')?.checked)
    };
    try {
      const res = await apiFetch('/api/analytics/investigate', { method: 'POST', body: { filters: activeFilters } });
      filteredTier1Cache = res.tier1;
      ledgerPage = 0; passagePage = 0; revisionPage = 0;
      renderAnalytics(root, state, app, subModule);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('gf-reset-btn')?.addEventListener('click', () => {
    activeFilters = { date_from: '', date_to: '', section: 'all', skill_key: 'all', topic_key: 'all', source_mode: 'all', provider: 'all', difficulty: 'all', timed_mode: 'all', verified_only: false };
    filteredTier1Cache = null;
    ledgerPage = 0; passagePage = 0; revisionPage = 0;
    renderAnalytics(root, state, app, subModule);
  });

  // Module 01 charts & detector modals
  if (subModule === 'overview') {
    const filteredDaily = tier1.command_overview?.filtered_daily_logs || [];
    renderSectionBalanceChart('t1-balance-chart', filteredDaily, state.blueprint);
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

  // Module 02 skill filter & longitudinal mastery chart modal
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
        const prog = sk.progression_series || [];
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
            ${prog.length ? `
              <div class="stepper-card">
                <strong class="tiny">LONGITUDINAL MASTERY PROGRESSION (${prog.length} DATE POINTS)</strong>
                <div style="height:170px;margin-top:6px;"><canvas id="t1-skill-longitudinal"></canvas></div>
              </div>` : '<div class="stepper-card tiny muted">Log questions across 2+ dates on this skill to plot longitudinal mastery progression.</div>'}
            <div class="stepper-card tiny">Top Error Codes: ${sk.top_error_codes.length ? sk.top_error_codes.map((e) => `<strong>${esc(e.code)}</strong> (${e.count}x)`).join(' · ') : 'None tagged yet'}</div>
            <div class="stepper-card tiny">Marks Lost: <strong class="text-red">-${sk.marks_lost_opp} opp</strong> (<strong class="text-red">-${sk.marks_lost_neg} neg penalty</strong>) · Avg Time: ${sk.avg_time_seconds ? `${sk.avg_time_seconds}s` : '—'}</div>
          </div>
        `);
        if (prog.length) {
          setTimeout(() => {
            renderMultiLineChart(
              't1-skill-longitudinal',
              prog.map((p) => p.date),
              [{ label: 'Accuracy %', data: prog.map((p) => p.accuracy_pct), borderColor: '#4f46e5', backgroundColor: 'rgba(79,70,229,0.14)', fill: true, tension: 0.3 }],
              { minY: 0, maxY: 100 }
            );
          }, 30);
        }
      });
    });
  }

  // Module 03 graph search, zoom, clickable nodes AND clickable edges
  if (subModule === 'errors') {
    root.querySelectorAll('[data-graph-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGraphMode = btn.dataset.graphMode;
        graphZoom = 1.0;
        renderAnalytics(root, state, app, subModule);
      });
    });
    document.getElementById('graph-search-input')?.addEventListener('input', (ev) => {
      graphSearchQuery = ev.target.value || '';
      const box = document.getElementById('intel-graph-container');
      if (box) box.innerHTML = renderIntelligenceGraphSvg(tier1.error_investigation.graph, activeGraphMode);
      bindGraphClicks();
    });
    document.getElementById('graph-sec-filter')?.addEventListener('change', (ev) => {
      graphSectionCluster = ev.target.value || 'all';
      renderAnalytics(root, state, app, subModule);
    });
    document.getElementById('graph-zoom-in')?.addEventListener('click', () => {
      graphZoom = Math.min(2.2, Number((graphZoom + 0.25).toFixed(2)));
      renderAnalytics(root, state, app, subModule);
    });
    document.getElementById('graph-zoom-out')?.addEventListener('click', () => {
      graphZoom = Math.max(0.6, Number((graphZoom - 0.25).toFixed(2)));
      renderAnalytics(root, state, app, subModule);
    });
    document.getElementById('graph-zoom-reset')?.addEventListener('click', () => {
      graphZoom = 1.0;
      graphSearchQuery = '';
      graphSectionCluster = 'all';
      renderAnalytics(root, state, app, subModule);
    });

    const bindGraphClicks = () => {
      const { nodes: activeNodes, edges: activeEdges } = getFilteredGraphView(tier1.error_investigation.graph, activeGraphMode);
      root.querySelectorAll('[data-graph-node-idx]').forEach((g) => {
        g.addEventListener('click', () => {
          const node = activeNodes[Number(g.dataset.graphNodeIdx)];
          if (!node) return;
          const connected = activeEdges.filter((e) => e.source === node.id || e.target === node.id);
          const evRecs = node.evidence_records || [];
          app.openModal(`Graph Node: ${node.full_label || node.label}`, `
            <div class="stack" style="gap:10px;">
              <div class="row" style="gap:8px;flex-wrap:wrap;">
                <span class="badge badge-purple">${esc(node.kind)}</span>
                <span class="badge badge-cyan">Sample Size: n=${node.sample_size ?? node.weight}</span>
                ${node.marks_lost_opp ? `<span class="badge badge-red">-${node.marks_lost_opp} opp marks</span>` : ''}
              </div>
              <p class="tiny muted"><strong>Association Note:</strong> Connected edges show observed co-occurrence in your records, not proven causation.</p>
              ${evRecs.length ? `
                <div>
                  <strong class="tiny">SUPPORTING EVIDENCE RECORDS (${evRecs.length})</strong>
                  <div class="stack" style="gap:4px;margin-top:4px;max-height:260px;overflow-y:auto;">
                    ${evRecs.map((r) => `<div class="stepper-card tiny row-between"><span>${esc(r.label || r.source || 'Record')} ${r.error_code ? `(${esc(r.error_code)})` : ''}</span><span class="mono muted">${esc(r.date || '')}</span></div>`).join('')}
                  </div>
                </div>` : ''}
              <div>
                <strong class="tiny">CONNECTED EDGES (${connected.length})</strong>
                <div class="stack" style="gap:4px;margin-top:4px;">
                  ${connected.length ? connected.map((e) => `<div class="stepper-card tiny"><strong>${esc(e.relation)}</strong> (n=${e.weight}) · ${esc(e.source === node.id ? e.target : e.source)}</div>`).join('') : '<p class="small muted">No connected edges for this node yet.</p>'}
                </div>
              </div>
            </div>
          `);
        });
      });

      root.querySelectorAll('[data-graph-edge-idx]').forEach((g) => {
        g.addEventListener('click', () => {
          const edge = activeEdges[Number(g.dataset.graphEdgeIdx)];
          if (!edge) return;
          const evRecs = edge.evidence_records || [];
          app.openModal(`Edge Evidence: ${edge.relation}`, `
            <div class="stack" style="gap:10px;">
              <div class="row" style="gap:8px;flex-wrap:wrap;">
                <span class="badge badge-purple">${esc(edge.source)} ↔ ${esc(edge.target)}</span>
                <span class="badge badge-cyan">Observed n=${edge.weight}</span>
                ${edge.cross_section ? '<span class="badge badge-orange">Cross-Section Association</span>' : ''}
              </div>
              <p class="tiny muted">${esc(edge.disclaimer || 'Observed co-occurrence in your preparation records — not proven causation.')}</p>
              ${evRecs.length ? `
                <div class="stack" style="gap:4px;max-height:260px;overflow-y:auto;">
                  ${evRecs.map((r) => `<div class="stepper-card tiny row-between"><span>${esc(r.label || r.source || 'Record')}</span><span class="mono muted">${esc(r.date || '')}</span></div>`).join('')}
                </div>` : '<p class="small muted">Aggregated edge without individual question rows.</p>'}
            </div>
          `);
        });
      });
    };
    bindGraphClicks();

    root.querySelectorAll('[data-inspect-error-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const e = tier1.error_investigation.matrix[Number(row.dataset.inspectErrorIdx)];
        if (!e) return;
        app.openModal(`Error Investigation: ${e.code}`, `
          <div class="stack" style="gap:8px;">
            <p class="small"><strong>${esc(e.label)}</strong></p>
            <div class="stepper-card tiny">Occurrences: <strong>${e.occurrences}</strong> · Recurrence: <strong>${e.recurrence_rate_pct}%</strong> · Neg Penalty: <strong class="text-red">-${e.marks_lost_neg}</strong> · Opp Cost: <strong class="text-red">-${e.marks_lost_opp}</strong></div>
            <div class="stepper-card tiny">Confirmed Root Causes: ${e.top_root_causes.map((r) => `${esc(r.label)} (${r.count}x)`).join(', ') || 'None confirmed'}</div>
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
    document.getElementById('p-prev')?.addEventListener('click', () => { if (passagePage > 0) { passagePage--; renderAnalytics(root, state, app, subModule); } });
    document.getElementById('p-next')?.addEventListener('click', () => { if ((passagePage + 1) * PAGE_SIZE < (tier1.passage_intelligence.register || []).length) { passagePage++; renderAnalytics(root, state, app, subModule); } });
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
    document.getElementById('r-prev')?.addEventListener('click', () => { if (revisionPage > 0) { revisionPage--; renderAnalytics(root, state, app, subModule); } });
    document.getElementById('r-next')?.addEventListener('click', () => { if ((revisionPage + 1) * PAGE_SIZE < (tier1.retention_intelligence.register || []).length) { revisionPage++; renderAnalytics(root, state, app, subModule); } });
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
        { label: 'Deduped Study Min', data: tod.map((t) => t.minutes), backgroundColor: '#6366f1', borderRadius: 6 },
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
    const sb = mi.score_bridge || mi.waterfall || {};
    renderTrajectoryChart('t1-mock-traj', mi.comparable_mocks, { rollingAvg: mi.rolling_avg, alreadyComparable: true });
    // Exact algebraic score bridge: Gross Correct - Negative Penalty = Net Score (NO counterfactuals mixed in!)
    renderGroupedBarChart(
      't1-waterfall-bar',
      ['Gross Correct (+)', 'Negative Penalty (−)', 'Net Score (=)'],
      [{
        label: 'Marks (Exact Algebraic Bridge)',
        data: [sb.gross_correct_marks ?? 0, -(sb.negative_penalty_marks ?? 0), sb.net_score ?? 0],
        backgroundColor: ['#059669', '#e11d48', '#4f46e5'],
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
            <div class="stepper-card tiny">Negative Penalty: <strong class="text-red">-${m.negative_marks}</strong> · Wrong→Correct Counterfactual: <strong class="text-purple">+${m.opportunity_cost}</strong></div>
            <div class="stepper-card tiny"><strong>Strategic Flags:</strong><ul style="margin:4px 0 0 16px;">${(m.autopsy.strategic_flags || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>
          </div>
        `);
      });
    });
  }

  if (subModule === 'readiness') {
    document.getElementById('ql-prev')?.addEventListener('click', () => { if (ledgerPage > 0) { ledgerPage--; renderAnalytics(root, state, app, subModule); } });
    document.getElementById('ql-next')?.addEventListener('click', () => { if ((ledgerPage + 1) * PAGE_SIZE < (tier1.readiness_and_experiments.question_ledger || []).length) { ledgerPage++; renderAnalytics(root, state, app, subModule); } });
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
            <div class="stepper-card tiny">Date: <strong>${esc(q.logged_date)}</strong> · Source: <strong>${esc(q.source_name)}</strong> · Outcome: <strong>${esc(q.outcome)}</strong> · Tier: <strong>${esc(q.evidence_tier)}</strong></div>
            <div class="stepper-card tiny">Skill: <strong>${esc(q.skill_label)}</strong> · Topic: <strong>${esc(q.topic_key || '—')}</strong> · Difficulty: <strong>${esc(q.difficulty_level)}</strong> · Confidence: <strong>${esc(q.confidence_level)}</strong></div>
            <div class="stepper-card tiny">Passage Ref: ${esc(q.passage_ref || '—')} · Time: ${q.time_seconds ? `${q.time_seconds}s` : '—'}</div>
            <div class="stepper-card tiny">Errors: ${esc(q.primary_error_code || 'None')} ${q.secondary_error_code ? `+ ${esc(q.secondary_error_code)}` : ''} · Root Cause: ${esc(q.root_cause || 'Not sure')}</div>
            ${q.notes ? `<div class="stepper-card tiny">Notes: ${esc(q.notes)}</div>` : ''}
          </div>
        `);
      });
    });
  }
}
