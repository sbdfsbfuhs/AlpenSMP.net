/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- Three.js-Szene aus dem gelieferten V2-Prototyp
import * as THREE from "three";
import { buildPlayer, normaliseSkin, placeholderSkin } from "./skin";
import { buildTrack, buildLandscape, buildCart, frame, LEN } from "./world";

export type RideMember = { name: string; role: string };
export type RideFace = { face: string; failed: boolean };
export type TeamRide = {
  /** Übernimmt Teamliste und lädt Skins. Baut nur um, wenn sich etwas geändert hat. */
  setTeam(members: RideMember[]): Promise<void>;
  setPaused(paused: boolean): void;
  select(name: string | null): void;
  highlight(name: string | null): void;
  dispose(): void;
};

const SKIN_SOURCES = ["https://mc-heads.net/skin/", "https://minotar.net/skin/"];
/** So oft wird nachgesehen, ob jemand seinen Skin gewechselt hat. */
const SKIN_REFRESH_MS = 10 * 60_000;
const MIN_CARTS = 3;

const loadImg = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    const t = setTimeout(() => {
      i.src = "";
      no(new Error("Zeitüberschreitung"));
    }, 12000);
    i.onload = () => {
      clearTimeout(t);
      ok(i);
    };
    i.onerror = () => {
      clearTimeout(t);
      no(new Error("Skin nicht erreichbar"));
    };
    i.src = src;
  });
async function fetchSkin(name) {
  const v = Math.floor(Date.now() / SKIN_REFRESH_MS);
  for (const u of SKIN_SOURCES)
    try {
      const canvas = normaliseSkin(await loadImg(`${u}${encodeURIComponent(name)}?v=${v}`));
      return { canvas, hash: canvas.toDataURL() };
    } catch {
      continue;
    }
  return null;
}
const faceOf = (skin) => {
  const f = document.createElement("canvas");
  f.width = f.height = 8;
  const g = f.getContext("2d");
  g.drawImage(skin, 8, 8, 8, 8, 0, 0, 8, 8);
  g.drawImage(skin, 40, 8, 8, 8, 0, 0, 8, 8);
  return f.toDataURL();
};

