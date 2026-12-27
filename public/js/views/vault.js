// View 8: The Prestige Hall — 3D Hall of Fame (6 Rooms + Evolving Signature Trophy),
// Prestige Identity (Avatar Sigils, Equipped Titles, Pinned 3-Badge Showcase, Classic/Prestige/Mythic Styles),
// Shareable HD PNG Achievement Cards, Personal Records & 90 Achievements
import { esc, apiFetch } from '../api.js';
import { mountTrophyRoom, cleanup3DScenes, downloadAchievementCardPNG } from '../scene3d.js';

const AVATAR_SIGILS = [
  { code: 'A', label: 'Arix Core', glyph: '◆' },
  { code: 'SCALES', label: 'Lex Scales', glyph: '⚖' },
  { code: 'APEX', label: 'Apex Crown', glyph: '♛' },
  { code: 'STAR', label: 'Observatory', glyph: '✦' },
  { code: 'FORGE', label: 'Crystal Forge', glyph: '❖' },
  { code: 'SHIELD', label: 'Vanguard', glyph: '⬡' }
];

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

  let activeItem = catalog[0]; // Start on Evolving Signature Trophy
  let activeRoom = 'all';
  let achFilter = 'All';

  function getPinnedCodes() {
    return Array.isArray(p.showcase_codes) ? p.showcase_codes.slice(0, 3) : [];
  }

  function paint() {
    const roomItems = activeRoom === 'all' ? catalog : catalog.filter((i) => i.code === 'SIGNATURE_TROPHY' || i.room === activeRoom);
    const filteredAch = gam.achievements.filter((a) => achFilter === 'All' || a.category === achFilter);
    const prestigeStyle = p.prestige_style || 'prestige';
    const pinnedCodes = getPinnedCodes();
    const pinnedAchs = pinnedCodes
      .map((code) => gam.achievements.find((a) => a.code === code && a.unlocked))
      .filter(Boolean);
    const activeAvatar = AVATAR_SIGILS.find((s) => s.code === (p.active_avatar || 'A')) || AVATAR_SIGILS[0];
    const activeTitleItem = catalog.find((c) => c.code === p.active_title);
    const displayTitle = activeTitleItem ? activeTitleItem.name.replace(/^Title:\s*/i, '') : gam.level.title;

    const isEquipped =
      (activeItem.type === 'Command Center Theme' && p.active_theme === activeItem.code) ||
      (activeItem.type === 'Legendary Title' && p.active_title === activeItem.code);

    root.innerHTML = `
      <div class="stack">
      ${state.v11?.recognition ? `
      <!-- V11 Meaningful Recognition: Proof of Improvement, Mastery Certificates & Personal Best Museum -->
      <div class="glass-card" style="border-top:4px solid #f59e0b;">
        <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <div class="kpi-label text-cyan">EVIDENCE-BACKED RECOGNITION (REST DAYS PROTECTED)</div>
            <h3 style="margin:0;">Proof of Improvement Cards, Mastery Certificates &amp; Personal Best Museum</h3>
          </div>
          <span class="badge badge-gold mono">${(state.v11.recognition.proof_of_improvement_cards || []).length} Proof Card(s) · ${(state.v11.recognition.mastery_certificates || []).length} Certificate(s)</span>
        </div>
        <div class="grid grid-3" style="gap:10px;margin-bottom:10px;">
          <div class="stepper-card">
            <div class="kpi-label text-cyan">PROOF OF IMPROVEMENT</div>
            ${(state.v11.recognition.proof_of_improvement_cards || []).length
              ? state.v11.recognition.proof_of_improvement_cards.map((c) => `<div style="margin-top:6px;"><strong>${esc(c.title)}</strong><div class="tiny muted">${esc(c.evidence)}</div></div>`).join('')
              : '<div class="tiny muted" style="margin-top:6px;">Resolve a mistake, post a +3 mock surge, or apply a revised skill to unlock your first Proof Card.</div>'}
          </div>
          <div class="stepper-card">
            <div class="kpi-label text-green">MASTERY CERTIFICATES (≥10 Qs, ≥2 DATES, ≥75%)</div>
            ${(state.v11.recognition.mastery_certificates || []).length
              ? state.v11.recognition.mastery_certificates.slice(0, 6).map((cert) => `<div style="margin-top:6px;"><strong>${esc(cert.skill_label)}</strong> <span class="badge badge-green mono">${cert.accuracy_pct}%</span><div class="tiny muted mono">n=${cert.sample_size} · ${cert.distinct_dates} dates (${esc(cert.first_date)} → ${esc(cert.latest_date)})</div></div>`).join('')
              : '<div class="tiny muted" style="margin-top:6px;">Reach ≥75% accuracy across ≥10 scored questions on ≥2 dates in any skill to earn a verified certificate.</div>'}
          </div>
          <div class="stepper-card">
            <div class="kpi-label" style="color:#d97706;">PERSONAL BEST MUSEUM</div>
            <div class="tiny" style="margin-top:6px;line-height:1.6;">
              <div><strong>Best Mock:</strong> ${state.v11.recognition.personal_best_museum?.best_comparable_mock ? `${esc(state.v11.recognition.personal_best_museum.best_comparable_mock.name)} (${state.v11.recognition.personal_best_museum.best_comparable_mock.net_score}/${state.v11.recognition.personal_best_museum.best_comparable_mock.max_marks})` : '—'}</div>
              <div><strong>Best Section:</strong> ${state.v11.recognition.personal_best_museum?.best_section_performance ? `${esc(state.v11.recognition.personal_best_museum.best_section_performance.section)} (${state.v11.recognition.personal_best_museum.best_section_performance.accuracy}%)` : '—'}</div>
              <div><strong>Biggest Jump:</strong> ${state.v11.recognition.personal_best_museum?.greatest_improvement ? `+${state.v11.recognition.personal_best_museum.greatest_improvement.delta} (${esc(state.v11.recognition.personal_best_museum.greatest_improvement.to)})` : '—'}</div>
              <div><strong>Mistakes Eliminated:</strong> ${state.v11.recognition.personal_best_museum?.resolved_mistakes_total ?? 0}</div>
            </div>
          </div>
        </div>
      </div>` : ''}

        <!-- Prestige Identity Showcase Card (Privacy-Safe by Default) -->
        <div class="glass-card prestige-hero ${prestigeStyle === 'mythic' ? 'rarity-mythic' : prestigeStyle === 'prestige' ? 'gold-border' : ''}">
          <div class="row-between" style="margin-bottom:14px;align-items:flex-start;">
            <div class="row" style="gap:14px;align-items:center;">
              <div class="prestige-avatar-orb" title="Equipped Avatar Sigil: ${esc(activeAvatar.label)}">${activeAvatar.glyph}</div>
              <div>
                <div class="kpi-label ${prestigeStyle === 'mythic' ? 'text-purple' : 'text-gold'}">THE PRESTIGE HALL · ${esc(prestigeStyle.toUpperCase())} STYLE · PRIVACY-SAFE PROFILE</div>
                <h2 style="font-family:var(--font-display);font-size:24px;">${esc(p.aspirant_name)} — <span class="text-cyan">LVL ${gam.level.level} · ${esc(displayTitle.toUpperCase())}</span></h2>
                <p class="small muted">Equipped Title: <strong class="text-gold">${esc(displayTitle)}</strong> · Avatar: <strong>${esc(activeAvatar.label)}</strong> · Private mock scores are never exposed on shareable cards.</p>
              </div>
            </div>
            <div class="tab-bar">
              ${['classic', 'prestige', 'mythic']
                .map((st) => `<button class="tab-btn ${prestigeStyle === st ? 'active' : ''}" data-prestige="${st}">${st[0].toUpperCase() + st.slice(1)}</button>`)
                .join('')}
            </div>
          </div>

          <!-- Avatar Sigil Selector -->
          <div class="row" style="margin-bottom:14px;gap:8px;align-items:center;">
            <span class="kpi-label" style="margin-right:4px;">AVATAR SIGIL:</span>
            ${AVATAR_SIGILS.map(
              (sig) => `<button class="chip-btn ${activeAvatar.code === sig.code ? 'active-gold' : ''}" data-equip-avatar="${esc(sig.code)}">${sig.glyph} ${esc(sig.label)}</button>`
            ).join('')}
          </div>

          <!-- Pinned 3-Badge Achievement Showcase Strip -->
          <div class="showcase-strip" style="margin-bottom:14px;">
            <div class="kpi-label" style="margin-bottom:6px;">PINNED ACHIEVEMENT SHOWCASE (${pinnedAchs.length} / 3 SLOTS)</div>
            <div class="grid grid-3" style="gap:10px;">
              ${[0, 1, 2]
                .map((slot) => {
                  const a = pinnedAchs[slot];
                  if (!a) {
                    return `<div class="stepper-card showcase-slot-empty"><span class="small muted">Slot ${slot + 1} · Pin any unlocked achievement below</span></div>`;
                  }
                  return `
                    <div class="stepper-card rarity-${a.rarity.toLowerCase()} showcase-slot-filled" style="padding:10px 12px;gap:4px;">
                      <div class="row-between">
                        <span class="badge ${a.rarity === 'Mythic' || a.rarity === 'Legendary' ? 'badge-gold' : a.rarity === 'Epic' ? 'badge-purple' : 'badge-cyan'}">${esc(a.rarity)}</span>
                        <button class="link-btn small" data-pin-ach="${esc(a.code)}">Unpin</button>
                      </div>
                      <strong style="font-size:13.5px;">${esc(a.name)}</strong>
                      <div class="small muted">${esc(a.description)}</div>
                    </div>`;
                })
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
                <div class="kpi-label text-gold">3D HALL OF FAME · GLSL HOLOGRAPHIC STAGE</div>
                <h3 style="font-family:var(--font-display);font-size:19px;">${esc(activeItem.name)}</h3>
                <p class="small muted">${esc(activeItem.rarity)} ${esc(activeItem.type)} · ${esc(activeItem.unlock_hint)}</p>
              </div>
              <span class="badge ${activeItem.unlocked ? 'badge-green' : 'badge-purple'}">
                ${isEquipped ? 'EQUIPPED' : activeItem.unlocked ? 'COLLECTED' : `${activeItem.cost_shards} Arix Shards`}
              </span>
            </div>

            <div class="row" style="margin-bottom:8px;">
              <button class="chip-btn ${activeRoom === 'all' ? 'active-gold' : ''}" data-room="all">All Rooms</button>
              ${gam.hall_rooms.map((rm) => `<button class="chip-btn ${activeRoom === rm.id ? 'active-gold' : ''}" data-room="${esc(rm.id)}">${esc(rm.name)}</button>`).join('')}
            </div>

            <div class="canvas-3d-wrap" style="height:320px;">
              <div id="trophy-3d-stage" style="width:100%;height:100%;"></div>
              <div class="canvas-3d-hud">
                <span class="badge badge-cyan">Drag horizontally to inspect 360°</span>
                <div class="row">
                  ${
                    !activeItem.unlocked
                      ? `<button class="btn btn-gold btn-sm" id="claim-active-btn">Unlock (${activeItem.cost_shards} Shards)</button>`
                      : activeItem.type === 'Command Center Theme'
                        ? `<button class="btn btn-primary btn-sm" id="equip-theme-btn">${p.active_theme === activeItem.code ? 'Theme Active' : 'Equip Theme'}</button>`
                        : activeItem.type === 'Legendary Title'
                          ? `<button class="btn btn-gold btn-sm" id="equip-title-btn">${p.active_title === activeItem.code ? 'Title Active' : 'Equip Title'}</button>`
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

        <!-- Collectible Trophies, Titles & Themes Grid -->
        <div class="glass-card">
          <div class="section-heading">
            <span>Reward Vault &amp; Hall Collectibles (Earned Only · Zero Loot Boxes)</span>
            <span class="badge badge-purple">Balance: ${gam.currencies.arix_shards} Arix Shards</span>
          </div>
          <div class="grid grid-4">
            ${roomItems
              .map((item) => {
                const eq =
                  (item.type === 'Command Center Theme' && p.active_theme === item.code) ||
                  (item.type === 'Legendary Title' && p.active_title === item.code);
                return `
              <div class="stepper-card rarity-${item.rarity.toLowerCase()} ${activeItem.code === item.code ? 'gold-border' : ''}" data-inspect-item="${esc(item.code)}" style="cursor:pointer;">
                <div class="row-between">
                  <span class="badge ${item.rarity === 'Mythic' || item.rarity === 'Legendary' ? 'badge-gold' : item.rarity === 'Epic' ? 'badge-purple' : 'badge-cyan'}">${esc(item.rarity)}</span>
                  <span class="mono small ${eq ? 'text-gold' : ''}">${eq ? 'Equipped' : item.unlocked ? 'Owned' : `${item.cost_shards} Shards`}</span>
                </div>
                <strong style="font-size:13.5px;">${esc(item.name)}</strong>
                <div class="small muted">${esc(item.type)}</div>
              </div>`;
              })
              .join('')}
          </div>
        </div>

        <!-- 90-Achievement Universe with Pin to Showcase + 1-Click Shareable HD PNG Cards -->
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
              .map((a) => {
                const isPinned = pinnedCodes.includes(a.code);
                return `
              <div class="stepper-card ${a.unlocked ? `rarity-${a.rarity.toLowerCase()}` : ''}" style="opacity:${a.unlocked ? '1' : '0.6'};">
                <div class="row-between">
                  <span class="badge ${a.unlocked ? 'badge-green' : ''}">${a.unlocked ? esc(a.rarity) : esc(a.category)}</span>
                  <span class="mono small text-gold">+${a.shards} Shards</span>
                </div>
                <strong>${esc(a.name)}</strong>
                <div class="small muted">${esc(a.description)}</div>
                ${
                  a.unlocked
                    ? `<div class="row" style="margin-top:6px;gap:6px;">
                        <button class="btn ${isPinned ? 'btn-gold' : 'btn-outline'} btn-sm" data-pin-ach="${esc(a.code)}">${isPinned ? 'Pinned ★' : 'Pin to Showcase'}</button>
                        <button class="btn btn-outline btn-sm" data-download-card="${esc(a.code)}">PNG Card</button>
                      </div>`
                    : ''
                }
              </div>`;
              })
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

    root.querySelectorAll('[data-equip-avatar]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch('/api/profile', { method: 'PATCH', body: { active_avatar: btn.dataset.equipAvatar } });
          app.toast('Equipped new Prestige Avatar Sigil!', 'gold');
          await app.refreshState();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-pin-ach]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.pinAch;
        const current = getPinnedCodes();
        let next;
        if (current.includes(code)) {
          next = current.filter((c) => c !== code);
        } else {
          if (current.length >= 3) {
            app.toast('Showcase holds up to 3 achievements. Unpin one first.', 'error');
            return;
          }
          next = [...current, code];
        }
        try {
          await apiFetch('/api/profile', { method: 'PATCH', body: { showcase_codes: next } });
          app.toast(current.includes(code) ? 'Removed from Showcase.' : 'Pinned to Prestige Showcase!', 'gold');
          await app.refreshState();
        } catch (err) {
          app.toast(err.message, 'error');
        }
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
        app.toast(`Equipped ${activeItem.name}.`, 'gold');
        await app.refreshState();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    document.getElementById('equip-title-btn')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/profile', { method: 'PATCH', body: { active_title: activeItem.code } });
        app.toast(`Equipped ${activeItem.name}!`, 'gold');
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
        rankTitle: displayTitle,
        aspirantName: p.aspirant_name,
        unlockedCount: gam.achievements_summary.unlocked,
        milestonesCount: gam.realms.filter((r) => r.milestone_completed).length,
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
          rankTitle: displayTitle,
          aspirantName: p.aspirant_name,
          unlockedCount: gam.achievements_summary.unlocked,
          milestonesCount: gam.realms.filter((r) => r.milestone_completed).length,
          style: p.prestige_style || 'prestige'
        });
        app.toast(`Downloaded HD PNG Card for "${ach.name}"!`, 'gold');
      });
    });
  }

  paint();
}
