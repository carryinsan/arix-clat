// V9 View: Study Library / Personal Vault (Private Notes & Documents with Page-Cited OpenRouter Q&A)
import { esc, apiFetch } from '../api.js';
import { renderRichMarkdown } from '../markdown.js';

export function renderLibrary(root, state, app) {
  let materials = Array.isArray(state.study_materials) ? [...state.study_materials] : [];
  let selectedId = materials[0]?.id || null;
  let qaAnswer = '';
  let qaCitations = [];
  let qaModel = '';

  const draw = () => {
    const activeMat = materials.find((m) => String(m.id) === String(selectedId)) || null;

    root.innerHTML = `
      <div class="stack">
        <div class="glass-card">
          <div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <div class="kpi-label text-cyan">STUDY LIBRARY · PRIVATE PERSONAL VAULT</div>
              <h2 style="font-size:21px;">Upload Notes &amp; Study Material for Page-Cited Q&amp;A and Flashcards</h2>
              <p class="small muted">Strictly private to your account. Paste notes or load a <code>.txt</code>/<code>.md</code> file — every AI answer cites the exact document title and page number.</p>
            </div>
            <span class="badge badge-purple">${materials.length} Document(s)</span>
          </div>

          <form id="lib-upload-form" class="stack" style="gap:10px;">
            <div class="grid grid-3" style="gap:10px;">
              <div>
                <label class="tiny muted">Document Title</label>
                <input type="text" id="lib-title" placeholder="e.g., Contract Law Principles Notes" required />
              </div>
              <div>
                <label class="tiny muted">Section</label>
                <select id="lib-sec">
                  <option value="legal">Legal Reasoning</option>
                  <option value="english">English Language</option>
                  <option value="logical">Logical Reasoning</option>
                  <option value="quantitative">Quantitative Techniques</option>
                  <option value="gk">Current Affairs &amp; GK</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div>
                <label class="tiny muted">Load .txt / .md File (Optional)</label>
                <input type="file" id="lib-file" accept=".txt,.md,.csv" />
              </div>
            </div>
            <textarea id="lib-content" rows="4" placeholder="Paste your notes, mock solution text, or study material here (use --- Page 2 --- to separate pages)..." required></textarea>
            <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Save to Study Library</button>
          </form>
        </div>

        <div class="grid grid-2" style="gap:14px;align-items:start;">
          <!-- Documents List -->
          <div class="glass-card">
            <h3 style="margin-bottom:10px;">Your Saved Materials</h3>
            <div class="stack" style="gap:8px;">
              ${
                materials.length
                  ? materials
                      .map(
                        (m) => `
                    <div class="ai-history-item ${String(m.id) === String(selectedId) ? 'active' : ''}" data-select-mat="${esc(m.id)}" style="cursor:pointer;">
                      <div class="row-between" style="gap:8px;">
                        <div>
                          <span class="badge badge-cyan tiny">${esc((m.section || 'general').toUpperCase())}</span>
                          <strong style="margin-left:6px;">${esc(m.title)}</strong>
                        </div>
                        <button type="button" class="btn btn-outline btn-sm" data-del-mat="${esc(m.id)}">Delete</button>
                      </div>
                      <div class="tiny muted mono" style="margin-top:4px;">${m.page_count || 1} indexed page(s) · Private to your vault</div>
                    </div>`
                      )
                      .join('')
                  : '<p class="small muted">No study materials uploaded yet.</p>'
              }
            </div>
          </div>

          <!-- Grounded Document Q&A -->
          <div class="glass-card">
            <h3 style="margin-bottom:8px;">Ask Your Selected Document</h3>
            ${
              activeMat
                ? `<div class="tiny muted" style="margin-bottom:10px;">Active document: <strong>${esc(activeMat.title)}</strong> (${activeMat.page_count || 1} page(s))</div>
                   <form id="lib-ask-form" class="row" style="gap:8px;margin-bottom:12px;">
                     <input type="text" id="lib-q" placeholder="Ask a question or request a summary with page citations..." style="flex:1;" required />
                     <button type="submit" id="lib-ask-btn" class="btn btn-primary">Ask</button>
                   </form>
                   ${
                     qaAnswer
                       ? `<div class="ai-response-box">
                            <div class="row-between" style="margin-bottom:8px;">
                              <span class="badge badge-purple">${esc(qaModel)}</span>
                              <button type="button" id="lib-to-rev" class="btn btn-gold btn-sm">+ Save as Revision Card</button>
                            </div>
                            ${renderRichMarkdown(qaAnswer)}
                            ${
                              qaCitations.length
                                ? `<div class="tiny muted" style="margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;">
                                    <strong>Citations:</strong> ${qaCitations.map((c) => `[${esc(c.document)}, Page ${c.page}]`).join(' · ')}
                                  </div>`
                                : ''
                            }
                          </div>`
                       : '<p class="small muted">Ask any question above to get a grounded answer citing document pages.</p>'
                   }`
                : '<p class="small muted">Upload or select a document on the left to ask grounded questions.</p>'
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('lib-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      document.getElementById('lib-content').value = text.slice(0, 40000);
      if (!document.getElementById('lib-title').value) {
        document.getElementById('lib-title').value = file.name.replace(/\.[^.]+$/, '');
      }
    });

    document.getElementById('lib-upload-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/materials', {
          method: 'POST',
          body: {
            title: document.getElementById('lib-title').value.trim(),
            section: document.getElementById('lib-sec').value,
            content_text: document.getElementById('lib-content').value.trim()
          }
        });
        materials = [res.material, ...materials];
        selectedId = res.material.id;
        qaAnswer = '';
        app.toast('Material indexed into your private Study Library!', 'gold');
        await app.refreshState(false);
        draw();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-select-mat]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-del-mat]')) return;
        selectedId = el.dataset.selectMat;
        qaAnswer = '';
        qaCitations = [];
        draw();
      });
    });

    root.querySelectorAll('[data-del-mat]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.dataset.delMat;
        try {
          await apiFetch(`/api/materials/${encodeURIComponent(id)}`, { method: 'DELETE' });
          materials = materials.filter((m) => String(m.id) !== String(id));
          if (String(selectedId) === String(id)) selectedId = materials[0]?.id || null;
          app.toast('Material removed from Study Library.', 'info');
          await app.refreshState(false);
          draw();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });

    document.getElementById('lib-ask-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeMat) return;
      const btn = document.getElementById('lib-ask-btn');
      btn.disabled = true;
      btn.textContent = 'Reading...';
      try {
        const res = await apiFetch(`/api/materials/${encodeURIComponent(activeMat.id)}/ask`, {
          method: 'POST',
          body: { question: document.getElementById('lib-q').value.trim() }
        });
        qaAnswer = res.answer;
        qaCitations = res.citations || [];
        qaModel = res.key_slot ? `${res.model} (Key #${res.key_slot})` : res.model;
        draw();
      } catch (err) {
        app.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Ask';
      }
    });

    document.getElementById('lib-to-rev')?.addEventListener('click', async () => {
      if (!activeMat || !qaAnswer) return;
      try {
        await apiFetch('/api/revision/items', {
          method: 'POST',
          body: {
            item_type: 'library_note',
            section: activeMat.section || 'general',
            prompt: `Study Library (${activeMat.title}): Review key cited concept`,
            expected_answer: 'See cited excerpt',
            explanation: qaAnswer.slice(0, 1400),
            source_ref: `${activeMat.title}`
          }
        });
        app.toast('Saved to Revision Engine!', 'gold');
        await app.refreshState(false);
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  };

  draw();
}
