// ArixCLAT V3 AAA 3D Universe Engine (Three.js r160 ESM)
// - 3 Explicit Visual Modes: 'immersive' (default AAA), 'standard' (lightweight 3D), 'reduced_motion' (true static 3D, zero RAF loop)
// - Procedural Canvas PBR-style Marble/Rune/Circuit Textures + Volumetric God-Rays + Energy Bridges + 2,200-Star Cosmic Nebula
// - 5-Stage Evolving Arix Core + 8 Explorable Architectural Monuments + 3D Prestige Trophy Room + HD PNG Achievement Card Renderer

const THREE_PRIMARY_CDN = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
const THREE_FALLBACK_CDN = 'https://esm.sh/three@0.169.0';
let threePromise = null;
const activeCleanups = [];

function loadThree() {
  if (!threePromise) {
    threePromise = import(THREE_PRIMARY_CDN).catch(() => import(THREE_FALLBACK_CDN));
  }
  return threePromise;
}

export function normalizeVisualMode(modeOrLowPower) {
  if (modeOrLowPower === 'reduced_motion' || modeOrLowPower === 'standard' || modeOrLowPower === 'immersive') {
    return modeOrLowPower;
  }
  if (modeOrLowPower === true) return 'standard';
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('arix_visual_mode');
    if (saved === 'reduced_motion' || saved === 'standard' || saved === 'immersive') return saved;
  }
  return 'immersive';
}

export function cleanup3DScenes() {
  while (activeCleanups.length) {
    try {
      activeCleanups.pop()();
    } catch {
      // ignore teardown errors
    }
  }
}

// Procedural Canvas Texture Generator (Marble/Obsidian + Luminous Etched Runes + Specular Bump)
function createArchitecturalTextures(THREE, accentHex = '#38bdf8') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Deep obsidian architectural stone base
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#090e1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural panel grid
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Luminous geometric inlay circuit / runes
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size / 2, 18);
  ctx.lineTo(size / 2, size - 18);
  ctx.moveTo(18, size / 2);
  ctx.lineTo(size - 18, size / 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  return map;
}

