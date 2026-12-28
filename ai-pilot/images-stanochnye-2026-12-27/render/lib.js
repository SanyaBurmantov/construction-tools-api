import * as T from './node_modules/three/build/three.module.js';
import { RoomEnvironment } from './node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from './node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { T };
export const M = {
  steel: () => new T.MeshStandardMaterial({ color: 0xb9bdc0, metalness: 0.95, roughness: 0.33, side: 2 }),
  bright: () => new T.MeshStandardMaterial({ color: 0xd2d5d8, metalness: 1, roughness: 0.22, side: 2 }),
  matte: () => new T.MeshStandardMaterial({ color: 0x8f9396, metalness: 0.85, roughness: 0.5, side: 2 }),
  zinc: () => new T.MeshStandardMaterial({ color: 0xc3ccd2, metalness: 0.95, roughness: 0.3, side: 2 }),
  yellow: () => new T.MeshStandardMaterial({ color: 0xd9ab4a, metalness: 0.95, roughness: 0.3, side: 2 }),
  black: () => new T.MeshStandardMaterial({ color: 0x35383c, metalness: 0.7, roughness: 0.46, side: 2 }),
  dark: () => new T.MeshStandardMaterial({ color: 0x15171a, metalness: 0.5, roughness: 0.6, side: 2 }),
  gold: () => new T.MeshStandardMaterial({ color: 0xe2a93a, metalness: 0.85, roughness: 0.3, side: 2 }),
  coat: () => new T.MeshStandardMaterial({ color: 0x5b5564, metalness: 0.9, roughness: 0.32, side: 2 }),
  carbide: () => new T.MeshStandardMaterial({ color: 0x9a9da0, metalness: 0.8, roughness: 0.42, side: 2 }),
  paint: () => new T.MeshStandardMaterial({ color: 0x33475a, metalness: 0.15, roughness: 0.5, side: 2 }),
  white: () => new T.MeshStandardMaterial({ color: 0xf7f7f5, metalness: 0, roughness: 0.6, side: 2 }),
};
export const mesh = (g, m, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new T.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; return o; };
export const box = (x, y, z, m, p, r, rad = 0.6) => mesh(new RoundedBoxGeometry(x, y, z, 4, Math.min(rad, x / 3, y / 3, z / 3)), m, p, r);
// тело вращения вокруг X: точки [x, r]; острые кромки — каждый отрезок отдельной поверхностью
export const lathe = (pts, m, seg = 128) => { const g = new T.Group(); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (a[0] === b[0] && a[1] === b[1]) continue; g.add(mesh(new T.LatheGeometry([new T.Vector2(a[1], a[0]), new T.Vector2(b[1], b[0])], seg), m, [0, 0, 0], [0, 0, -Math.PI / 2])); } return g; };
export const cyl = (r, h, m, p, r2, seg = 64) => mesh(new T.CylinderGeometry(r, r, h, seg), m, p, r2);
// поверхность вдоль X: радиус — функция угла и координаты
export const surf = (f, x0, x1, nx, nt, m, caps = true) => {
  const pos = [], idx = []; for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; for (let j = 0; j <= nt; j++) { const t = j / nt * 2 * Math.PI, r = f(t, x); pos.push(x, r * Math.cos(t), r * Math.sin(t)); } }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nt; j++) { const a = i * (nt + 1) + j, b = a + nt + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  if (caps) for (const [i, x] of [[0, x0], [nx, x1]]) { const c = pos.length / 3; pos.push(x, 0, 0); const s = pos.length / 3; for (let j = 0; j <= nt; j++) { const k = (i * (nt + 1) + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); } for (let j = 0; j < nt; j++) idx.push(c, s + j, s + j + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return mesh(g, m);
};
// контур [x, z] в плане, толщина вниз от y
export const plate = (pts, h, y, m, holes = [], bevel = 0.35) => {
  const s = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z))); for (const [x, z, r] of holes) { const p = new T.Path(); p.absarc(x, -z, r, 0, 7, true); s.holes.push(p); }
  const g = new T.ExtrudeGeometry(s, { depth: h - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 48 });
  return mesh(g, m, [0, y - h + bevel, 0], [-Math.PI / 2, 0, 0]);
};
export const hex = (r) => Array.from({ length: 6 }, (_, i) => [r * Math.cos(i * Math.PI / 3), r * Math.sin(i * Math.PI / 3)]);
export const thread = (r, p, d) => (t, x) => { const u = ((x / p - t / 2 / Math.PI) % 1 + 1) % 1; return r - d * Math.min(1, Math.max(0, Math.abs(u - 0.5) * 2 * 1.35 - 0.18)); };
export const screw = (r, m, p, rot = [0, 0, 0]) => { const g = new T.Group(); g.add(cyl(r, r * 0.5, m, [0, r * 0.1, 0])); g.add(mesh(new T.CylinderGeometry(r * 0.52, r * 0.52, 0.12, 6), M.dark(), [0, r * 0.36, 0])); g.position.set(...p); g.rotation.set(...rot); return g; };
export async function render(obj, { view = [-1, 1.15, 1.05], size = 1024, fill = 0.8 } = {}) {
  const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(size, size); R.setClearColor(0xffffff); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.1; document.body.innerHTML = ''; document.body.append(R.domElement);
  const sc = new T.Scene(); sc.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.03).texture; sc.add(obj); obj.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(obj), c = b.getCenter(new T.Vector3()), d = b.getSize(new T.Vector3()).length();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, d * 20); cam.position.copy(c).add(new T.Vector3(...view).normalize().multiplyScalar(d * 5)); cam.lookAt(c); cam.updateMatrixWorld();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const v = new T.Vector3(); obj.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
  const h = Math.max(x1 - x0, y1 - y0) / 2 / fill, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; Object.assign(cam, { left: cx - h, right: cx + h, top: cy + h, bottom: cy - h }); cam.updateProjectionMatrix();
  const L = new T.DirectionalLight(0xffffff, 2.2); L.position.copy(c).add(new T.Vector3(-0.5, 2, 0.35).multiplyScalar(d)); L.target.position.copy(c); L.castShadow = true; L.shadow.mapSize.set(4096, 4096); L.shadow.radius = 9; L.shadow.bias = -0.0006; L.shadow.normalBias = d * 0.0015; Object.assign(L.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 0.1, far: d * 5 }); sc.add(L, L.target);
  const f = mesh(new T.PlaneGeometry(d * 30, d * 30), new T.ShadowMaterial({ opacity: 0.17 }), [c.x, b.min.y - 0.02, c.z], [-Math.PI / 2, 0, 0]); f.castShadow = false; sc.add(f); R.render(sc, cam);
}
