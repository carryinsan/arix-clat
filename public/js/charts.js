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

const commonGrid = { color: 'rgba(148,163,184,0.12)' };
const commonTick = { color: '#94a3b8', font: { family: "'JetBrains Mono', monospace", size: 11 } };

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
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34,211,238,0.15)',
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
      plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } },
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
      plugins: { legend: { position: 'right', labels: { color: '#cbd5e1', font: { size: 11 } } } }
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
      plugins: { legend: { labels: { color: '#cbd5e1' } } },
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
      plugins: { legend: { labels: { color: '#cbd5e1' } } },
      scales: {
        r: {
          min: 0,
          max: 100,
          grid: { color: 'rgba(148,163,184,0.16)' },
          angleLines: { color: 'rgba(148,163,184,0.16)' },
          pointLabels: { color: '#cbd5e1', font: { size: 11 } },
          ticks: { display: false }
        }
      }
    }
  });
}
