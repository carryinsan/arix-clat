// Interactive Chart.js visualizations with automatic cleanup & Tier-1 Analytics Charts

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

function normSection(sec) {
  const s = String(sec || '').trim().toLowerCase();
  if (s === 'quantitative' || s === 'quant' || s === 'qt' || s === 'maths') return 'qt';
  if (s.startsWith('eng')) return 'english';
  if (s.startsWith('leg')) return 'legal';
  if (s.startsWith('log')) return 'logical';
  if (s === 'gk' || s.includes('current') || s.includes('general')) return 'gk';
  return s;
}

function filterComparableForChart(mocks = []) {
  const sorted = [...(mocks || [])].sort((a, b) => String(a.mock_date || '').localeCompare(String(b.mock_date || '')));
  if (!sorted.length) return [];
  const full = sorted.filter((m) => (m.mock_type || 'full') === 'full');
  const pool = full.length ? full : sorted;
  const latest = pool[pool.length - 1];
  const sig = (m) =>
    `${m.mock_type || 'full'}|${String(m.blueprint_id || 'clat-standard-120').toLowerCase()}|${Number(m.max_marks || 0).toFixed(2)}|${Number(m.positive_mark ?? 1).toFixed(2)}:${Number(m.negative_mark ?? 0.25).toFixed(2)}`;
  const targetSig = sig(latest);
  return pool.filter((m) => sig(m) === targetSig);
}

export function renderTrajectoryChart(canvasId, mocks, { rollingAvg = null, alreadyComparable = false } = {}) {
  const sorted = alreadyComparable
    ? [...(mocks || [])].sort((a, b) => String(a.mock_date || '').localeCompare(String(b.mock_date || '')))
    : filterComparableForChart(mocks);
  const labels = sorted.length ? sorted.map((m) => `${m.name || 'Mock'} (${String(m.mock_date || '').slice(5)})`) : ['No comparable mocks yet'];
  const scores = sorted.length ? sorted.map((m) => Number(m.net_score || 0)) : [0];
  const accs = sorted.length ? sorted.map((m) => Number(m.accuracy || 0)) : [0];

  const datasets = [
    {
      label: 'Net Score (Comparable)',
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
  ];

  if (Array.isArray(rollingAvg) && rollingAvg.length === scores.length) {
    datasets.push({
      label: '3-Mock Rolling Avg',
      data: rollingAvg,
      borderColor: '#059669',
      backgroundColor: 'transparent',
      borderWidth: 2,
      tension: 0.3,
      pointRadius: 2
    });
  }

  return makeChart(canvasId, {
    type: 'line',
    data: { labels, datasets },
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
  for (const e of errorLogs || []) {
    const sec = normSection(e.section || 'other');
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
      datasets: [{ data: values, backgroundColor: colors, borderColor: '#ffffff', borderWidth: 2 }]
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
  const labels = (balanceDetail || []).map((b) => b.label);
  const target = (balanceDetail || []).map((b) => b.target_pct);
  const actual = (balanceDetail || []).map((b) => b.actual_pct);

  return makeChart(canvasId, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Blueprint Target % (Questions)', data: target, backgroundColor: 'rgba(148,163,184,0.38)', borderRadius: 6 },
        { label: 'Actual Practice Share % (Questions)', data: actual, backgroundColor: '#2563eb', borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#334155', font: { size: 11 } } } },
      scales: {
        x: { grid: commonGrid, ticks: commonTick },
        y: { grid: commonGrid, ticks: commonTick, beginAtZero: true, max: 60 }
      }
    }
  });
}

export function renderSkillRadarChart(canvasId, dimensions) {
  const entries = Object.values(dimensions?.section_breakdown || {});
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

// Fixed V10 Practice Balance Chart: reads daily_logs.section_counts (with fallback) & normalizes qt/quantitative
export function renderSectionBalanceChart(canvasId, dailyLogs = [], blueprint = null) {
  const defaultTargets = [
    { key: 'english', label: 'English', target_pct: 20 },
    { key: 'legal', label: 'Legal', target_pct: 27 },
    { key: 'logical', label: 'Logical', target_pct: 20 },
    { key: 'qt', label: 'QT', target_pct: 10 },
    { key: 'gk', label: 'GK', target_pct: 23 }
  ];

  let targets = defaultTargets;
  if (blueprint && Array.isArray(blueprint.sections) && blueprint.sections.length) {
    const bpTotal = blueprint.sections.reduce((s, x) => s + Number(x.expected_questions || x.questions || 0), 0) || 120;
    targets = blueprint.sections.map((sec) => ({
      key: normSection(sec.key || sec.section_key || ''),
      label: sec.label || sec.section_label || sec.key,
      target_pct: Math.round((Number(sec.expected_questions || sec.questions || 0) / bpTotal) * 100)
    }));
  }

  const counts = {};
  let grandTotal = 0;
  for (const log of Array.isArray(dailyLogs) ? dailyLogs : []) {
    const breakdown = log?.section_counts || log?.section_breakdown || log?.sections || null;
    if (breakdown && typeof breakdown === 'object') {
      for (const [k, v] of Object.entries(breakdown)) {
        const key = normSection(k);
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

// Tier-1 Analytics Charts: Scatter (Speed-Accuracy Frontier), Bar (Waterfall / Horizontal / Grouped), Line (Retention / Progression)
export function renderScatterChart(canvasId, points = [], { xLabel = 'Avg Time (sec)', yLabel = 'Accuracy %' } = {}) {
  return makeChart(canvasId, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: 'Observed Points',
          data: points.map((p) => ({ x: p.x, y: p.y, label: p.label, n: p.n })),
          backgroundColor: points.map((p) => p.color || '#4f46e5'),
          pointRadius: points.map((p) => Math.min(11, Math.max(4, Math.sqrt(Number(p.n || 1)) * 2.2)))
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const raw = ctx.raw || {};
              return `${raw.label || 'Point'}: ${raw.x}s · ${raw.y}% (n=${raw.n || 1})`;
            }
          }
        }
      },
      scales: {
        x: { grid: commonGrid, ticks: commonTick, title: { display: true, text: xLabel, color: '#475569', font: { size: 11 } } },
        y: { grid: commonGrid, ticks: commonTick, min: 0, max: 100, title: { display: true, text: yLabel, color: '#475569', font: { size: 11 } } }
      }
    }
  });
}

export function renderGroupedBarChart(canvasId, labels = [], datasets = [], { horizontal = false, maxY = undefined } = {}) {
  return makeChart(canvasId, {
    type: 'bar',
    data: { labels, datasets },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#334155', font: { size: 11 } } } },
      scales: {
        x: { grid: commonGrid, ticks: commonTick, beginAtZero: true },
        y: { grid: commonGrid, ticks: commonTick, beginAtZero: true, ...(maxY !== undefined ? { max: maxY } : {}) }
      }
    }
  });
}

export function renderMultiLineChart(canvasId, labels = [], datasets = [], { minY = 0, maxY = undefined } = {}) {
  return makeChart(canvasId, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#334155', font: { size: 11 } } } },
      scales: {
        x: { grid: commonGrid, ticks: commonTick },
        y: { grid: commonGrid, ticks: commonTick, min: minY, ...(maxY !== undefined ? { max: maxY } : {}) }
      }
    }
  });
}
