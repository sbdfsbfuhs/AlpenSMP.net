import * as THREE from 'three';
import { buildPlayer, skinMaterial } from './skin.js';
import { paintSkin } from './paint.js';
import { hasHardwareWebGL } from '../webgl.js';
const P = 1 / 16, N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Kleiner Voxel-Baukasten: nur sichtbare Flächen landen im Modell
function voxels(draw) {
  const map = new Map(); let s = 991; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const box = (x, y, z, w, h, d, col, v = .1) => { const base = new THREE.Color(col); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < d; k++) map.set([x + i, y + j, z + k].join(), { p: [x + i, y + j, z + k], c: base.clone().multiplyScalar(1 - rnd() * v * 1.6) }); };
  draw({ box, del: (x, y, z) => map.delete([x, y, z].join()) });
  const pos = [], nor = [], col = [];
  for (const { p, c } of map.values()) for (const n of N6) {
    if (map.has([p[0] + n[0], p[1] + n[1], p[2] + n[2]].join())) continue;
    const a = n.findIndex(Boolean), b = (a + 1) % 3, e = (a + 2) % 3, q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const r = [...p]; if (n[a] > 0) r[a]++; r[b] += u; r[e] += v; return r; });
    if (n[a] < 0) q.reverse();
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i].map(x => x * P)); nor.push(...n); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  const m = new THREE.Mesh(g, skinMaterial); m.castShadow = m.receiveShadow = true; return m;
}
const RED = '#d80c2e', DARK = '#8f0a20';
const makeHat = () => voxels(({ box, del }) => {
  box(-6, 0, -6, 12, 1, 12, '#b80a27');
  for (const x of [-6, 5]) for (const z of [-6, 5]) del(x, 0, z);
  box(-5, 1, -5, 10, 1, 10, '#3a1016'); box(-5, 2, -5, 10, 2, 10, RED); box(-4, 4, -4, 8, 1, 8, RED); box(-4, 5, -3, 8, 1, 6, '#c60b2a');
  box(-4, 5, -1, 8, 1, 2, DARK);
  box(-2, 1, 5, 1, 1, 1, '#fff6e2', 0); box(-4, 1, 5, 1, 1, 1, '#fff6e2', 0); box(-3, 1, 5, 1, 1, 1, '#f0b93a', 0); box(-3, 2, 5, 1, 1, 1, '#fff6e2', 0); box(-3, 0, 5, 1, 1, 1, '#fff6e2', 0);
  // Feder
  const f = [[1, 0], [2, 0], [3, 0], [4, 1], [5, 1], [6, 2], [7, 2], [8, 3]];
  for (const [y, b] of f) { box(5, y, 1 - b, 1, 1, y > 2 && y < 8 ? 2 : 1, y > 6 ? '#8a5a34' : '#f3dfb8', .06); }
});
const makeScarf = () => voxels(({ box }) => {
  box(-5, 0, -3, 10, 2, 6, RED); box(-3, -1, 3, 6, 2, 1, RED); box(-2, -2, 3, 4, 1, 1, '#c20a29'); box(-1, -3, 3, 2, 1, 1, DARK); box(-3, 0, 3, 1, 1, 1, '#fff1e8'); box(2, 0, 3, 1, 1, 1, '#fff1e8'); box(0, -1, 3, 1, 1, 1, '#fff1e8');
  box(-2, -2, -4, 4, 3, 1, '#c20a29');
});
const PICK = ['...oooooo....', '..olllmmmoh..', '...oooomlmho.', '.......hmmlo.', '......hHhomlo', '.....hHh.omlo', '....hHh..omlo', '...hHh...omlo', '..hHh.....omo', '.hHh......omo', 'hHh........o.', 'hh...........'];
const makePick = () => voxels(({ box }) => { const C = { o: '#5d6672', l: '#f4f8fb', m: '#b9c4ce', h: '#5a3a1f', H: '#9a6b3c' }; PICK.forEach((r, j) => [...r].forEach((ch, i) => C[ch] && box(i - 2, 9 - j, 0, 1, 1, 1, C[ch], .05))); });
const makeBlock = () => voxels(({ box }) => {
  box(-8, -4, -6, 16, 2, 13, '#8a5c3b', .2); box(-8, -2, -6, 16, 2, 13, '#f3f8fc', .04);
  const d = [1, 2, 1, 0, 1, 1, 2, 0, 1, 2, 2, 1, 0, 1, 2, 1];
  d.forEach((n, i) => { if (n) { box(i - 8, -2 - n, 6, 1, n, 1, '#e9f1f7', .04); if (i < 13) { box(-8, -2 - n, i - 6, 1, n, 1, '#e9f1f7', .04); box(7, -2 - n, i - 6, 1, n, 1, '#e9f1f7', .04); } } });
  for (const [x, y, z] of [[-5, -4, 6], [3, -4, 6], [-8, -4, 2], [7, -4, -2]]) box(x, y, z, 1, 1, 1, '#9c9a97', .1);
});
const ease = t => t * t * (3 - 2 * t), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// Hüllkurve 0..1..0 für eine Aktion der Länge d
const env = (t, d, i = .35, o = .45) => ease(clamp(t / i)) * ease(clamp((d - t) / o));
const LEN = { wave: 2.9, jump: 1.15, think: Infinity };