// Soft Radial Glow Sprite Texture for Volumetric Nebula & Energy Packets
function createGlowSpriteTexture(THREE, innerColor = '#ffffff', outerColor = '#38bdf8') {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.28, outerColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// ============================================================================
// 1. 5-STAGE EVOLVING 3D ARIX CORE (Command Center Hero)
// ============================================================================
export async function mountProgressionCore(container, coreStage, visualModeOrLowPower = 'immersive') {
  if (!container) return;
  const mode = normalizeVisualMode(visualModeOrLowPower);
  const stage = Number(coreStage?.stage || 1);
  const colorHex = coreStage?.color || '#38bdf8';

  try {
    const THREE = await loadThree();
    container.innerHTML = '';
    const w = container.clientWidth || 320;
    const h = container.clientHeight || 220;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.set(0, 0.55, 5.1);

    const renderer = new THREE.WebGLRenderer({ antialias: mode === 'immersive', alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === 'immersive' ? 2 : 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    const accent = new THREE.Color(colorHex);
    const archTex = createArchitecturalTextures(THREE, colorHex);
    const glowTex = createGlowSpriteTexture(THREE, '#ffffff', colorHex);

    // Rich 3-point rim lighting
    scene.add(new THREE.AmbientLight(0x94a3b8, 0.85));
    const keyLight = new THREE.PointLight(accent, 4.5, 22);
    keyLight.position.set(3.5, 4, 4.5);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xfacc15, 2.8, 20);
    rimLight.position.set(-4, -2.5, -3);
    scene.add(rimLight);
    const backLight = new THREE.PointLight(0x818cf8, 2.0, 18);
    backLight.position.set(0, 3, -4);
    scene.add(backLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Core Geometry evolves across 5 distinct stages
    let coreGeo;
    if (stage === 1) coreGeo = new THREE.OctahedronGeometry(0.95, 0);
    else if (stage === 2) coreGeo = new THREE.IcosahedronGeometry(1.05, 0);
    else if (stage === 3) coreGeo = new THREE.DodecahedronGeometry(1.08, 1);
    else if (stage === 4) coreGeo = new THREE.TorusKnotGeometry(0.74, 0.25, 110, 18);
    else coreGeo = new THREE.TorusKnotGeometry(0.82, 0.28, 140, 22, 3, 5);

    const coreMat = new THREE.MeshPhysicalMaterial({
      color: accent,
      map: archTex,
      emissive: accent,
      emissiveIntensity: 0.45 + stage * 0.09,
      metalness: 0.65,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rootGroup.add(coreMesh);

    // Inner incandescent plasma heart
    const heart = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 })
    );
    rootGroup.add(heart);

    // Volumetric Halo Sprite behind core
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: accent,
        transparent: true,
        opacity: mode === 'immersive' ? 0.55 : 0.35,
        blending: THREE.AdditiveBlending
      })
    );
    halo.scale.set(4.2, 4.2, 1);
    rootGroup.add(halo);

    // Crystalline Wireframe Cage
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.52, 1),
      new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: 0.2 })
    );
    rootGroup.add(cage);

    // Stage-scaled Orbital Energy Rings
    const rings = [];
    const ringCount = Math.min(4, stage);
    for (let i = 0; i < ringCount; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1.48 + i * 0.26, 0.024, 16, 100),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? accent : 0xfacc15,
          emissive: i % 2 === 0 ? accent : 0xfacc15,
          emissiveIntensity: 0.85,
          metalness: 0.85,
          roughness: 0.15
        })
      );
      r.rotation.x = Math.PI / 2.6 + i * 0.52;
      r.rotation.y = i * 0.7;
      rootGroup.add(r);
      rings.push(r);
    }

    // Orbiting Luminous Shards / Starfield
    const pCount = mode === 'immersive' ? 180 + stage * 70 : 75;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const rad = 1.85 + Math.random() * 2.1;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
      pPos[i * 3 + 1] = rad * Math.sin(ph) * Math.sin(th);
      pPos[i * 3 + 2] = rad * Math.cos(ph);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        size: mode === 'immersive' ? 0.11 : 0.08,
        map: glowTex,
        color: accent,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    rootGroup.add(particles);

    // Luminous orbital energy nodes attached to each ring
    const orbNodes = [];
    rings.forEach((r, idx) => {
      const node = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 1),
        new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0xffffff : 0xfacc15 })
      );
      const rad = 1.48 + idx * 0.26;
      node.position.set(rad, 0, 0);
      r.add(node);
      orbNodes.push(node);
    });

    // Interactive pointer parallax + smooth drag-to-spin inertia
    let targetTiltX = 0;
    let targetTiltY = 0;
    let curTiltX = 0;
    let curTiltY = 0;
    let dragSpin = 0;
    let spinVel = 0;
    let isDragging = false;
    let lastX = 0;

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    const onPointerDown = (e) => {
      isDragging = true;
      lastX = e.clientX;
      dom.style.cursor = 'grabbing';
    };
    const onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        targetTiltY = nx * 0.28;
        targetTiltX = ny * 0.22;
      }
      if (isDragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        spinVel = dx * 0.014;
        dragSpin += spinVel;
      }
    };
    const onPointerUp = () => {
      isDragging = false;
      dom.style.cursor = 'grab';
    };
    const onPointerLeave = () => {
      isDragging = false;
      dom.style.cursor = 'grab';
      targetTiltX = 0;
      targetTiltY = 0;
    };

    if (mode !== 'reduced_motion') {
      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointerleave', onPointerLeave);
    }

    const renderFrame = (t = 0.6) => {
      if (!isDragging) {
        spinVel *= 0.94;
        dragSpin += spinVel;
      }
      curTiltX += (targetTiltX - curTiltX) * 0.08;
      curTiltY += (targetTiltY - curTiltY) * 0.08;

      rootGroup.rotation.x = curTiltX;
      rootGroup.rotation.y = curTiltY + dragSpin;
      rootGroup.position.y = Math.sin(t * 1.45) * 0.08;

      coreMesh.rotation.y = t * 0.55;
      coreMesh.rotation.x = t * 0.28;
      heart.rotation.y = -t * 1.1;
      heart.scale.setScalar(0.96 + Math.sin(t * 3.1) * 0.08);
      cage.rotation.y = -t * 0.22;
      cage.rotation.z = t * 0.14;
      rings.forEach((r, idx) => {
        r.rotation.z = t * (idx % 2 === 0 ? 0.52 : -0.44);
      });
      orbNodes.forEach((n, idx) => {
        n.rotation.y = t * (2.2 + idx * 0.4);
      });
      particles.rotation.y = t * 0.12;
      particles.rotation.x = Math.sin(t * 0.25) * 0.08;
      const pulse = 1 + Math.sin(t * 2.1) * 0.055;
      halo.scale.set(4.3 * pulse, 4.3 * pulse, 1);
      keyLight.intensity = 4.5 + Math.sin(t * 2.4) * 0.55;
      renderer.render(scene, camera);
    };

    let rafId = 0;
    const onResize = () => {
      const nw = container.clientWidth || 320;
      const nh = container.clientHeight || 220;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (mode === 'reduced_motion') renderFrame(0.8);
    };
    window.addEventListener('resize', onResize);

    if (mode === 'reduced_motion') {
      // Static high-res render: ZERO continuous animation loop!
      renderFrame(0.8);
    } else {
      const clock = new THREE.Clock();
      const animate = () => {
        rafId = requestAnimationFrame(animate);
        renderFrame(clock.getElapsedTime());
      };
      animate();
    }

    activeCleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      renderer.dispose();
    });
  } catch {
    container.innerHTML = `<div class="center muted small" style="height:100%;">Arix Core Stage ${stage}</div>`;
  }
}

