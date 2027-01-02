// @ts-nocheck -- three.js-Szene der Team-Achterbahn
import * as THREE from "three";
import { buildPlayer, normaliseSkin, placeholderSkin } from "./skin";
import { getWheelGeometry, buildTrackChunks, buildLandscapeChunks, buildCart, frame, LEN, M } from "./world";
import { hasHardwareWebGL } from "@/lib/alpen/webgl";

export type RideMember = { name: string; role: string };
export type RideFace = { face: string; failed: boolean };
export type TeamRide = {
  ready: Promise<void>;
  isSoftware: boolean;
  /** Übernimmt Teamliste und lädt Skins. Baut nur um, wenn sich etwas geändert hat. */
  setTeam(members: RideMember[]): Promise<void>;
  setPaused(paused: boolean): void;
  select(name: string | null): void;
  highlight(name: string | null): void;
  dispose(): void;
};

/** So oft wird nachgesehen, ob jemand seinen Skin gewechselt hat. */
const SKIN_REFRESH_MS = 60_000;
const MIN_CARTS = 3;

const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.referrerPolicy = 'no-referrer'; const t = setTimeout(() => { i.src = ''; no(new Error('Zeitüberschreitung')); }, 12000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); no(new Error('Skin nicht erreichbar')); }; i.src = src; });
async function fetchSkin(name) {
  const v = Math.floor(Date.now() / SKIN_REFRESH_MS);
  try {
    const canvas = normaliseSkin(await loadImg(`/api/minecraft-skin/${encodeURIComponent(name)}?v=${v}`));
    return { canvas, hash: canvas.toDataURL() };
  } catch {
    return null;
  }
}
const faceOf = skin => { const f = document.createElement('canvas'); f.width = f.height = 8; const g = f.getContext('2d'); g.drawImage(skin, 8, 8, 8, 8, 0, 0, 8, 8); g.drawImage(skin, 40, 8, 8, 8, 0, 0, 8, 8); return f.toDataURL(); };
const yieldToBrowser = () => new Promise(resolve => window.requestAnimationFrame(() => resolve()));

export function createTeamRide(opts: {
  host: HTMLElement;
  tag: HTMLElement;
  paused: boolean;
  onSelect(name: string | null): void;
  onFaces(faces: Record<string, RideFace>): void;
}): TeamRide {
const { host, tag } = opts;
const hardware = hasHardwareWebGL();
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.enabled = hardware;
let dead = false;

const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#571425', 34, 100);
const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthWrite: false, depthTest: false, fog: false, uniforms: { t: { value: 0 }, r: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader: `varying vec2 v;uniform float t;uniform vec2 r;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){float y=v.y;vec3 c=mix(vec3(.80,.24,.16),vec3(.46,.07,.12),smoothstep(.12,.42,y));c=mix(c,vec3(.16,.035,.075),smoothstep(.36,.7,y));c=mix(c,vec3(.0353),smoothstep(.62,1.,y));
  vec2 p=floor(v*r/3.),g=floor(p/18.);vec2 o=floor(vec2(h(g),h(g+7.3))*17.);float s=step(.45,h(g+3.1)),b=h(g+1.7);float big=step(.86,b);vec2 q=p-g*18.-o;float on=step(0.,q.x)*step(q.x,big)*step(0.,q.y)*step(q.y,big);
  c+=vec3(1.,.9,.88)*on*s*(.25+.75*b)*(.7+.3*sin(t*(1.+b*2.)+b*40.))*smoothstep(.34,.72,y);gl_FragColor=vec4(c,1.);}` }));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

scene.add(new THREE.HemisphereLight('#ffc6c0', '#5a1526', 1.35));
const key = new THREE.DirectionalLight('#ffdcae', 3.1); key.position.set(17, 22, 22); key.target.position.set(1, 2, 0); key.castShadow = hardware;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -24, right: 24, top: 16, bottom: -16, near: 2, far: 75 }); key.shadow.bias = -.0006; key.shadow.normalBias = .035; key.shadow.intensity = .8; scene.add(key, key.target);
const rim = new THREE.DirectionalLight('#ff4a58', 1.5); rim.position.set(-14, 9, -18); scene.add(rim);

// Leichter Schneefall aus Pixel-Flocken
const SN = 260, snowG = new THREE.BufferGeometry(), sp = new Float32Array(SN * 3); for (let i = 0; i < SN; i++) { sp[i * 3] = Math.random() * 54 - 25; sp[i * 3 + 1] = Math.random() * 20 - 5; sp[i * 3 + 2] = Math.random() * 24 - 12; }
snowG.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const snow = new THREE.Points(snowG, new THREE.PointsMaterial({ color: '#fff0ee', size: .085, transparent: true, opacity: .75, fog: false })); snow.frustumCulled = false; scene.add(snow);