/** Setzt die Figur mit transparentem Hintergrund in host. Liefert { play(name), stop(), rotate(rad), setLean(rad), dispose() }.
 *  waveEvery: 0 = winkt nur auf play('wave'). base: false = ohne Schneeblock. setLean: Kopf gleicht eine Schräglage aus. */
export function createMascot({ host, waveEvery = 8, trackPointer = true, base = true }) {
  const hardware = hasHardwareWebGL();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, hardware ? 1.5 : 1)); renderer.shadowMap.enabled = hardware; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.domElement.setAttribute('aria-hidden', 'true'); host.append(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, .1, 30);
  scene.add(new THREE.HemisphereLight('#fff4ea', '#c9a0a0', 2.4));
  const key = new THREE.DirectionalLight('#fff1dc', 2.5); key.position.set(-1.6, 4.2, 4); key.target.position.set(0, 1, 0); key.castShadow = hardware; key.shadow.mapSize.set(512, 512); key.shadow.radius = 3; key.shadow.bias = -.0006; key.shadow.normalBias = .015;
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 2, bottom: -2, near: .5, far: 10 }); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#ff3a58', 2.2); rim.position.set(3, 2, -3); scene.add(rim);

  const turn = new THREE.Group(), man = buildPlayer(paintSkin()), u = man.userData; scene.add(turn); turn.add(man); if (base) turn.add(makeBlock());
  const hat = makeHat(); hat.position.y = 6.3 * P; hat.rotation.set(-.07, 0, .05); u.head.add(hat); u.head.scale.setScalar(1.14);
  const scarf = makeScarf(); scarf.position.y = 10.5 * P; u.torso.add(scarf);
  const pick = makePick(); pick.scale.setScalar(.95); pick.position.set(1 * P, -9.5 * P, 1 * P); pick.rotation.set(-.15, -.45, -.1); u.armL.add(pick);
  // Lider zum Blinzeln
  const lashMat = new THREE.MeshStandardMaterial({ color: '#5a3420', roughness: .85 }), lidMat = new THREE.MeshStandardMaterial({ color: '#d99f78', roughness: .85 }), lids = [-2, 2].map(x => { const m = new THREE.Mesh(new THREE.BoxGeometry(2 * P, 2 * P, .12 * P), lidMat); m.position.set(x * P, 4 * P, 4.03 * P); m.visible = false; const lash = new THREE.Mesh(new THREE.BoxGeometry(2 * P, .7 * P, .16 * P), lashMat); lash.position.y = -.5 * P; m.add(lash); u.head.add(m); return m; });
  const dots = [0, 1, 2].map(i => { const m = voxels(({ box }) => box(-1, -1, -1, 2, 2, 2, i === 1 ? '#ffffff' : '#ff4a66', .03)); m.castShadow = false; m.visible = false; turn.add(m); return m; });

  let act = null, t0 = 0, now = 0, think = 0, spin = -.0, yaw = 0, pitch = 0, tx = 0, ty = 0, raf = 0, last = 0, lastDraw = 0, lean = 0, leanTo = 0, seen = true, enabled = true, dead = false, waveTimer = 0, blinkTimer = 0, blinkUntil = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const canRun = () => !dead && enabled && seen && !document.hidden;
  const clearTimers = () => { clearTimeout(waveTimer); clearTimeout(blinkTimer); waveTimer = blinkTimer = 0; };
  const scheduleWave = delay => {
    clearTimeout(waveTimer);
    if (!canRun() || !waveEvery || still.matches || act) return;
    waveTimer = setTimeout(() => { waveTimer = 0; play('wave'); }, delay);
  };
  const scheduleBlink = () => {
    clearTimeout(blinkTimer);
    if (!canRun() || still.matches) return;
    blinkTimer = setTimeout(() => {
      blinkTimer = 0;
      blinkUntil = performance.now() + 140;
      frame(.016);
      scheduleBlink();
    }, 1800 + Math.random() * 3500);
  };
  const settleIdle = () => {
    scheduleWave(waveEvery * 1000 * (.8 + Math.random() * .5));
    scheduleBlink();
  };
  const play = n => {
    if (!LEN[n]) return;
    clearTimeout(waveTimer);
    act = n;
    t0 = now;
    wake();
  };
  function frame(dt = .016) {
    const t = now, a = still.matches ? (act === 'think' ? 1 : .9) : t - t0;
    if (act && a > LEN[act]) { act = null; settleIdle(); }
    const w = act === 'wave' ? env(a, LEN.wave) : 0, calm = still.matches ? 0 : 1;
    const blend = calm ? 1 - Math.exp(-7.5 * dt) : 1;
    const oldLean = lean, oldYaw = yaw, oldPitch = pitch;
    lean += (leanTo - lean) * blend;
    think += ((act === 'think' ? 1 : 0) - think) * (calm ? 1 - Math.exp(-8.5 * dt) : 1);
    const j = act === 'jump' && calm ? a : 0, air = j > .22 && j < .8 ? Math.sin((j - .22) / .58 * Math.PI) : 0;
    const crouch = j ? (Math.sin(clamp(j / .22) * Math.PI) + .8 * Math.sin(clamp((j - .8) / .3) * Math.PI)) : 0;
    const br = Math.sin(t * 2.1) * calm;
    man.position.y = (12 + air * 3.4) * P; man.scale.y = 1 - crouch * .07; man.position.y -= crouch * .07 * .3;
    u.torso.rotation.set(crouch * .12, 0, w * .05); u.torso.scale.y = 1 + br * .006;
    u.legL.rotation.set(-air * .35, 0, .03 + air * .12); u.legR.rotation.set(air * .3, 0, -.03 - air * .12); u.legL.position.set(2 * P, 0, 0); u.legR.position.set(-2 * P, 0, 0);
    // Winkarm zur Seitenmitte, anderer Arm hält die Spitzhacke
    const rz = -.09 - br * .02 - w * (2.33 + lean * .9 + Math.sin(a * 10.5) * .3 * calm) - air * 2.3 - think * .5, rx = -think * 1.95 + br * .03;
    u.armR.rotation.set(rx + w * .12, 0, rz); u.armL.rotation.set(-.32 - air * .3 + br * .03, 0, .1 + br * .02 + air * .5);
    yaw += (tx - yaw) * blend; pitch += (ty - pitch) * blend;
    u.head.rotation.set(pitch + br * .012 - think * .12 - air * .1, yaw + think * .22, w * (.1 + Math.sin(a * 5.2) * .03 * calm) - think * .12 - lean);
    const blink = performance.now() < blinkUntil || air > .2; lids.forEach(l => l.visible = calm > 0 && blink);
    dots.forEach((d, i) => { const k = clamp(think * 1.6 - i * .2); d.visible = k > .05; d.scale.setScalar(k * (.75 + i * .14)); d.position.set((8.5 + i * 2.6) * P, (27 + i * 3.1 + Math.sin(t * 4 - i * .9) * .7 * calm) * P, 0); d.rotation.y = t * 1.2; });
    turn.rotation.y = .1 + spin;
    const moving = Boolean(act) || Math.abs((act === 'think' ? 1 : 0) - think) > .001 || Math.abs(leanTo - lean) > .001 || Math.abs(tx - yaw) > .001 || Math.abs(ty - pitch) > .001 || Math.abs(lean - oldLean) > .001 || Math.abs(yaw - oldYaw) > .001 || Math.abs(pitch - oldPitch) > .001;
    if (renderer.shadowMap.enabled && moving) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, cam);
    return moving;
  }
  const loop = ms => {
    raf = 0; if (!canRun()) return;
    const interval = hardware ? 1000 / 60 : 1000 / 20, elapsed = ms - last;
    if (elapsed < interval) { raf = requestAnimationFrame(loop); return; }
    const dt = Math.min((lastDraw ? ms - lastDraw : interval) / 1000 || .016, .05); now += dt; last = ms - (elapsed % interval); lastDraw = ms;
    if (frame(dt)) raf = requestAnimationFrame(loop);
    else last = lastDraw = 0;
  };
  const wake = () => {
    if (!canRun()) return;
    if (still.matches) { frame(); return; }
    if (!raf) { last = performance.now(); lastDraw = 0; raf = requestAnimationFrame(loop); }
  };
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; const d = Math.max(3.3, 2.2 / cam.aspect) / 2 / Math.tan(11 * Math.PI / 180); cam.position.set(0, 1.55, d); cam.lookAt(0, 1.21, 0); cam.updateProjectionMatrix(); if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true; if (canRun()) frame(); };
  const ptr = e => { const r = host.getBoundingClientRect(); tx = clamp((e.clientX - r.left - r.width / 2) / 500, -.65, .65); ty = clamp((e.clientY - r.top - r.height * .3) / 700, -.25, .12); wake(); };
  const onPointerLeave = () => { tx = 0; ty = 0; wake(); };
  const resume = () => { if (!canRun()) return; scheduleWave(1000); scheduleBlink(); if (act || Math.abs(leanTo - lean) > .001 || Math.abs(tx - yaw) > .001 || Math.abs(ty - pitch) > .001) wake(); };
  const suspend = () => { clearTimers(); cancelAnimationFrame(raf); raf = 0; last = lastDraw = 0; };
  const onVisibilityChange = () => { if (document.hidden) suspend(); else resume(); };
  const onMotionPreferenceChange = () => {
    if (still.matches) { act = null; suspend(); if (canRun()) frame(); }
    else resume();
  };
  const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) resume(); else suspend(); });
  ro.observe(host); io.observe(host); document.addEventListener('visibilitychange', onVisibilityChange); still.addEventListener('change', onMotionPreferenceChange); if (trackPointer && !still.matches) { host.addEventListener('pointermove', ptr, { passive: true }); host.addEventListener('pointerleave', onPointerLeave); }
  size(); resume();
  return { play, stop: () => { act = null; wake(); settleIdle(); }, rotate: r => { spin += r; wake(); },
    setLean: r => { leanTo = r; wake(); },
    setAway(value) { enabled = !value; if (enabled) resume(); else suspend(); },
    dispose() { dead = true; suspend(); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVisibilityChange); still.removeEventListener('change', onMotionPreferenceChange); host.removeEventListener('pointermove', ptr); host.removeEventListener('pointerleave', onPointerLeave); scene.traverse(o => o.geometry?.dispose()); key.shadow.map?.dispose(); lidMat.dispose(); lashMat.dispose(); renderer.dispose(); renderer.domElement.remove(); } };
}
