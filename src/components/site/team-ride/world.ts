/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- Zeichenlogik aus dem gelieferten V2-Prototyp
import * as THREE from "three";
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 4711;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lin = (hex, m = 1) => {
  const c = new THREE.Color(hex);
  return [c.r * m, c.g * m, c.b * m];
};

/* ---------- Pixel-Texturen (selbst gezeichnet) ---------- */
function tex(fn, S = 32) {
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = fn(x, y);
      g.fillStyle = Array.isArray(v) ? `rgb(${v.map(Math.round)})` : `rgb(${v},${v},${v})`;
      g.fillRect(x, y, 1, 1);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(0.5, 0.5);
  return t;
}
const streak = [];
for (let y = 0; y < 32; y++) {
  streak[y] = [];
  let v = rnd();
  for (let x = 0; x < 32; x++) {
    if (rnd() < 0.2) v = rnd();
    streak[y][x] = v;
  }
}
const woodT = tex((x, y) => {
  const seam = y % 8 === 7,
    k = (seam ? 0.74 : 0.93) + (streak[y][x] - 0.5) * 0.17 + (((y * 5) % 3) - 1) * 0.025,
    knot = Math.hypot((x % 32) - 21, ((y % 32) - 11) * 1.6) < 2 ? 0.78 : 1;
  return [236 * k * knot, 222 * k * knot, 200 * k * knot];
});
const paintT = tex(() => 240 + Math.floor(rnd() * 4) * 4);
const stoneT = tex((x, y) => {
  const r = Math.floor(y / 8),
    m = y % 8 === 0 || (x + (r % 2) * 8) % 16 === 0;
  return m ? 140 : 205 + Math.floor(rnd() * 5) * 10;
});
const noiseT = tex(() => 205 + Math.floor(rnd() * 6) * 9);
const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o });
export const M = {
  wood: std({ map: woodT }),
  paint: std({ map: paintT, roughness: 0.5 }),
  stone: std({ map: stoneT }),
  ground: std({ map: noiseT }),
  metal: std({ metalness: 0.35, roughness: 0.35 }),
  rail: std({ map: paintT, roughness: 0.32, metalness: 0.15 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  cloth: std({ side: THREE.DoubleSide }),
};

/* ---------- Geometrie-Sammler: viele Quader, ein Draw-Call ---------- */
export class Batch {
  constructor(shade) {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.i = [];
    this.shade = shade;
  }
  box(m, w, h, d, color, off = true) {
    const ox = off ? Math.floor(rnd() * 32) / 16 : 0,
      oy = off ? Math.floor(rnd() * 32) / 16 : 0,
      t = V(),
      nn = V(),
      nm = new THREE.Matrix3().getNormalMatrix(m),
      col = typeof color === "string" ? lin(color) : color;
    const X = w / 2,
      Y = h / 2,
      Z = d / 2;
    const F = [
      [[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z], [0, 1, 0], w, d],
      [[-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z], [0, -1, 0], w, d],
      [[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z], [0, 0, 1], w, h],
      [[X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z], [0, 0, -1], w, h],
      [[X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z], [1, 0, 0], d, h],
      [[-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z], [-1, 0, 0], d, h],
    ];
    for (const f of F) {
      const s = this.p.length / 3;
      nn.set(...f[4])
        .applyMatrix3(nm)
        .normalize();
      for (let k = 0; k < 4; k++) {
        t.set(...f[k]).applyMatrix4(m);
        const q = this.shade ? this.shade(t, nn) : 1;
        this.p.push(t.x, t.y, t.z);
        this.n.push(nn.x, nn.y, nn.z);
        this.u.push(ox + (k === 1 || k === 2 ? f[5] : 0), oy + (k > 1 ? f[6] : 0));
        this.c.push(col[0] * q, col[1] * q, col[2] * q);
      }
      this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    return this;
  }
  at(x, y, z, w, h, d, color, off) {
    return this.box(new THREE.Matrix4().makeTranslation(x, y, z), w, h, d, color, off);
  }
  // Quader über Min/Max in Minecraft-Pixeln (1/16)
  px(x0, x1, y0, y1, z0, z1, color) {
    return this.at(
      (x0 + x1) / 32,
      (y0 + y1) / 32,
      (z0 + z1) / 32,
      (x1 - x0) / 16,
      (y1 - y0) / 16,
      (z1 - z0) / 16,
      color,
    );
  }
  beam(a, b, h, d, color, up = V(0, 1, 0), roll = 0) {
    const X = b.clone().sub(a),
      L = X.length();
    X.normalize();
    let Z = X.clone().cross(up);
    if (Z.lengthSq() < 1e-4) Z = X.clone().cross(V(0, 0, 1));
    Z.normalize();
    const Y = Z.clone().cross(X);
    const m = new THREE.Matrix4().makeBasis(X, Y, Z);
    if (roll) m.multiply(new THREE.Matrix4().makeRotationX(roll));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    return this.box(m, L, h, d, color);
  }
  mesh(mat, cast = true, recv = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast;
    m.receiveShadow = recv;
    return m;
  }
}

/* ---------- Strecke ---------- */
export const GROUND = -4.7;
const curve = new THREE.CatmullRomCurve3(
  [
    [-50, 4, -17],
    [-38, 5.2, -13],
    [-28, 6.3, -9.6],
    [-20.5, 7.7, -7],
    [-15.2, 8.15, -5.1],
    [-11, 7.3, -3.6],
    [-6.2, 4.95, -1.6],
    [-1.2, 2.3, 0.5],
    [3.6, 0.95, 2],
    [8.4, 0.95, 2.7],
    [13, 1.9, 2.3],
    [18.5, 3.5, 0.5],
    [25, 4.3, -2.4],
    [34, 3.8, -6.5],
    [46, 2.6, -12],
  ].map((p) => V(...p)),
  false,
  "centripetal",
);
curve.arcLengthDivisions = 1500;
export const LEN = curve.getLength();
const SAMPLES = 1600,
  table = [];
for (let i = 0; i <= SAMPLES; i++) {
  const p = curve.getPointAt(i / SAMPLES),
    t = curve.getTangentAt(i / SAMPLES);
  table.push([p, t]);
}
export function frame(s, out = {}) {
  const f = THREE.MathUtils.clamp(s / LEN, 0, 1) * SAMPLES,
    i = Math.min(SAMPLES - 1, Math.floor(f)),
    k = f - i;
  out.p = (out.p || V()).lerpVectors(table[i][0], table[i + 1][0], k);
  out.t = (out.t || V()).lerpVectors(table[i][1], table[i + 1][1], k).normalize();
  out.s = (out.s || V()).set(-out.t.z, 0, out.t.x).normalize();
  out.u = (out.u || V()).crossVectors(out.s, out.t);
  return out;
}
const fr = (s, side, up) => {
  const f = frame(s);
  return f.p.addScaledVector(f.s, side).addScaledVector(f.u, up);
};

function sweep(batch, side, y0, y1, w, color, s0, s1, step = 0.2) {
  const ring = (s) => {
    const f = frame(s),
      q = (a, b) =>
        f.p
          .clone()
          .addScaledVector(f.s, side + a)
          .addScaledVector(f.u, b);
    return { v: [q(-w, y1), q(w, y1), q(w, y0), q(-w, y0)], f: { u: f.u.clone(), s: f.s.clone() } };
  };
  const c = lin(color),
    n = Math.ceil((s1 - s0) / step);
  let A = ring(s0);
  for (let i = 1; i <= n; i++) {
    const B = ring(s0 + ((s1 - s0) * i) / n);
    [
      [0, 1, A.f.u, B.f.u, 1],
      [1, 2, A.f.s, B.f.s, 1],
      [2, 3, A.f.u, B.f.u, -1],
      [3, 0, A.f.s, B.f.s, -1],
    ].forEach(([a, b, na, nb, g]) => {
      const k = batch.p.length / 3,
        L = (s1 - s0) / n;
      [
        [A.v[a], na, 0, 0],
        [A.v[b], na, 0, 1],
        [B.v[b], nb, 1, 1],
        [B.v[a], nb, 1, 0],
      ].forEach(([p, nn, x, y]) => {
        batch.p.push(p.x, p.y, p.z);
        batch.n.push(nn.x * g, nn.y * g, nn.z * g);
        batch.u.push((i + x) * L, y * 0.25);
        batch.c.push(...c);
      });
      batch.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    A = B;
  }
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"),
    r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  r.addColorStop(0, "rgba(255,190,90,.85)");
  r.addColorStop(0.25, "rgba(255,140,50,.34)");
  r.addColorStop(1, "rgba(255,90,30,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const glowMat = new THREE.SpriteMaterial({
  map: glowTexture(),
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true,
  fog: false,
});

export function buildTrack(scene) {
  const ss = THREE.MathUtils.smoothstep,
    wood = new Batch((p, n) => 0.46 + 0.54 * ss(p.y, GROUND - 1, 6) - (n.y < -0.5 ? 0.12 : 0)),
    stone = new Batch(),
    snow = new Batch(),
    iron = new Batch(),
    glow = new Batch(),
    rail = new Batch();
  const tone = () => {
    const k = 0.84 + rnd() * 0.3,
      w = rnd() * 0.05;
    return lin("#eeb474").map((v, i) => v * k * (1 + (i === 0 ? w : -w)));
  };
  // Schienen + Längsträger
  for (const s of [-0.82, 0.82]) {
    sweep(rail, s, 0, 0.17, 0.11, "#e1062c", 0, LEN);
    sweep(rail, s, -0.05, 0.01, 0.17, "#8f0a20", 0, LEN);
  }
  for (let s = 0; s < LEN - 1; s += 1.02)
    for (const z of [-0.95, 0.95, 0])
      wood.beam(fr(s, z, -0.43), fr(s + 1.06, z, -0.43), 0.3, 0.26, tone());
  // Schwellen, leicht ungleichmässig wie von Hand gebaut
  for (let s = 0.2, k = 0; s < LEN; s += 0.46, k++) {
    const e = 1.32 + rnd() * 0.16,
      j = (rnd() - 0.5) * 0.05;
    wood.beam(
      fr(s + j, -e, -0.16),
      fr(s - j, e, -0.16),
      0.2,
      0.31,
      tone(),
      V(0, 1, 0),
      (rnd() - 0.5) * 0.07,
    );
  }
  // Gerüst
  const bents = [];
  for (let s = 1; s < LEN; s += 2.75) bents.push(s);
  const LV = 2.6,
    legs = [];
  for (const s of bents) {
    const f = frame(s, {}),
      L = {};
    for (const sd of [-1, 1]) {
      const top = f.p
          .clone()
          .addScaledVector(f.s, sd * 1.02)
          .addScaledVector(f.u, -0.55),
        dh = top.y - GROUND,
        bot = V(top.x + f.s.x * sd * dh * 0.055, GROUND, top.z + f.s.z * sd * dh * 0.055);
      L[sd] = { top, bot, at: (y) => top.clone().lerp(bot, (top.y - y) / dh) };
      wood.beam(bot, top.clone().add(V(0, 0.12, 0)), 0.4, 0.4, tone(), V(0, 0, 1));
      stone.at(bot.x, GROUND + 0.12, bot.z, 0.86, 0.6, 0.86, "#a89c9a");
      stone.at(bot.x, GROUND - 0.25, bot.z, 1.14, 0.4, 1.14, "#8d8280");
      snow.at(bot.x + 0.06, GROUND + 0.46, bot.z + 0.05, 0.74, 0.09, 0.74, "#fff3f2");
    }
    legs.push(L);
    wood.beam(
      L[-1].top
        .clone()
        .addScaledVector(f.s, -0.45)
        .add(V(0, 0.02, 0)),
      L[1].top
        .clone()
        .addScaledVector(f.s, 0.45)
        .add(V(0, 0.02, 0)),
      0.34,
      0.34,
      tone(),
    );
  }
  const levels = [];
  for (let y = GROUND + 1.9; y < 10; y += LV) levels.push(y);
  const bolt = (p) => iron.at(p.x, p.y, p.z, 0.11, 0.11, 0.11, "#3a2a28");
  legs.forEach((L, i) => {
    const N = legs[i + 1];
    for (const y of levels) {
      if (y < L[1].top.y - 0.5) {
        wood.beam(L[-1].at(y), L[1].at(y), 0.24, 0.2, tone());
        const y2 = Math.min(y + LV, L[1].top.y - 0.1);
        if (y2 - y > 0.9) wood.beam(L[-1].at(y), L[1].at(y2), 0.17, 0.15, tone());
      }
      if (!N) continue;
      for (const sd of [-1, 1]) {
        const o = frame(bents[i])
            .s.clone()
            .multiplyScalar(sd * 0.25),
          A = L[sd],
          B = N[sd],
          ya = y < A.top.y - 0.35,
          yb = y < B.top.y - 0.35;
        if (ya && yb) {
          const a = A.at(y).add(o),
            b = B.at(y).add(o),
            x = b.clone().sub(a).normalize().multiplyScalar(0.28);
          wood.beam(a.clone().sub(x), b.clone().add(x), 0.26, 0.16, tone());
          if (sd > 0) {
            bolt(a.clone().addScaledVector(o, 0.4));
          }
        }
        const yt = y + LV,
          o2 = o.clone().multiplyScalar(0.62); // Andreaskreuze
        if (ya && yt < B.top.y + 0.2)
          wood.beam(A.at(y).add(o2), B.at(Math.min(yt, B.top.y)).add(o2), 0.19, 0.13, tone());
        if (yb && yt < A.top.y + 0.2)
          wood.beam(A.at(Math.min(yt, A.top.y)).add(o2), B.at(y).add(o2), 0.19, 0.13, tone());
      }
    }
  });
  // Laternen
  const lamps = [];
  for (let s = 2.1, k = 0; s < LEN - 2; s += 4.3, k++) {
    const f = frame(s, {}),
      b = f.p.clone().addScaledVector(f.s, 1.72).addScaledVector(f.u, -0.12),
      m = (x, y, z) => b.clone().add(V(x, y, z));
    wood.beam(fr(s, 1.1, -0.2), fr(s, 1.95, -0.2), 0.16, 0.22, tone());
    const B = (bt, y, w, h, c) => bt.at(b.x, b.y + y, b.z, w, h, w, c, false);
    B(iron, 0.02, 0.46, 0.08, "#2b1c1c");
    B(glow, 0.28, 0.31, 0.42, [1.5, 0.86, 0.3]);
    B(iron, 0.53, 0.5, 0.09, "#2b1c1c");
    B(iron, 0.62, 0.3, 0.09, "#3a2626");
    B(iron, 0.72, 0.1, 0.1, "#3a2626");
    for (const x of [-0.18, 0.18])
      for (const z of [-0.18, 0.18]) {
        const q = m(x, 0.28, z);
        iron.at(q.x, q.y, q.z, 0.07, 0.46, 0.07, "#2b1c1c");
      }
    snow.at(b.x, b.y + 0.69, b.z + 0.02, 0.24, 0.06, 0.24, "#fff3f2");
    const g = new THREE.Sprite(glowMat);
    g.position.copy(m(0, 0.28, 0.2));
    g.scale.setScalar(2.5);
    scene.add(g);
    lamps.push(g);
  }
  // Wimpelketten in den Alpen-Farben
  const cols = ["#e1062c", "#fff3ec", "#f0a62c", "#e1062c", "#f6ded8", "#2f7a50"],
    tri = new THREE.BufferGeometry();
  tri.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-0.2, 0, 0, 0, -0.56, 0, 0.2, 0, 0], 3),
  );
  tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const rope = new Batch(),
    inst = [];
  legs.forEach((L, i) => {
    const s = bents[i],
      N = legs[i + 2];
    if (!N || !(i % 2 === 0) || !((s > 30 && s < 47) || s > 71 || s < 24)) return;
    const o = frame(s).s.clone().multiplyScalar(0.5),
      a = L[1].top
        .clone()
        .add(o)
        .add(V(0, -0.25, 0)),
      b = N[1].top
        .clone()
        .add(o)
        .add(V(0, -0.25, 0)),
      pt = (t) =>
        a
          .clone()
          .lerp(b, t)
          .add(V(0, -Math.sin(Math.PI * t) * 0.85, 0));
    for (let k = 0; k < 12; k++) rope.beam(pt(k / 12), pt((k + 1) / 12), 0.055, 0.055, "#f3e3d2");
    for (let k = 0; k < 7; k++) {
      const t = (k + 0.5) / 7;
      inst.push({
        p: pt(t),
        yaw: -Math.atan2(b.z - a.z, b.x - a.x),
        c: cols[(k + i) % cols.length],
        ph: rnd() * 6,
      });
    }
  });
  const im = new THREE.InstancedMesh(
    tri,
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }),
    inst.length,
  );
  inst.forEach((q, i) => im.setColorAt(i, new THREE.Color(q.c)));
  im.castShadow = true;
  im.frustumCulled = false;
  scene.add(im);
  const d = new THREE.Object3D();
  scene.add(
    rail.mesh(M.rail),
    wood.mesh(M.wood),
    stone.mesh(M.stone),
    snow.mesh(M.ground),
    iron.mesh(M.metal),
    glow.mesh(M.glow, false, false),
    rope.mesh(M.cloth),
  );
  return {
    lamps,
    sway(t) {
      inst.forEach((q, i) => {
        d.position.copy(q.p);
        d.rotation.set(
          Math.sin(t * 2.1 + q.ph) * 0.22 + 0.1,
          q.yaw,
          Math.sin(t * 1.3 + q.ph) * 0.06,
          "YXZ",
        );
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ---------- Alpenlandschaft ---------- */
function h2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vn(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z),
    f = x - a,
    g = z - b,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return (
    (h2(a, b) * (1 - u) + h2(a + 1, b) * u) * (1 - v) +
    (h2(a, b + 1) * (1 - u) + h2(a + 1, b + 1) * u) * v
  );
}
export function buildLandscape(scene) {
  const g = new Batch(),
    trees = new Batch(),
    glow = new Batch(),
    wood = new Batch(),
    stone = new Batch();
  const peaks = [
    [-46, 21, 17],
    [-30, 16, 13],
    [-16, 17.5, 14],
    [-1, 9, 12],
    [14, 5.5, 13],
    [29, 7.5, 14],
    [45, 14, 16],
    [60, 16, 15],
    [-62, 18, 15],
  ];
  const H = (x, z) => {
    let m = 0;
    for (const [px, ph, pw] of peaks)
      m = Math.max(m, ph * Math.max(0, 1 - Math.hypot((x - px) / pw, (z + 44) / 17) ** 0.92));
    return Math.round(
      m + (vn(x * 0.22, z * 0.22) - 0.4) * 4.2 * Math.min(1, m / 5) + vn(x * 0.6, z * 0.6) * 1.3,
    );
  };
  const S = 1.15;
  for (let ix = -66; ix <= 66; ix++)
    for (let iz = 0; iz < 24; iz++) {
      const x = ix * S,
        z = -25 - iz * S,
        h = H(x, z),
        low = Math.min(H(x, z + S), H(x + S, z), H(x - S, z)),
        top = GROUND + h * S,
        line = 6.2 + vn(x * 0.3, z * 0.3) * 4;
      const dh = Math.max(1, h - low + 1),
        col = h > line ? "#c99aa6" : h > line - 2.4 ? "#5d3643" : h > 2 ? "#3f212c" : "#8c626e",
        k = 0.86 + h2(ix, iz) * 0.22;
      g.at(x, top - S / 2, z, S, S, S, lin(col, k));
      if (dh > 1)
        g.at(
          x,
          top - S - ((dh - 1) * S) / 2,
          z,
          S,
          (dh - 1) * S,
          S,
          lin(h > line + 3 ? "#a8768a" : "#40222d", k),
        );
    }
  for (let ix = -60; ix <= 60; ix++)
    for (let iz = -9; iz < 24; iz++) {
      const x = ix,
        z = -iz - 0.5,
        h =
          Math.floor(vn(x * 0.12, z * 0.13) * 2.6 - 0.5) *
          0.25 *
          (z < -6 ? 1 + (-z - 6) * 0.1 : 0.5);
      g.at(x, GROUND - 0.95 + Math.max(0, h), z, 1, 1, 1, lin("#94646f", 0.8 + h2(ix, iz) * 0.12));
    }
  // Fichten mit Schnee
  const spruce = (x, z, s) => {
    const y = GROUND - 0.4,
      n = 5 + Math.floor(h2(x, z) * 3);
    trees.at(x, y + 0.8 * s, z, 0.42 * s, 1.8 * s, 0.42 * s, "#3a2018");
    for (let i = 0; i < n; i++) {
      const w = (2.9 - i * (2.5 / n)) * s,
        yy = y + (1.25 + i * 0.78) * s,
        c = 0.75 + h2(x + i, z) * 0.4;
      trees.at(x, yy, z, w, 0.44 * s, w, lin("#1b4233", c));
      trees.at(x, yy + 0.33 * s, z, w * 0.72, 0.34 * s, w * 0.72, lin("#235240", c));
      for (let q = 0; q < 4; q++) {
        const a = h2(x + q, z + i) * 1.4 - 0.7,
          sx = [a, a, 0.42, -0.42][q],
          sz = [0.42, -0.42, a, a][q];
        g.at(
          x + sx * w * 0.8,
          yy + 0.25 * s,
          z + sz * w * 0.8,
          w * 0.3,
          0.1 * s,
          w * 0.3,
          "#d9b3bb",
        );
      }
    }
    trees.at(x, y + (1.1 + n * 0.78) * s, z, 0.34 * s, 0.6 * s, 0.34 * s, "#1b4233");
    g.at(x, y + (1.45 + n * 0.78) * s, z, 0.24 * s, 0.16 * s, 0.24 * s, "#d9b3bb");
  };
  [
    [-26, -17, 1.5],
    [-21.5, -13, 1.2],
    [-31, -21, 1.9],
    [-15, -16, 1.35],
    [-10, -13.5, 1.05],
    [-5.5, -18, 1.5],
    [-1, -14, 1.1],
    [3.4, -19, 1.5],
    [14.5, -12, 1.05],
    [18.5, -15, 1.35],
    [21.5, -18.5, 1.7],
    [25, -12.5, 1.1],
    [28.5, -20, 1.9],
    [33, -17, 1.5],
    [-37, -18, 1.7],
    [38, -21, 1.8],
    [-18.5, -21, 1.7],
    [0.8, -21, 1.6],
  ].forEach((t) => spruce(...t));
  // Berghütte
  const cx = 9.4,
    cz = -12.5,
    cy = GROUND + 2.5,
    hut = (x, y, z, w, h, d, c, b = wood) => b.at(cx + x, cy + y, cz + z, w, h, d, c);
  [
    [12, 10.5, 0],
    [10.4, 8.8, 0.9],
    [8.8, 7.2, 1.8],
  ].forEach(([w, d, y]) => g.at(cx, GROUND + y + 0.1, cz, w, 1, d, "#8c5f6b"));
  hut(0, 0.5, 0, 5.6, 1.3, 4.4, "#9a8d8b", stone);
  for (let i = 0; i < 6; i++)
    hut(
      0,
      1.33 + i * 0.36,
      0,
      5.3 + (i % 2) * 0.08,
      0.34,
      4.1 + (i % 2) * 0.08,
      i % 2 ? "#8b5230" : "#a5653a",
    );
  for (let i = 0; i < 9; i++)
    hut(0, 3.5 + i * 0.3, 0, 5.2 - i * 0.6, 0.3, 4.1, i % 2 ? "#8b5230" : "#a5653a");
  for (const sd of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const x = sd * (3.25 - i * 0.3),
        y = 3.05 + i * 0.3;
      hut(x, y, 0.1, 0.5, 0.34, 5.5, "#4a2719");
      hut(x, y + 0.27, 0.1, 0.46, 0.26, 5.7, "#ecc9d0", g);
    }
  hut(0, 6.4, 0.1, 0.6, 0.3, 5.75, "#ecc9d0", g);
  hut(1.5, 5.9, -1, 0.7, 1.7, 0.7, "#8f8280", stone);
  hut(1.5, 6.8, -1, 0.8, 0.16, 0.8, "#ecc9d0", g);
  hut(0, 4.35, 2.08, 0.85, 0.8, 0.08, [1.5, 0.8, 0.26], glow);
  hut(0, 4.35, 2.14, 0.09, 0.8, 0.06, "#4a2a1c");
  hut(0, 4.35, 2.14, 0.85, 0.09, 0.06, "#4a2a1c");
  hut(0, 3.38, 2.45, 4.9, 0.14, 0.8, "#5d3322");
  hut(0, 3.95, 2.82, 4.9, 0.1, 0.1, "#6d3d27");
  for (let i = 0; i < 15; i++) hut(-2.38 + i * 0.34, 3.68, 2.82, 0.1, 0.5, 0.07, "#6d3d27");
  for (const x of [-1.7, 1.7]) {
    hut(x, 2.35, 2.1, 0.95, 0.95, 0.08, [1.5, 0.8, 0.26], glow);
    hut(x, 2.35, 2.17, 0.09, 0.95, 0.06, "#4a2a1c");
    hut(x, 2.35, 2.17, 0.95, 0.09, 0.06, "#4a2a1c");
    for (const q of [-1, 1]) hut(x + q * 0.68, 2.35, 2.14, 0.36, 1.02, 0.08, "#b30d28");
    hut(x, 1.75, 2.22, 1.3, 0.24, 0.26, "#4a2a1c");
    for (let i = 0; i < 5; i++)
      hut(x - 0.5 + i * 0.25, 1.94, 2.24, 0.17, 0.17, 0.17, i % 2 ? "#e1062c" : "#fff3ec", g);
  }
  hut(0, 1.95, 2.1, 1, 1.7, 0.1, "#4a2a1c");
  hut(0.3, 1.9, 2.18, 0.1, 0.1, 0.1, "#f0a62c");
  hut(2.68, 2.35, 0, 0.08, 0.95, 0.95, [1.5, 0.8, 0.26], glow);
  hut(-2.68, 2.35, 0, 0.08, 0.95, 0.95, [1.5, 0.8, 0.26], glow);
  const sp = new THREE.Sprite(glowMat);
  sp.position.set(cx, cy + 2.4, cz + 2.7);
  sp.scale.set(8, 4.5, 1);
  scene.add(sp);
  scene.add(
    g.mesh(M.ground, false),
    trees.mesh(M.ground, false),
    wood.mesh(M.wood, false),
    stone.mesh(M.stone, false),
    glow.mesh(M.glow, false, false),
  );
}

/* ---------- Wagen ---------- */
const PAL = [
  ["#eaa52c", "#b06d12", "#f7c865"],
  ["#dd0f31", "#8c0a20", "#f54a60"],
  ["#efe2d5", "#b89e90", "#ffffff"],
  ["#2f7d55", "#184a33", "#4fa777"],
  ["#3a79b8", "#1f4a78", "#63a0d8"],
  ["#4b4450", "#2a242f", "#6d6474"],
  ["#c4562a", "#7d3013", "#e57c4a"],
];
const EDEL = [
  "....#....",
  ".#..#..#.",
  "..#.#.#..",
  "..#####..",
  "####o####",
  "..#####..",
  "..#.#.#..",
  ".#..#..#.",
  "....#....",
];
const PEAK = [
  "....#....",
  "...###...",
  "...###...",
  "..##.##..",
  ".##.#.##.",
  ".#.###.#.",
  "#########",
];
export function buildCart(i) {
  const [c, dk, lt] = PAL[i % PAL.length],
    g = new THREE.Group(),
    b = new Batch((p, n) => (n.y < -0.5 ? 0.6 : 1)),
    m = new Batch(),
    gl = new Batch(),
    cream = "#ffe2a8",
    inn = "#33181c",
    seat = i % 2 ? "#7a1626" : "#8d2433";
  b.px(-25, 25, 8, 10, -19, 19, dk);
  for (const s of [-1, 1]) {
    const Z = (a, z) => (s > 0 ? [a, z] : [-z, -a]),
      w = (x0, x1, y0, y1, a, z, col) => b.px(x0, x1, y0, y1, ...Z(a, z), col);
    w(-25, 25, 9, 12, 18, 20.6, cream);
    w(-25, 25, 12, 24, 18, 20, c);
    w(-25, -13, 24, 31, 18, 20, c);
    w(-13, -9, 24, 27, 18, 20, c);
    w(13, 25, 24, 27, 18, 20, c);
    w(-26, -12, 31, 33, 17.4, 20.8, lt);
    w(-13, -8, 27, 29, 17.4, 20.8, lt);
    w(-9, 13, 24, 26, 17.4, 20.8, lt);
    w(12, 26, 27, 29, 17.4, 20.8, lt);
    w(-23, 23, 15, 16, 20, 20.7, dk);
    w(-23, 23, 21, 22, 20, 20.7, dk);
    w(-23, -22, 16, 21, 20, 20.7, dk);
    w(22, 23, 16, 21, 20, 20.7, dk);
    w(-20, 20, 17.5, 19.5, 20, 20.5, lt);
    w(-24, 24, 10, 24, 17.6, 18, inn);
    for (let x = -22; x <= 22; x += 11)
      m.px(x - 0.6, x + 0.6, 10, 11.2, ...Z(20.6, 21.1), "#a8742c");
  }
  // Heck, Haube und stufige Front
  b.px(-26, -24, 10, 31, -20, 20, c);
  b.px(-27, -25.5, 13, 27, -15, 15, dk);
  b.px(-26.4, -23.4, 31, 33, -20, 20, lt);
  for (const z of [-11, 11]) gl.px(-27.6, -27, 17, 20, z - 2, z + 2, [1.5, 0.1, 0.08]);
  b.px(13, 26, 23, 27, -18, 18, c);
  b.px(12, 27, 27, 28.6, -19, 19, lt);
  b.px(24, 27, 10, 27, -20, 20, c);
  b.px(27, 28.5, 12, 25, -18, 18, dk);
  b.px(28.5, 30, 13.5, 23.5, -16, 16, c);
  b.px(24, 30.5, 9, 12, -19, 19, cream);
  b.px(13, 14, 10, 24, -18, 18, inn);
  for (const z of [-12.5, 12.5]) {
    m.px(30, 30.8, 15, 21.6, z - 3.2, z + 3.2, "#e9d5bf");
    gl.px(30.8, 31.3, 16, 20.6, z - 2.2, z + 2.2, [1.6, 1.35, 0.9]);
  }
  const em = i ? PEAK : EDEL,
    u = i ? 0.95 : 1.25;
  em.forEach((r, y) =>
    [...r].forEach((q, x) => {
      if (q === ".") return;
      const z0 = (r.length / 2 - x - 1) * u,
        y0 = 18.5 + (em.length / 2 - y - 1) * u;
      b.px(
        30,
        q === "o" ? 31.8 : 31.2,
        y0,
        y0 + u,
        z0,
        z0 + u,
        q === "o" ? "#f0a62c" : i % 7 === 2 ? "#dd0f31" : "#fffaf2",
      );
    }),
  );
  // Sitze
  for (const z of [-8.7, 8.7]) {
    b.px(-17, -3, 10, 19.5, z - 8, z + 8, seat);
    b.px(-22, -17.5, 10, 33, z - 7.6, z + 7.6, seat);
    b.px(-21.5, -18, 33, 35.5, z - 5.5, z + 5.5, seat);
    for (let y = 16; y < 32; y += 5) b.px(-17.5, -17.1, y, y + 0.8, z - 6.5, z + 6.5, "#4e0d19");
  }
  // Bügel
  for (const z of [-17, 17]) {
    m.px(3, 4.8, 23, 34, z - 0.9, z + 0.9, "#cfc7cb");
    m.px(2.6, 5.2, 21, 24, z - 1.4, z + 1.4, "#6b5f66");
  }
  m.px(3, 4.8, 33, 34.8, -17.9, 17.9, "#e9e3e6");
  for (const z of [-8.7, 8.7]) m.px(2.7, 5.1, 32.7, 35.1, z - 5.5, z + 5.5, "#2b2024");
  // Fahrwerk: Räder oben auf der Schiene, Gegenräder darunter
  m.px(-22, 22, 5.5, 8, -9, 9, "#2a2124");
  const wheels = [];
  for (const x of [-15, 15]) {
    m.px(x - 7, x + 7, 5, 8, -15.5, 15.5, "#3a2f33");
    for (const z of [-13.1, 13.1])
      for (const q of [-4, 4]) {
        const wg = new Batch();
        for (let a = 0; a < 2; a++)
          wg.box(
            new THREE.Matrix4().makeRotationZ((a * Math.PI) / 4),
            0.36,
            0.36,
            0.17,
            a ? "#1b1518" : "#241b1f",
          );
        wg.at(0, 0, 0, 0.14, 0.14, 0.2, "#c79a4a");
        const w = wg.mesh(M.metal);
        w.position.set((x + q) / 16, 5.4 / 16, z / 16);
        g.add(w);
        wheels.push(w);
      }
    for (const s of [-1, 1]) {
      m.px(x - 2, x + 2, -3.5, 6, s > 0 ? 15.6 : -17.2, s > 0 ? 17.2 : -15.6, "#3a2f33");
    }
  }
  m.px(-33, -26, 9, 11, -1.5, 1.5, "#2a2124");
  g.add(b.mesh(M.paint), m.mesh(M.metal), gl.mesh(M.glow, false, false));
  g.userData.wheels = wheels;
  return g;
}