// ============================================================================
// 2. LIVING 3D ARIX UNIVERSE (8 Multi-Part Textured Monuments + God-Rays + Nebula)
// ============================================================================
export async function mountAscentWorld(container, realms, onSelectRealm, visualModeOrLowPower = 'immersive') {
  if (!container) return { focusRealm: () => {}, resetCamera: () => {} };
  const mode = normalizeVisualMode(visualModeOrLowPower);

  try {
    const THREE = await loadThree();
    container.innerHTML = '';
    const w = container.clientWidth || 860;
    const h = container.clientHeight || 440;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040712, mode === 'immersive' ? 0.018 : 0.022);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 200);
    const defaultCamPos = new THREE.Vector3(0, 12.5, 22.5);
    const defaultTarget = new THREE.Vector3(0, 1.2, 0);
    camera.position.copy(defaultCamPos);
    camera.lookAt(defaultTarget);

    const renderer = new THREE.WebGLRenderer({ antialias: mode === 'immersive', alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === 'immersive' ? 2 : 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    container.appendChild(renderer.domElement);

    // Rich atmospheric lighting
    scene.add(new THREE.AmbientLight(0x64748b, 0.9));
    const sun = new THREE.DirectionalLight(0xf8fafc, 1.7);
    sun.position.set(16, 28, 16);
    scene.add(sun);
    const cyanFill = new THREE.PointLight(0x38bdf8, 4.0, 55);
    cyanFill.position.set(-14, 10, 8);
    scene.add(cyanFill);
    const goldFill = new THREE.PointLight(0xfacc15, 3.6, 55);
    goldFill.position.set(14, 14, -8);
    scene.add(goldFill);

    const glowTex = createGlowSpriteTexture(THREE, '#ffffff', '#38bdf8');
    const goldGlowTex = createGlowSpriteTexture(THREE, '#fffbeb', '#facc15');

    // Deep-Space Dual-Layer Nebula Starfield
    const starCount = mode === 'immersive' ? 2200 : 650;
    const sPos = new Float32Array(starCount * 3);
    const sCol = new Float32Array(starCount * 3);
    const palette = [new THREE.Color('#38bdf8'), new THREE.Color('#818cf8'), new THREE.Color('#facc15'), new THREE.Color('#e2e8f0')];
    for (let i = 0; i < starCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 140;
      sPos[i * 3 + 1] = (Math.random() - 0.35) * 75;
      sPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
      const c = palette[i % palette.length];
      sCol[i * 3] = c.r;
      sCol[i * 3 + 1] = c.g;
      sCol[i * 3 + 2] = c.b;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    const stars = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        size: mode === 'immersive' ? 0.34 : 0.22,
        vertexColors: true,
        map: glowTex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    scene.add(stars);

    // Subtle Cosmic Horizon Disc Grid
    const gridHelper = new THREE.PolarGridHelper(24, 16, 8, 64, 0x1e3a5f, 0x0f172a);
    gridHelper.position.y = -2.2;
    scene.add(gridHelper);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const coords = [
      [-11.5, 0.0, 4.5],
      [-8.0, 0.8, -2.0],
      [-4.2, 1.5, 3.8],
      [-0.5, 2.2, -3.5],
      [3.4, 2.9, 3.2],
      [7.2, 3.7, -2.5],
      [10.5, 4.6, 2.8],
      [13.2, 5.8, -1.0]
    ];

    const clickables = [];
    const monuments = [];
    const bridgePackets = [];

    realms.forEach((r, idx) => {
      const [x, y, z] = coords[idx] || [idx * 3 - 10, idx * 0.6, 0];
      const unlocked = Boolean(r.unlocked);
      const completed = Boolean(r.milestone_completed);
      const accentHex = r.accent || '#38bdf8';
      const accent = new THREE.Color(unlocked ? accentHex : '#334155');
      const archTex = createArchitecturalTextures(THREE, unlocked ? accentHex : '#475569');

      const node = new THREE.Group();
      node.position.set(x, y, z);
      node.userData = { realm: r, idx, baseY: y };

      // Tiered Floating Sanctuary Island Base (textured)
      const island = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.05, 0.65, 8),
        new THREE.MeshStandardMaterial({
          color: unlocked ? 0x1e293b : 0x0f172a,
          map: archTex,
          metalness: 0.55,
          roughness: 0.35
        })
      );
      island.position.y = -0.35;
      island.userData = { realm: r, idx };
      node.add(island);
      clickables.push(island);

      // Glowing Perimeter Ring
      const baseRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.78, 0.045, 12, 48),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: unlocked ? 0.92 : 0.25 })
      );
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.0;
      node.add(baseRing);

      // Distinct Procedural Architecture for each of the 8 Locations
      const bMat = new THREE.MeshPhysicalMaterial({
        color: accent,
        map: archTex,
        emissive: accent,
        emissiveIntensity: completed ? 0.72 : unlocked ? 0.35 : 0.04,
        metalness: 0.72,
        roughness: 0.2,
        clearcoat: 0.8
      });

      const arch = new THREE.Group();
      if (idx === 0) {
        // Origin Sanctuary: Twin pillars + Crystal Arch + floating heart
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.8, 6), bMat);
        p1.position.set(-0.7, 0.9, 0);
        const p2 = p1.clone();
        p2.position.set(0.7, 0.9, 0);
        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.11, 10, 28, Math.PI), bMat);
        cap.position.set(0, 1.75, 0);
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), bMat);
        crystal.position.set(0, 1.05, 0);
        arch.add(p1, p2, cap, crystal);
      } else if (idx === 1) {
        // Knowledge Gardens: Stepped luminous terraces + floating lotus rings
        for (let k = 0; k < 3; k++) {
          const tier = new THREE.Mesh(new THREE.CylinderGeometry(1.15 - k * 0.28, 1.25 - k * 0.28, 0.34, 6), bMat);
          tier.position.y = 0.22 + k * 0.42;
          arch.add(tier);
        }
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 0), bMat);
        crown.position.y = 1.8;
        arch.add(crown);
      } else if (idx === 2) {
        // Crystal Forge: Spire anvil + dual rotating molten rings
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.78, 2.2, 6), bMat);
        spire.position.y = 1.1;
        const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 12, 40), bMat);
        ring1.position.y = 1.15;
        ring1.rotation.x = Math.PI / 3;
        arch.add(spire, ring1);
      } else if (idx === 3) {
        // Observatory: Celestial dome + telescope spire + orbital constellation
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.9, 16), bMat);
        base.position.y = 0.45;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.92, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bMat);
        dome.position.y = 0.9;
        const orb = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.035, 10, 48), bMat);
        orb.position.y = 1.45;
        orb.rotation.x = Math.PI / 2.5;
        arch.add(base, dome, orb);
      } else if (idx === 4) {
        // Strategy Tower: Twin tactical spires + radar ring
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.3, 0.5), bMat);
        t1.position.set(-0.48, 1.15, 0);
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.85, 0.45), bMat);
        t2.position.set(0.48, 0.92, 0);
        const radar = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.04, 10, 40), bMat);
        radar.position.y = 2.1;
        radar.rotation.x = Math.PI / 2;
        arch.add(t1, t2, radar);
      } else if (idx === 5) {
        // Hall of Champions: Colonnade + central floating monument
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 8), bMat);
          col.position.set(Math.cos(ang) * 0.95, 0.75, Math.sin(ang) * 0.95);
          arch.add(col);
        }
        const mon = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), bMat);
        mon.position.y = 1.45;
        arch.add(mon);
      } else if (idx === 6) {
        // Celestial Citadel: Fortress core + twin orbital halos
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.0, 2.5, 8), bMat);
        core.position.y = 1.25;
        const h1 = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.045, 10, 48), bMat);
        h1.position.y = 1.7;
        h1.rotation.x = Math.PI / 3;
        const h2 = h1.clone();
        h2.rotation.y = Math.PI / 2;
        arch.add(core, h1, h2);
      } else {
        // Apex Summit: Grand prismatic TorusKnot monument + Sovereign Halo
        const apexBase = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.5, 8), bMat);
        apexBase.position.y = 0.75;
        const crown = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.18, 100, 16), bMat);
        crown.position.y = 2.25;
        arch.add(apexBase, crown);
      }

      arch.traverse((child) => {
        if (child.isMesh) {
          child.userData = { realm: r, idx };
          clickables.push(child);
        }
      });
      node.add(arch);

      // Volumetric Sanctuary God-Ray Light Cone on unlocked/completed realms (Immersive mode)
      if (unlocked && mode === 'immersive') {
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 4.8, 24, 1, true),
          new THREE.MeshBasicMaterial({
            color: completed ? 0xfacc15 : accent,
            transparent: true,
            opacity: completed ? 0.14 : 0.08,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        beam.position.y = 2.4;
        beam.rotation.x = Math.PI;
        node.add(beam);

        const beacon = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: completed ? goldGlowTex : glowTex,
            color: completed ? 0xfacc15 : accent,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending
          })
        );
        beacon.position.y = 2.3;
        beacon.scale.set(2.4, 2.4, 1);
        node.add(beacon);
      }

      worldGroup.add(node);
      monuments.push({ node, arch, unlocked, idx, baseY: y });

      // Luminous Energy Bridge to previous island
      if (idx > 0) {
        const prev = new THREE.Vector3(...coords[idx - 1]);
        const curr = new THREE.Vector3(x, y, z);
        const mid = prev.clone().lerp(curr, 0.5);
        mid.y += 1.1;
        const curve = new THREE.QuadraticBezierCurve3(prev, mid, curr);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 24, unlocked ? 0.065 : 0.035, 8, false),
          new THREE.MeshBasicMaterial({
            color: unlocked ? accent : 0x334155,
            transparent: true,
            opacity: unlocked ? 0.78 : 0.25
          })
        );
        worldGroup.add(tube);

        if (unlocked && mode === 'immersive') {
          const packet = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: accent,
              transparent: true,
              opacity: 0.95,
              blending: THREE.AdditiveBlending
            })
          );
          packet.scale.set(0.65, 0.65, 1);
          worldGroup.add(packet);
          bridgePackets.push({ sprite: packet, curve, offset: idx * 0.19 });
        }
      }
    });

    // Interactive Camera Fly-To + Drag Orbit + Scroll Zoom state
    let camTargetPos = defaultCamPos.clone();
    let lookTarget = defaultTarget.clone();
    let currentLook = defaultTarget.clone();
    let orbitAzimuth = 0;
    let orbitTargetAzimuth = 0;
    let zoomFactor = 1.0;
    let isDraggingWorld = false;
    let dragMoved = false;
    let dragStartX = 0;

    // Shooting star streak (Immersive mode)
    let shootingStar = null;
    if (mode === 'immersive') {
      const starGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-2.6, 0.85, 0)
      ]);
      shootingStar = new THREE.Line(
        starGeo,
        new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0 })
      );
      shootingStar.position.set(-28, 16, -24);
      scene.add(shootingStar);
    }

    const renderStatic = () => {
      camera.position.copy(camTargetPos);
      currentLook.copy(lookTarget);
      camera.lookAt(currentLook);
      renderer.render(scene, camera);
    };

    const focusRealm = (idxOrKey) => {
      const idx = typeof idxOrKey === 'number'
        ? idxOrKey
        : realms.findIndex((r) => r.realm_key === idxOrKey);
      const c = coords[idx];
      if (!c) return;
      orbitTargetAzimuth = 0;
      zoomFactor = 1.0;
      camTargetPos = new THREE.Vector3(c[0], c[1] + 4.4, c[2] + 7.2);
      lookTarget = new THREE.Vector3(c[0], c[1] + 1.1, c[2]);
      if (mode === 'reduced_motion') renderStatic();
    };

    const resetCamera = () => {
      orbitTargetAzimuth = 0;
      zoomFactor = 1.0;
      camTargetPos = defaultCamPos.clone();
      lookTarget = defaultTarget.clone();
      if (mode === 'reduced_motion') renderStatic();
    };

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    const onPointerDown = (ev) => {
      isDraggingWorld = true;
      dragMoved = false;
      dragStartX = ev.clientX;
      dom.style.cursor = 'grabbing';
    };
    const onPointerMove = (ev) => {
      if (!isDraggingWorld) return;
      const dx = ev.clientX - dragStartX;
      if (Math.abs(dx) > 3) dragMoved = true;
      dragStartX = ev.clientX;
      orbitTargetAzimuth += dx * 0.0055;
    };
    const onPointerUp = () => {
      isDraggingWorld = false;
      dom.style.cursor = 'grab';
    };
    const onWheel = (ev) => {
      ev.preventDefault();
      zoomFactor = Math.max(0.62, Math.min(1.55, zoomFactor + ev.deltaY * 0.0008));
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onClick = (ev) => {
      if (dragMoved) return;
      const rect = dom.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length && hits[0].object?.userData?.realm) {
        const { realm, idx } = hits[0].object.userData;
        focusRealm(idx);
        if (onSelectRealm) onSelectRealm(realm);
      }
    };

    dom.addEventListener('click', onClick);
    if (mode !== 'reduced_motion') {
      dom.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('wheel', onWheel, { passive: false });
    }

    const onResize = () => {
      const nw = container.clientWidth || 860;
      const nh = container.clientHeight || 440;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (mode === 'reduced_motion') renderStatic();
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    if (mode === 'reduced_motion') {
      renderStatic();
    } else {
      const clock = new THREE.Clock();
      const animate = () => {
        rafId = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        stars.rotation.y = t * 0.015;
        monuments.forEach((m) => {
          if (m.unlocked) {
            m.node.position.y = m.baseY + Math.sin(t * 1.1 + m.idx) * 0.14;
            m.arch.rotation.y = t * 0.25 + m.idx * 0.4;
          }
        });
        bridgePackets.forEach((bp) => {
          const u = (t * 0.28 + bp.offset) % 1;
          bp.sprite.position.copy(bp.curve.getPoint(u));
        });
        orbitAzimuth += (orbitTargetAzimuth - orbitAzimuth) * 0.08;
        const relOffset = camTargetPos.clone().sub(lookTarget).multiplyScalar(zoomFactor);
        relOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitAzimuth);
        const desiredPos = lookTarget.clone().add(relOffset);
        camera.position.lerp(desiredPos, 0.065);
        if (shootingStar) {
          const cycle = (t * 0.22) % 1;
          if (cycle < 0.16) {
            const p = cycle / 0.16;
            shootingStar.position.set(-24 + p * 48, 17 - p * 8, -22);
            shootingStar.material.opacity = Math.sin(p * Math.PI) * 0.85;
          } else {
            shootingStar.material.opacity = 0;
          }
        }
        currentLook.lerp(lookTarget, 0.065);
        camera.lookAt(currentLook);
        renderer.render(scene, camera);
      };
      animate();
    }

    activeCleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      dom.removeEventListener('click', onClick);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    });

    return { focusRealm, resetCamera };
  } catch {
    container.innerHTML = `<div class="center muted small" style="height:100%;">3D Arix Universe unavailable on this browser.</div>`;
    return { focusRealm: () => {}, resetCamera: () => {} };
  }
}

