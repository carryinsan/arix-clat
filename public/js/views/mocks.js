// View 3: Mock Intelligence — Smart 5-Section Result Cards, Live Score Math, Mock Autopsy, Provider Comparison
import { esc, localIsoDate, apiFetch } from '../api.js';

export function renderMocks(root, state, app) {
  const today = localIsoDate();
  const bp = state.blueprint;
  const activeSections = (bp.sections || []).filter((s) => s.enabled !== false);
  const providerDet = state.analytics.detectors.find((d) => d.id === 'mock_provider_analysis');
  const providers = providerDet?.providers || [];

  root.innerHTML = `
    <div class="stack">
      <!-- Mock Registration & Smart 5-Section Result Cards -->
      <div class="glass-card glow">
        <div class="section-heading">
          <span>Record Sectional, Mini, or Full-Length Mock</span>
          <span class="badge badge-cyan">Marking: +${bp.positive_mark} / -${bp.negative_mark}</span>
        </div>

        <form id="mock-form" class="stack">
          <div class="grid grid-4">
            <div>
              <label>Mock Name / Number *</label>
              <input type="text" name="name" placeholder="e.g., LE Mock 14 / PYQ 2025" required />
            </div>
            <div>
              <label>Provider / Source</label>
              <input type="text" name="provider" placeholder="e.g., LegalEdge, CL, LPT, PYQ" />
            </div>
            <div>
              <label>Date (Auto)</label>
              <input type="date" name="mock_date" value="${today}" required />
            </div>
            <div>
              <label>Mock Type</label>
              <select name="mock_type">
                <option value="full">Full-Length Mock</option>
                <option value="sectional">Sectional Mock</option>
                <option value="mini">Mini-Mock</option>
              </select>
            </div>
          </div>

          <div class="grid grid-5">
            <div>
              <label>+ Mark</label>
              <input type="number" step="0.25" name="positive_mark" id="mk-pos" value="${bp.positive_mark}" />
            </div>
            <div>
              <label>- Penalty</label>
              <input type="number" step="0.05" name="negative_mark" id="mk-neg" value="${bp.negative_mark}" />
            </div>
            <div>
              <label>Duration (min)</label>
              <input type="number" name="duration_minutes" value="${bp.duration_minutes}" />
            </div>
            <div>
              <label>Self-Rated Difficulty (1-5)</label>
              <select name="difficulty">
                <option value="">Optional</option>
                <option value="1">1 — Easy</option>
                <option value="2">2 — Moderate</option>
                <option value="3">3 — Standard CLAT</option>
                <option value="4">4 — Hard</option>
                <option value="5">5 — Brutal</option>
              </select>
            </div>
            <div>
              <label>Cohort Percentile (Optional)</label>
              <input type="number" step="0.01" min="0" max="100" name="cohort_percentile" placeholder="e.g., 98.4" />
            </div>
          </div>

          <div class="kpi-label" style="margin-top:4px;">SMART SECTION RESULT CARDS (Skipped &amp; Score Auto-Calculated)</div>
          <div class="grid grid-5" id="mock-section-cards">
            ${activeSections
              .map(
                (s) => `
              <div class="stepper-card" data-sec-card="${esc(s.key)}">
                <div class="row-between">
                  <label class="row" style="margin:0;cursor:pointer;gap:6px;">
                    <input type="checkbox" data-field="include" checked style="width:auto;" />
                    <strong style="font-size:13px;">${esc(s.label)}</strong>
                  </label>
                </div>
                <div class="grid grid-3" style="gap:6px;">
                  <div>
                    <label style="font-size:10px;">Total</label>
                    <input type="number" min="0" max="200" value="${s.questions}" data-field="total" class="mono" />
                  </div>
                  <div>
                    <label style="font-size:10px;color:#6ee7b7;">Correct</label>
                    <input type="number" min="0" max="200" value="0" data-field="correct" class="mono" />
                  </div>
                  <div>
                    <label style="font-size:10px;color:#fda4af;">Wrong</label>
                    <input type="number" min="0" max="200" value="0" data-field="wrong" class="mono" />
                  </div>
                </div>
                <div>
                  <label style="font-size:10px;">Time Taken (min, optional)</label>
                  <input type="number" min="0" max="240" placeholder="—" data-field="time" class="mono" />
                </div>
                <div class="row-between small mono" style="padding-top:6px;border-top:1px solid var(--border-subtle);">
                  <span data-out="skipped" class="muted">Skip: ${s.questions}</span>
                  <span data-out="marks" class="text-cyan"><strong>0.00</strong></span>
                </div>
              </div>`
              )
              .join('')}
          </div>

          <!-- Live Overall Summary Strip -->
          <div class="glass-card row-between" style="padding:12px 18px;border-color:var(--border-glow);">
            <div class="row" style="gap:24px;">
              <div><div class="kpi-label">NET SCORE</div><div id="mk-live-score" class="kpi-value text-cyan" style="font-size:24px;margin:0;">0.00</div></div>
              <div><div class="kpi-label">ATTEMPTED</div><div id="mk-live-att" class="mono" style="font-size:18px;font-weight:700;">0 / ${bp.total_questions}</div></div>
              <div><div class="kpi-label">ACCURACY</div><div id="mk-live-acc" class="mono text-green" style="font-size:18px;font-weight:700;">0%</div></div>
              <div><div class="kpi-label">NEGATIVE LOST</div><div id="mk-live-neg" class="mono text-red" style="font-size:18px;font-weight:700;">0.00</div></div>
            </div>
            <button type="submit" class="btn btn-primary">Save Mock Result</button>
          </div>
        </form>
      </div>

      <!-- Provider Comparison -->
      ${
        providers.length
          ? `
        <div class="glass-card">
          <div class="section-heading"><span>Mock Provider Comparison</span></div>
          <div class="grid grid-auto">
            ${providers
              .map(
                (p) => `
              <div class="stepper-card">
                <div class="row-between"><strong>${esc(p.provider)}</strong><span class="badge badge-cyan">${p.count} mock(s)</span></div>
                <div class="mono small">Avg Score: <strong class="text-cyan">${p.avg_score}</strong> · Acc: <strong>${p.avg_accuracy}%</strong></div>
                <div class="small muted">Avg Self-Rated Difficulty: ${p.avg_difficulty ?? 'Not rated'}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>`
          : ''
      }

      <!-- Recorded Mocks Ledger -->
      <div class="glass-card">
        <div class="section-heading"><span>Recorded Mocks &amp; Autopsies (${state.mocks.length})</span></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Mock</th><th>Provider</th><th>Type</th><th>Net Score</th><th>Accuracy</th><th>Attempt Rate</th><th>Neg Marks</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${
                state.mocks.length
                  ? state.mocks
                      .map(
                        (m) => `
                    <tr>
                      <td class="mono">${esc(m.mock_date)}</td>
                      <td><strong>${esc(m.name)}</strong> ${m.autopsy_completed ? '<span class="badge badge-green">Autopsy</span>' : ''}</td>
                      <td class="small muted">${esc(m.provider)}</td>
                      <td><span class="badge badge-purple">${esc(m.mock_type)}</span></td>
                      <td class="mono text-cyan"><strong>${m.net_score} / ${m.max_marks}</strong></td>
                      <td class="mono">${m.accuracy}%</td>
                      <td class="mono">${m.attempt_rate}%</td>
                      <td class="mono text-red">-${m.negative_marks}</td>
                      <td class="row" style="gap:6px;">
                        <button class="btn btn-outline btn-sm" data-autopsy="${esc(m.id)}">Autopsy</button>
                        <button class="btn btn-danger btn-sm" data-del-mock="${esc(m.id)}">Del</button>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="9" class="muted">No mocks recorded yet. Add your first sectional or full-length mock above.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const recalc = () => {
    const pos = parseFloat(document.getElementById('mk-pos')?.value) || 1;
    const neg = parseFloat(document.getElementById('mk-neg')?.value) || 0.25;
    let totQ = 0, totAtt = 0, totCor = 0, totWrg = 0;

    root.querySelectorAll('[data-sec-card]').forEach((card) => {
      const included = card.querySelector('[data-field="include"]')?.checked !== false;
      card.style.opacity = included ? '1' : '0.42';
      if (!included) return;
      const total = Math.max(0, parseInt(card.querySelector('[data-field="total"]').value, 10) || 0);
      const correct = Math.max(0, parseInt(card.querySelector('[data-field="correct"]').value, 10) || 0);
      const wrong = Math.max(0, parseInt(card.querySelector('[data-field="wrong"]').value, 10) || 0);
      const skipped = total - correct - wrong;
      const marks = (correct * pos - wrong * neg).toFixed(2);
      const skEl = card.querySelector('[data-out="skipped"]');
      const mkEl = card.querySelector('[data-out="marks"]');
      skEl.textContent = skipped < 0 ? `OVERFLOW (${skipped})` : `Skip: ${skipped}`;
      skEl.className = skipped < 0 ? 'text-red' : 'muted';
      mkEl.innerHTML = `<strong>${marks}</strong>`;

      totQ += total;
      totAtt += correct + wrong;
      totCor += correct;
      totWrg += wrong;
    });

    const net = (totCor * pos - totWrg * neg).toFixed(2);
    const acc = totAtt > 0 ? ((totCor / totAtt) * 100).toFixed(1) : '0.0';
    document.getElementById('mk-live-score').textContent = net;
    document.getElementById('mk-live-att').textContent = `${totAtt} / ${totQ}`;
    document.getElementById('mk-live-acc').textContent = `${acc}%`;
    document.getElementById('mk-live-neg').textContent = (totWrg * neg).toFixed(2);
  };

  root.querySelectorAll('#mock-section-cards input, #mk-pos, #mk-neg').forEach((el) => {
    el.addEventListener('input', recalc);
    el.addEventListener('change', recalc);
  });

  const submitMock = async (payload) => {
    try {
      const res = await apiFetch('/api/mocks', { method: 'POST', body: payload });
      app.toast(`Mock "${payload.name}" saved (+${res.reward.xp_awarded} XP, +${res.reward.shards_awarded} Shards)`, 'gold');
      if (res.reward?.leveled_up) app.showLevelUp(res.reward.new_level);
      await app.refreshState();
    } catch (err) {
      if (err.status === 409 && err.data?.warning) {
        if (window.confirm(`${err.message}\n\nProceed anyway?`)) {
          await submitMock({ ...payload, force_duplicate: true });
        }
        return;
      }
      app.toast(err.message, 'error');
    }
  };

  document.getElementById('mock-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sections = [];
    for (const sec of activeSections) {
      const card = root.querySelector(`[data-sec-card="${sec.key}"]`);
      if (card.querySelector('[data-field="include"]')?.checked === false) continue;
      const total = parseInt(card.querySelector('[data-field="total"]').value, 10) || 0;
      const correct = parseInt(card.querySelector('[data-field="correct"]').value, 10) || 0;
      const wrong = parseInt(card.querySelector('[data-field="wrong"]').value, 10) || 0;
      const timeVal = card.querySelector('[data-field="time"]').value;
      if (correct + wrong > total) {
        app.toast(`${sec.label}: Correct + Wrong exceeds Total Questions.`, 'error');
        return;
      }
      if (total > 0 || correct > 0 || wrong > 0) {
        sections.push({
          section_key: sec.key,
          section_label: sec.label,
          total_questions: total,
          correct,
          wrong,
          time_minutes: timeVal !== '' ? parseInt(timeVal, 10) : null
        });
      }
    }
    const payload = {
      name: fd.get('name'),
      provider: fd.get('provider'),
      mock_date: fd.get('mock_date'),
      mock_type: fd.get('mock_type'),
      positive_mark: parseFloat(fd.get('positive_mark')) || 1,
      negative_mark: parseFloat(fd.get('negative_mark')) || 0.25,
      duration_minutes: parseInt(fd.get('duration_minutes'), 10) || 120,
      difficulty: fd.get('difficulty') ? parseInt(fd.get('difficulty'), 10) : null,
      cohort_percentile: fd.get('cohort_percentile') ? parseFloat(fd.get('cohort_percentile')) : null,
      sections
    };
    await submitMock(payload);
  });

  // Mock Autopsy Modal
  root.querySelectorAll('[data-autopsy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const data = await apiFetch(`/api/mocks/${btn.dataset.autopsy}/autopsy`);
        const m = data.mock;
        const au = data.autopsy;
        const html = `
          <div class="stack">
            <div class="grid grid-4">
              <div class="stepper-card"><div class="kpi-label">NET SCORE</div><div class="kpi-value text-cyan" style="font-size:22px;">${m.net_score}/${m.max_marks}</div></div>
              <div class="stepper-card"><div class="kpi-label">ACCURACY</div><div class="kpi-value text-green" style="font-size:22px;">${m.accuracy}%</div></div>
              <div class="stepper-card"><div class="kpi-label">C:W RATIO</div><div class="kpi-value" style="font-size:22px;">${au.correct_to_wrong_ratio}:1</div></div>
              <div class="stepper-card"><div class="kpi-label">DELTA VS PREV</div><div class="kpi-value ${au.delta_vs_prev >= 0 ? 'text-green' : 'text-red'}" style="font-size:22px;">${au.delta_vs_prev !== null ? (au.delta_vs_prev >= 0 ? '+' : '') + au.delta_vs_prev : '—'}</div></div>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Section</th><th>Att/Tot</th><th>Cor</th><th>Wrg</th><th>Skip</th><th>Time</th><th>Marks</th><th>Acc %</th></tr></thead>
                <tbody>
                  ${(m.sections || [])
                    .map(
                      (s) => `
                    <tr>
                      <td><strong>${esc(s.section_label)}</strong></td>
                      <td class="mono">${s.attempted}/${s.total_questions}</td>
                      <td class="mono text-green">${s.correct}</td>
                      <td class="mono text-red">${s.wrong}</td>
                      <td class="mono muted">${s.unattempted}</td>
                      <td class="mono">${s.time_minutes ?? '—'}m</td>
                      <td class="mono text-cyan"><strong>${s.marks}</strong></td>
                      <td class="mono">${s.accuracy}%</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="stepper-card">
              <div class="kpi-label">STRATEGIC AUTOPSY SIGNALS</div>
              <ul style="padding-left:18px;font-size:13px;color:var(--text-secondary);">
                ${au.strategic_flags.map((f) => `<li>${esc(f)}</li>`).join('')}
              </ul>
            </div>
            <div class="row-between">
              <span class="small muted">Linked mistakes in Error Vault: ${au.linked_errors_count} (${au.repeat_errors_in_mock} repeated)</span>
              ${
                !m.autopsy_completed
                  ? `<button class="btn btn-gold btn-sm" id="complete-autopsy-btn">Mark Autopsy Complete (+20 XP)</button>`
                  : `<span class="badge badge-green">Autopsy Completed</span>`
              }
            </div>
          </div>`;
        app.openModal(`Mock Autopsy — ${m.name}`, html);
        document.getElementById('complete-autopsy-btn')?.addEventListener('click', async () => {
          const r = await apiFetch(`/api/mocks/${m.id}`, { method: 'PATCH', body: { autopsy_completed: true } });
          app.toast(`Autopsy completed (+${r.reward?.xp_awarded || 0} XP)`, 'gold');
          app.closeModal();
          await app.refreshState();
        });
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  root.querySelectorAll('[data-del-mock]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm('Delete this mock and its section breakdown?')) return;
      try {
        await apiFetch(`/api/mocks/${btn.dataset.delMock}`, { method: 'DELETE' });
        app.toast('Mock deleted.');
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });
}
