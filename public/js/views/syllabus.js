// View V11-B: Complete CLAT Syllabus Intelligence (7-Stage Coverage vs Demonstrated Mastery)
import { esc, apiFetch } from '../api.js';

const SEC_NAMES = {
  english: 'English Language',
  legal: 'Legal Reasoning',
  logical: 'Logical Reasoning',
  qt: 'Quantitative Techniques',
  gk: 'Current Affairs & GK'
};

export function renderSyllabus(root, state, app) {
  const syl = state.v11?.syllabus || {
    status_flow: ['Not Started', 'Learning', 'Studied', 'Practiced', 'Revised', 'Mock Tested', 'Retained'],
    overall_completion_pct: 0,
    overall_demonstrated_mastery_pct: null,
    honest_disclosure: '',
    sections: [],
    topics: [],
    alerts: { repeatedly_failing_in_mocks: [], studied_never_tested: [], tested_not_retained: [] }
  };

  let activeSection = 'all';
  let activeFilter = 'all'; // all | failing | untested | unretained

  const render = () => {
    let list = syl.topics || [];
    if (activeSection !== 'all') list = list.filter((t) => t.section === activeSection);
    if (activeFilter === 'failing') list = list.filter((t) => t.flags?.repeatedly_failing_in_mocks);
    if (activeFilter === 'untested') list = list.filter((t) => t.flags?.studied_never_tested);
    if (activeFilter === 'unretained') list = list.filter((t) => t.flags?.tested_not_retained);

    root.innerHTML = `
      <div class="stack">
        <!-- Header: Completion vs Demonstrated Mastery (Strictly Separated) -->
        <div class="glass-card" style="border-top:4px solid #7c3aed;">
          <div class="row-between" style="flex-wrap:wrap;gap:12px;">
            <div>
              <div class="kpi-label text-cyan">COMPLETE CLAT SYLLABUS INTELLIGENCE</div>
              <h2 style="font-size:21px;margin:2px 0;">Syllabus Completion vs Demonstrated Mastery</h2>
              <p class="small muted">${esc(syl.honest_disclosure)}</p>
            </div>
            <div class="row" style="gap:10px;flex-wrap:wrap;">
              <div class="stepper-card" style="min-width:140px;">
                <div class="kpi-label">SYLLABUS COVERAGE</div>
                <div class="kpi-value text-cyan" style="font-size:22px;margin:0;">${syl.overall_completion_pct}%</div>
              </div>
              <div class="stepper-card" style="min-width:160px;">
                <div class="kpi-label">DEMONSTRATED MASTERY</div>
                <div class="kpi-value text-green" style="font-size:22px;margin:0;">${syl.overall_demonstrated_mastery_pct !== null ? `${syl.overall_demonstrated_mastery_pct}%` : 'No Evidence Yet'}</div>
              </div>
            </div>
          </div>

          <div class="grid grid-5" style="gap:8px;margin-top:12px;">
            ${(syl.sections || [])
              .map(
                (s) => `
              <div class="stepper-card">
                <strong class="tiny">${esc(SEC_NAMES[s.section] || s.section.toUpperCase())}</strong>
                <div class="tiny mono" style="margin-top:4px;">Coverage: <strong class="text-cyan">${s.completion_pct}%</strong></div>
                <div class="tiny mono">Mastery: <strong class="text-green">${s.demonstrated_mastery_pct !== null ? `${s.demonstrated_mastery_pct}%` : '—'}</strong></div>
                <div class="tiny muted">${s.retained_count}/${s.topic_count} Retained</div>
              </div>`
              )
              .join('')}
          </div>
        </div>

        <!-- Diagnostic Alert Filters -->
        <div class="grid grid-3" style="gap:10px;">
          <div class="stepper-card" style="border-left:4px solid #ef4444;">
            <div class="row-between">
              <strong class="small text-red">Repeatedly Failing in Mocks</strong>
              <span class="badge badge-red mono">${syl.alerts?.repeatedly_failing_in_mocks?.length || 0}</span>
            </div>
            <p class="tiny muted" style="margin:4px 0 0;">Topics with &lt;60% mock accuracy (≥3 mock Qs).</p>
          </div>
          <div class="stepper-card" style="border-left:4px solid #f59e0b;">
            <div class="row-between">
              <strong class="small" style="color:#d97706;">Studied but Never Mock-Tested</strong>
              <span class="badge badge-gold mono">${syl.alerts?.studied_never_tested?.length || 0}</span>
            </div>
            <p class="tiny muted" style="margin:4px 0 0;">Marked Studied/Practiced/Revised with 0 mock attempts.</p>
          </div>
          <div class="stepper-card" style="border-left:4px solid #8b5cf6;">
            <div class="row-between">
              <strong class="small">Tested but Not Retained</strong>
              <span class="badge badge-purple mono">${syl.alerts?.tested_not_retained?.length || 0}</span>
            </div>
            <p class="tiny muted" style="margin:4px 0 0;">Over 21 days without revision or accuracy dropped &lt;65%.</p>
          </div>
        </div>

        <!-- Filter Controls & Topic Matrix -->
        <div class="glass-card">
          <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              ${['all', 'english', 'legal', 'logical', 'qt', 'gk']
                .map((k) => `<button type="button" class="chip-btn ${activeSection === k ? 'active' : ''}" data-syl-sec="${k}">${k === 'all' ? 'All Sections' : esc(k.toUpperCase())}</button>`)
                .join('')}
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              <button type="button" class="chip-btn ${activeFilter === 'all' ? 'active' : ''}" data-syl-flt="all">All (${syl.topics.length})</button>
              <button type="button" class="chip-btn ${activeFilter === 'failing' ? 'active' : ''}" data-syl-flt="failing">Failing in Mocks</button>
              <button type="button" class="chip-btn ${activeFilter === 'untested' ? 'active' : ''}" data-syl-flt="untested">Never Tested</button>
              <button type="button" class="chip-btn ${activeFilter === 'unretained' ? 'active' : ''}" data-syl-flt="unretained">Not Retained</button>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Section</th>
                  <th>Stage (7-Step Lifecycle)</th>
                  <th>Coverage</th>
                  <th>Demonstrated Mastery</th>
                  <th>Last Studied / Revised</th>
                  <th>Notes &amp; Resource</th>
                </tr>
              </thead>
              <tbody>
                ${list
                  .map(
                    (t) => `
                  <tr>
                    <td>
                      <strong>${esc(t.title)}</strong>
                      <div class="row" style="gap:4px;margin-top:3px;flex-wrap:wrap;">
                        ${t.flags?.repeatedly_failing_in_mocks ? '<span class="badge badge-red">Failing in Mock</span>' : ''}
                        ${t.flags?.studied_never_tested ? '<span class="badge badge-gold">Untested</span>' : ''}
                        ${t.flags?.tested_not_retained ? '<span class="badge badge-purple">Needs Retention</span>' : ''}
                      </div>
                    </td>
                    <td class="mono tiny">${esc(t.section.toUpperCase())}</td>
                    <td>
                      <select class="syl-status-sel" data-topic-key="${esc(t.key)}" style="width:auto;padding:4px 8px;font-size:0.78rem;">
                        ${(syl.status_flow || [])
                          .map((st) => `<option value="${esc(st)}" ${t.status === st ? 'selected' : ''}>${esc(st)}</option>`)
                          .join('')}
                      </select>
                    </td>
                    <td class="mono tiny text-cyan">${t.completion_pct}%</td>
                    <td class="mono tiny">${t.demonstrated_mastery_pct !== null ? `<strong class="text-green">${t.demonstrated_mastery_pct}%</strong> <span class="muted">(verified n=${t.evidence_attempts})</span>` : '<span class="muted">Need ≥3 verified Qs</span>'}${t.provisional_mastery_pct !== null ? `<div class="tiny muted">Provisional: ${t.provisional_mastery_pct}% (n=${t.provisional_attempts})</div>` : ''}</td>
                    <td class="tiny muted mono">${esc(t.last_studied || '—')} / ${esc(t.last_revised || '—')}</td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm syl-edit-btn" data-topic-key="${esc(t.key)}">${t.notes || t.resource_ref ? 'Edit Notes' : '+ Note'}</button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-syl-sec]').forEach((b) =>
      b.addEventListener('click', () => { activeSection = b.dataset.sylSec; render(); })
    );
    root.querySelectorAll('[data-syl-flt]').forEach((b) =>
      b.addEventListener('click', () => { activeFilter = b.dataset.sylFlt; render(); })
    );

    root.querySelectorAll('.syl-status-sel').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await apiFetch(`/api/v11/syllabus/${encodeURIComponent(sel.dataset.topicKey)}`, {
            method: 'PUT',
            body: { status: sel.value }
          });
          app.toast(`Updated topic stage to "${sel.value}".`, 'success');
          await app.refreshState(true, { fresh: true });
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('.syl-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (syl.topics || []).find((x) => x.key === btn.dataset.topicKey);
        if (!t) return;
        const html = `
          <form id="syl-note-form" class="stack" style="gap:10px;">
            <div>
              <label class="tiny muted">Status</label>
              <select id="sn-status">
                ${(syl.status_flow || []).map((st) => `<option value="${esc(st)}" ${t.status === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="tiny muted">Resource Reference (Book / Lecture / PDF)</label>
              <input type="text" id="sn-res" value="${esc(t.resource_ref || '')}" placeholder="e.g., LegalEdge Compendium p.42 / Bare Act Art. 19" maxlength="200" />
            </div>
            <div>
              <label class="tiny muted">Topic Notes &amp; Key Traps</label>
              <textarea id="sn-notes" rows="4" maxlength="500" placeholder="Key exceptions, formulas, or recurring traps...">${esc(t.notes || '')}</textarea>
            </div>
            <button type="submit" class="btn btn-primary">Save Topic Record</button>
          </form>
        `;
        app.openModal(`Syllabus Topic — ${t.title}`, html);
        document.getElementById('syl-note-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiFetch(`/api/v11/syllabus/${encodeURIComponent(t.key)}`, {
              method: 'PUT',
              body: {
                status: document.getElementById('sn-status').value,
                resource_ref: document.getElementById('sn-res').value.trim(),
                notes: document.getElementById('sn-notes').value.trim()
              }
            });
            app.closeModal();
            app.toast('Syllabus topic saved!', 'gold');
            await app.refreshState(true, { fresh: true });
          } catch (err) {
            app.toast(err.message, 'error');
          }
        });
      });
    });
  };

  render();
}
