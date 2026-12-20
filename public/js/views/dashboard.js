// View 1: 3D Command Center — Study First Protocol, 5-Stage Evolving 3D Core, 3 Tracks,
// Weekly Surprise Discovery, Max 3 Weekly Quests, Return-to-Ascent Comeback Banner, Simple Mode Toggle
import { esc, localIsoDate, formatReadableDate, apiFetch } from '../api.js';
import { renderTrajectoryChart, renderErrorDistributionChart } from '../charts.js';
import { mountProgressionCore } from '../scene3d.js';

export function renderDashboard(root, state, app) {
  const today = localIsoDate();
  const todayLog = state.daily_logs.find((d) => d.log_date === today);
  const { dimensions, confidence, consistency, detectors, weekly_discovery } = state.analytics;
  const gam = state.gamification;
  const p = state.profile;
  const simpleMode = Boolean(p.simple_dashboard);
  const activeSections = (state.blueprint.sections || []).filter((s) => s.enabled !== false);
  const currentRealm = [...gam.realms].reverse().find((r) => r.unlocked) || gam.realms[0];
  const alerts = detectors.filter((d) => d.status === 'alert' || d.status === 'warning').slice(0, 3);

  const todayTotal = Number(todayLog?.total_questions || 0);
  const todayBreakdown = activeSections
    .map((s) => `${s.label.split(' ')[0]} ${Number(todayLog?.section_counts?.[s.key] || 0)}`)
    .join(' · ');

  const v8qa = state.analytics?.question_analytics || { totals: { logged_questions: 0, correct: 0, wrong: 0, skipped: 0, accuracy_pct: null, total_marks_lost: 0 }, action_focus: [] };
  const v8t = v8qa.totals;
  const v8TopFocus = v8qa.action_focus?.[0] || null;

  root.innerHTML = `
    <div class="stack">
      <div class="glass-card" style="background:linear-gradient(135deg,#ffffff 0%,#eef2ff 100%) !important;">
        <div class="row-between" style="flex-wrap:wrap;gap:12px;">
          <div>
            <div class="kpi-label text-cyan">CONNECTED PRACTICE &amp; MISTAKE PULSE</div>
            <h3 style="margin:3px 0;">${v8t.logged_questions > 0 ? `${v8t.logged_questions} Questions Marked · ${v8t.accuracy_pct ?? 0}% Accuracy · -${v8t.total_marks_lost} Marks Lost` : 'Mark Every Question & Auto-Log Mistakes Together'}</h3>
            <p class="small muted">${v8TopFocus ? `Top Focus: <strong>${esc(v8TopFocus.title)}</strong> (${esc(v8TopFocus.impact)})` : 'Use Smart Question Grid to tap Right/Wrong/Skip and connect mistakes automatically across your entire app.'}</p>
          </div>
          <div class="row" style="gap:8px;">
            <span class="badge badge-green mono">✓ ${v8t.correct} Right</span>
            <span class="badge badge-red mono">✗ ${v8t.wrong} Wrong</span>
            <span class="badge badge-gold mono">— ${v8t.skipped} Skip</span>
            <button type="button" class="btn btn-primary btn-sm" data-quick-route="daily-pulse">+ Log Practice</button>
          </div>
        </div>
      </div>
      ${
        consistency.return_to_ascent_needed
          ? `
        <div class="glass-card gold-border">
          <div class="row-between">
            <div>
              <div class="kpi-label text-gold">RETURN TO ASCENT · ZERO GUILT, ZERO DECAY</div>
              <h3 style="font-family:var(--font-display);margin:2px 0;">Welcome back after ${consistency.days_since_last_log} days away</h3>
              <p class="small muted">Your world, achievements, and history are 100% intact. No backlog dumped — just log one small session today to resume your rhythm.</p>
            </div>
            <button class="btn btn-gold" data-go="daily-pulse">Log 1 Quick Session</button>
          </div>
        </div>`
          : ''
      }

      ${
        consistency.campaign_paused
          ? `
        <div class="glass-card" style="border-color:rgba(56,189,248,0.45);">
          <div class="row-between">
            <span class="small"><strong>Campaign Pause Mode Active</strong> — Weekly consistency pressure is paused while you focus on boards or rest.</span>
            <button class="btn btn-outline btn-sm" id="resume-campaign-btn">Resume Campaign</button>
          </div>
        </div>`
          : ''
      }

      ${
        consistency.adaptive_suggestion
          ? `
        <div class="glass-card" style="border-color:rgba(168,85,247,0.45);">
          <div class="row-between">
            <span class="small text-purple"><strong>Adaptive Commitment Tip:</strong> ${esc(consistency.adaptive_suggestion)}</span>
            <button class="btn btn-outline btn-sm" data-go="settings">Adjust Rest Days</button>
          </div>
        </div>`
          : ''
      }

      <!-- Hero Command Strip + 5-Stage Evolving 3D Core -->
      <div class="grid ${simpleMode ? 'grid-1' : 'grid-3'}">
        <div class="glass-card glow" style="${simpleMode ? '' : 'grid-column: span 2;'}">
          <div class="row-between" style="margin-bottom:10px;">
            <div>
              <div class="kpi-label">TODAY'S PREPARATION · ${esc(formatReadableDate(today))}</div>
              <div class="kpi-value text-cyan">${todayTotal} <span style="font-size:15px;color:var(--text-secondary);font-weight:500;">questions logged</span></div>
              <div class="kpi-sub mono">${esc(todayBreakdown)}</div>
            </div>
            <div class="row">
              <button class="btn btn-outline btn-sm" id="toggle-simple-btn">${simpleMode ? 'Show 3D Core' : 'Simple Data Mode'}</button>
              <button class="btn btn-gold btn-sm" id="back-to-prep-btn">Back to Preparation</button>
            </div>
          </div>

          <!-- 3 Strictly Separate Progression Tracks -->
          <div class="grid grid-3" style="margin:14px 0;">
            ${Object.values(gam.tracks)
              .map(
                (tr) => `
              <div class="stepper-card" style="padding:10px 12px;gap:6px;">
                <div class="row-between"><span class="kpi-label">${esc(tr.label)}</span><span class="mono small text-cyan">${tr.pct}%</span></div>
                <div class="small"><strong>${esc(tr.value)}</strong></div>
                <div class="xp-bar-track" style="margin:0;"><div class="xp-bar-fill" style="width:${tr.pct}%"></div></div>
              </div>`
              )
              .join('')}
          </div>

          <div class="row">
            <button class="btn btn-primary" data-go="daily-pulse">1. Log Questions (60s)</button>
            <button class="btn btn-outline" data-go="errors">2. Log Errors (60s)</button>
            <button class="btn btn-outline" data-go="mocks">3. Add Mock</button>
            <button class="btn btn-outline" data-go="analyst">4. Review Intel</button>
          </div>
        </div>

        ${
          !simpleMode
            ? `
          <div class="glass-card">
            <div class="row-between">
              <span class="kpi-label">3D ARIX CORE · STAGE ${gam.core_stage.stage}/5</span>
              <span class="badge badge-cyan">${esc(gam.core_stage.name)}</span>
            </div>
            <div id="dash-core-3d" class="canvas-3d-mini" style="margin:8px 0;"></div>
            <div class="row-between small">
              <span class="mono text-cyan">${esc(gam.level.title)} (LVL ${gam.level.level})</span>
              <span class="muted">${gam.level.xp_to_next} XP to next rank</span>
            </div>
          </div>`
            : ''
        }
      </div>

      <!-- Anti-Boredom Weekly Surprise Discovery + Max 3 Active Weekly Quests -->
      <div class="grid grid-2">
        <div class="glass-card">
          <div class="section-heading">
            <span>Weekly Intelligence Discovery</span>
            <span class="badge ${weekly_discovery.tone === 'positive' ? 'badge-green' : weekly_discovery.tone === 'warning' ? 'badge-orange' : 'badge-cyan'}">${esc(weekly_discovery.headline)}</span>
          </div>
          <p class="small" style="line-height:1.65;">${esc(weekly_discovery.detail)}</p>
          <div class="row-between small muted" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle);">
            <span>Evidence Confidence: <strong>${esc(confidence.level)} (${confidence.score}/100)</strong></span>
            <span>Active Location: <strong class="text-gold">${esc(currentRealm.location)}</strong></span>
          </div>
        </div>

        <div class="glass-card">
          <div class="section-heading">
            <span>Weekly Quests (Max 3 · Zero Daily Pressure)</span>
            <span class="badge badge-purple">${gam.weekly_quests.filter((q) => q.completed).length}/3 Complete</span>
          </div>
          <div class="stack" style="gap:8px;">
            ${gam.weekly_quests
              .map(
                (q) => `
              <div class="stepper-card" style="padding:10px 12px;gap:3px;">
                <div class="row-between">
                  <strong>${esc(q.title)}</strong>
                  ${
                    q.claimed
                      ? `<span class="badge badge-green">CLAIMED</span>`
                      : q.completed
                        ? `<button type="button" class="btn btn-gold btn-sm" data-claim-mission="${esc(q.quest_key)}">Claim +${q.reward_shards} Shards</button>`
                        : `<span class="badge badge-gold">${esc(q.rarity)} · +${q.reward_shards} Shards</span>`
                  }
                </div>
                <div class="small muted">${esc(q.description)}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <!-- Charts Row -->
      <div class="grid grid-2">
        <div class="glass-card">
          <div class="section-heading">
            <span>Mock Score &amp; Accuracy Trajectory</span>
            <button class="btn btn-outline btn-sm" data-go="mocks">All Mocks</button>
          </div>
          <div style="height:230px;"><canvas id="dash-traj-chart"></canvas></div>
        </div>
        <div class="glass-card">
          <div class="section-heading">
            <span>Recorded Mistake Distribution</span>
            <button class="btn btn-outline btn-sm" data-go="errors">Error Vault</button>
          </div>
          <div style="height:230px;"><canvas id="dash-err-chart"></canvas></div>
        </div>
      </div>

      <!-- Intelligence Signals -->
      <div class="glass-card">
        <div class="section-heading">
          <span>Active Intelligence Signals</span>
          <button class="btn btn-outline btn-sm" data-go="analytics">5-Layer Performance Twin</button>
        </div>
        <div class="grid grid-3">
          ${
            alerts.length
              ? alerts
                  .map(
                    (a) => `
                <div class="stepper-card" style="gap:4px;">
                  <div class="row-between">
                    <strong class="small">${esc(a.title)}</strong>
                    <span class="badge ${a.status === 'alert' ? 'badge-red' : 'badge-orange'}">${esc(a.status.toUpperCase())}</span>
                  </div>
                  <p class="small muted">${esc(a.summary)}</p>
                </div>`
                  )
                  .join('')
              : `<p class="small muted">No warning flags active. Spend 5 minutes logging, then close ArixCLAT and return to focused CLAT study.</p>`
          }
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-go]').forEach((btn) => btn.addEventListener('click', () => app.navigate(btn.dataset.go)));

  document.getElementById('toggle-simple-btn')?.addEventListener('click', async () => {
    await apiFetch('/api/profile', { method: 'PATCH', body: { simple_dashboard: !simpleMode } });
    await app.refreshState();
  });

  document.getElementById('resume-campaign-btn')?.addEventListener('click', async () => {
    await apiFetch('/api/profile', { method: 'PATCH', body: { campaign_paused: false } });
    app.toast('Campaign resumed — welcome back!');
    await app.refreshState();
  });

  // Study First Protocol: Celebrate closing ArixCLAT and returning to real CLAT study!
  document.getElementById('back-to-prep-btn')?.addEventListener('click', () => {
    app.openModal(
      'Daily Review Complete — Back to Preparation',
      `<div class="stack" style="text-align:center;padding:8px 0;">
        <div class="badge badge-gold" style="margin:0 auto;">STUDY FIRST PROTOCOL</div>
        <h2 style="font-family:var(--font-display);font-size:22px;">Great work logging your telemetry today!</h2>
        <p class="small muted">ArixCLAT is built for 4–5 focused minutes a day. Your progress is safely saved in Supabase — now close this tab and invest your energy in real CLAT preparation.</p>
        <div class="stepper-card" style="text-align:left;border-color:var(--border-glow);">
          <div class="kpi-label text-cyan">YOUR NEXT PLANNED OFFLINE TASK</div>
          <div style="font-size:15px;font-weight:600;">${esc(p.next_offline_task || 'Review your weak passages and practice set from your study materials')}</div>
        </div>
        <div class="row" style="justify-content:center;margin-top:6px;">
          <button class="btn btn-gold" onclick="document.getElementById('app-modal').classList.add('hidden')">Done — Closing to Study</button>
        </div>
      </div>`
    );
  });

  renderTrajectoryChart('dash-traj-chart', state.mocks);
  renderErrorDistributionChart('dash-err-chart', state.error_logs);
  if (!simpleMode) {
    mountProgressionCore(document.getElementById('dash-core-3d'), gam.core_stage, app.getVisualMode());
  }

  root.querySelectorAll('[data-claim-mission]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/missions/claim', { method: 'POST', body: { mission_key: btn.dataset.claimMission } });
        app.showBreakthrough({
          emblem: `+${res.shards_awarded || 0} SHARDS`,
          title: res.title || 'WEEKLY QUEST COMPLETE',
          subtitle: `Claimed +${res.shards_awarded || 0} Arix Shards and +${res.mastery_awarded || 0} Mastery Points.`,
          accent: '#38bdf8'
        });
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });
  if (false) {
  }
}
