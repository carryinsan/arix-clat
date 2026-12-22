// V9 View: Current Affairs Command Centre (Themes, Event vs Publication Date, Recall & 1-Click Revision)
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

const THEMES = [
  'All',
  'National',
  'International',
  'Polity & Constitution',
  'Law & Judiciary',
  'Economy & Finance',
  'Government Schemes',
  'Reports & Indices',
  'Appointments & Awards',
  'Science & Environment',
  'Organisations & Agreements'
];

export function renderCurrentAffairs(root, state, app) {
  let items = Array.isArray(state.current_affairs) ? [...state.current_affairs] : [];
  let activeTheme = 'All';

  const draw = () => {
    const filtered = activeTheme === 'All' ? items : items.filter((c) => c.theme === activeTheme);

    root.innerHTML = `
      <div class="stack">
        <div class="glass-card">
          <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <div class="kpi-label text-cyan">CURRENT AFFAIRS COMMAND CENTRE</div>
              <h2 style="font-size:21px;">Structured CLAT GK Briefings, Background Context &amp; Active Recall</h2>
              <p class="small muted">Organize daily news by CLAT themes with event date vs. publication date, source links, recall Q&amp;A, and 1-click conversion into spaced-repetition flashcards.</p>
            </div>
            <span class="badge badge-purple">${items.length} Saved Briefings</span>
          </div>

          <form id="ca-gen-form" class="grid grid-4" style="gap:10px;align-items:end;">
            <div>
              <label class="tiny muted">Exam Theme</label>
              <select id="ca-theme">
                ${THEMES.filter((t) => t !== 'All').map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="tiny muted">Topic / Article Notes</label>
              <input type="text" id="ca-topic" placeholder="e.g., Finance Commission 16th Terms of Reference..." required />
            </div>
            <div>
              <label class="tiny muted">Source URL (Optional)</label>
              <input type="url" id="ca-url" placeholder="https://pib.gov.in/..." />
            </div>
            <button type="submit" id="ca-gen-btn" class="btn btn-primary">Build Structured Briefing</button>
          </form>
        </div>

        <!-- Theme Filter Bar -->
        <div class="row" style="flex-wrap:wrap;gap:6px;">
          ${THEMES.map(
            (t) =>
              `<button type="button" data-theme-filter="${esc(t)}" class="chip-btn" style="${
                activeTheme === t ? 'background:#4f46e5;color:#fff;border-color:#4f46e5;' : ''
              }">${esc(t)}</button>`
          ).join('')}
        </div>

        <!-- Briefings List -->
        <div class="stack" style="gap:12px;">
          ${
            filtered.length
              ? filtered
                  .map(
                    (c) => `
                <div class="glass-card">
                  <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                    <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;">
                      <span class="badge badge-cyan">${esc(c.theme)}</span>
                      <strong style="font-size:16px;color:#0f172a;">${esc(c.headline)}</strong>
                    </div>
                    <div class="row" style="gap:6px;">
                      <button type="button" class="btn btn-primary btn-sm" data-ca-rev="${esc(c.id)}">+ Revision Card</button>
                      <button type="button" class="btn btn-outline btn-sm" data-ca-del="${esc(c.id)}">Delete</button>
                    </div>
                  </div>
                  <div class="tiny muted mono" style="margin-bottom:10px;">
                    Event Date: ${esc(c.event_date || '—')} · Published: ${esc(c.published_date || '—')}
                    ${Array.isArray(c.source_links) && c.source_links.length ? ` · Source: <a href="${esc(c.source_links[0])}" target="_blank" rel="noopener noreferrer">${esc(c.source_links[0])}</a>` : ''}
                  </div>
                  <div class="grid grid-2" style="gap:12px;">
                    <div>
                      <div class="tiny" style="font-weight:700;color:#4338ca;margin-bottom:4px;">WHAT HAPPENED</div>
                      <div class="small">${renderRichMarkdown(c.what_happened || '')}</div>
                    </div>
                    <div>
                      <div class="tiny" style="font-weight:700;color:#15803d;margin-bottom:4px;">WHY IT MATTERS FOR CLAT</div>
                      <div class="small">${renderRichMarkdown(c.why_it_matters || '')}</div>
                    </div>
                  </div>
                  ${
                    c.background
                      ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;">
                          <div class="tiny muted" style="font-weight:700;margin-bottom:4px;">STATIC BACKGROUND</div>
                          <div class="small">${renderRichMarkdown(c.background)}</div>
                        </div>`
                      : ''
                  }
                  ${
                    Array.isArray(c.important_facts) && c.important_facts.length
                      ? `<ul class="md-ul" style="margin-top:8px;">${c.important_facts.map((f) => `<li class="small">${esc(f)}</li>`).join('')}</ul>`
                      : ''
                  }
                  ${
                    Array.isArray(c.recall_questions) && c.recall_questions.length
                      ? `<details style="margin-top:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;">
                          <summary class="small" style="cursor:pointer;font-weight:600;color:#3730a3;">Active Recall Questions (${c.recall_questions.length})</summary>
                          <div class="stack" style="gap:8px;margin-top:8px;">
                            ${c.recall_questions
                              .map((rq) => `<div class="small"><strong>Q:</strong> ${esc(rq.q)}<br/><span class="muted"><strong>A:</strong> ${esc(rq.a)}</span></div>`)
                              .join('')}
                          </div>
                        </details>`
                      : ''
                  }
                </div>`
                  )
                  .join('')
              : `<div class="glass-card" style="text-align:center;padding:24px;"><p class="small muted">No Current Affairs briefings in this theme yet. Enter a topic above to generate and save one.</p></div>`
          }
        </div>
      </div>
    `;

    root.querySelectorAll('[data-theme-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTheme = btn.dataset.themeFilter;
        draw();
      });
    });

    document.getElementById('ca-gen-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('ca-gen-btn');
      btn.disabled = true;
      btn.textContent = 'Building...';
      try {
        const res = await apiFetch('/api/current-affairs/generate', {
          method: 'POST',
          body: {
            theme: document.getElementById('ca-theme').value,
            topic: document.getElementById('ca-topic').value.trim(),
            source_url: document.getElementById('ca-url').value.trim()
          }
        });
        items = [res.item, ...items];
        app.toast(`Current Affairs briefing saved (${res.model})!`, 'gold');
        await app.refreshState(false);
        draw();
      } catch (err) {
        app.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Build Structured Briefing';
      }
    });

    root.querySelectorAll('[data-ca-rev]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/current-affairs/${encodeURIComponent(btn.dataset.caRev)}/to-revision`, { method: 'POST' });
          app.toast('Converted to a spaced-repetition card in Revision!', 'gold');
          await app.refreshState(false);
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-ca-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.caDel;
        try {
          await apiFetch(`/api/current-affairs/${encodeURIComponent(id)}`, { method: 'DELETE' });
          items = items.filter((x) => String(x.id) !== String(id));
          app.toast('Briefing deleted.', 'info');
          await app.refreshState(false);
          draw();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  };

  draw();
}
