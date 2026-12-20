// View 7: Living 3D Arix Universe (8 Explorable Architectural Locations, Zero Decay) + Journey Archive + Final Apex Ceremony
import { esc, apiFetch } from '../api.js';
import { mountAscentWorld } from '../scene3d.js';

export function renderAscent(root, state, app) {
  const { realms, bosses } = state.gamification;
  const archive = state.analytics.journey_archive || [];
  let selectedRealm = [...realms].reverse().find((r) => r.unlocked) || realms[0];
  let worldCtrl = { focusRealm: () => {}, resetCamera: () => {} };

  root.innerHTML = `
    <div class="stack">
      <div class="glass-card glow">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">THE ARIX UNIVERSE — LIVING 3D WORLD</div>
            <h2 style="font-family:var(--font-display);font-size:21px;">Eight Explorable Locations · Zero Maintenance Decay</h2>
            <p class="small muted">Buildings never collapse or degrade when you take rest days. Click any 3D monument or location chip to fly the camera directly there.</p>
          </div>
          <div class="row">
            <span class="badge badge-gold">${realms.filter((r) => r.unlocked).length} / 8 Locations Illuminated</span>
            <button class="btn btn-outline btn-sm" id="world-reset-cam">Overview Camera</button>
            <button class="btn btn-gold btn-sm" id="apex-ceremony-btn">Apex Ceremony</button>
          </div>
        </div>

        <!-- Quick Fly-To Location Bar -->
        <div class="row" style="margin-bottom:10px;">
          ${realms
            .map(
              (r) => `
            <button type="button" class="chip-btn" data-fly-realm="${esc(r.realm_key)}" style="${r.unlocked ? 'border-color:var(--accent-cyan);' : 'opacity:0.55;'}">
              ${r.month_order}. ${esc(r.location)}
            </button>`
            )
            .join('')}
        </div>

        <div class="canvas-3d-wrap" style="height:450px;">
          <div id="ascent-3d-canvas" style="width:100%;height:100%;"></div>
          <div class="canvas-3d-hud">
            <span class="badge badge-cyan">Drag: Orbit · Scroll: Zoom · Click: Fly to Monument</span>
            <span id="ascent-hud-selected" class="badge badge-gold">${esc(selectedRealm.location)} · ${esc(selectedRealm.month_name)}</span>
          </div>
        </div>

        <div id="realm-inspector" class="stepper-card" style="margin-top:14px;"></div>
      </div>

      <!-- The Journey Archive (Permanent April-November Visual Timeline) -->
      <div class="glass-card">
        <div class="section-heading">
          <span>The Journey Archive — Permanent Preparation Timeline</span>
          <span class="badge badge-cyan">${archive.length} Evidence-Backed Milestone(s)</span>
        </div>
        ${
          archive.length
            ? `
          <div class="stack" style="gap:10px;">
            ${archive
              .slice(0, 15)
              .map(
                (ev) => `
              <div class="stepper-card" style="padding:12px 14px;gap:4px;">
                <div class="row-between">
                  <div class="row">
                    <span class="badge badge-gold">${esc(ev.tag)}</span>
                    <strong>${esc(ev.title)}</strong>
                  </div>
                  <span class="mono small muted">${esc(ev.date)}</span>
                </div>
                <div class="small muted">${esc(ev.evidence)}</div>
              </div>`
              )
              .join('')}
          </div>`
            : `<p class="small muted">Your permanent Journey Archive begins automatically the moment you record your first Daily Pulse session or mock.</p>`
        }
      </div>

      <!-- Weekly Boss Encounters -->
      <div class="glass-card">
        <div class="section-heading">
          <span>Weekly Boss Encounters (Evidence-Gated Guardians)</span>
          <span class="badge badge-purple">${bosses.filter((b) => b.defeated).length} / ${bosses.length} Defeated</span>
        </div>
        <div class="grid grid-5">
          ${bosses
            .map(
              (b) => `
            <div class="stepper-card ${b.defeated ? 'rarity-legendary' : ''}">
              <span class="badge ${b.defeated ? 'badge-green' : 'badge-purple'}">${b.defeated ? 'DEFEATED' : esc(b.domain)}</span>
              <strong style="font-size:14px;">${esc(b.name)}</strong>
              <p class="small muted">${esc(b.requirement)}</p>
              <div class="mono small text-gold">+${b.reward_shards} Shards · +${b.reward_mastery} Mastery</div>
              ${
                b.claimed
                  ? `<span class="badge badge-green" style="margin-top:4px;">REWARD CLAIMED</span>`
                  : b.defeated
                    ? `<button type="button" class="btn btn-gold btn-sm" style="margin-top:6px;" data-claim-boss="${esc(b.boss_key)}">Claim Boss Reward</button>`
                    : ''
              }
            </div>`
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  function updateInspector(r) {
    selectedRealm = r;
    const hud = document.getElementById('ascent-hud-selected');
    if (hud) hud.textContent = `${r.location} · ${r.month_name}`;
    const box = document.getElementById('realm-inspector');
    if (!box) return;
    box.innerHTML = `
      <div class="row-between">
        <div>
          <span class="kpi-label">${esc(r.month_name)} · LOCATION ${r.month_order}/8 · REPRESENTS: ${esc(r.represents.toUpperCase())}</span>
          <h3 style="font-family:var(--font-display);font-size:19px;">${esc(r.location)} — ${esc(r.title)}</h3>
        </div>
        <span class="badge ${r.milestone_completed ? 'badge-green' : r.unlocked ? 'badge-gold' : 'badge-red'}">
          ${r.milestone_completed ? 'Milestone Complete' : r.unlocked ? 'Location Active' : 'Milestone Locked (Recoverable)'}
        </span>
      </div>
      <div class="grid grid-3" style="margin-top:6px;">
        <div><div class="kpi-label">3D ARCHITECTURE</div><div class="small">${esc(r.visual_unlock)}</div></div>
        <div><div class="kpi-label">MILESTONE REQUIREMENT</div><div class="small text-cyan">${esc(r.milestone_rule)}</div></div>
        <div><div class="kpi-label">MONTHLY DELIVERABLE</div><div class="small text-gold">${esc(r.deliverable)}</div></div>
      </div>
    `;
  }

  updateInspector(selectedRealm);

  mountAscentWorld(
    document.getElementById('ascent-3d-canvas'),
    realms,
    (realm) => updateInspector(realm),
    app.getVisualMode()
  ).then((ctrl) => {
    if (ctrl) worldCtrl = ctrl;
  });

  root.querySelectorAll('[data-fly-realm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = realms.find((x) => x.realm_key === btn.dataset.flyRealm);
      if (r) {
        updateInspector(r);
        worldCtrl.focusRealm(r.realm_key);
      }
    });
  });

  document.getElementById('world-reset-cam')?.addEventListener('click', () => worldCtrl.resetCamera());

  root.querySelectorAll('[data-claim-boss]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/missions/claim', { method: 'POST', body: { mission_key: btn.dataset.claimBoss } });
        app.showBreakthrough({
          emblem: 'BOSS DEFEATED',
          title: res.title || 'GUARDIAN VANQUISHED',
          subtitle: `Earned +${res.shards_awarded || 0} Arix Shards and +${res.mastery_awarded || 0} Mastery Points!`,
          accent: '#facc15'
        });
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  document.getElementById('apex-ceremony-btn')?.addEventListener('click', () => {
    const completed = realms.filter((r) => r.milestone_completed).length;
    app.showLevelUp({
      level: state.gamification.level.level,
      title: completed === 8 ? 'THE COMPLETE ASCENT — APEX' : `CAMPAIGN PROGRESS (${completed}/8 REALMS)`
    });
  });
}
