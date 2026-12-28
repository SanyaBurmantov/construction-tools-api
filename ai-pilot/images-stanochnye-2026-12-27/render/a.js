import { T, M, mesh, box, lathe, cyl, surf, plate, hex, thread, screw } from './lib.js';
const G = (...a) => { const g = new T.Group(); a.flat().forEach((o) => g.add(o)); return g; };
const rad = (d) => d * Math.PI / 180;
// контур пластины: вершина в [0,0], главная кромка под углом 5° к оси, форма уходит в тело
function insertPts(kind, s) {
  const dir = (a) => [Math.cos(rad(a)), -Math.sin(rad(a))], add = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l], o = [0, 0];
  if (kind === 'S') { const a = -15, p = [o, add(o, dir(a + 90), s)], q = add(p[1], dir(a), s); return [o, p[1], q, add(o, dir(a), s)]; }
  if (kind === 'R') return [o, add(o, dir(30), s * 1.35), add(o, dir(-30), s * 1.35)];
  if (kind === 'T') return [o, add(o, dir(63), s * 1.35), add(o, dir(3), s * 1.35)];
  if (kind === 'W') { const e = 80, A = dir(5), B = dir(5 + e), c = add(o, dir(5 + e / 2), s * 0.78), P = [0, 1, 2].map((i) => { const t = rad(120 * i), v = [o[0] - c[0], o[1] - c[1]]; return [c[0] + v[0] * Math.cos(t) - v[1] * Math.sin(t), c[1] + v[0] * Math.sin(t) + v[1] * Math.cos(t)]; }); const out = []; for (let i = 0; i < 3; i++) { const p = P[i], n = P[(i + 1) % 3], m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2], u = [m[0] - c[0], m[1] - c[1]], l = Math.hypot(...u); out.push(p, [m[0] + u[0] / l * s * 0.13, m[1] + u[1] / l * s * 0.13]); } return out; }
  const e = { C: 80, D: 55, V: 35 }[kind], l = s * { C: 1, D: 1.2, V: 1.55 }[kind], a = dir(kind === 'C' ? 5 : 3), b = dir((kind === 'C' ? 5 : 3) + e), p = add(o, b, l); return [o, p, add(p, a, l), add(o, a, l)];
}
const round = (pts, r) => { const s = []; const n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), A = [p[0] + u[0] / lu * r, p[1] + u[1] / lu * r], B = [p[0] + v[0] / lv * r, p[1] + v[1] / lv * r]; for (let k = 0; k <= 6; k++) { const t = k / 6; s.push([(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * p[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * p[1] + t * t * B[1]]); } } return s; };
const scaleAbout = (pts, k) => { const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]); return pts.map(([x, z]) => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]); };
function holder(kind, clamp, { s = 13, thr = false } = {}) {
  const w = 22, L = 135, tip = [0, 16], shift = (p) => p.map(([x, z]) => [x + tip[0], z + tip[1]]);
  const raw = shift(insertPts(kind, s)), ins = round(raw, kind === 'V' ? 0.7 : 1), c = raw.reduce((a, p) => [a[0] + p[0] / raw.length, a[1] + p[1] / raw.length], [0, 0]);
  // нос державки повторяет две режущие кромки, вершина пластины выступает на ~1,3 мм
  const bis = [c[0] - tip[0], c[1] - tip[1]], bl = Math.hypot(...bis), nose = [tip[0] + bis[0] / bl * 2.4, tip[1] + bis[1] / bl * 2.4];
  const e2 = [raw[1][0] - raw[0][0], raw[1][1] - raw[0][1]], last = raw[raw.length - 1], e1 = kind === 'W' ? [1, -0.09] : [last[0] - raw[0][0], last[1] - raw[0][1]];
  const k2 = kind === 'W' ? [0.09, -1] : e2, zEnd = -w / 2, xEnd = nose[0] + k2[0] / k2[1] * (zEnd - nose[1]), xs = Math.max(30, Math.min(xEnd, 60) * 0.4 + 24), z1 = nose[1] + e1[1] / e1[0] * xs;
  const side = Math.max(z1, w / 2), body = kind === 'R' ? [[tip[0] + 2.6, tip[1]], [tip[0] + 9, tip[1] + 3.4], [34, tip[1] + 3.4], [48, w / 2], [L, w / 2], [L, -w / 2], [20, -w / 2], [14, 1]] : [nose, [xs, side], [xs + 14, w / 2], [L, w / 2], [L, -w / 2], [Math.max(6, xEnd), -w / 2]];
  const g = G(plate(body, w, 0, M.black(), [], 0.5), plate(ins, 4.4, 1.3, M.gold(), [], 0.45));
  if (thr) g.add(plate(round(scaleAbout(raw, 0.62), 1), 0.2, 1.42, M.gold(), [], 0));
  if (clamp) { const u = [bis[0] / bl, bis[1] / bl], ang = Math.atan2(-u[1], u[0]), f = [c[0] + u[0] * 9.5, c[1] + u[1] * 9.5]; const cl = G(box(19, 5.2, 9.5, M.black(), [1.5, 4.1, 0], undefined, 1.4), box(6, 3.2, 7, M.black(), [-9, 3, 0], undefined, 1.2), screw(3.5, M.dark(), [3.5, 7.1, 0])); cl.position.set(f[0] + u[0] * 2.5, 0, f[1] + u[1] * 2.5); cl.rotation.y = ang; g.add(cl); g.add(cyl(1.7, 0.5, M.dark(), [c[0], 1.4, c[1]])); }
  else g.add(cyl(2.9, 0.5, M.black(), [c[0], 1.35, c[1]]), screw(2.4, M.dark(), [c[0], 1.35, c[1]]));
  return g;
}
const nut = (r, h, bore, p) => { const g = G(), pts = hex(r), s = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, z))), H = new T.Path(); H.absarc(0, 0, bore, 0, 7, true); s.holes.push(H); g.add(mesh(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.9, bevelOffset: -0.9, bevelSegments: 4, curveSegments: 64 }), M.zinc(), [0, 0, 0], [-Math.PI / 2, 0, 0])); const t = surf(thread(bore + 0.05, p, p * 0.6), -0.4, h + 0.4, 220, 120, M.zinc(), false); t.rotation.z = Math.PI / 2; g.add(t); return g; };
const cone = { // хвостовики: X растёт к станку; возвращает точки от фланца до малого торца
  nt: (x) => [[x, 24], [x, 31.5], [x + 1, 32], [x + 10, 32], [x + 11, 31.5], [x + 11, 22.2], [x + 71, 13.4], [x + 72, 12.5], [x + 72, 8.4], [x + 90, 8.4], [x + 91, 7.5], [x + 91, 0]],
  sk: (x) => [[x, 24], [x, 31], [x + 1, 31.8], [x + 6, 31.8], [x + 10, 25.5], [x + 13, 25.5], [x + 17, 31.8], [x + 20, 31.8], [x + 20, 22.2], [x + 84, 12.9], [x + 85, 12], [x + 85, 0]],
  bt: (x) => [[x, 24], [x, 31], [x + 1, 31.8], [x + 9, 31.8], [x + 13, 26], [x + 18, 26], [x + 22, 31.8], [x + 30, 31.8], [x + 30, 22.2], [x + 90, 13.2], [x + 91, 12], [x + 91, 0]],
  hsk: (x) => [[x, 24], [x, 31], [x + 1, 31.8], [x + 7, 31.8], [x + 11, 26], [x + 15, 26], [x + 19, 31.8], [x + 26, 31.8], [x + 26, 24.2], [x + 56, 22.6], [x + 57, 21.6], [x + 57, 17], [x + 40, 17], [x + 40, 0]],
  mt: (x) => [[x, 24], [x, 25], [x + 7, 25], [x + 7, 15.7], [x + 97, 12.9], [x + 98, 12], [x + 98, 0]],
};
const slots = (x, r) => [1, -1].map((s) => box(9, 16, 7, M.dark(), [x, 0, s * (r - 1.6)], undefined, 0.4));
const termo = (c, len) => { const r0 = 14, r1 = r0 + Math.tan(rad(4.5)) * len; const g = G(lathe([[0, 8], [0, r0 - 1], [1, r0], [len, r1], [len + 4, 24]], M.bright()), lathe(cone[c](len + 4), M.steel()), lathe([[0, 8], [40, 8], [40, 0]], M.dark())); return g; };
const rezb = (c) => { const g = G(), n = 6; const ring = surf((t) => { const u = ((t * n / 2 / Math.PI) % 1 + 1) % 1; return Math.abs(u - 0.5) < 0.17 ? 17.6 : 20.5; }, 2, 20, 2, 720, M.steel(), false); g.add(lathe([[0, 9.5], [0, 17], [2, 20]], M.steel()), ring, lathe([[-3, 5], [-3, 8], [4, 9.5], [4, 9.5]], M.bright()), lathe([[-2.8, 5], [30, 5], [30, 0]], M.dark()), lathe([[20, 20.5], [20, 16], [27, 16], [27, 21.5], [28, 22.5], [58, 22.5], [59, 21.5], [59, 17.5], [66, 17.5], [66, 24]], M.steel())); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.add(box(8, 1, 1.2, M.dark(), [-0.4, 7 * Math.cos(a), 7 * Math.sin(a)], [a, 0, 0], 0.1)); } g.add(lathe(cone[c](66), M.steel())); return g; };
export const A = {
  'derzh-s-v': () => holder('V', 0), 'derzh-m-v': () => holder('V', 1), 'derzh-s-d': () => holder('D', 0), 'derzh-m-d': () => holder('D', 1), 'derzh-s-c': () => holder('C', 0), 'derzh-s-t': () => holder('T', 0), 'derzh-m-t': () => holder('T', 1), 'derzh-s-s': () => holder('S', 0), 'derzh-m-w': () => holder('W', 1, { s: 15 }),
  'derzh-rezb': () => holder('R', 0, { thr: true }),
  'krep-gaika': () => nut(16, 11, 7.6, 2), 'patron-termo-hsk': () => termo('hsk', 70), 'patron-termo-bt': () => termo('bt', 90), 'patron-termo-sk': () => termo('sk', 70),
  'patron-rezb-nt': () => rezb('nt'), 'patron-rezb-sk': () => rezb('sk'), 'patron-rezb-mt': () => rezb('mt'),
};