let carts = [], riders = [], lead = 0, speed = 3, paused = true, requestedPaused = opts.paused || !hardware, teamReady = false, hover = null, pinned = null, listed = null, slow = 1, sStart = 20, loop = 60, gen = 0, signature = '', placed = false, track = null, readyToRender = false, qualityStep = hardware ? 0 : 3, wheelInstances = null;
const buildIterators = new Set();
const SP = 3.72, known = new Map();
const hitMat = new THREE.MeshBasicMaterial({ visible: false }), hitGeo = new THREE.BoxGeometry(1.05, 2.1, 1);
function disposeCart(c) { scene.remove(c); c.traverse(o => { if (o.geometry && o.geometry !== hitGeo) o.geometry.dispose(); }); }
const find = name => riders.find(r => r.m.name === name) || null;

async function setTeam(list) {
  const my = ++gen, bucket = Math.floor(Date.now() / SKIN_REFRESH_MS);
  await Promise.all(list.map(async m => {
    const old = known.get(m.name); if (old && !old.failed && old.bucket === bucket) return;
    const s = await fetchSkin(m.name);
    // Ausfall des Skin-Dienstes: letzten echten Skin behalten
    if (s) known.set(m.name, { ...s, bucket, failed: false });
    else if (!old) known.set(m.name, { canvas: placeholderSkin(known.size + 1), hash: 'x', bucket: -1, failed: true });
  }));
  if (my !== gen || dead) return;
  const sig = JSON.stringify(list.map(m => [m.name, m.role, known.get(m.name).hash])); if (sig === signature) return;
  readyToRender = false; stopFrames();
  const keepPin = pinned && pinned.m.name, keepList = listed && listed.m.name;
  carts.forEach(disposeCart); carts = []; riders = []; hover = null;
  for (let i = 0; i < Math.max(MIN_CARTS, Math.ceil(list.length / 2)); i++) {
    const cart = buildCart(i); cart.userData.wheelAngle = 0; carts.push(cart); scene.add(cart);
    for (const k of [0, 1]) {
      const n = i * 2 + k, m = list[n]; if (!m) continue;
      const p = buildPlayer(known.get(m.name).canvas), solo = n === list.length - 1 && k === 0; p.rotation.y = Math.PI / 2; p.scale.setScalar(1.1); p.position.set(-10 / 16, 23 / 16, (solo ? 0 : k ? -8.7 : 8.7) / 16);
      const hit = new THREE.Mesh(hitGeo, hitMat); hit.position.set(0, .85, .1); p.add(hit); cart.add(p);
      const r = { m, p, hit, cart, ph: n * 1.7, up: 0, style: n % 4, lift: 0 }; hit.userData.r = r; riders.push(r);
      await yieldToBrowser();
      if (my !== gen || dead) return;
    }
  }
  rebuildWheelInstances(carts.length * 8);
  await renderer.compileAsync(scene, camera);
  if (my !== gen || dead) return;
  signature = sig;
  pinned = keepPin ? find(keepPin) : null; listed = keepList ? find(keepList) : null; if (keepPin && !pinned) opts.onSelect(null);
  opts.onFaces(Object.fromEntries(list.map(m => { const s = known.get(m.name); return [m.name, { face: faceOf(s.canvas), failed: s.failed }]; })));
  readyToRender = true; teamReady = true; paused = requestedPaused; renderer.shadowMap.needsUpdate = true;
  resize(); if (!placed) { placed = true; lead = wrap(visMid + Math.min(carts.length, 5) * SP / 2 - 3); } kick();
}
// Person in die Bildmitte fahren
let jump = null;
function bring(r) { const i = carts.indexOf(r.cart), target = visMid + i * SP; let d = ((target - lead) % loop + loop) % loop; if (d > loop / 2) d -= loop; jump = { d }; }
function select(name) { const r = name ? find(name) : null; if (r === pinned) return; pinned = r; if (r) bring(r); kick(); }

