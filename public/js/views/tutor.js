// V9 View: Dedicated AI Tutor (Strictly OpenRouter 7-Key Rotation: nvidia/nemotron-3-ultra-550b-a55b:free)
// Completely separate from AI Analyst (which uses Groq).
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

const TUTOR_MODES = [
  { key: 'explain', label: 'Explain Concept' },
  { key: 'passage', label: 'Passage Structure' },
  { key: 'option_analysis', label: 'Option Analysis' },
  { key: 'hint', label: 'Progressive Hints' },
  { key: 'socratic', label: 'Socratic Mode' },
  { key: 'changed_fact', label: 'Changed-Fact Drill' },
  { key: 'transfer', label: 'Transfer Exercise' }
];

export function renderTutor(root, state, app) {
  let history = Array.isArray(state.tutor_history) ? [...state.tutor_history] : [];
  let activeEntry = history[0] || null;

  const draw = () => {
    const materials = state.study_materials || [];
    root.innerHTML = `
      <div class="stack">
        <div class="glass-card glow">
          <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <div class="kpi-label text-cyan">ADAPTIVE AI TUTOR (SEPARATE FROM AI ANALYST)</div>
              <h2 style="font-size:21px;">Concept Teaching, Passage Breakdown &amp; Socratic Guidance</h2>
              <p class="small muted">Powered by your rotating OpenRouter free keys (<code>${esc(state.profile?.openrouter_model || 'nvidia/nemotron-3-ultra-550b-a55b:free')}</code>). Distinguishes source facts, inference, and uncertainty.</p>
            </div>
            <span class="badge badge-purple">OpenRouter Keys: ${state.profile?.openrouter_key_count || 0}/7</span>
          </div>

          <form id="tutor-form" class="stack" style="gap:10px;">
            <div class="grid grid-4" style="gap:10px;">
              <div>
                <label class="tiny muted">Teaching Mode</label>
                <select id="tutor-mode">
                  ${TUTOR_MODES.map((m) => `<option value="${m.key}">${m.label}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="tiny muted">Depth</label>
                <select id="tutor-depth">
                  <option value="beginner">Beginner</option>
                  <option value="standard" selected>Standard</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label class="tiny muted">Section</label>
                <select id="tutor-sec">
                  <option value="legal">Legal Reasoning</option>
                  <option value="english">English Language</option>
                  <option value="logical">Logical Reasoning</option>
                  <option value="quantitative">Quantitative Techniques</option>
                  <option value="gk">Current Affairs &amp; GK</option>
                </select>
              </div>
              <div>
                <label class="tiny muted">Ground in Study Library (Optional)</label>
                <select id="tutor-mat">
                  <option value="">General CLAT Knowledge</option>
                  ${materials.map((m) => `<option value="${esc(m.id)}">${esc(m.title)} (${m.page_count || 1}p)</option>`).join('')}
                </select>
              </div>
            </div>

            <textarea id="tutor-prompt" rows="3" placeholder="Paste a passage, a confusing option pair, a legal principle, or a QT math problem to learn step by step..." required></textarea>

            <div class="row-between" style="flex-wrap:wrap;gap:10px;">
              <label class="row small" style="gap:8px;cursor:pointer;">
                <input type="checkbox" id="tutor-locked" />
                <span><strong>Locked Test Mode</strong> (do not reveal the final answer — hints &amp; scaffolding only)</span>
              </label>
              <button type="submit" id="tutor-submit" class="btn btn-primary">Ask AI Tutor</button>
            </div>
          </form>
        </div>

        ${
          activeEntry
            ? `<div class="glass-card" id="tutor-viewer">
                <div class="row-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px;">
                  <div>
                    <div class="row" style="gap:6px;margin-bottom:4px;">
                      <span class="badge badge-cyan">${esc(activeEntry.mode)}</span>
                      <span class="badge badge-purple">${esc(activeEntry.depth)}</span>
                      ${activeEntry.locked_test_mode ? '<span class="badge badge-gold">Locked Test Mode</span>' : ''}
                    </div>
                    <strong style="font-size:15px;">${esc(activeEntry.prompt)}</strong>
                  </div>
                  <div class="row" style="gap:8px;">
                    <span class="badge badge-green">${esc(activeEntry.model)}${activeEntry.key_slot ? ` · Key #${activeEntry.key_slot}` : ''}</span>
                    <button type="button" id="tutor-to-rev" class="btn btn-gold btn-sm">+ Turn Into Revision Card</button>
                  </div>
                </div>
                <div class="ai-response-box">${renderRichMarkdown(activeEntry.response)}</div>
              </div>`
            : ''
        }

        <div class="glass-card">
          <div class="row-between" style="margin-bottom:10px;">
            <h3>Saved Tutor Sessions (${history.length})</h3>
            <button type="button" id="tutor-clear-hist" class="btn btn-outline btn-sm" ${history.length ? '' : 'disabled'}>Clear History</button>
          </div>
          <div class="ai-history-list">
            ${
              history.length
                ? history
                    .map(
                      (h) => `
                  <div class="ai-history-item ${activeEntry && activeEntry.id === h.id ? 'active' : ''}" data-open-tutor="${esc(h.id)}" style="cursor:pointer;">
                    <div class="row-between" style="gap:8px;">
                      <div>
                        <span class="badge badge-cyan tiny">${esc(h.mode)}</span>
                        <strong style="margin-left:6px;font-size:14px;">${esc(h.prompt.slice(0, 100))}</strong>
                      </div>
                      <span class="tiny muted mono">${esc(String(h.created_at || '').slice(0, 16).replace('T', ' '))}</span>
                    </div>
                  </div>`
                    )
                    .join('')
                : '<p class="small muted">No Tutor lessons saved yet. Ask a question above to start learning.</p>'
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('tutor-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('tutor-submit');
      btn.disabled = true;
      btn.textContent = 'Teaching...';
      try {
        const res = await apiFetch('/api/tutor/session', {
          method: 'POST',
          body: {
            mode: document.getElementById('tutor-mode').value,
            depth: document.getElementById('tutor-depth').value,
            section: document.getElementById('tutor-sec').value,
            material_id: document.getElementById('tutor-mat').value || null,
            locked_test_mode: document.getElementById('tutor-locked').checked,
            prompt: document.getElementById('tutor-prompt').value.trim()
          }
        });
        activeEntry = res.entry;
        history = Array.isArray(res.tutor_history) ? res.tutor_history : [res.entry, ...history];
        state.tutor_history = history;
        if (res.fallback) app.toast('Showing offline guided mode — add free OpenRouter keys in Settings for live Nemotron-3 Ultra.', 'info');
        draw();
      } catch (err) {
        app.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Ask AI Tutor';
      }
    });

    document.getElementById('tutor-to-rev')?.addEventListener('click', async () => {
      if (!activeEntry) return;
      try {
        await apiFetch('/api/revision/items', {
          method: 'POST',
          body: {
            item_type: 'tutor_lesson',
            section: activeEntry.section || 'general',
            prompt: activeEntry.prompt,
            expected_answer: 'Key Tutor Takeaway',
            explanation: activeEntry.response.slice(0, 1400),
            source_ref: `AI Tutor (${activeEntry.mode})`
          }
        });
        app.toast('Saved Tutor lesson as a Revision Card!', 'gold');
        await app.refreshState(false);
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-open-tutor]').forEach((el) => {
      el.addEventListener('click', () => {
        const found = history.find((x) => String(x.id) === el.dataset.openTutor);
        if (found) {
          activeEntry = found;
          draw();
        }
      });
    });

    document.getElementById('tutor-clear-hist')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/tutor/history', { method: 'DELETE' });
        history = [];
        activeEntry = null;
        state.tutor_history = [];
        app.toast('Tutor history cleared.', 'info');
        draw();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  };

  draw();
}