export function createTeamRide(opts: {
  host: HTMLElement;
  tag: HTMLElement;
  paused: boolean;
  onSelect(name: string | null): void;
  onFaces(faces: Record<string, RideFace>): void;
}): TeamRide {
  const { host, tag } = opts;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  let dead = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#571425", 34, 100);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: { t: { value: 0 }, r: { value: new THREE.Vector2(1, 1) } },
      vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader: `varying vec2 v;uniform float t;uniform vec2 r;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){float y=v.y;vec3 c=mix(vec3(.80,.24,.16),vec3(.46,.07,.12),smoothstep(.12,.42,y));c=mix(c,vec3(.16,.035,.075),smoothstep(.36,.7,y));c=mix(c,vec3(.0353),smoothstep(.62,1.,y));
  vec2 p=floor(v*r/3.),g=floor(p/18.);vec2 o=floor(vec2(h(g),h(g+7.3))*17.);float s=step(.45,h(g+3.1)),b=h(g+1.7);float big=step(.86,b);vec2 q=p-g*18.-o;float on=step(0.,q.x)*step(q.x,big)*step(0.,q.y)*step(q.y,big);
  c+=vec3(1.,.9,.88)*on*s*(.25+.75*b)*(.7+.3*sin(t*(1.+b*2.)+b*40.))*smoothstep(.34,.72,y);gl_FragColor=vec4(c,1.);}`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  scene.add(new THREE.HemisphereLight("#ffc6c0", "#5a1526", 1.35));
  const key = new THREE.DirectionalLight("#ffdcae", 3.1);
  key.position.set(17, 22, 22);
  key.target.position.set(1, 2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -24,
    right: 24,
    top: 16,
    bottom: -16,
    near: 2,
    far: 75,
  });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.035;
  key.shadow.intensity = 0.8;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight("#ff4a58", 1.5);
  rim.position.set(-14, 9, -18);
  scene.add(rim);

  const track = buildTrack(scene);
  buildLandscape(scene);
  // Leichter Schneefall aus Pixel-Flocken
  const SN = 260,
    snowG = new THREE.BufferGeometry(),
    sp = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) {
    sp[i * 3] = Math.random() * 54 - 25;
    sp[i * 3 + 1] = Math.random() * 20 - 5;
    sp[i * 3 + 2] = Math.random() * 24 - 12;
  }
  snowG.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(
    snowG,
    new THREE.PointsMaterial({
      color: "#fff0ee",
      size: 0.085,
      transparent: true,
      opacity: 0.75,
      fog: false,
    }),
  );
  snow.frustumCulled = false;
  scene.add(snow);

  let carts = [],
    riders = [],
    lead = 0,
    speed = 3,
    paused = opts.paused,
    hover = null,
    pinned = null,
    listed = null,
    slow = 1,
    sStart = 20,
    loop = 60,
    gen = 0,
    signature = "",
    placed = false;
  const SP = 3.72,
    known = new Map();
  const hitMat = new THREE.MeshBasicMaterial({ visible: false }),
    hitGeo = new THREE.BoxGeometry(1.05, 2.1, 1);
  function disposeCart(c) {
    scene.remove(c);
    c.traverse((o) => {
      if (o.geometry && o.geometry !== hitGeo) o.geometry.dispose();
    });
  }
  const find = (name) => riders.find((r) => r.m.name === name) || null;

  async function setTeam(list) {
    const my = ++gen,
      bucket = Math.floor(Date.now() / SKIN_REFRESH_MS);
    await Promise.all(
      list.map(async (m) => {
        const old = known.get(m.name);
        if (old && !old.failed && old.bucket === bucket) return;
        const s = await fetchSkin(m.name);
        // Ausfall des Skin-Dienstes: letzten echten Skin behalten
        if (s) known.set(m.name, { ...s, bucket, failed: false });
        else if (!old)
          known.set(m.name, {
            canvas: placeholderSkin(known.size + 1),
            hash: "x",
            bucket: -1,
            failed: true,
          });
      }),
    );
    if (my !== gen || dead) return;
    const sig = JSON.stringify(list.map((m) => [m.name, m.role, known.get(m.name).hash]));
    if (sig === signature) return;
    signature = sig;
    const keepPin = pinned && pinned.m.name,
      keepList = listed && listed.m.name;
    carts.forEach(disposeCart);
    carts = [];
    riders = [];
    hover = null;
    for (let i = 0; i < Math.max(MIN_CARTS, Math.ceil(list.length / 2)); i++) {
      const cart = buildCart(i);
      cart.traverse((o) => (o.frustumCulled = false));
      carts.push(cart);
      scene.add(cart);
      for (const k of [0, 1]) {
        const n = i * 2 + k,
          m = list[n];
        if (!m) continue;
        const p = buildPlayer(known.get(m.name).canvas),
          solo = n === list.length - 1 && k === 0;
        p.rotation.y = Math.PI / 2;
        p.scale.setScalar(1.1);
        p.position.set(-10 / 16, 23 / 16, (solo ? 0 : k ? -8.7 : 8.7) / 16);
        p.traverse((o) => (o.frustumCulled = false));
        const hit = new THREE.Mesh(hitGeo, hitMat);
        hit.position.set(0, 0.85, 0.1);
        p.add(hit);
        cart.add(p);
        const r = { m, p, hit, cart, ph: n * 1.7, up: 0, style: n % 4, lift: 0 };
        hit.userData.r = r;
        riders.push(r);
      }
    }
    pinned = keepPin ? find(keepPin) : null;
    listed = keepList ? find(keepList) : null;
    if (keepPin && !pinned) opts.onSelect(null);
    opts.onFaces(
      Object.fromEntries(
        list.map((m) => {
          const s = known.get(m.name);
          return [m.name, { face: faceOf(s.canvas), failed: s.failed }];
        }),
      ),
    );
    resize();
    if (!placed) {
      placed = true;
      lead = wrap(visMid + (Math.min(carts.length, 5) * SP) / 2 - 3);
    }
    kick();
  }
  // Person in die Bildmitte fahren
  let jump = null;
  function bring(r) {
    const i = carts.indexOf(r.cart),
      target = visMid + i * SP;
    let d = (((target - lead) % loop) + loop) % loop;
    if (d > loop / 2) d -= loop;
    jump = { d };
  }
  function select(name) {
    const r = name ? find(name) : null;
    if (r === pinned) return;
    pinned = r;
    if (r) bring(r);
    kick();
  }

  /* ----- Kamera & Grösse ----- */
  let W = 1,
    H = 1,
    visMid = 50;
  const v = new THREE.Vector3();
  function resize() {
    W = host.clientWidth;
    H = host.clientHeight;
    if (!W || !H) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    const a = W / H;
    camera.aspect = a;
    const narrow = THREE.MathUtils.clamp((1.35 - a) / 0.75, 0, 1);
    camera.fov = 25 + narrow * 8;
    camera.position.set(14.5 - narrow * 2, 4.9, 24.5 + narrow * 2);
    camera.lookAt(0.6 + narrow * 0.6, 3.9 + narrow * 0.6, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.material.uniforms.r.value.set(W, H);
    let s0 = null,
      s1 = LEN;
    for (let s = 0; s < LEN; s += 0.5) {
      v.copy(frame(s).p).project(camera);
      const on = Math.abs(v.x) < 1;
      if (on && s0 === null) s0 = s;
      if (on) s1 = s;
    }
    sStart = Math.max(2.5, s0 - 4);
    const end = Math.min(LEN - 2.5, s1 + 4);
    loop = Math.max(end - sStart, carts.length * SP + 2);
    visMid = (s0 + s1) / 2 + 1;
    kick();
  }
  const wrap = (s) => ((((s - sStart) % loop) + loop) % loop) + sStart;

  /* ----- Zeiger ----- */
  const ray = new THREE.Raycaster(),
    mouse = new THREE.Vector2();
  let inside = false;
  const aim = (e) => {
    const b = host.getBoundingClientRect();
    mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
  };
  const pick = () => {
    ray.setFromCamera(mouse, camera);
    const h = ray.intersectObjects(
      riders.filter((r) => r.cart.visible).map((r) => r.hit),
      false,
    )[0];
    return h ? h.object.userData.r : null;
  };
  const ac = new AbortController(),
    on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: ac.signal });
  on(host, "pointermove", (e) => {
    if (e.pointerType === "touch") return;
    inside = true;
    aim(e);
    kick();
  });
  on(host, "pointerleave", () => {
    inside = false;
    kick();
  });
  on(host, "click", (e) => {
    if (e.target.closest("button")) return;
    aim(e);
    const r = pick();
    pinned = r && r !== pinned ? r : null;
    opts.onSelect(pinned ? pinned.m.name : null);
    kick();
  });

  /* ----- Bewegung ----- */
  const A = {},
    B = {},
    mat = new THREE.Matrix4(),
    X = new THREE.Vector3(),
    Y = new THREE.Vector3(),
    Z = new THREE.Vector3(),
    pos = new THREE.Vector3(),
    q = new THREE.Vector3(),
    inv = new THREE.Matrix4();
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  function pose(t, dt) {
    let sum = 0,
      n = 0;
    const focus = pinned || listed || hover;
    slow = damp(slow, pinned ? 0 : focus ? 0.1 : 1, 5, dt);
    carts.forEach((c, i) => {
      const s = wrap(lead - i * SP),
        vis = s < LEN - 1.5;
      c.visible = vis;
      if (!vis) return;
      frame(s + 0.94, A);
      frame(s - 0.94, B);
      X.subVectors(A.p, B.p).normalize();
      Z.addVectors(A.s, B.s).normalize();
      Y.crossVectors(Z, X).normalize();
      Z.crossVectors(X, Y);
      pos
        .addVectors(A.p, B.p)
        .multiplyScalar(0.5)
        .addScaledVector(Y, 0.17 + Math.sin(t * 17 + i * 2) * 0.006 * slow);
      mat.makeBasis(X, Y, Z).setPosition(pos);
      c.matrixAutoUpdate = false;
      c.matrix.copy(mat);
      c.matrixWorldNeedsUpdate = true;
      c.userData.slope = X.y;
      c.userData.s = s;
      v.copy(pos).project(camera);
      if (Math.abs(v.x) < 1.1) {
        sum += X.y;
        n++;
      }
    });
    const target = THREE.MathUtils.clamp(3 - (n ? sum / n : 0) * 4.6, 2, 5.2);
    speed = damp(speed, target, 0.9, dt);
    let step = paused ? 0 : speed * slow * dt;
    if (jump) {
      const d = jump.d * (1 - Math.exp(-4 * dt));
      jump.d -= d;
      step += d;
      if (Math.abs(jump.d) < 0.01) jump = null;
    }
    lead = wrap(lead + step);
    for (const c of carts) for (const w of c.userData.wheels) w.rotation.z -= step / 0.18;
    for (const r of riders) {
      if (!r.cart.visible) continue;
      const sl = r.cart.userData.slope || 0,
        u = r.p.userData,
        active = r === focus;
      const want = active
        ? 1
        : THREE.MathUtils.clamp((-sl - 0.1) * 2.6, 0, 1) * [1, 0.9, 0.15, 1][r.style];
      r.up = damp(r.up, want, 4, dt);
      r.lift = damp(r.lift, active ? 1 : 0, 8, dt);
      const w = Math.sin(t * 7 + r.ph) * 0.16 * r.up,
        e = r.up,
        hold = -1.28 - sl * 0.1,
        top = -2.95 + (r.style === 1 ? 0.35 : 0);
      u.armR.rotation.set(hold + (top - hold) * e + w, 0, -0.05 + 0.38 * e + w * 0.5);
      u.armL.rotation.set(
        hold + ((r.style === 3 ? hold : top) - hold) * e - w,
        0,
        0.05 - 0.38 * (r.style === 3 ? 0 : e) + w * 0.5,
      );
      u.torso.rotation.x =
        THREE.MathUtils.clamp(sl * 0.55, -0.42, 0.2) + Math.sin(t * 2 + r.ph) * 0.02;
      u.torso.position.y = r.lift * 0.12;
      let yaw = -0.38 + Math.sin(t * 0.7 + r.ph * 3) * 0.3,
        pitch = sl * 0.22 + Math.sin(t * 1.1 + r.ph) * 0.06;
      if (active) {
        r.p.getWorldPosition(q);
        q.y += 1;
        inv.copy(r.p.matrixWorld).invert();
        q.copy(camera.position).applyMatrix4(inv);
        yaw = THREE.MathUtils.clamp(Math.atan2(q.x, q.z), -1.1, 1.1);
        pitch = -0.12;
      }
      u.head.rotation.order = "YXZ";
      u.head.rotation.y = damp(u.head.rotation.y, yaw, 6, dt);
      u.head.rotation.x = damp(u.head.rotation.x, pitch, 6, dt);
    }
    return focus;
  }
  function label(r) {
    if (!r || !r.cart.visible) {
      tag.classList.remove("on");
      return;
    }
    v.set(0, 2.15 + r.lift * 0.12 + r.up * 0.32, 0)
      .applyMatrix4(r.p.matrixWorld)
      .project(camera);
    const on = Math.abs(v.x) < 1.02;
    tag.classList.toggle("on", on);
    if (!on) return;
    if (tag.dataset.n !== r.m.name + r.m.role) {
      tag.dataset.n = r.m.name + r.m.role;
      tag.querySelector("b").textContent = r.m.name;
      tag.querySelector("i").textContent = r.m.role;
    }
    const half = tag.offsetWidth / 2 + 8;
    tag.style.transform = `translate(${THREE.MathUtils.clamp(((v.x + 1) / 2) * W, half, W - half)}px,${Math.max(54, ((1 - v.y) / 2) * H)}px) translate(-50%,-100%)`;
  }
  let last = 0,
    seen = true,
    raf = 0,
    time = 0;
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!paused) time += dt;
    hover = inside ? pick() : null;
    host.style.cursor = hover ? "pointer" : "";
    const f = pose(time, dt);
    track.sway(time);
    sky.material.uniforms.t.value = time;
    track.lamps.forEach((l, i) => l.scale.setScalar(2.5 + Math.sin(time * 5 + i * 2) * 0.08));
    if (!paused) {
      const a = snowG.attributes.position;
      for (let i = 0; i < SN; i++) {
        let y = a.getY(i) - dt * (0.5 + (i % 5) * 0.13);
        if (y < -5) y = 15;
        a.setY(i, y);
        a.setX(i, a.getX(i) + Math.sin(time + i) * dt * 0.2);
      }
      a.needsUpdate = true;
    }
    renderer.render(scene, camera);
    label(f);
    const busy = f || jump || slow < 0.99 || riders.some((r) => r.lift > 0.01);
    if (seen && !document.hidden && (!paused || busy)) raf = requestAnimationFrame(tick);
  }
  function kick() {
    if (!raf && seen && !dead) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.prepend(renderer.domElement);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(
    ([e]) => {
      seen = e.isIntersecting;
      kick();
    },
    { rootMargin: "100px" },
  );
  io.observe(host);
  on(document, "visibilitychange", () => {
    if (!document.hidden) kick();
  });

  return {
    setTeam,
    select,
    setPaused(x) {
      paused = x;
      kick();
    },
    highlight(name) {
      listed = name ? find(name) : null;
      kick();
    },
    dispose() {
      dead = true;
      gen++;
      cancelAnimationFrame(raf);
      ac.abort();
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      sky.material.dispose();
      snow.material.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