/* ----- Kamera & Grösse ----- */
let W = 1, H = 1, visMid = 50; const v = new THREE.Vector3();
let targetInterval = qualityStep >= 3 ? 1000 / 30 : 1000 / 60, qualityWindowStart = performance.now();
const qualityFrames = [];
function applyQuality() {
  renderer.setPixelRatio(qualityStep >= 1 ? 1 : Math.min(devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = hardware && qualityStep < 2;
  key.castShadow = renderer.shadowMap.enabled;
  targetInterval = qualityStep >= 3 ? 1000 / 30 : 1000 / 60;
  if (W && H) renderer.setSize(W, H, false);
}
function resize() {
  W = host.clientWidth; H = host.clientHeight; if (!W || !H) return; applyQuality(); const a = W / H; camera.aspect = a;
  const narrow = THREE.MathUtils.clamp((1.35 - a) / .75, 0, 1); const wide = THREE.MathUtils.clamp((a - 2) / 1, 0, 1);
  // Breite Bildschirme: näher heran statt mehr Umgebung zeigen
  camera.fov = 2 * Math.atan(Math.tan((24 + narrow * 9) * Math.PI / 360) * Math.min(1, (2 / a) ** .45)) * 180 / Math.PI;
  camera.position.set(14.5 - narrow * 2, 4.9, 24.5 + narrow * 2); camera.lookAt(.2 + narrow - wide * .5, 4.1 + narrow * .4 + wide * .7, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  sky.material.uniforms.r.value.set(W, H);
  let s0 = null, s1 = LEN; for (let s = 0; s < LEN; s += .5) { v.copy(frame(s).p).project(camera); const on = Math.abs(v.x) < 1; if (on && s0 === null) s0 = s; if (on) s1 = s; }
  sStart = Math.max(2.5, s0 - 9); const end = Math.min(LEN - 2.5, s1 + 6); loop = Math.max(end - sStart, carts.length * SP + 2); visMid = (s0 + s1) / 2 + 1; kick();
}
const wrap = s => ((s - sStart) % loop + loop) % loop + sStart;


/* ----- Zeiger ----- */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let inside = false;
const aim = e => { const b = host.getBoundingClientRect(); mouse.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); };
const pick = () => { ray.setFromCamera(mouse, camera); const h = ray.intersectObjects(riders.filter(r => r.cart.visible).map(r => r.hit), false)[0]; return h ? h.object.userData.r : null; };
const ac = new AbortController(), on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: ac.signal });
on(host, 'pointermove', e => { if (e.pointerType === 'touch') return; inside = true; aim(e); kick(); });
on(host, 'pointerleave', () => { inside = false; kick(); });
on(host, 'click', e => { if (e.target.closest('button')) return; aim(e); const r = pick(); pinned = r && r !== pinned ? r : null; opts.onSelect(pinned ? pinned.m.name : null); kick(); });

