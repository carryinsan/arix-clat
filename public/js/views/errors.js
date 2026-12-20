// View 4: Error Intelligence & Searchable Error Vault (132-Code Taxonomy + Root Cause + 6-Stage Lifecycle)
import { esc, localIsoDate, apiFetch, enqueueOffline } from '../api.js';

export function renderErrors(root, state, app) {
  const today = localIsoDate();
  const codes = state.taxonomy.codes || [];
  const rootCauses = state.taxonomy.root_causes || [];
  const statuses = state.taxonomy.status_flow || [];

  let selectedSection = 'english';
  let filterSection = 'all';
  let filterStatus = 'all';
  let searchQuery = '';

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
            <span>Log Mistake (132-Code Hierarchical Taxonomy)</span>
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
                  ${rootCauses.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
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
                  ${state.mocks.slice(0, 30).map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mock_date)})</option>`).join('')}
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
                  <option value="High">High (Overconfident)</option>
                  <option value="Medium" selected>Medium</option>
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
                <label>Concise Note (Optional)</label>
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
          <div class="row-between" style="margin-bottom:12px;">
            <span class="section-heading" style="margin:0;">Personal Error Vault (${filtered.length} / ${state.error_logs.length})</span>
            <div class="row">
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
              <thead><tr><th>Date</th><th>Sec</th><th>Code &amp; Mistake</th><th>Root Cause</th><th>Source / Q#</th><th>Status Lifecycle</th><th></th></tr></thead>
              <tbody>
                ${
                  filtered.length
                    ? filtered
                        .slice(0, 80)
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
                            ${qTag ? `<span class="badge badge-cyan tiny mono">${esc(qTag)}${e.source_name ? ` · ${esc(e.source_name)}` : ''}</span>` : ''}
                            ${e.occurrence_count > 1 ? `<span class="badge badge-orange">x${e.occurrence_count}</span>` : ''}
                            ${e.is_repeated ? `<span class="badge badge-red">Repeat</span>` : ''}
                            <div class="small muted">${esc(meta?.label || '')}</div>
                          </td>
                          <td class="small">${esc(e.root_cause)}</td>
                          <td class="small muted">${esc(e.source_name)}${e.question_ref ? ` · ${esc(e.question_ref)}` : ''}</td>
                          <td>
                            <select data-err-status="${esc(e.id)}" style="width:155px;padding:5px 8px;font-size:12px;">
                              ${statuses.map((st) => `<option value="${esc(st)}" ${e.status === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
                            </select>
                          </td>
                          <td><button class="btn btn-danger btn-sm" data-del-err="${esc(e.id)}">Del</button></td>
                        </tr>`;
                        })
                        .join('')
                    : `<tr><td colspan="7" class="muted">No matching error records found.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('err-section-sel')?.addEventListener('change', (e) => {
      selectedSection = e.target.value;
      paint();
    });
    document.getElementById('err-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      paint();
    });
    document.getElementById('err-filter-sec')?.addEventListener('change', (e) => {
      filterSection = e.target.value;
      paint();
    });
    document.getElementById('err-filter-st')?.addEventListener('change', (e) => {
      filterStatus = e.target.value;
      paint();
    });

    document.getElementById('error-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        section: fd.get('section'),
        primary_error_code: fd.get('primary_error_code'),
        secondary_error_code: fd.get('secondary_error_code') || null,
        root_cause: fd.get('root_cause'),
        count: parseInt(fd.get('count'), 10) || 1,
        mock_id: fd.get('mock_id') || null,
        source_name: fd.get('source_name') || 'Daily Practice',
        question_ref: fd.get('question_ref') || '',
        outcome: fd.get('outcome'),
        confidence: fd.get('confidence'),
        error_date: fd.get('error_date'),
        notes: fd.get('notes') || ''
      };
      try {
        const res = await apiFetch('/api/errors', { method: 'POST', body: payload });
        app.toast(`Error ${payload.primary_error_code} recorded (+${res.reward.xp_awarded} XP)`, 'gold');
        if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
        await app.refreshState();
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

    root.querySelectorAll('[data-err-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.dataset.errStatus;
        const status = sel.value;
        try {
          await apiFetch(`/api/errors/${id}`, { method: 'PATCH', body: { status } });
          app.toast(`Error status updated to "${status}".`);
          await app.refreshState();
        } catch (err) {
          app.toast(err.message, 'error');
          await app.refreshState();
        }
      });
    });

    root.querySelectorAll('[data-del-err]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Delete this error record?')) return;
        try {
          await apiFetch(`/api/errors/${btn.dataset.delErr}`, { method: 'DELETE' });
          app.toast('Error deleted.');
          await app.refreshState();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });
  }

  paint();
}
