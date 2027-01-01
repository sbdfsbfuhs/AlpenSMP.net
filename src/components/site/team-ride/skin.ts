/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- Zeichenlogik aus dem gelieferten V2-Prototyp
import * as THREE from "three";
const P = 1 / 16;
// Minecraft-Skinlayout: [Ursprung Basis, Ursprung Overlay]
const PARTS = {
  head: { b: [0, 0], o: [32, 0], s: [8, 8, 8], at: [-4, 0, -4], e: 0.55 },
  body: { b: [16, 16], o: [16, 32], s: [8, 12, 4], at: [-4, 0, -2], e: 0.3 },
  armR: { b: [40, 16], o: [40, 32], s: [4, 12, 4], at: [-2, -10, -2], e: 0.3 },
  armL: { b: [32, 48], o: [48, 48], s: [4, 12, 4], at: [-2, -10, -2], e: 0.3 },
  legR: { b: [0, 16], o: [0, 32], s: [4, 12, 4], at: [-2, -12, -2], e: 0.25 },
  legL: { b: [16, 48], o: [0, 48], s: [4, 12, 4], at: [-2, -12, -2], e: 0.25 },
};
export function normaliseSkin(img) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  const w = img.width,
    k = w / 64,
    h = img.height / k;
  g.drawImage(img, 0, 0, w, img.height, 0, 0, 64, h);
  if (h < 64) {
    // altes 64x32-Format: linke Gliedmassen spiegeln
    const flip = (sx, sy, dx, dy, bw, bh) => {
      g.save();
      g.translate(dx + bw, dy);
      g.scale(-1, 1);
      g.drawImage(c, sx, sy, bw, bh, 0, 0, bw, bh);
      g.restore();
    };
    for (const [sx, dx] of [
      [0, 16],
      [40, 32],
    ]) {
      flip(sx + 4, 16, dx + 4, 48, 4, 4);
      flip(sx + 8, 16, dx + 8, 48, 4, 4);
      flip(sx, 20, dx + 8, 52, 4, 12);
      flip(sx + 4, 20, dx + 4, 52, 4, 12);
      flip(sx + 8, 20, dx, 52, 4, 12);
      flip(sx + 12, 20, dx + 12, 52, 4, 12);
    }
    const d = g.getImageData(32, 0, 32, 16);
    let solid = true;
    for (let i = 3; i < d.data.length; i += 4)
      if (d.data[i] < 128) {
        solid = false;
        break;
      }
    if (solid) g.clearRect(32, 0, 32, 16);
  }
  return c;
}
function partGeometry(px, def, w) {
  const [, h, d] = def.s,
    pos = [],
    nor = [],
    col = [],
    idx = [],
    C = new THREE.Color();
  const x0 = -w / 2,
    y0 = def.at[1],
    z0 = def.at[2],
    x1 = x0 + w,
    y1 = y0 + h,
    z1 = z0 + d;
  const faces = [
    {
      u: d,
      v: d,
      W: w,
      H: h,
      f: (i, j, e) => [x0 - e + (i * (w + 2 * e)) / w, y1 + e - (j * (h + 2 * e)) / h, z1 + e],
      n: [0, 0, 1],
    },
    {
      u: 0,
      v: d,
      W: d,
      H: h,
      f: (i, j, e) => [x0 - e, y1 + e - (j * (h + 2 * e)) / h, z0 - e + (i * (d + 2 * e)) / d],
      n: [-1, 0, 0],
    },
    {
      u: d + w,
      v: d,
      W: d,
      H: h,
      f: (i, j, e) => [x1 + e, y1 + e - (j * (h + 2 * e)) / h, z1 + e - (i * (d + 2 * e)) / d],
      n: [1, 0, 0],
    },
    {
      u: 2 * d + w,
      v: d,
      W: w,
      H: h,
      f: (i, j, e) => [x1 + e - (i * (w + 2 * e)) / w, y1 + e - (j * (h + 2 * e)) / h, z0 - e],
      n: [0, 0, -1],
    },
    {
      u: d,
      v: 0,
      W: w,
      H: d,
      f: (i, j, e) => [x0 - e + (i * (w + 2 * e)) / w, y1 + e, z0 - e + (j * (d + 2 * e)) / d],
      n: [0, 1, 0],
    },
    {
      u: d + w,
      v: 0,
      W: w,
      H: d,
      f: (i, j, e) => [x0 - e + (i * (w + 2 * e)) / w, y0 - e, z0 - e + (j * (d + 2 * e)) / d],
      n: [0, -1, 0],
    },
  ];
  const A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    N = new THREE.Vector3();
  const quad = (a, b, c, e, n) => {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    B.set(e[0] - a[0], e[1] - a[1], e[2] - a[2]);
    N.crossVectors(A, B);
    const ok = N.x * n[0] + N.y * n[1] + N.z * n[2] > 0,
      s = pos.length / 3;
    N.normalize();
    if (!ok) N.negate();
    for (const p of [a, b, c, e]) {
      pos.push(p[0] * P, p[1] * P, p[2] * P);
      nor.push(N.x, N.y, N.z);
      col.push(C.r, C.g, C.b);
    }
    if (ok) idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    else idx.push(s, s + 2, s + 1, s, s + 3, s + 2);
  };
  const at = (x, y) => (y * 64 + x) * 4;
  for (const F of faces)
    for (let j = 0; j < F.H; j++)
      for (let i = 0; i < F.W; i++) {
        let o = at(def.b[0] + F.u + i, def.b[1] + F.v + j);
        C.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace);
        quad(F.f(i, j, 0), F.f(i + 1, j, 0), F.f(i + 1, j + 1, 0), F.f(i, j + 1, 0), F.n);
        const on = (a, b) =>
          a >= 0 &&
          b >= 0 &&
          a < F.W &&
          b < F.H &&
          px[at(def.o[0] + F.u + a, def.o[1] + F.v + b) + 3] > 100;
        if (!on(i, j)) continue;
        o = at(def.o[0] + F.u + i, def.o[1] + F.v + j);
        C.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace);
        const e = def.e,
          q = [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j + 1],
          ].map((p) => [F.f(p[0], p[1], 0.01), F.f(p[0], p[1], e)]);
        quad(q[0][1], q[1][1], q[2][1], q[3][1], F.n);
        const c0 = F.f(i + 0.5, j + 0.5, 0),
          side = (a, b, ni, nj) => {
            if (on(ni, nj)) return;
            const m = F.f(ni + 0.5, nj + 0.5, 0);
            quad(q[a][0], q[b][0], q[b][1], q[a][1], [m[0] - c0[0], m[1] - c0[1], m[2] - c0[2]]);
          };
        side(0, 1, i, j - 1);
        side(1, 2, i + 1, j);
        side(2, 3, i, j + 1);
        side(3, 0, i - 1, j);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
