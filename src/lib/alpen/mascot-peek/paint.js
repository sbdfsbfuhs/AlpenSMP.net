// Eigener Skin der AlpenKI, 64x64. full=true malt Hut und Halstuch mit hinein (für Minecraft selbst).
export function paintSkin(full = false) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  let s = 4711; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mix = (hex, a) => { const v = parseInt(hex.slice(1), 16), f = x => Math.max(0, Math.min(255, Math.round(x * a))); return `rgb(${f(v >> 16)},${f(v >> 8 & 255)},${f(v & 255)})`; };
  const R = (x, y, w, h, col, v = .07, fall = .07) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { g.fillStyle = mix(col, 1 + v / 2 - rnd() * v - j / h * fall); g.fillRect(x + i, y + j, 1, 1); } };
  const D = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const SK = '#f2bd94', HA = '#7a4526', SH = '#f4ece0', LE = '#6b4128', LD = '#4d2d1b', GR = '#3f7a46', GO = '#e8b84a', SO = '#d9d0c0', BO = '#4a2e20', RE = '#d80c2e';
  // Kopf
  R(0, 8, 32, 8, SK, .04); R(16, 0, 8, 8, SK, .04); R(8, 0, 8, 8, HA, .16);
  R(0, 8, 8, 4, HA, .16); R(16, 8, 8, 4, HA, .16); R(24, 8, 8, 7, HA, .16); R(8, 8, 8, 2, HA, .16);
  R(0, 12, 3, 3, HA, .16); R(21, 12, 3, 3, HA, .16); D(8, 10, mix(HA, .95)); D(15, 10, mix(HA, .95)); D(11, 10, mix(HA, 1.05), 2);
  D(5, 12, mix(SK, .84), 1, 2); D(18, 12, mix(SK, .84), 1, 2);
  for (const [w, e] of [[9, 10], [14, 13]]) { D(w, 11, '#ffffff', 1, 2); D(e, 11, '#2f6fa8'); D(e, 12, '#1b3f66'); }
  D(8, 13, '#ec8f80', 2); D(14, 13, '#ec8f80', 2);
  D(10, 13, '#8a3030'); D(13, 13, '#8a3030'); D(11, 14, '#8a3030', 2);
  // Haar als zweite Schicht
  for (const [x, l] of [[40, 3], [41, 3], [42, 2], [43, 2], [44, 3], [45, 2], [46, 3], [47, 3]]) R(x, 8, 1, l, HA, .2);
  for (const x of [32, 48]) for (let i = 0; i < 8; i++) R(x + i, 8, 1, (x === 32 ? i : 7 - i) < 4 ? 7 : (x === 32 ? i : 7 - i) === 7 ? 5 : 4, HA, .2);
  for (let i = 0; i < 8; i++) R(56 + i, 8, 1, 6 + (i * 5 % 3 > 0 ? 1 : 0), HA, .2);
  // Hemd mit Edelweissknöpfen und Lederhose
  R(20, 16, 16, 4, SH, .04); R(16, 20, 24, 8, SH, .05); R(28, 16, 8, 4, LE);
  D(20, 22, '#d9cdbd', 1, 6); D(27, 22, '#d9cdbd', 1, 6); R(16, 28, 24, 4, LE, .1); R(16, 28, 24, 1, LD, .05);
  const strap = (x, y, h) => R(x, y, 1, h, GR, .1);
  for (const x of [21, 26]) { strap(x, 36, 8); D(x, 44, GO); } strap(21, 32, 4); strap(26, 32, 4); R(22, 40, 4, 2, GR, .1);
  D(23, 40, '#ffffff', 2, 2); D(23, 40, GO);
  for (let j = 0; j < 8; j++) { const a = Math.round(1 + j * 5 / 7); D(32 + a, 36 + j, mix(GR, .95)); D(39 - a, 36 + j, mix(GR, 1.03)); }
  // Arme: hochgekrempelte Ärmel
  for (const [x, y] of [[40, 16], [32, 48]]) { R(x + 4, y, 4, 4, SH, .04); R(x + 8, y, 4, 4, SK, .04); R(x, y + 4, 16, 6, SH, .05); R(x, y + 10, 16, 6, SK, .04); }
  for (const [x, y] of [[40, 32], [48, 48]]) { R(x, y + 8, 16, 2, '#fff8ec', .05); R(x, y + 9, 16, 1, RE, .1); }
  // Beine: Lederhose, Knie, Wollsocken, Bergschuhe
  for (const [x, y] of [[0, 16], [16, 48]]) { R(x + 4, y, 4, 4, LE); R(x + 8, y, 4, 4, '#2c1a12'); R(x, y + 4, 16, 5, LE, .1); R(x, y + 9, 16, 1, SK, .04); R(x, y + 10, 16, 3, SO, .05); R(x, y + 13, 16, 3, BO, .1); R(x, y + 15, 16, 1, '#2c1a12', .1); }
  for (const [x, y] of [[0, 32], [0, 48]]) { R(x, y + 8, 16, 1, LD, .08); R(x, y + 10, 16, 1, '#efe7d8', .05); R(x, y + 13, 16, 2, BO, .12); D(x + 5, y + 13, RE, 2); D(x + 5, y + 14, '#cfc4b0', 2); }
  D(3 + 3, 32 + 5, GO); D(5, 48 + 5, GO);
  if (full) {
    R(40, 0, 8, 8, RE, .12); for (const x of [32, 40, 48, 56]) { R(x, 8, 8, 1, '#3a1016', .1); R(x, 9, 8, 1, '#a80822', .08); }
    D(36, 8, '#fff6e2', 1, 2); D(37, 8, GO); R(40, 0, 8, 2, '#c20a29', .1);
    R(16, 36, 24, 2, RE, .12); R(22, 38, 4, 1, RE); R(23, 39, 2, 1, '#a80822');
  }
  return c;
}
