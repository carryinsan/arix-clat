// Interactive Chart.js visualizations with automatic cleanup

const activeCharts = new Map();

export function destroyAllCharts() {
  for (const chart of activeCharts.values()) {
    try {
      chart.destroy();
    } catch {
      // ignore
    }
  }
  activeCharts.clear();
}

function makeChart(canvasId, config) {
  const el = document.getElementById(canvasId);
  if (!el || typeof window.Chart === 'undefined') return null;
  if (activeCharts.has(canvasId)) {
    activeCharts.get(canvasId).destroy();
  }
  const chart = new window.Chart(el.getContext('2d'), config);
  activeCharts.set(canvasId, chart);
  return chart;
}

const commonGrid = { color: 'rgba(15,23,42,0.08)' };
const commonTick = { color: '#475569', font: { family: "'IBM Plex Mono', monospace", size: 11 } };

export function renderTrajectoryChart(canvasId, mocks) {
  const sorted = [...mocks].sort((a, b) => String(a.mock_date).localeCompare(String(b.mock_date)));
  const labels = sorted.length ? sorted.map((m) => `${m.name} (${m.mock_date.slice(5)})`) : ['No mocks yet'];
  const scores = sorted.length ? sorted.map((m) => Number(m.net_score || 0)) : [0];
  const accs = sorted.length ? sorted.map((m) => Number(m.accuracy || 0)) : [0];

  return makeChart(canvasId, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Net Score',
          data: scores,
          borderColor: '#4f46e5',
          backgroundColor: 'rgba(79,70,229,0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#22d3ee'
        },
        {
          label: 'Accuracy %',
          data: accs,
          borderColor: '#a855f7',
          backgroundColor: 'transparent',
          borderDash: [5, 4],
          tension: 0.3,
          pointRadius: 3,
          pointBackgroundColor: '#a855f7'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#334155', font: { size: 11 } } } },
      scales: {
        x: { grid: commonGrid, ticks: commonTick },
        y: { grid: commonGrid, ticks: commonTick, beginAtZero: true }
      }
    }
  });
}

export function renderErrorDistributionChart(canvasId, errorLogs) {
  const counts = {};
  for (const e of errorLogs) {
    const sec = e.section || 'other';
    counts[sec] = (counts[sec] || 0) + Number(e.occurrence_count || 1);
  }
  const entries = Object.entries(counts);
  const labels = entries.length ? entries.map(([k]) => k.toUpperCase()) : ['NO ERRORS LOGGED'];
  const values = entries.length ? entries.map(([, v]) => v) : [1];
  const colors = entries.length
    ? ['#38bdf8', '#a855f7', '#f97316', '#facc15', '#10b981', '#f43f5e']
    : ['rgba(148,163,184,0.2)'];

  return makeChart(canvasId, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: colors, borderColor: '#050a14', borderWidth: 2 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: { legend: { position: 'right', labels: { color: '#334155', font: { size: 11 } } } }
    }
  });
}

export function renderBalanceChart(canvasId, balanceDetail) {
  const labels = balanceDetail.map((b) => b.label);
  const target = balanceDetail.map((b) => b.target_pct);
  const actual = balanceDetail.map((b) => b.actual_pct);

  return makeChart(canvasId, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Blueprint Target %', data: target, backgroundColor: 'rgba(148,163,184,0.35)', borderRadius: 6 },
        { label: 'Your Practice %', data: actual, backgroundColor: '#22d3ee', borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#334155' } } },
      scales: {
        x: { grid: commonGrid, ticks: commonTick },
        y: { grid: commonGrid, ticks: commonTick, beginAtZero: true, max: 60 }
      }
    }
  });
}

export function renderSkillRadarChart(canvasId, dimensions) {
  const entries = Object.values(dimensions.section_breakdown || {});
  const labels = entries.length ? entries.map((s) => s.label) : ['English', 'Legal', 'Logical', 'QT', 'GK'];
  const data = entries.length ? entries.map((s) => s.avg_accuracy) : [0, 0, 0, 0, 0];

  return makeChart(canvasId, {
    type: 'radar',
    data: {
      labels,
      datasets: [
        {
          label: 'Section Accuracy %',
          data,
          borderColor: '#facc15',
          backgroundColor: 'rgba(250,204,21,0.18)',
          pointBackgroundColor: '#facc15'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#334155' } } },
      scales: {
        r: {
          min: 0,
          max: 100,
          grid: { color: 'rgba(148,163,184,0.16)' },
          angleLines: { color: 'rgba(148,163,184,0.16)' },
          pointLabels: { color: '#334155', font: { size: 11 } },
          ticks: { display: false }
        }
      }
    }
  });
}

// V8 Compatibility Export: accepts (canvasId, dailyLogs, blueprint) directly from analytics.js
export function renderSectionBalanceChart(canvasId, dailyLogs = [], blueprint = null) {
  const defaultTargets = [
    { key: 'english', label: 'English', target_pct: 20 },
    { key: 'legal', label: 'Legal', target_pct: 27 },
    { key: 'logical', label: 'Logical', target_pct: 20 },
    { key: 'quantitative', label: 'QT', target_pct: 10 },
    { key: 'gk', label: 'GK', target_pct: 23 }
  ];

  let targets = defaultTargets;
  if (blueprint && Array.isArray(blueprint.sections) && blueprint.sections.length) {
    const bpTotal = blueprint.sections.reduce((s, x) => s + Number(x.expected_questions || x.questions || 0), 0) || 120;
    targets = blueprint.sections.map((sec) => ({
      key: String(sec.key || sec.section_key || '').toLowerCase(),
      label: sec.label || sec.section_label || sec.key,
      target_pct: Math.round(((Number(sec.expected_questions || sec.questions || 0)) / bpTotal) * 100)
    }));
  }

  const counts = {};
  let grandTotal = 0;
  for (const log of Array.isArray(dailyLogs) ? dailyLogs : []) {
    const breakdown = log?.section_breakdown || log?.sections || null;
    if (breakdown && typeof breakdown === 'object') {
      for (const [k, v] of Object.entries(breakdown)) {
        const key = String(k).toLowerCase();
        const q = Number(typeof v === 'object' ? (v.questions ?? v.total_questions ?? v.attempted ?? 0) : v) || 0;
        counts[key] = (counts[key] || 0) + q;
        grandTotal += q;
      }
    }
  }

  const balanceDetail = targets.map((t) => ({
    label: t.label,
    target_pct: t.target_pct,
    actual_pct: grandTotal > 0 ? Math.round(((counts[t.key] || 0) / grandTotal) * 100) : 0
  }));

  return renderBalanceChart(canvasId, balanceDetail);
}
