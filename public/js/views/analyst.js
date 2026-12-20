// View 6: AI Performance Analyst (Groq 3-Key Failover, 3-Part Evidence Standard)
import { esc, apiFetch } from '../api.js';

const PRESET_QUESTIONS = [
  'What is my biggest weakness?',
  'Am I improving?',
  'Am I doing enough QT?',
  'What mistakes am I repeatedly making?',
  'Which month was my best?',
  'What should I prioritise next week?'
];

export function renderAnalyst(root, state, app) {
  const conf = state.analytics.confidence;

  root.innerHTML = `
    <div class="stack">
      <div class="glass-card glow">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="kpi-label text-purple">EVIDENCE-GROUNDED AI PERFORMANCE ANALYST</div>
            <h2 style="font-family:var(--font-display);font-size:20px;">Strategic Interpretation of Your Deterministic Data</h2>
            <p class="small muted">Strictly grounded in your recorded telemetry. Follows the 3-part Evidence Standard (Evidence · Interpretation · Suggested Action). Never generates questions or guarantees AIR.</p>
          </div>
          <span class="badge ${conf.level === 'Strong' ? 'badge-green' : conf.level === 'Developing' ? 'badge-orange' : 'badge-red'}">
            Data Confidence: ${esc(conf.level)}
          </span>
        </div>

        <div class="row" style="margin:12px 0;">
          ${PRESET_QUESTIONS.map((q) => `<button type="button" class="chip-btn" data-preset="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>

        <form id="ai-form" class="row" style="align-items:stretch;">
          <input type="text" id="ai-question" placeholder="Ask about your trends, error convergence, mock strategy, or section balance..." style="flex:1;" required />
          <button type="submit" class="btn btn-primary" id="ai-submit">Analyse</button>
        </form>

        <div class="row" style="margin-top:12px;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-weekly-brief">Generate Weekly AI Briefing (+25 XP)</button>
          <button type="button" class="btn btn-gold btn-sm" id="btn-monthly-debrief">Generate Monthly AI Debrief (+50 XP)</button>
        </div>
      </div>

      <div id="ai-output-card" class="glass-card hidden">
        <div class="row-between" style="margin-bottom:10px;">
          <strong id="ai-output-title">Analyst Output</strong>
          <span id="ai-output-meta" class="badge badge-purple"></span>
        </div>
        <div id="ai-output-body" class="ai-response-box"></div>
      </div>

      <!-- Saved Weekly & Monthly Briefings -->
      <div class="grid grid-2">
        <div class="glass-card">
          <div class="section-heading"><span>Saved Weekly Briefings (${state.weekly_reports.length})</span></div>
          <div class="stack" style="gap:10px;">
            ${
              state.weekly_reports.length
                ? state.weekly_reports
                    .slice(0, 5)
                    .map(
                      (r) => `
                  <div class="stepper-card">
                    <div class="row-between"><strong class="mono small">Week of ${esc(r.week_start)}</strong><span class="badge badge-cyan">Weekly</span></div>
                    <div class="small muted" style="white-space:pre-wrap;max-height:140px;overflow-y:auto;">${esc(r.summary_markdown)}</div>
                  </div>`
                    )
                    .join('')
                : `<p class="small muted">No weekly briefings generated yet.</p>`
            }
          </div>
        </div>

        <div class="glass-card">
          <div class="section-heading"><span>Saved Monthly Debriefs (${state.monthly_reports.length})</span></div>
          <div class="stack" style="gap:10px;">
            ${
              state.monthly_reports.length
                ? state.monthly_reports
                    .slice(0, 5)
                    .map(
                      (r) => `
                  <div class="stepper-card">
                    <div class="row-between"><strong class="mono small">Month ${esc(r.report_month)}</strong><span class="badge badge-gold">Monthly</span></div>
                    <div class="small muted" style="white-space:pre-wrap;max-height:140px;overflow-y:auto;">${esc(r.summary_markdown)}</div>
                  </div>`
                    )
                    .join('')
                : `<p class="small muted">No monthly debriefs generated yet.</p>`
            }
          </div>
        </div>
      </div>
    </div>
  `;

  const runQuery = async (mode, question = '') => {
    const outCard = document.getElementById('ai-output-card');
    const outTitle = document.getElementById('ai-output-title');
    const outMeta = document.getElementById('ai-output-meta');
    const outBody = document.getElementById('ai-output-body');
    outCard.classList.remove('hidden');
    outTitle.textContent = mode === 'weekly_briefing' ? 'Weekly AI Briefing' : mode === 'monthly_debrief' ? 'Monthly AI Debrief' : question;
    outMeta.textContent = 'Running deterministic synthesis...';
    outBody.textContent = 'Analyzing your Supabase telemetry across active detectors...';

    try {
      const res = await apiFetch('/api/ai/analyze', { method: 'POST', body: { mode, question } });
      outMeta.textContent = `${res.model} · Confidence: ${res.confidence}`;
      outBody.textContent = res.analysis;
      if (res.reward?.xp_awarded) {
        app.toast(`Report saved (+${res.reward.xp_awarded} XP, +${res.reward.shards_awarded} Shards)`, 'gold');
        if (res.reward.leveled_up) app.showLevelUp(res.reward.new_level);
        await app.refreshState(false);
      }
    } catch (err) {
      outMeta.textContent = 'Error';
      outBody.textContent = err.message;
      app.toast(err.message, 'error');
    }
  };

  root.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('ai-question').value = btn.dataset.preset;
      runQuery('qa', btn.dataset.preset);
    });
  });

  document.getElementById('ai-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('ai-question').value.trim();
    if (q) runQuery('qa', q);
  });

  document.getElementById('btn-weekly-brief')?.addEventListener('click', () => runQuery('weekly_briefing'));
  document.getElementById('btn-monthly-debrief')?.addEventListener('click', () => runQuery('monthly_debrief'));
}
