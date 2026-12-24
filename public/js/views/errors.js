// View 4: Error Intelligence & Searchable Error Vault (132-Code Taxonomy + Root Cause + 6-Stage Lifecycle + Full Edit)
import { esc, localIsoDate, apiFetch, enqueueOffline } from '../api.js';

export function renderErrors(root, state, app) {
  const today = localIsoDate();
  const codes = state.taxonomy.codes || [];
  const rootCauses = state.taxonomy.root_causes || [];
  const statuses = state.taxonomy.status_flow || [];
  const orderedRootCauses = [
    'Not sure',
    ...rootCauses.filter((r) => String(r).toLowerCase() !== 'not sure')
  ];

  let selectedSection = 'english';
  let filterSection = 'all';
  let filterStatus = 'all';
  let searchQuery = '';
  let vaultPage = 0;
  const PAGE_SIZE = 25;

  const sectionToFamily = {
    english: ['EN', 'EX', 'PR', 'META'],
    logical: ['LR', 'EX', 'PR', 'META'],
    legal: ['LE', 'EX', 'PR', 'META'],
    qt: ['QT', 'EX', 'PR', 'META'],
    gk: ['GK', 'EX', 'PR', 'META'],
    universal: ['EX', 'PR', 'META']
  };

  function codesForSection(sec) {
    const allowed = sectionToFamily[sec] || ['EN', 'LR', 'LE', 'QT', 'GK', 'EX', 'PR', 'META'];
    return codes.filter((c) => allowed.includes(c.family));
  }

  function openEditErrorModal(errRow, presetStatus = null, hintText = '') {
    const targetStatus = presetStatus || errRow.status || 'New';
    const secCodes = codesForSection(errRow.section);
    const hasCurrentCode = secCodes.some((c) => c.code === errRow.primary_error_code);
    const codeOptions = hasCurrentCode
      ? secCodes
      : [{ code: errRow.primary_error_code, label: errRow.primary_error_code }, ...secCodes];

    app.openModal(`Edit Mistake · ${errRow.primary_error_code}`, `
      <form id="edit-error-form" class="stack" style="gap:10px;">
        ${hintText ? `<div class="stepper-card tiny" style="border-left:3px solid #4f46e5;background:#eef2ff;color:#1e1b4b;">${esc(hintText)}</div>` : ''}
        <div class="grid grid-2" style="gap:8px;">
          <div>
            <label>Primary Error Code</label>
            <select name="primary_error_code">
              ${codeOptions.map((c) => `<option value="${esc(c.code)}" ${c.code === errRow.primary_error_code ? 'selected' : ''}>${esc(c.code)} — ${esc(c.label)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Secondary Error Code (Optional)</label>
            <select name="secondary_error_code">
              <option value="">None</option>
              ${codes.map((c) => `<option value="${esc(c.code)}" ${c.code === errRow.secondary_error_code ? 'selected' : ''}>${esc(c.code)} — ${esc(c.label)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid grid-2" style="gap:8px;">
          <div>
            <label>Root Cause</label>
            <select name="root_cause" id="edit-err-rc">
              ${orderedRootCauses.map((r) => `<option value="${esc(r)}" ${(errRow.root_cause || 'Not sure') === r ? 'selected' : ''}>${esc(r === 'Not sure' ? 'Not sure (Unclassified)' : r)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Status Lifecycle</label>
            <select name="status" id="edit-err-status">
              ${statuses.map((st) => `<option value="${esc(st)}" ${targetStatus === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid grid-2" style="gap:8px;">
          <div>
            <label>Source Name</label>
            <input type="text" name="source_name" value="${esc(errRow.source_name || '')}" placeholder="e.g., Practice Lab / Mock 12" />
          </div>
          <div>
            <label>Question # / Ref</label>
            <input type="text" name="question_ref" value="${esc(errRow.question_ref || '')}" placeholder="e.g., Q12" />
          </div>
        </div>
        <div>
          <label>Corrective Step / Notes ${targetStatus === 'Action Taken' ? '(Required: min 5 characters)' : ''}</label>
          <textarea name="notes" id="edit-err-notes" rows="3" placeholder="Write what you will do differently next time (e.g., Underline exception words before reading options)">${esc(errRow.notes || '')}</textarea>
        </div>
        <div class="row-between" style="margin-top:4px;">
          <span class="tiny muted">Saves directly to your Error Vault database &amp; updates analytics.</span>
          <button type="submit" class="btn btn-primary btn-sm" id="edit-err-save-btn">Save Changes</button>
        </div>
      </form>
    `);

    setTimeout(() => {
      if (targetStatus === 'Action Taken') document.getElementById('edit-err-notes')?.focus();
      else if (targetStatus === 'Under Investigation') document.getElementById('edit-err-rc')?.focus();

      document.getElementById('edit-error-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const saveBtn = document.getElementById('edit-err-save-btn');
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving...'; }
        const fd = new FormData(ev.target);
        const body = {
          primary_error_code: fd.get('primary_error_code'),
          secondary_error_code: fd.get('secondary_error_code') || '',
          root_cause: fd.get('root_cause'),
          status: fd.get('status'),
          source_name: fd.get('source_name'),
          question_ref: fd.get('question_ref'),
          notes: String(fd.get('notes') || '').trim()
        };
        try {
          await apiFetch(`/api/errors/${errRow.id}`, { method: 'PATCH', body });
          app.toast(`Saved mistake (${body.status}).`, 'gold');
          if (typeof app.closeModal === 'function') app.closeModal();
          else document.querySelector('.modal-close, #modal-close, [data-close-modal]')?.click();
          await app.refreshState(false, { fresh: true });
        } catch (err) {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save Changes'; }
          app.toast(err.message, 'error');
        }
      });
    }, 20);
  }

  function paint() {
    const secCodes = codesForSection(selectedSection);
    const filtered = state.error_logs.filter((e) => {
      if (filterSection !== 'all' && e.section !== filterSection) return false;
      if (filterStatus !== 'all' && e.status !== filterStatus) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hay = `${e.primary_error_code} ${e.root_cause} ${e.source_name} ${e.notes} ${e.section}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const maxPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
    if (vaultPage > maxPage) vaultPage = maxPage;
    const pageRows = filtered.slice(vaultPage * PAGE_SIZE, (vaultPage + 1) * PAGE_SIZE);

    // Top recurring error clusters
    const clusterMap = {};
    for (const e of state.error_logs) {
      clusterMap[e.primary_error_code] = (clusterMap[e.primary_error_code] || 0) + Number(e.occurrence_count || 1);
    }
    const topClusters = Object.entries(clusterMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    root.innerHTML = `
      <div class="stack">
        <!-- 2-Tap Error Entry -->
        <div class="glass-card glow">
          <div class="section-heading">
            <span>Log a Mistake</span>
            <span class="badge badge-purple">Observable Error ≠ Root Cause</span>
          </div>
          <form id="error-form" class="stack">
            <div class="grid grid-4">
              <div>
                <label>Section</label>
                <select name="section" id="err-section-sel">
                  <option value="english" ${selectedSection === 'english' ? 'selected' : ''}>English Language</option>
                  <option value="legal" ${selectedSection === 'legal' ? 'selected' : ''}>Legal Reasoning</option>
                  <option value="logical" ${selectedSection === 'logical' ? 'selected' : ''}>Logical Reasoning</option>
                  <option value="qt" ${selectedSection === 'qt' ? 'selected' : ''}>Quantitative Techniques</option>
                  <option value="gk" ${selectedSection === 'gk' ? 'selected' : ''}>Current Affairs &amp; GK</option>
                  <option value="universal" ${selectedSection === 'universal' ? 'selected' : ''}>Universal / Exam Execution</option>
                </select>
              </div>
              <div>
                <label>Primary Error Code *</label>
                <select name="primary_error_code" required>
                  ${secCodes.map((c) => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.label)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label>Underlying Root Cause</label>
                <select name="root_cause">
                  ${orderedRootCauses.map((r) => `<option value="${esc(r)}" ${r === 'Not sure' ? 'selected' : ''}>${esc(r === 'Not sure' ? 'Not sure (Unclassified)' : r)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label>Count (1–10)</label>
                <input type="number" name="count" min="1" max="10" value="1" class="mono" />
              </div>
            </div>

            <div class="grid grid-5">
              <div>
                <label>Link to Mock (Optional)</label>
                <select name="mock_id">
                  <option value="">Daily Practice / None</option>
                  ${(state.mocks || []).slice(0, 30).map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mock_date)})</option>`).join('')}
                </select>
              </div>
              <div>
                <label>Source Name</label>
                <input type="text" name="source_name" placeholder="e.g., Mock 12 / PYQ 2024" />
              </div>
              <div>
                <label>Question # / Range</label>
                <input type="text" name="question_ref" placeholder="e.g., Q37 or Q12-14" />
              </div>
              <div>
                <label>Outcome</label>
                <select name="outcome">
                  <option value="Wrong">Wrong</option>
                  <option value="Skipped">Skipped</option>
                  <option value="Correct-by-Luck">Correct-by-Luck</option>
                </select>
              </div>
              <div>
                <label>Confidence</label>
                <select name="confidence">
                  <option value="" selected>Unrecorded (Default)</option>
                  <option value="High">High (Overconfident)</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low (Guessed)</option>
                </select>
              </div>
            </div>

            <div class="grid grid-3">
              <div>
                <label>Secondary Error Code (Optional)</label>
                <select name="secondary_error_code">
                  <option value="">None</option>
                  ${codes.map((c) => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.label)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label>Date</label>
                <input type="date" name="error_date" value="${today}" />
              </div>
              <div>
                <label>Corrective Step / Note (Optional)</label>
                <input type="text" name="notes" placeholder="e.g., Ignored the changed fact in Q37" />
              </div>
            </div>

            <div class="row-between">
              <span class="small muted">Logging a previously Resolved code automatically reopens it to "Reopened".</span>
              <button type="submit" class="btn btn-primary">Record Mistake (+8 XP)</button>
            </div>
          </form>
        </div>

        <!-- Top Recurring Clusters -->
        ${
          topClusters.length
            ? `
          <div class="glass-card">
            <div class="section-heading"><span>Top Recurring Mistake Clusters</span></div>
            <div class="grid grid-3">
              ${topClusters
                .map(([code, cnt]) => {
                  const meta = codes.find((c) => c.code === code);
                  return `
                    <div class="stepper-card" style="gap:4px;">
                      <div class="row-between">
                        <span class="badge badge-red">${esc(code)}</span>
                        <span class="mono"><strong>${cnt}x</strong></span>
                      </div>
                      <div class="small">${esc(meta?.label || code)}</div>
                    </div>`;
                })
                .join('')}
            </div>
          </div>`
            : ''
        }

        <!-- Searchable Personal Error Vault -->
        <div class="glass-card">
          <div class="row-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px;">
            <span class="section-heading" style="margin:0;">Personal Error Vault (${filtered.length} / ${state.error_logs.length})</span>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              <input type="text" id="err-search" value="${esc(searchQuery)}" placeholder="Search code, root cause, notes..." style="width:210px;" />
              <select id="err-filter-sec" style="width:140px;">
                <option value="all">All Sections</option>
                <option value="english" ${filterSection === 'english' ? 'selected' : ''}>English</option>
                <option value="legal" ${filterSection === 'legal' ? 'selected' : ''}>Legal</option>
                <option value="logical" ${filterSection === 'logical' ? 'selected' : ''}>Logical</option>
                <option value="qt" ${filterSection === 'qt' ? 'selected' : ''}>QT</option>
                <option value="gk" ${filterSection === 'gk' ? 'selected' : ''}>GK</option>
              </select>
              <select id="err-filter-st" style="width:165px;">
                <option value="all">All Statuses</option>
                ${statuses.map((st) => `<option value="${esc(st)}" ${filterStatus === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Sec</th><th>Code, Mistake &amp; Note</th><th>Root Cause</th><th>Source / Q#</th><th>Status Lifecycle</th><th>Actions</th></tr></thead>
              <tbody>
                ${
                  pageRows.length
                    ? pageRows
                        .map((e) => {
                          const meta = codes.find((c) => c.code === e.primary_error_code);
                          const secMeta = e.secondary_error_code ? codes.find((c) => c.code === e.secondary_error_code) : null;
                          const qTag = e.question_number ? `Q${e.question_number}` : '';
                          return `
                        <tr>
                          <td class="mono small">${esc(e.error_date)}</td>
                          <td><span class="badge badge-cyan">${esc(e.section.toUpperCase())}</span></td>
                          <td>
                            <span class="mono"><strong>${esc(e.primary_error_code)}</strong></span>
                            ${secMeta ? `<span class="badge badge-purple tiny mono">+ ${esc(e.secondary_error_code)}</span>` : ''}
                            ${qTag ? `<span class="badge badge-cyan tiny mono">${esc(qTag)}</span>` : ''}
                            ${e.occurrence_count > 1 ? `<span class="badge badge-orange">x${e.occurrence_count}</span>` : ''}
                            ${e.is_repeated ? `<span class="badge badge-red">Repeat</span>` : ''}
                            <div class="small muted">${esc(meta?.label || '')}</div>
                            ${e.notes ? `<div class="tiny" style="color:#334155;margin-top:3px;"><strong>Note:</strong> ${esc(e.notes)}</div>` : '<div class="tiny muted" style="margin-top:2px;">No corrective note yet</div>'}
                          </td>
                          <td class="small">${esc(e.root_cause || 'Not sure')}</td>
                          <td class="small muted">${esc(e.source_name)}${e.question_ref ? ` · ${esc(e.question_ref)}` : ''}</td>
                          <td>
                            <select data-err-status="${esc(e.id)}" style="width:155px;padding:5px 8px;font-size:12px;">
                              ${statuses.map((st) => `<option value="${esc(st)}" ${e.status === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
                            </select>
                          </td>
                          <td>
                            <div class="row" style="gap:5px;flex-wrap:nowrap;">
                              <button type="button" class="btn btn-outline btn-sm" data-edit-err="${esc(e.id)}">Edit</button>
                              <button type="button" class="btn btn-danger btn-sm" data-del-err="${esc(e.id)}">Del</button>
                            </div>
                          </td>
                        </tr>`;
                        })
                        .join('')
                    : `<tr><td colspan="7" class="muted">No matching error records found.</td></tr>`
                }
              </tbody>
            </table>
          </div>
          ${
            filtered.length > PAGE_SIZE
              ? `<div class="row-between" style="margin-top:10px;">
                  <span class="tiny muted">Showing ${vaultPage * PAGE_SIZE + 1}–${Math.min((vaultPage + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length} mistakes</span>
                  <div class="row" style="gap:6px;">
                    <button type="button" class="btn btn-outline btn-sm" id="err-prev-page" ${vaultPage === 0 ? 'disabled' : ''}>← Prev</button>
                    <button type="button" class="btn btn-outline btn-sm" id="err-next-page" ${(vaultPage + 1) * PAGE_SIZE >= filtered.length ? 'disabled' : ''}>Next →</button>
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>
    `;

    document.getElementById('err-section-sel')?.addEventListener('change', (e) => {
      selectedSection = e.target.value;
      paint();
    });
    document.getElementById('err-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      vaultPage = 0;
      paint();
    });
    document.getElementById('err-filter-sec')?.addEventListener('change', (e) => {
      filterSection = e.target.value;
      vaultPage = 0;
      paint();
    });
    document.getElementById('err-filter-st')?.addEventListener('change', (e) => {
      filterStatus = e.target.value;
      vaultPage = 0;
      paint();
    });
    document.getElementById('err-prev-page')?.addEventListener('click', () => {
      if (vaultPage > 0) { vaultPage--; paint(); }
    });
    document.getElementById('err-next-page')?.addEventListener('click', () => {
      if ((vaultPage + 1) * PAGE_SIZE < filtered.length) { vaultPage++; paint(); }
    });

    document.getElementById('error-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        section: fd.get('section'),
        primary_error_code: fd.get('primary_error_code'),
        secondary_error_code: fd.get('secondary_error_code') || null,
        root_cause: fd.get('root_cause') || 'Not sure',
        count: parseInt(fd.get('count'), 10) || 1,
        mock_id: fd.get('mock_id') || null,
        source_name: fd.get('source_name') || 'Daily Practice',
        question_ref: fd.get('question_ref') || '',
        outcome: fd.get('outcome'),
        confidence: fd.get('confidence') || null,
        error_date: fd.get('error_date'),
        notes: fd.get('notes') || ''
      };
      try {
        const res = await apiFetch('/api/errors', { method: 'POST', body: payload });
        app.toast(`Error ${payload.primary_error_code} recorded (+${res.reward.xp_awarded} XP)`, 'gold');
        if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
        await app.refreshState(false, { fresh: true });
      } catch (err) {
        if (!navigator.onLine) {
          enqueueOffline('error', payload);
          app.updateOfflineBadge();
          app.toast('Offline: error queued for sync.');
          return;
        }
        app.toast(err.message, 'error');
      }
    });

    // Edit button on every mistake row
    root.querySelectorAll('[data-edit-err]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const errRow = state.error_logs.find((x) => String(x.id) === String(btn.dataset.editErr));
        if (!errRow) return;
        openEditErrorModal(errRow);
      });
    });

    // Status dropdown with smart auto-open of Edit Modal when Notes or Root Cause is required
    root.querySelectorAll('[data-err-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.dataset.errStatus;
        const status = sel.value;
        const errRow = state.error_logs.find((x) => String(x.id) === String(id));
        if (errRow) {
          if (status === 'Action Taken' && String(errRow.notes || '').trim().length < 5) {
            sel.value = errRow.status || 'New';
            openEditErrorModal(errRow, 'Action Taken', 'Write a brief corrective step in Notes (at least 5 characters) to save as "Action Taken".');
            return;
          }
          if (status === 'Under Investigation' && (!errRow.root_cause || errRow.root_cause === 'Not sure')) {
            sel.value = errRow.status || 'New';
            openEditErrorModal(errRow, 'Under Investigation', 'Pick a specific Root Cause (instead of "Not sure") to save as "Under Investigation".');
            return;
          }
        }
        try {
          await apiFetch(`/api/errors/${id}`, { method: 'PATCH', body: { status } });
          app.toast(`Error status updated to "${status}".`, 'gold');
          await app.refreshState(false, { fresh: true });
        } catch (err) {
          app.toast(err.message, 'error');
          await app.refreshState(false, { fresh: true });
        }
      });
    });

    root.querySelectorAll('[data-del-err]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Delete this error record?')) return;
        try {
          await apiFetch(`/api/errors/${btn.dataset.delErr}`, { method: 'DELETE' });
          app.toast('Error deleted.');
          await app.refreshState(false, { fresh: true });
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  }

  paint();
}
