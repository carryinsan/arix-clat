// View 6: AI Performance Analyst — Rich Markdown, Tables, LaTeX Math & Saved Chat History
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

const PRESET_QUESTIONS = [
  'What is my biggest weakness?',
  'Am I improving?',
  'Am I doing enough QT?',
  'What mistakes am I repeatedly making?',
  'Which month was my best?',
  'What should I prioritise next week?'
];

function formatChatTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(iso));
  } catch {
    return String(iso).slice(0, 16);
  }
}

function modeBadge(mode) {
  if (mode === 'weekly_briefing') return '<span class="badge badge-cyan">Weekly</span>';
  if (mode === 'monthly_debrief') return '<span class="badge badge-gold">Monthly</span>';
  return '<span class="badge badge-purple">Q&amp;A</span>';
}

export function renderAnalyst(root, state, app) {
  const conf = state.analytics.confidence;
  let historyItems = Array.isArray(state.ai_history) ? [...state.ai_history] : [];
  let activeChatId = historyItems[0]?.id || null;
  let activeRawMarkdown = historyItems[0]?.analysis || '';
  let searchFilter = '';

  root.innerHTML = `
    <div class="stack">
      <div class="glass-card glow">
        <div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:10px;">
          <div>
            <div class="kpi-label text-purple">EVIDENCE-GROUNDED AI PERFORMANCE ANALYST</div>
            <h2 style="font-family:var(--font-display);font-size:20px;">Strategic Interpretation of Your Deterministic Data</h2>
            <p class="small muted">Grounded strictly in your recorded practice, mocks, and mistakes. Supports clean tables, headings, lists, and math formulas — and saves every answer to your chat history.</p>
          </div>
          <span class="badge ${conf.level === 'Strong' ? 'badge-green' : conf.level === 'Developing' ? 'badge-orange' : 'badge-red'}">
            Data Confidence: ${esc(conf.level)}
          </span>
        </div>

        <div class="row" style="margin:12px 0;flex-wrap:wrap;gap:8px;">
          ${PRESET_QUESTIONS.map((q) => `<button type="button" class="chip-btn" data-preset="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>

        <form id="ai-form" class="row" style="align-items:stretch;gap:8px;">
          <input type="text" id="ai-question" placeholder="Ask about your trends, error patterns, mock strategy, or section balance..." style="flex:1;" required />
          <button type="submit" class="btn btn-primary" id="ai-submit">Analyse</button>
        </form>

        <div class="row" style="margin-top:12px;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-weekly-brief">Generate Weekly AI Briefing (+25 XP)</button>
          <button type="button" class="btn btn-gold btn-sm" id="btn-monthly-debrief">Generate Monthly AI Debrief (+50 XP)</button>
        </div>

        <details style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(148,163,184,0.2);">
          <summary class="small muted" style="cursor:pointer;">
            Groq LLM Key Status: <strong style="color:${state.profile?.has_custom_groq_key ? '#16a34a' : '#2563eb'};">${state.profile?.has_custom_groq_key ? 'Personal Key Connected (GPT-OSS 120B / 20B)' : 'Built-In Engine + Groq Active (Optional Personal Key)'}</strong>
          </summary>
          <form id="groq-key-form" class="row" style="margin-top:10px;gap:8px;align-items:center;">
            <input type="password" id="groq-key-input" placeholder="Paste free Groq API key (gsk_...) from console.groq.com/keys" style="flex:1;" autocomplete="off" />
            <button type="submit" class="btn btn-primary btn-sm">Save Key</button>
            ${state.profile?.has_custom_groq_key ? '<button type="button" id="groq-key-clear" class="btn btn-outline btn-sm">Clear</button>' : ''}
          </form>
          <p class="muted tiny" style="margin-top:6px;">Stored privately in your isolated account only (never exposed to browser or GitHub).</p>
        </details>
      </div>

      <!-- Richly Formatted Active AI Response -->
      <div id="ai-output-card" class="glass-card ${historyItems.length ? '' : 'hidden'}">
        <div class="row-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <div>
            <div class="tiny muted" id="ai-output-time"></div>
            <strong id="ai-output-title" style="font-size:16px;color:#0f172a;">Analyst Output</strong>
          </div>
          <div class="row" style="gap:8px;align-items:center;">
            <span id="ai-output-meta" class="badge badge-purple"></span>
            <button type="button" id="ai-copy-btn" class="btn btn-outline btn-sm">Copy</button>
          </div>
        </div>
        <div id="ai-output-body" class="ai-response-box"></div>
      </div>

      <!-- Saved AI Chat History (Persisted in Supabase per user) -->
      <div class="glass-card">
        <div class="row-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <div>
            <h3 style="margin-bottom:2px;">Saved AI Chat History (<span id="ai-history-count">${historyItems.length}</span>)</h3>
            <p class="tiny muted">Every question, weekly briefing, and monthly debrief is saved automatically to your account. Click any item to view it in full.</p>
          </div>
          <div class="row" style="gap:8px;align-items:center;">
            <input type="search" id="ai-history-search" placeholder="Search saved chats..." style="min-width:190px;padding:6px 10px;font-size:13px;" />
            <button type="button" id="ai-clear-history" class="btn btn-outline btn-sm" ${historyItems.length ? '' : 'disabled'}>Clear All</button>
          </div>
        </div>
        <div id="ai-history-list" class="ai-history-list"></div>
      </div>

      <!-- Saved Weekly & Monthly Briefings (Richly Rendered) -->
      <div class="grid grid-2">
        <div class="glass-card">
          <div class="section-heading"><span>Saved Weekly Briefings (${state.weekly_reports.length})</span></div>
          <div class="stack" style="gap:10px;">
            ${
              state.weekly_reports.length
                ? state.weekly_reports
                    .slice(0, 5)
                    .map(
                      (r, idx) => `
                  <div class="stepper-card">
                    <div class="row-between" style="margin-bottom:6px;">
                      <strong class="mono small">Week of ${esc(r.week_start)}</strong>
                      <div class="row" style="gap:6px;">
                        <span class="badge badge-cyan">Weekly</span>
                        <button type="button" class="btn btn-outline btn-sm" data-open-weekly="${idx}">Read Full</button>
                      </div>
                    </div>
                    <div class="ai-history-preview">${renderRichMarkdown(r.summary_markdown)}</div>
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
                      (r, idx) => `
                  <div class="stepper-card">
                    <div class="row-between" style="margin-bottom:6px;">
                      <strong class="mono small">Month ${esc(r.report_month)}</strong>
                      <div class="row" style="gap:6px;">
                        <span class="badge badge-gold">Monthly</span>
                        <button type="button" class="btn btn-outline btn-sm" data-open-monthly="${idx}">Read Full</button>
                      </div>
                    </div>
                    <div class="ai-history-preview">${renderRichMarkdown(r.summary_markdown)}</div>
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

  const showInViewer = (entry) => {
    const outCard = document.getElementById('ai-output-card');
    const outTitle = document.getElementById('ai-output-title');
    const outTime = document.getElementById('ai-output-time');
    const outMeta = document.getElementById('ai-output-meta');
    const outBody = document.getElementById('ai-output-body');
    if (!entry) {
      outCard?.classList.add('hidden');
      return;
    }
    activeChatId = entry.id || null;
    activeRawMarkdown = entry.analysis || '';
    outCard.classList.remove('hidden');
    outTitle.textContent = entry.question || 'Analyst Output';
    outTime.textContent = entry.created_at ? `Saved ${formatChatTime(entry.created_at)}` : '';
    outMeta.textContent = `${entry.model || 'AI Analyst'} · Confidence: ${entry.confidence || conf.level}`;
    outBody.innerHTML = renderRichMarkdown(entry.analysis || '');
    renderHistoryList();
  };

  const renderHistoryList = () => {
    const listEl = document.getElementById('ai-history-list');
    const countEl = document.getElementById('ai-history-count');
    const clearBtn = document.getElementById('ai-clear-history');
    if (countEl) countEl.textContent = String(historyItems.length);
    if (clearBtn) clearBtn.disabled = historyItems.length === 0;
    if (!listEl) return;

    const q = searchFilter.trim().toLowerCase();
    const filtered = q
      ? historyItems.filter(
          (item) =>
            String(item.question || '').toLowerCase().includes(q) ||
            String(item.analysis || '').toLowerCase().includes(q)
        )
      : historyItems;

    if (!filtered.length) {
      listEl.innerHTML = `<p class="small muted">${
        historyItems.length ? 'No saved chats match your search.' : 'No saved AI chats yet. Ask a question above and it will be saved here automatically.'
      }</p>`;
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (item) => `
      <div class="ai-history-item ${item.id === activeChatId ? 'active' : ''}" data-chat-open="${esc(item.id)}" style="cursor:pointer;">
        <div class="row-between" style="gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:8px;align-items:center;flex:1;min-width:200px;">
            ${modeBadge(item.mode)}
            <strong style="font-size:14px;color:#0f172a;">${esc(item.question)}</strong>
          </div>
          <div class="row" style="gap:8px;align-items:center;">
            <span class="tiny muted mono">${esc(formatChatTime(item.created_at))}</span>
            <button type="button" class="btn btn-outline btn-sm" data-chat-delete="${esc(item.id)}" title="Delete chat">Delete</button>
          </div>
        </div>
        <div class="tiny muted" style="margin-top:4px;">Model: ${esc(item.model || 'AI Analyst')} · Confidence: ${esc(item.confidence || 'Low')}</div>
      </div>`
      )
      .join('');

    listEl.querySelectorAll('[data-chat-open]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-chat-delete]')) return;
        const id = card.dataset.chatOpen;
        const found = historyItems.find((x) => String(x.id) === String(id));
        if (found) {
          showInViewer(found);
          document.getElementById('ai-output-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    listEl.querySelectorAll('[data-chat-delete]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.dataset.chatDelete;
        try {
          const res = await apiFetch(`/api/ai/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
          historyItems = Array.isArray(res.items) ? res.items : historyItems.filter((x) => String(x.id) !== String(id));
          state.ai_history = historyItems;
          if (String(activeChatId) === String(id)) {
            showInViewer(historyItems[0] || null);
          } else {
            renderHistoryList();
          }
          app.toast('Chat removed from history.', 'info');
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  };

  // Initial render of latest saved chat & history list
  if (historyItems.length) {
    showInViewer(historyItems[0]);
  } else {
    renderHistoryList();
  }

  const runQuery = async (mode, question = '') => {
    const outCard = document.getElementById('ai-output-card');
    const outTitle = document.getElementById('ai-output-title');
    const outTime = document.getElementById('ai-output-time');
    const outMeta = document.getElementById('ai-output-meta');
    const outBody = document.getElementById('ai-output-body');
    const submitBtn = document.getElementById('ai-submit');

    outCard.classList.remove('hidden');
    outTitle.textContent = mode === 'weekly_briefing' ? 'Weekly AI Performance Briefing' : mode === 'monthly_debrief' ? 'Monthly AI Performance Debrief' : question;
    outTime.textContent = 'Generating...';
    outMeta.textContent = 'Running deterministic synthesis...';
    outBody.innerHTML = '<p class="small muted">Analyzing your Supabase telemetry across active detectors...</p>';
    if (submitBtn) submitBtn.disabled = true;

    try {
      const res = await apiFetch('/api/ai/analyze', { method: 'POST', body: { mode, question } });
      const entry = res.chat_entry || {
        id: `local_${Date.now()}`,
        mode,
        question: outTitle.textContent,
        analysis: res.analysis,
        model: res.model,
        confidence: res.confidence,
        created_at: new Date().toISOString()
      };
      if (Array.isArray(res.ai_history)) {
        historyItems = res.ai_history;
      } else {
        historyItems = [entry, ...historyItems].slice(0, 40);
      }
      state.ai_history = historyItems;
      showInViewer(entry);

      if (res.reward?.xp_awarded) {
        app.toast(`Report saved (+${res.reward.xp_awarded} XP, +${res.reward.shards_awarded} Shards)`, 'gold');
        if (res.reward.leveled_up) app.showLevelUp(res.reward.new_level);
        await app.refreshState(false);
      }
    } catch (err) {
      outTime.textContent = '';
      outMeta.textContent = 'Error';
      outBody.innerHTML = `<p class="error-text">${esc(err.message)}</p>`;
      app.toast(err.message, 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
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

  document.getElementById('ai-copy-btn')?.addEventListener('click', async () => {
    if (!activeRawMarkdown) return;
    try {
      await navigator.clipboard.writeText(activeRawMarkdown);
      app.toast('Copied analysis to clipboard.', 'info');
    } catch {
      app.toast('Could not copy to clipboard.', 'error');
    }
  });

  document.getElementById('ai-history-search')?.addEventListener('input', (e) => {
    searchFilter = e.target.value || '';
    renderHistoryList();
  });

  document.getElementById('ai-clear-history')?.addEventListener('click', async () => {
    if (!historyItems.length) return;
    try {
      await apiFetch('/api/ai/history', { method: 'DELETE' });
      historyItems = [];
      state.ai_history = [];
      showInViewer(null);
      renderHistoryList();
      app.toast('AI chat history cleared.', 'info');
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  root.querySelectorAll('[data-open-weekly]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = state.weekly_reports[Number(btn.dataset.openWeekly)];
      if (r) app.openModal(`Weekly Briefing · Week of ${r.week_start}`, renderRichMarkdown(r.summary_markdown));
    });
  });

  root.querySelectorAll('[data-open-monthly]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = state.monthly_reports[Number(btn.dataset.openMonthly)];
      if (r) app.openModal(`Monthly Debrief · ${r.report_month}`, renderRichMarkdown(r.summary_markdown));
    });
  });

  document.getElementById('groq-key-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = document.getElementById('groq-key-input')?.value?.trim() || '';
    if (!key.startsWith('gsk_')) {
      app.toast('Groq API keys start with gsk_. Get a free key at console.groq.com/keys.', 'error');
      return;
    }
    try {
      await apiFetch('/api/profile', { method: 'PATCH', body: { custom_groq_key: key } });
      app.toast('Personal Groq API key saved to your private vault!', 'gold');
      await app.refreshState(true);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  document.getElementById('groq-key-clear')?.addEventListener('click', async () => {
    try {
      await apiFetch('/api/profile', { method: 'PATCH', body: { custom_groq_key: '' } });
      app.toast('Personal Groq key removed. Built-in Deterministic Engine active.', 'info');
      await app.refreshState(true);
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });
}
