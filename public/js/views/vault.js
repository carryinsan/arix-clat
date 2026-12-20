// View 8: The Prestige Hall — 3D Hall of Fame (6 Rooms + Evolving Signature Trophy),
// Prestige Profile Styles (Classic/Prestige/Mythic), Shareable HD PNG Achievement Cards, Personal Records & 90 Achievements
import { esc, apiFetch } from '../api.js';
import { mountTrophyRoom, cleanup3DScenes, downloadAchievementCardPNG } from '../scene3d.js';

export function renderVault(root, state, app) {
  const gam = state.gamification;
  const p = state.profile;
  const recs = state.analytics.personal_records || {};
  const unlockedCodes = new Set((state.unlocked_rewards || []).map((r) => r.reward_code));
  const catalog = [
    gam.signature_trophy,
    ...gam.reward_catalog.map((item) => ({
      ...item,
      unlocked: unlockedCodes.has(item.code) || item.cost_shards === 0
    }))
  ];

  let activeItem = catalog[0]; // Start on Evolving Signature Trophy!
  let activeRoom = 'all';
  let achFilter = 'All';

  function paint() {
    const roomItems = activeRoom === 'all' ? catalog : catalog.filter((i) => i.code === 'SIGNATURE_TROPHY' || i.room === activeRoom);
    const filteredAch = gam.achievements.filter((a) => achFilter === 'All' || a.category === achFilter);
    const prestigeStyle = p.prestige_style || 'prestige';
    const featuredAch = gam.achievements.find((a) => a.unlocked && ['Mythic', 'Legendary', 'Epic'].includes(a.rarity)) || gam.achievements.find((a) => a.unlocked) || gam.achievements[0];

    root.innerHTML = `
      <div class="stack">
        <!-- Prestige Identity Showcase Card (Privacy-Safe by Default) -->
        <div class="glass-card ${prestigeStyle === 'mythic' ? 'rarity-mythic' : prestigeStyle === 'prestige' ? 'gold-border' : ''}">
          <div class="row-between" style="margin-bottom:12px;">
            <div>
              <div class="kpi-label ${prestigeStyle === 'mythic' ? 'text-purple' : 'text-gold'}">THE PRESTIGE HALL · ${esc(prestigeStyle.toUpperCase())} STYLE · PRIVACY-SAFE PROFILE</div>
              <h2 style="font-family:var(--font-display);font-size:24px;">${esc(p.aspirant_name)} — <span class="text-cyan">LVL ${gam.level.level} ${esc(gam.level.title.toUpperCase())}</span></h2>
              <p class="small muted">Featured Achievement: <strong class="text-gold">${esc(featuredAch.name)}</strong> (${esc(featuredAch.rarity)}) · Private mock scores are never exposed on shareable cards.</p>
            </div>
            <div class="tab-bar">
              ${['classic', 'prestige', 'mythic']
                .map((st) => `<button class="tab-btn ${prestigeStyle === st ? 'active' : ''}" data-prestige="${st}">${st[0].toUpperCase() + st.slice(1)}</button>`)
                .join('')}
            </div>
          </div>

          <div class="grid grid-4">
            <div class="stepper-card"><div class="kpi-label">ACHIEVEMENTS</div><div class="kpi-value text-cyan" style="font-size:24px;">${gam.achievements_summary.unlocked} / ${gam.achievements_summary.total}</div></div>
            <div class="stepper-card"><div class="kpi-label">CAMPAIGN REALMS</div><div class="kpi-value text-gold" style="font-size:24px;">${gam.realms.filter((r) => r.milestone_completed).length} / 8</div></div>
            <div class="stepper-card"><div class="kpi-label">TROPHIES OWNED</div><div class="kpi-value text-purple" style="font-size:24px;">${catalog.filter((c) => c.unlocked).length}</div></div>
            <div class="stepper-card"><div class="kpi-label">MASTERY POINTS</div><div class="kpi-value text-green" style="font-size:24px;">${gam.currencies.mastery_points}</div></div>
          </div>
        </div>

        <!-- 3D Hall of Fame (6 Rooms + Evolving Signature Trophy) -->
        <div class="grid grid-3">
          <div class="glass-card glow" style="grid-column: span 2;">
            <div class="row-between" style="margin-bottom:8px;">
              <div>
                <div class="kpi-label text-gold">3D HALL OF FAME</div>
                <h3 style="font-family:var(--font-display);font-size:19px;">${esc(activeItem.name)}</h3>
                <p class="small muted">${esc(activeItem.rarity)} ${esc(activeItem.type)} · ${esc(activeItem.unlock_hint)}</p>
              </div>
              <span class="badge ${activeItem.unlocked ? 'badge-green' : 'badge-purple'}">
                ${activeItem.unlocked ? 'COLLECTED' : `${activeItem.cost_shards} Arix Shards`}
              </span>
            </div>

            <div class="row" style="margin-bottom:8px;">
              <button class="chip-btn ${activeRoom === 'all' ? 'active' : ''}" data-room="all">All Rooms</button>
              ${gam.hall_rooms.map((rm) => `<button class="chip-btn" data-room="${esc(rm.id)}" style="${activeRoom === rm.id ? 'border-color:var(--accent-gold);color:var(--accent-gold);' : ''}">${esc(rm.name)}</button>`).join('')}
            </div>

            <div class="canvas-3d-wrap" style="height:310px;">
              <div id="trophy-3d-stage" style="width:100%;height:100%;"></div>
              <div class="canvas-3d-hud">
                <span class="badge badge-cyan">Drag horizontally to inspect 360°</span>
                <div class="row">
                  ${
                    !activeItem.unlocked
                      ? `<button class="btn btn-gold btn-sm" id="claim-active-btn">Unlock (${activeItem.cost_shards} Shards)</button>`
                      : activeItem.type === 'Command Center Theme'
                        ? `<button class="btn btn-primary btn-sm" id="equip-theme-btn">Equip Theme</button>`
                        : `<button class="btn btn-gold btn-sm" id="share-trophy-card-btn">Download HD PNG Card</button>`
                  }
                </div>
              </div>
            </div>
          </div>

          <!-- Personal Records ("My Records") -->
          <div class="glass-card">
            <div class="section-heading"><span>My Personal Records</span></div>
            <div class="stack" style="gap:8px;">
              <div class="stepper-card" style="padding:9px 11px;gap:2px;"><div class="kpi-label">BEST MOCK SCORE</div><div class="mono small text-cyan">${esc(recs.best_mock)}</div></div>
              <div class="stepper-card" style="padding:9px 11px;gap:2px;"><div class="kpi-label">BEST SECTION ACCURACY</div><div class="mono small text-green">${esc(recs.best_section_accuracy)}</div></div>
              <div class="stepper-card" style="padding:9px 11px;gap:2px;"><div class="kpi-label">HIGHEST 7-DAY VOLUME</div><div class="mono small">${esc(recs.highest_weekly_volume)}</div></div>
              <div class="stepper-card" style="padding:9px 11px;gap:2px;"><div class="kpi-label">LONGEST RHYTHM STREAK</div><div class="mono small text-gold">${esc(recs.longest_sustainable_streak)}</div></div>
              <div class="stepper-card" style="padding:9px 11px;gap:2px;"><div class="kpi-label">MOST RESOLVED ERROR</div><div class="mono small text-purple">${esc(recs.most_resolved_error)}</div></div>
              <div class="stepper-card" style="padding:9px 11px;gap:2px;"><div class="kpi-label">BEST TIMED EFFICIENCY</div><div class="mono small">${esc(recs.best_timed_efficiency)}</div></div>
            </div>
          </div>
        </div>

        <!-- Collectible Trophies & Themes Grid -->
        <div class="glass-card">
          <div class="section-heading">
            <span>Reward Vault &amp; Hall Collectibles (Earned Only · Zero Loot Boxes)</span>
            <span class="badge badge-purple">Balance: ${gam.currencies.arix_shards} Arix Shards</span>
          </div>
          <div class="grid grid-4">
            ${roomItems
              .map(
                (item) => `
              <div class="stepper-card rarity-${item.rarity.toLowerCase()}" data-inspect-item="${esc(item.code)}" style="cursor:pointer;">
                <div class="row-between">
                  <span class="badge ${item.rarity === 'Mythic' || item.rarity === 'Legendary' ? 'badge-gold' : item.rarity === 'Epic' ? 'badge-purple' : 'badge-cyan'}">${esc(item.rarity)}</span>
                  <span class="mono small">${item.unlocked ? 'Owned' : `${item.cost_shards} Shards`}</span>
                </div>
                <strong style="font-size:13.5px;">${esc(item.name)}</strong>
                <div class="small muted">${esc(item.type)}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>

        <!-- 90-Achievement Universe with 1-Click Shareable HD PNG Cards -->
        <div class="glass-card">
          <div class="row-between" style="margin-bottom:12px;">
            <span class="section-heading" style="margin:0;">Achievement Showcase (${gam.achievements_summary.unlocked} / ${gam.achievements_summary.total})</span>
            <div class="tab-bar">
              ${['All', 'Consistency', 'Mocks', 'Errors', 'Performance', 'Campaign']
                .map((cat) => `<button class="tab-btn ${achFilter === cat ? 'active' : ''}" data-ach-cat="${cat}">${cat}</button>`)
                .join('')}
            </div>
          </div>
          <div class="grid grid-3">
            ${filteredAch
              .map(
                (a) => `
              <div class="stepper-card ${a.unlocked ? `rarity-${a.rarity.toLowerCase()}` : ''}" style="opacity:${a.unlocked ? '1' : '0.6'};">
                <div class="row-between">
                  <span class="badge ${a.unlocked ? 'badge-green' : ''}">${a.unlocked ? esc(a.rarity) : esc(a.category)}</span>
                  <span class="mono small text-gold">+${a.shards} Shards</span>
                </div>
                <strong>${esc(a.name)}</strong>
                <div class="small muted">${esc(a.description)}</div>
                ${
                  a.unlocked
                    ? `<button class="btn btn-outline btn-sm" data-download-card="${esc(a.code)}" style="margin-top:4px;">Download Shareable PNG Card</button>`
                    : ''
                }
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    cleanup3DScenes();
    mountTrophyRoom(document.getElementById('trophy-3d-stage'), activeItem, app.getVisualMode());

    root.querySelectorAll('[data-prestige]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch('/api/profile', { method: 'PATCH', body: { prestige_style: btn.dataset.prestige } });
        app.toast(`Switched Prestige Style to ${btn.dataset.prestige}.`);
        await app.refreshState();
      });
    });

    root.querySelectorAll('[data-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeRoom = btn.dataset.room;
        paint();
      });
    });

    root.querySelectorAll('[data-inspect-item]').forEach((el) => {
      el.addEventListener('click', () => {
        activeItem = catalog.find((x) => x.code === el.dataset.inspectItem) || activeItem;
        paint();
      });
    });

    root.querySelectorAll('[data-ach-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        achFilter = btn.dataset.achCat;
        paint();
      });
    });

    document.getElementById('claim-active-btn')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/rewards/claim', { method: 'POST', body: { reward_code: activeItem.code } });
        app.toast(`Unlocked ${activeItem.name}!`, 'gold');
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    document.getElementById('equip-theme-btn')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/profile', { method: 'PATCH', body: { active_theme: activeItem.code } });
        app.toast(`Equipped ${activeItem.name}.`);
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    document.getElementById('share-trophy-card-btn')?.addEventListener('click', () => {
      downloadAchievementCardPNG({
        title: activeItem.name,
        description: activeItem.unlock_hint,
        rarity: activeItem.rarity,
        level: gam.level.level,
        rankTitle: gam.level.title,
        aspirantName: p.aspirant_name,
        achievementCode: activeItem.code,
        style: p.prestige_style || 'prestige'
      });
      app.toast('HD Shareable PNG Showcase Card downloaded!', 'gold');
    });

    root.querySelectorAll('[data-download-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ach = gam.achievements.find((a) => a.code === btn.dataset.downloadCard);
        if (!ach) return;
        downloadAchievementCardPNG({
          title: ach.name,
          description: ach.description,
          rarity: ach.rarity,
          level: gam.level.level,
          rankTitle: gam.level.title,
          aspirantName: p.aspirant_name,
          achievementCode: ach.code,
          style: p.prestige_style || 'prestige'
        });
        app.toast(`Downloaded HD PNG Card for "${ach.name}"!`, 'gold');
      });
    });
  }

  paint();
}