// ============================================================================
// 3. 3D PRESTIGE HALL OF FAME TROPHY ROOM (Textured Pedestal + Sparks + Orbit Rings)
// ============================================================================
export async function mountTrophyRoom(container, item, visualModeOrLowPower = 'immersive') {
  if (!container) return;
  const mode = normalizeVisualMode(visualModeOrLowPower);
  const colorHex = item?.color || '#facc15';
  const shape = item?.trophy_shape || 'torusKnot';

  try {
    const THREE = await loadThree();
    container.innerHTML = '';
    const w = container.clientWidth || 380;
    const h = container.clientHeight || 280;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(0, 1.35, 5.2);
    camera.lookAt(0, 0.35, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: mode === 'immersive', alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === 'immersive' ? 2 : 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);

    const accent = new THREE.Color(colorHex);
    const archTex = createArchitecturalTextures(THREE, colorHex);
    const glowTex = createGlowSpriteTexture(THREE, '#ffffff', colorHex);

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.85));
    const spot = new THREE.SpotLight(0xffffff, 5, 22, Math.PI / 4, 0.5);
    spot.position.set(3, 7, 4);
    scene.add(spot);
    const rim = new THREE.PointLight(accent, 4.0, 16);
    rim.position.set(-3, 2, -2);
    scene.add(rim);

    // Textured Sovereign Marble Pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.4, 0.5, 24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, map: archTex, metalness: 0.7, roughness: 0.25 })
    );
    ped.position.y = -1.15;
    scene.add(ped);

    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.035, 12, 64),
      new THREE.MeshBasicMaterial({ color: accent })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = -0.89;
    scene.add(pedRing);

    let geo;
    if (shape === 'octahedron') geo = new THREE.OctahedronGeometry(0.95, 0);
    else if (shape === 'icosahedron') geo = new THREE.IcosahedronGeometry(0.95, 0);
    else if (shape === 'dodecahedron') geo = new THREE.DodecahedronGeometry(0.95, 0);
    else geo = new THREE.TorusKnotGeometry(0.68, 0.22, 128, 20);

    const trophy = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color: accent,
        map: archTex,
        emissive: accent,
        emissiveIntensity: 0.42,
        metalness: 0.88,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06
      })
    );
    trophy.position.y = 0.42;
    scene.add(trophy);

    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.024, 12, 72),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.68 })
    );
    orbit.position.y = 0.42;
    orbit.rotation.x = Math.PI / 2.8;
    scene.add(orbit);

    // Golden rising sparks (Immersive mode)
    const sparkCount = mode === 'immersive' ? 90 : 30;
    const spPos = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      spPos[i * 3] = (Math.random() - 0.5) * 3.4;
      spPos[i * 3 + 1] = -0.9 + Math.random() * 3.0;
      spPos[i * 3 + 2] = (Math.random() - 0.5) * 3.4;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const sparks = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({
        size: 0.12,
        map: glowTex,
        color: accent,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    scene.add(sparks);

    const renderFrame = (t = 0.7) => {
      trophy.rotation.y = t * 0.65;
      trophy.position.y = 0.42 + Math.sin(t * 1.8) * 0.1;
      orbit.rotation.z = -t * 0.5;
      sparks.rotation.y = t * 0.18;
      renderer.render(scene, camera);
    };

    let rafId = 0;
    const onResize = () => {
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 280;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (mode === 'reduced_motion') renderFrame(0.7);
    };
    window.addEventListener('resize', onResize);

    if (mode === 'reduced_motion') {
      renderFrame(0.7);
    } else {
      const clock = new THREE.Clock();
      const animate = () => {
        rafId = requestAnimationFrame(animate);
        renderFrame(clock.getElapsedTime());
      };
      animate();
    }

    activeCleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    });
  } catch {
    container.innerHTML = `<div class="center muted small" style="height:100%;">${item?.name || '3D Trophy'}</div>`;
  }
}