/* ----- Bewegung ----- */
const A = {}, B = {}, mat = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), pos = new THREE.Vector3(), q = new THREE.Vector3(), inv = new THREE.Matrix4();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
let frameBusy = false;
function pose(t, dt) {
  let sum = 0, n = 0;
  const focus = pinned || listed || hover; slow = damp(slow, pinned ? 0 : focus ? .1 : 1, 5, dt);
  frameBusy = Boolean(jump) || Math.abs((pinned ? 0 : focus ? .1 : 1) - slow) > .01;
  carts.forEach((c, i) => {
    const s = wrap(lead - i * SP), vis = s < LEN - 1.5; c.visible = vis; if (!vis) return;
    frame(s + .94, A); frame(s - .94, B); X.subVectors(A.p, B.p).normalize(); Z.addVectors(A.s, B.s).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
    pos.addVectors(A.p, B.p).multiplyScalar(.5).addScaledVector(Y, .17 + Math.sin(t * 17 + i * 2) * .006 * slow); mat.makeBasis(X, Y, Z).setPosition(pos); c.matrixAutoUpdate = false; c.matrix.copy(mat); c.matrixWorldNeedsUpdate = true; c.userData.slope = X.y; c.userData.s = s;
    v.copy(pos).project(camera); if (Math.abs(v.x) < 1.1) { sum += X.y; n++; }
  });
  const target = THREE.MathUtils.clamp(3 - (n ? sum / n : 0) * 4.6, 2, 5.2); speed = damp(speed, target, .9, dt);
  let step = paused ? 0 : speed * slow * dt; if (jump) { const d = jump.d * (1 - Math.exp(-4 * dt)); jump.d -= d; step += d; if (Math.abs(jump.d) < .01) jump = null; }
  lead = wrap(lead + step);
  for (const c of carts) c.userData.wheelAngle -= step / .18;
  updateWheelInstances();
  for (const r of riders) {
    if (!r.cart.visible) continue; const sl = r.cart.userData.slope || 0, u = r.p.userData, active = r === focus;
    const want = active ? 1 : THREE.MathUtils.clamp((-sl - .1) * 2.6, 0, 1) * [1, .9, .15, 1][r.style], liftTarget = active ? 1 : 0; r.up = damp(r.up, want, 4, dt); r.lift = damp(r.lift, liftTarget, 8, dt);
    if (Math.abs(want - r.up) > .01 || Math.abs(liftTarget - r.lift) > .01) frameBusy = true;
    const w = Math.sin(t * 7 + r.ph) * .16 * r.up, e = r.up, hold = -1.28 - sl * .1, top = -2.95 + (r.style === 1 ? .35 : 0);
    u.armR.rotation.set(hold + (top - hold) * e + w, 0, -.05 + .38 * e + w * .5); u.armL.rotation.set(hold + ((r.style === 3 ? hold : top) - hold) * e - w, 0, .05 - .38 * (r.style === 3 ? 0 : e) + w * .5);
    u.torso.rotation.x = THREE.MathUtils.clamp(sl * .55, -.42, .2) + Math.sin(t * 2 + r.ph) * .02; u.torso.position.y = r.lift * .12;
    let yaw = -.38 + Math.sin(t * .7 + r.ph * 3) * .3, pitch = sl * .22 + Math.sin(t * 1.1 + r.ph) * .06;
    if (active) { r.p.getWorldPosition(q); q.y += 1; inv.copy(r.p.matrixWorld).invert(); q.copy(camera.position).applyMatrix4(inv); yaw = THREE.MathUtils.clamp(Math.atan2(q.x, q.z), -1.1, 1.1); pitch = -.12; }
    u.head.rotation.order = 'YXZ'; u.head.rotation.y = damp(u.head.rotation.y, yaw, 6, dt); u.head.rotation.x = damp(u.head.rotation.x, pitch, 6, dt);
    if (Math.abs(yaw - u.head.rotation.y) > .01 || Math.abs(pitch - u.head.rotation.x) > .01) frameBusy = true;
  }
  return focus;
}
function label(r) {
  if (!r || !r.cart.visible) { tag.classList.remove('on'); return; }
  v.set(0, 2.15 + r.lift * .12 + r.up * .32, 0).applyMatrix4(r.p.matrixWorld).project(camera); const on = Math.abs(v.x) < 1.02; tag.classList.toggle('on', on); if (!on) return;
  if (tag.dataset.n !== r.m.name + r.m.role) { tag.dataset.n = r.m.name + r.m.role; tag.querySelector('b').textContent = r.m.name; tag.querySelector('i').textContent = r.m.role; }
  const half = tag.offsetWidth / 2 + 8; tag.style.transform = `translate(${THREE.MathUtils.clamp((v.x + 1) / 2 * W, half, W - half)}px,${Math.max(54, (1 - v.y) / 2 * H)}px) translate(-50%,-100%)`;
}
let last = 0, lastDraw = 0, seen = true, raf = 0, time = 0;
const wheelAxis = new THREE.Vector3(0, 0, 1), wheelScale = new THREE.Vector3(1, 1, 1), wheelLocal = new THREE.Matrix4(), wheelWorld = new THREE.Matrix4(), wheelQuaternion = new THREE.Quaternion();
function rebuildWheelInstances(capacity) {
  if (wheelInstances) {
    scene.remove(wheelInstances);
    wheelInstances.dispose();
    wheelInstances = null;
  }
  if (!capacity) return;
  wheelInstances = new THREE.InstancedMesh(getWheelGeometry(), M.metal, capacity);
  wheelInstances.name = "team-ride-wheels";
  wheelInstances.castShadow = false;
  wheelInstances.receiveShadow = false;
  wheelInstances.frustumCulled = false;
  wheelInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(wheelInstances);
}
function updateWheelInstances() {
  if (!wheelInstances) return;
  let count = 0;
  for (const cart of carts) {
    if (!cart.visible) continue;
    for (const local of cart.userData.wheels) {
      wheelQuaternion.setFromAxisAngle(wheelAxis, cart.userData.wheelAngle);
      wheelLocal.compose(local, wheelQuaternion, wheelScale);
      wheelWorld.multiplyMatrices(cart.matrix, wheelLocal);
      wheelInstances.setMatrixAt(count++, wheelWorld);
    }
  }
  wheelInstances.count = count;
  wheelInstances.instanceMatrix.needsUpdate = true;
}
function tick(now) {
  raf = 0; if (dead || !seen || document.hidden || !readyToRender) return;
  if (last && now - last < targetInterval - 1) { raf = requestAnimationFrame(tick); return; }
  const workStarted = performance.now();
  const scheduleElapsed = last ? now - last : targetInterval;
  const frameTime = lastDraw ? now - lastDraw : targetInterval;
  const dt = Math.min(.05, frameTime / 1000 || .016); last = now - (scheduleElapsed % targetInterval); lastDraw = now; if (!paused) time += dt;
  if (now - qualityWindowStart >= 2000) {
    const average = qualityFrames.reduce((sum, duration) => sum + duration, 0) / qualityFrames.length;
    qualityFrames.length = 0;
    qualityWindowStart = now;
    if (average > 25 && qualityStep < 3) { qualityStep++; applyQuality(); }
  }
  hover = inside ? pick() : null; host.style.cursor = hover ? 'pointer' : '';
  const f = pose(time, dt); track.sway(time); sky.material.uniforms.t.value = time; track.lamps.forEach((l, i) => l.scale.setScalar(2.5 + Math.sin(time * 5 + i * 2) * .08));
  if (!paused) { const a = snowG.attributes.position; for (let i = 0; i < SN; i++) { let y = a.getY(i) - dt * (.5 + (i % 5) * .13); if (y < -5) y = 15; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(time + i) * dt * .2); } a.needsUpdate = true; }
  if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera); label(f);
  qualityFrames.push(performance.now() - workStarted);
  const busy = frameBusy;
  if (!paused || busy) raf = requestAnimationFrame(tick);
}
function stopFrames() { if (raf) cancelAnimationFrame(raf); raf = 0; last = lastDraw = 0; }
function kick() {
  if (!raf && readyToRender && seen && !dead && !document.hidden) {
    last = performance.now();
    lastDraw = 0;
    raf = requestAnimationFrame(tick);
  }
}


renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.domElement.setAttribute('aria-hidden', 'true'); renderer.domElement.style.visibility = "hidden"; host.prepend(renderer.domElement);
const ro = new ResizeObserver(resize); ro.observe(host);
const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); else stopFrames(); }, { rootMargin: '100px' }); io.observe(host);
on(document, 'visibilitychange', () => { if (document.hidden) stopFrames(); else kick(); });
on(window, 'pagehide', stopFrames);
on(window, 'pageshow', kick);

let resolveReady, rejectReady, readySettled = false, cleaned = false;
const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
function settleReady(error) {
  if (readySettled) return;
  readySettled = true;
  if (error) rejectReady(error);
  else resolveReady();
}
function cleanup() {
  if (cleaned) return;
  cleaned = true; dead = true; gen++; stopFrames(); ac.abort(); ro.disconnect(); io.disconnect();
  for (const iterator of buildIterators) iterator.return?.();
  buildIterators.clear();
  scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  sky.material.dispose(); snow.material.dispose(); hitGeo.dispose(); hitMat.dispose(); key.shadow.map?.dispose();
  renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
}
async function buildInChunks(generator) {
  const iterator = generator[Symbol.iterator]();
  buildIterators.add(iterator);
  try {
    let step = iterator.next();
    while (!step.done) {
      await yieldToBrowser();
      if (dead) {
        iterator.return?.();
        throw new DOMException("Team-Achterbahn wurde während des Aufbaus entfernt.", "AbortError");
      }
      step = iterator.next();
    }
    return step.value;
  } finally {
    buildIterators.delete(iterator);
  }
}
async function initialize() {
  try {
    track = await buildInChunks(buildTrackChunks(scene));
    if (dead) return;
    await buildInChunks(buildLandscapeChunks(scene));
    if (dead) return;
    resize();
    await renderer.compileAsync(scene, camera);
    if (dead) return;
    qualityWindowStart = performance.now();
    qualityFrames.length = 0;
    readyToRender = true;
    renderer.domElement.style.visibility = "";
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    kick();
    settleReady();
  } catch (error) {
    if (!dead) {
      console.error("Team-Achterbahn konnte nicht vorbereitet werden.", error);
      cleanup();
      settleReady(error);
    }
  }
}
void initialize();

return {
  ready, isSoftware: !hardware, setTeam, select,
  setPaused(x) { requestedPaused = x; if (teamReady) paused = x; kick(); },
  highlight(name) { listed = name ? find(name) : null; kick(); },
  dispose() {
    if (!readySettled) settleReady(new DOMException("Team-Achterbahn wurde während des Aufbaus entfernt.", "AbortError"));
    cleanup();
  },
};
}