export const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export function buildPlayer(canvas) {
  const px = canvas.getContext("2d").getImageData(0, 0, 64, 64).data;
  const slim = px[(20 * 64 + 55) * 4 + 3] < 128,
    root = new THREE.Group(),
    r = {};
  for (const k in PARTS) {
    const m = new THREE.Mesh(
      partGeometry(px, PARTS[k], k.startsWith("arm") && slim ? 3 : PARTS[k].s[0]),
      skinMaterial,
    );
    m.castShadow = m.receiveShadow = true;
    r[k] = m;
  }
  // Oberkörper sitzt auf der Hüfte (y = 0), Beine zeigen nach vorn
  const torso = new THREE.Group();
  root.add(torso, r.legL, r.legR);
  torso.add(r.body, r.head, r.armL, r.armR);
  r.head.position.y = 12 * P;
  const ax = (slim ? 5.5 : 6) * P;
  r.armR.position.set(-ax, 10 * P, 0);
  r.armL.position.set(ax, 10 * P, 0);
  r.legR.position.set(-2 * P, 1.5 * P, 0);
  r.legL.position.set(2 * P, 1.5 * P, 0);
  r.legR.rotation.set(-1.45, 0, -0.1);
  r.legL.rotation.set(-1.45, 0, 0.1);
  for (const k of ["armL", "armR"]) r[k].rotation.order = "ZXY";
  root.userData = { torso, ...r };
  return root;
}
// Gezeichnete Platzhalter-Skins (keine echten Spieler)
export function placeholderSkin(n) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d", { willReadFrequently: true });
  let s = n * 7919 + 13;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mix = (hex, a) => {
    const v = parseInt(hex.slice(1), 16),
      f = (x) => Math.max(0, Math.min(255, Math.round(x * a)));
    return `rgb(${f(v >> 16)},${f((v >> 8) & 255)},${f(v & 255)})`;
  };
  const R = (x, y, w, h, col, v = 0.12) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        g.fillStyle = mix(col, 1 - v / 2 + rnd() * v - (j / h) * 0.07);
        g.fillRect(x + i, y + j, 1, 1);
      }
  };
  const D = (x, y, col, w = 1, h = 1) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const skin = ["#e8b48e", "#c98d62", "#f0c5a2", "#9a6241", "#dba57c"][n % 5],
    hair = ["#5a3420", "#d9a441", "#2a2024", "#a63a1e", "#e6dccb", "#704523"][n % 6];
  const top = ["#c4182f", "#2f6b46", "#ece3d6", "#2e5f8f", "#d9982c", "#5a2b3a", "#38424f"][n % 7],
    leg = ["#4a3324", "#2c3442", "#5c4128", "#3a2a2e"][n % 4];
  const eye = ["#3c6fa8", "#3d7a4a", "#5b3a22"][n % 3];
  R(0, 8, 32, 8, skin);
  R(8, 0, 16, 8, skin);
  R(8, 0, 8, 8, hair);
  R(0, 8, 8, 4, hair);
  R(16, 8, 8, 4, hair);
  R(24, 8, 8, 7, hair);
  R(8, 8, 8, 2, hair);
  D(8, 10, mix(hair, 0.9));
  D(15, 10, mix(hair, 0.95));
  R(0, 12, 3, 3, hair);
  R(21, 12, 3, 3, hair);
  D(9, 12, "#fff");
  D(10, 12, eye);
  D(13, 12, eye);
  D(14, 12, "#fff");
  D(9, 11, mix(hair, 0.8), 2);
  D(13, 11, mix(hair, 0.8), 2);
  D(11, 13, mix(skin, 0.86), 2);
  D(10, 14, mix(skin, 0.68), 4);
  // Overlay: Haarsträhnen, Hut, Bart, Kopfhörer
  const k = n % 5;
  if (k === 0 || k === 3) {
    const hat = k ? "#3a4a34" : "#c4182f";
    R(40, 0, 8, 8, hat);
    for (const x of [32, 40, 48, 56]) {
      R(x, 8, 8, 2, hat);
      R(x, 10, 8, 1, k ? "#d9b25a" : "#f5ede3", 0.05);
    }
    if (k) D(37, 8, "#fff6e6", 1, 2);
  } else {
    R(40, 0, 8, 8, hair);
    for (const x of [32, 40, 48, 56])
      for (let i = 0; i < 8; i++) {
        const l = (x === 40 ? 1 : 3) + Math.floor(rnd() * 3);
        R(x + i, 8, 1, l, hair);
      }
  }
  if (k === 3 || k === 1) {
    R(40, 14, 8, 2, hair);
    R(41, 13, 1, 1, hair);
    R(46, 13, 1, 1, hair);
    D(43, 14, mix(skin, 0.62), 2);
  }
  if (k === 2) {
    R(34, 11, 3, 4, "#22252c");
    R(50, 11, 3, 4, "#22252c");
    D(35, 12, "#e1062c", 1, 2);
    D(51, 12, "#e1062c", 1, 2);
  }
  for (const [x, y] of [[16, 16]]) {
    R(x + 4, y, 16, 4, top);
    R(x, y + 4, 24, 12, top);
  }
  for (const [x, y] of [
    [40, 16],
    [32, 48],
  ]) {
    R(x + 4, y, 8, 4, top);
    R(x, y + 4, 16, 9, top);
    R(x, y + 13, 16, 3, skin);
    R(x + 8, y, 4, 4, skin);
  }
  for (const [x, y] of [
    [0, 16],
    [16, 48],
  ]) {
    R(x + 4, y, 8, 4, leg);
    R(x, y + 4, 16, 9, leg);
    R(x, y + 13, 16, 3, "#2a1d18");
    R(x + 8, y, 4, 4, "#2a1d18");
  }
  if (n % 3 === 0) {
    R(21, 20, 1, 9, "#5c3a20");
    R(26, 20, 1, 9, "#5c3a20");
    R(22, 24, 4, 1, "#5c3a20");
    R(33, 20, 1, 9, "#5c3a20");
    R(38, 20, 1, 9, "#5c3a20");
    D(23, 24, "#f6e7b8", 2);
    R(16, 28, 24, 4, leg);
  } else if (n % 3 === 1) {
    R(23, 20, 2, 12, "#f2ebe2");
    R(20, 36, 3, 11, mix2(top));
    R(25, 36, 3, 11, mix2(top));
    R(16, 36, 4, 11, mix2(top));
    R(28, 36, 12, 11, mix2(top));
    D(23, 21, "#e1062c", 2, 4);
  } else {
    R(20, 20, 8, 2, "#f2ebe2");
    D(22, 25, "#f5f1ea", 4, 1);
    D(23, 24, "#f5f1ea", 2, 3);
    R(20, 32 + 4, 8, 2, "#c4182f");
    R(16, 36, 24, 2, "#c4182f");
    R(26, 38, 2, 5, "#c4182f");
  }
  function mix2(t) {
    const v = parseInt(t.slice(1), 16);
    return (
      "#" +
      [v >> 16, (v >> 8) & 255, v & 255]
        .map((q) =>
          Math.round(q * 0.62)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  return c;
}