// ============================================================================
// 4. BREAKTHROUGH & LEVEL-UP SHOCKWAVE CINEMATIC (Canvas 2D GPU-Smooth FX)
// ============================================================================
export function playLevelUpCinematic(canvas, { accent = '#facc15', secondary = '#38bdf8' } = {}) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  let rafId = 0;
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  const cx = () => canvas.width / 2;
  const cy = () => canvas.height / 2;

  const particles = Array.from({ length: 160 }, () => {
    const ang = Math.random() * Math.PI * 2;
    const spd = 2.2 + Math.random() * 9.5;
    return {
      x: cx(),
      y: cy(),
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      r: 1.5 + Math.random() * 3.5,
      color: Math.random() > 0.4 ? accent : Math.random() > 0.5 ? secondary : '#ffffff',
      alpha: 1,
      decay: 0.008 + Math.random() * 0.012
    };
  });

  const shockwaves = [
    { r: 10, maxR: Math.max(window.innerWidth, window.innerHeight) * 0.65, color: accent, alpha: 0.95, speed: 14 },
    { r: 2, maxR: Math.max(window.innerWidth, window.innerHeight) * 0.48, color: secondary, alpha: 0.85, speed: 10 }
  ];

  // Rotating volumetric sunburst rays
  const rayCount = 14;
  let frame = 0;
  const loop = () => {
    rafId = requestAnimationFrame(loop);
    frame++;
    ctx.fillStyle = 'rgba(4, 7, 18, 0.22)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Rotating volumetric sunburst god-rays
    ctx.save();
    ctx.translate(cx(), cy());
    ctx.rotate(frame * 0.0045);
    const rayAlpha = Math.min(0.16, frame * 0.005) * (frame > 90 ? Math.max(0.45, 1 - (frame - 90) * 0.004) : 1);
    for (let i = 0; i < rayCount; i++) {
      ctx.rotate((Math.PI * 2) / rayCount);
      const rg = ctx.createLinearGradient(0, 0, Math.max(canvas.width, canvas.height) * 0.55, 0);
      rg.addColorStop(0, accent);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.globalAlpha = rayAlpha;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.max(canvas.width, canvas.height) * 0.55, -24);
      ctx.lineTo(Math.max(canvas.width, canvas.height) * 0.55, 24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Central golden starburst flare
    if (frame < 55) {
      const grad = ctx.createRadialGradient(cx(), cy(), 4, cx(), cy(), 300);
      grad.addColorStop(0, `rgba(255, 251, 235, ${Math.max(0, 0.65 - frame * 0.012)})`);
      grad.addColorStop(0.4, `rgba(250, 204, 21, ${Math.max(0, 0.3 - frame * 0.0055)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    for (const sw of shockwaves) {
      sw.r += sw.speed;
      sw.alpha *= 0.965;
      if (sw.alpha > 0.02) {
        ctx.beginPath();
        ctx.arc(cx(), cy(), sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.alpha = Math.max(0, p.alpha - p.decay);
      if (p.alpha <= 0.02) {
        p.x = cx();
        p.y = cy();
        const a = Math.random() * Math.PI * 2;
        const s = 1.5 + Math.random() * 6.5;
        p.vx = Math.cos(a) * s;
        p.vy = Math.sin(a) * s;
        p.alpha = 0.85;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  };
  loop();

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}

export function playBreakthroughCinematic(canvas, opts) {
  return playLevelUpCinematic(canvas, opts);
}

// ============================================================================
// 5. PRIVACY-SAFE HD SHAREABLE ACHIEVEMENT PNG CARD (1200x675)
// ============================================================================
export function downloadAchievementCardPNG({
  aspirantName = 'CLAT 2028 Aspirant',
  level = 1,
  rankTitle = 'Initiate',
  achievementName,
  achievementDesc,
  title,
  description,
  rarity = 'Epic',
  style = 'prestige',
  unlockedCount = 0,
  milestonesCount = 0,
  dateStr = new Date().toISOString().slice(0, 10)
}) {
  achievementName = achievementName || title || 'ArixCLAT Milestone';
  achievementDesc = achievementDesc || description || 'Verified preparation achievement';
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 675;
  const ctx = c.getContext('2d');

  const themes = {
    classic: { bg1: '#070b14', bg2: '#0f172a', accent: '#38bdf8', border: '#38bdf8', sub: '#94a3b8' },
    prestige: { bg1: '#0b0907', bg2: '#1c150c', accent: '#facc15', border: '#eab308', sub: '#fde68a' },
    mythic: { bg1: '#090616', bg2: '#1b0f36', accent: '#c084fc', border: '#a855f7', sub: '#e9d5ff' }
  };
  const t = themes[style] || themes.prestige;

  const grad = ctx.createLinearGradient(0, 0, 1200, 675);
  grad.addColorStop(0, t.bg1);
  grad.addColorStop(1, t.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 675);

  const glow = ctx.createRadialGradient(960, 160, 20, 960, 160, 420);
  glow.addColorStop(0, `${t.accent}44`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 675);

  ctx.strokeStyle = t.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 1144, 619);

  ctx.fillStyle = t.accent;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('ARIXCLAT · VERIFIED PREPARATION MILESTONE', 70, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(achievementName.slice(0, 34), 70, 195);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '26px sans-serif';
  ctx.fillText(achievementDesc.slice(0, 74), 70, 248);

  ctx.fillStyle = `${t.accent}22`;
  ctx.fillRect(70, 290, 240, 48);
  ctx.strokeStyle = t.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(70, 290, 240, 48);
  ctx.fillStyle = t.accent;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${rarity.toUpperCase()} TIER`, 96, 322);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(aspirantName, 70, 465);

  ctx.fillStyle = t.sub;
  ctx.font = '24px sans-serif';
  ctx.fillText(`LEVEL ${level} · ${rankTitle.toUpperCase()}  |  ${unlockedCount} ACHIEVEMENTS  |  ${milestonesCount}/8 REALMS`, 70, 512);

  ctx.fillStyle = '#64748b';
  ctx.font = '18px monospace';
  ctx.fillText(`PRIVACY-SAFE SHOWCASE CARD (NO PRIVATE SCORES EXPOSED) · ${dateStr}`, 70, 602);

  const link = document.createElement('a');
  link.download = `ArixCLAT-${achievementName.replace(/[^a-z0-9]+/gi, '_')}.png`;
  link.href = c.toDataURL('image/png');
  link.click();
}
