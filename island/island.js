/* Salim's Island: the 3D front page. Built with three.js into src/assets/island.js
   (see README). Each game is a place on the island; Salim drives to the one you pick.
   Units: the island is about 42 wide; +z is the front, y = 1 is the ground. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Color, Vector2, Vector3, Raycaster, BufferGeometry, BufferAttribute,
  BoxGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, TorusGeometry, IcosahedronGeometry, CircleGeometry, PlaneGeometry,
  MeshLambertMaterial, MeshBasicMaterial, ShaderMaterial, SpriteMaterial, Sprite, Points, PointsMaterial, CanvasTexture,
  HemisphereLight, DirectionalLight, Fog, SRGBColorSpace, AdditiveBlending, BackSide, PCFShadowMap
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, { sin, cos, abs, min, max, floor, random } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); };
const noise = (x, y) => { const i = floor(x), j = floor(y), u = smooth(x - i), v = smooth(y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

const PLACES = ['fruits', 'race', 'fort', 'space', 'robot', 'dodge', 'world'];
const spot = i => i * TAU / PLACES.length;
const shoreR = a => 21 + 0.9 * sin(a * 3 + 1) + 0.6 * sin(a * 5 + 2.4) + 0.35 * sin(a * 9);
const RING = 15.2;

/* Many small coloured shapes joined into one mesh: one draw call per batch */
function batch() {
  const list = [];
  const put = (geo, col, x = 0, y = 0, z = 0, o = {}) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    const s = o.s === undefined ? 1 : o.s; if (Array.isArray(s)) g.scale(s[0], s[1], s[2]); else if (s !== 1) g.scale(s, s, s);
    if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry);
    g.translate(x, y, z);
    const c = new Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new BufferAttribute(a, 3)); list.push(g); return B;
  };
  const B = {
    put,
    box: (c, w, h, d, x, y, z, o) => put(new BoxGeometry(w, h, d), c, x, y, z, o),
    ball: (c, r, x, y, z, o = {}) => put(new IcosahedronGeometry(r, o.k === undefined ? 2 : o.k), c, x, y, z, o),
    tube: (c, r1, r2, h, x, y, z, o = {}) => put(new CylinderGeometry(r1, r2, h, o.n || 12), c, x, y, z, o),
    cone: (c, r, h, x, y, z, o = {}) => put(new ConeGeometry(r, h, o.n || 10), c, x, y, z, o),
    ring: (c, r, t, x, y, z, o = {}) => put(new TorusGeometry(r, t, o.m || 8, o.n || 24, o.arc || TAU), c, x, y, z, o),
    geo: () => mergeGeometries(list),
    mesh: (mat, cast = true) => { const m = new Mesh(mergeGeometries(list), mat); m.castShadow = cast; m.receiveShadow = true; return m; },
    into: (other, x, y, z, ry = 0, s = 1) => { list.forEach(g => { const q = g.clone(); if (s !== 1) q.scale(s, s, s); if (ry) q.rotateY(ry); q.translate(x, y, z); other._raw(q); }); return B; },
    _raw: g => list.push(g)
  };
  return B;
}

/* ── people ── */
const KIDS = {
  salim: { skin: '#c98d5e', hair: '#17110f', style: 'curly', top: '#e8f0ff', legs: '#22305c' },
  khalid: { skin: '#e0a878', hair: '#1d1410', style: 'curly', top: '#5b6cff', legs: '#22305c' },
  numair: { skin: '#b97a4c', hair: '#17110f', style: 'short', top: '#7a4a2a', legs: '#1b1b2c' },
  maram: { skin: '#e3ae83', hair: '#2a1a12', style: 'long', top: '#ff5fa2', legs: '#a3246a' },
  sheikha: { skin: '#dca57a', hair: '#1a1210', style: 'long', top: '#8b5cf6', legs: '#5b2fb0' },
  adam: { skin: '#e6b48c', hair: '#5b3a22', style: 'short', top: '#1d7bf0', legs: '#123a7a' },
  mayya: { skin: '#e6b48c', hair: '#3a2416', style: 'buns', top: '#ff7ab8', legs: '#ff7ab8' },
  malak: { skin: '#e0a878', hair: '#1a1210', style: 'long', top: '#a98bff', legs: '#a98bff' },
  nizar: { skin: '#dca57a', hair: '#20150f', style: 'short', top: '#334155', legs: '#0f172a' }
};
function kidB(name, sit) {
  const K = KIDS[name], b = batch(), y = sit ? -0.45 : 0;
  if (!sit) { b.tube(K.legs, 0.12, 0.13, 0.5, -0.15, 0.25, 0, { n: 7 }).tube(K.legs, 0.12, 0.13, 0.5, 0.15, 0.25, 0, { n: 7 }).box('#ffffff', 0.2, 0.12, 0.34, -0.15, 0.06, 0.05).box('#ffffff', 0.2, 0.12, 0.34, 0.15, 0.06, 0.05); }
  b.tube(K.top, 0.24, K.style === 'long' || K.style === 'buns' ? 0.42 : 0.3, 0.66, 0, 0.8 + y, 0, { n: 10 });
  b.tube(K.top, 0.08, 0.09, 0.5, -0.36, 0.85 + y, 0.02, { n: 6, rz: -0.5 }).ball(K.skin, 0.1, -0.48, 0.62 + y, 0.02, { k: 1 });
  b.ball(K.skin, 0.44, 0, 1.5 + y, 0, { s: [1, 1.02, 0.96] });
  [-1, 1].forEach(s => { b.ball('#ffffff', 0.1, s * 0.16, 1.54 + y, 0.36, { k: 1, s: [1, 1.15, 0.6] }).ball('#1a120e', 0.062, s * 0.16, 1.54 + y, 0.415, { k: 1, s: [1, 1.15, 0.6] }).ball(K.skin, 0.1, s * 0.43, 1.48 + y, 0, { k: 1 }); });
  b.ring('#8c2f2f', 0.11, 0.022, 0, 1.4 + y, 0.4, { m: 5, n: 10, arc: Math.PI, rz: Math.PI });
  const h = K.hair;
  if (K.style === 'curly') for (let i = 0; i < 22; i++) { const a = i * 2.4, t = 0.15 + 0.85 * i / 22, r = Math.sqrt(t) * 0.46; b.ball(h, 0.16, sin(a) * r, 1.96 + y - t * t * 0.3, cos(a) * r - 0.06 - (cos(a) > 0.5 ? 0.06 : 0), { k: 0 }); }
  else b.put(new SphereGeometry(0.475, 14, 8, 0, TAU, 0, 1.25), h, 0, 1.54 + y, -0.05, { rx: -0.3 });
  if (K.style === 'long') b.box(h, 0.84, 0.8, 0.24, 0, 1.3 + y, -0.32);
  if (K.style === 'buns') b.ball(h, 0.2, -0.44, 1.7 + y, -0.08, { k: 1 }).ball(h, 0.2, 0.44, 1.7 + y, -0.08, { k: 1 }).ball('#ffd23f', 0.08, -0.36, 1.86 + y, 0.08, { k: 0 }).ball('#ffd23f', 0.08, 0.36, 1.86 + y, 0.08, { k: 0 });
  if (name === 'nizar') b.ring('#22d3ee', 0.5, 0.05, 0, 1.52 + y, -0.04, { arc: Math.PI, m: 6 }).tube('#22d3ee', 0.14, 0.14, 0.12, -0.5, 1.5 + y, -0.02, { rz: Math.PI / 2 }).tube('#22d3ee', 0.14, 0.14, 0.12, 0.5, 1.5 + y, -0.02, { rz: Math.PI / 2 });
  if (name === 'adam') b.ring('#ffd23f', 0.12, 0.04, -0.15, 1.83 + y, 0.3, { m: 5, n: 12 }).ring('#ffd23f', 0.12, 0.04, 0.15, 1.83 + y, 0.3, { m: 5, n: 12 });
  if (name === 'malak') for (let i = 0; i < 7; i++) b.ball(['#ff7ab8', '#ffffff', '#ffd23f'][i % 3], 0.09, sin(i * 0.5 - 1.5) * 0.44, 1.84 + y, cos(i * 0.5 - 1.5) * 0.36, { k: 0 });
  return b;
}
const armB = name => { const K = KIDS[name], b = batch(); b.tube(K.top, 0.09, 0.08, 0.46, 0, 0.22, 0, { n: 6 }).ball(K.skin, 0.11, 0, 0.5, 0, { k: 1 }); return b; };

function palmInto(b, x, y, z, h, lean, seed) {
  const parts = 5, lx = cos(seed) * lean, lz = sin(seed) * lean;
  for (let i = 0; i < parts; i++) { const t = i / parts, q = t * t; b.tube(i % 2 ? '#8a5a34' : '#a06c40', 0.15 - t * 0.03, 0.2 - t * 0.04, h / parts + 0.04, x + lx * q, y + (i + 0.5) * h / parts, z + lz * q, { n: 6 }); }
  const tx = x + lx * 0.8, tz = z + lz * 0.8, ty = y + h;
  for (let i = 0; i < 8; i++) {
    const a = seed + i * TAU / 8, g = new BufferGeometry(), pts = [], L = 1.75, seg = 4;
    const at = (t, w) => { const o = t * L, d = 0.5 * sin(t * 2.2) - t * t * 0.95; return [cos(a) * o - sin(a) * w, d, sin(a) * o + cos(a) * w]; };
    for (let j = 0; j < seg; j++) { const t0 = j / seg, t1 = (j + 1) / seg, w0 = 0.34 * sin(Math.PI * (0.12 + t0 * 0.88)), w1 = 0.34 * sin(Math.PI * (0.12 + t1 * 0.88)); const A = at(t0, 0), D = at(t1, 0), p = at(t0, w0), q = at(t1, w1), r = at(t0, -w0), s = at(t1, -w1); p[1] -= 0.12; q[1] -= 0.12; r[1] -= 0.12; s[1] -= 0.12; [[A, D, p], [p, D, q], [A, r, D], [r, s, D], [A, p, D], [p, q, D], [A, D, r], [r, D, s]].forEach(T => T.forEach(v => pts.push(...v))); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3)); g.computeVertexNormals();
    b.put(g, i % 2 ? '#1f9d55' : '#2fb866', tx, ty, tz);
  }
  for (let i = 0; i < 3; i++) b.ball('#c9702a', 0.13, tx + cos(i * 2 + seed) * 0.2, ty - 0.18, tz + sin(i * 2 + seed) * 0.2, { k: 0 });
}
function camelB() {
  const b = batch(), c = '#d9a566', d = '#b9853f';
  b.ball(c, 0.62, 0, 1.3, 0, { s: [1.35, 0.85, 0.8] }).ball(c, 0.36, 0, 1.85, 0, { s: [1, 1.1, 0.9] });
  [[-0.5, 0.24], [-0.5, -0.24], [0.5, 0.24], [0.5, -0.24]].forEach(p => b.tube(d, 0.1, 0.08, 1.1, p[0], 0.55, p[1], { n: 6 }));
  b.tube(c, 0.15, 0.2, 1.1, 0.98, 1.75, 0, { n: 7, rz: -0.55 }).ball(c, 0.26, 1.38, 2.3, 0, { s: [1.35, 0.8, 0.8] }).ball('#1a120e', 0.05, 1.5, 2.38, 0.18, { k: 0 }).ball('#1a120e', 0.05, 1.5, 2.38, -0.18, { k: 0 });
  b.box('#c8102e', 0.8, 0.08, 1.12, 0, 1.92, 0).box('#ffc83d', 0.84, 0.05, 0.16, 0, 1.97, 0.36).box('#ffc83d', 0.84, 0.05, 0.16, 0, 1.97, -0.36);
  return b;
}
const omanHouse = (b, glow, x, z, w, h, d) => {
  b.box('#fff6e6', w, h, d, x, 1 + h / 2, z).box('#f1dfc0', w + 0.14, 0.18, d + 0.14, x, 1 + h, z);
  for (let i = 0; i <= 4; i++) [d / 2, -d / 2].forEach(q => b.box('#fff6e6', w / 9, 0.3, 0.16, x - w / 2 + i * w / 4 + (i === 0 ? w / 18 : i === 4 ? -w / 18 : 0), 1.2 + h, z + q * 0.96));
  [-1, 1].forEach(s => { b.box('#7a4a22', 0.62, 0.86, 0.06, x + s * w * 0.29, 1 + h * 0.68, z + d / 2); glow.box('#ffd27a', 0.46, 0.7, 0.08, x + s * w * 0.29, 1 + h * 0.68, z + d / 2 + 0.01); });
};

export function mount(host, opt) {
  const still = opt.still, small = () => host.clientWidth < 700;
  let renderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  let ratio = min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement; canvas.className = 'isle-canvas'; host.appendChild(canvas);
  const scene = new Scene(), cam = new PerspectiveCamera(40, 1, 1, 420), world = new Group(); scene.add(world);
  scene.fog = new Fog('#bfe9fb', 90, 330);
  const hemi = new HemisphereLight('#ffffff', '#d8b27a', 1.6), sun = new DirectionalLight('#fff1d0', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 }); sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  const MAT = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const GLOW = new MeshBasicMaterial({ vertexColors: true });   // windows and lamps, bright at night

  /* ── ground ── */
  const peaks = [[0, -1.5, 8.4, 6.6], [-3.6, 1, 5.8, 4.6], [3.9, 0.6, 6.4, 4.8], [1.4, 3.6, 3.6, 3.8], [-1.8, -4.6, 5.2, 4.2], [4.2, -3.8, 4.4, 3.8]];
  const height = (x, z) => {
    const r = Math.hypot(x, z), d = shoreR(Math.atan2(x, z)) - r; let y = d < 0 ? max(-1.4, d * 0.6) : smooth(d / 2.7);
    let m = 0; for (const p of peaks) m = max(m, p[2] * (1 - Math.hypot(x - p[0], z - p[1]) / p[3]));
    if (m > 0) y += m * (0.8 + 0.34 * noise(x * 1.1 + 9, z * 1.1)) * smooth((8.3 - r) / 1.6);
    return y;
  };
  {
    const NA = 132, NR = 36, pos = [], col = [], P = (i, j) => { const a = i / NA * TAU, t = j / NR, r = t * (shoreR(a) + 2.2) * (1 - 0.12 * sin(Math.PI * t)), x = sin(a) * r, z = cos(a) * r; return [x, height(x, z), z]; };
    const C = k => new Color(k), sand = C('#f7dca2'), wet = C('#e2bd7c'), dry = C('#efc887'), green = C('#8fce5f'), green2 = C('#6dbb52'), rock = C('#b98a62'), rock2 = C('#94694a'), top = C('#e6c39a'), t0 = new Color();
    const tri = (a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3, r = Math.hypot(x, z), d = shoreR(Math.atan2(x, z)) - r, n = noise(x * 0.35 + 40, z * 0.35), q = hash(x * 3, z * 3);
      if (y > 1.35) t0.copy(rock).lerp(rock2, q * 0.8).lerp(top, smooth((y - 4.5) / 4) * 0.7);
      else if (d < 0.8) t0.copy(wet); else if (d < 3.1) t0.copy(sand);
      else { const ang = Math.atan2(x, z), desert = max(0, cos(ang - spot(1.5))) ** 2; t0.copy(n + (1 - desert) * 0.5 > 0.62 ? (q > 0.5 ? green : green2) : dry); }
      t0.offsetHSL(0, 0, (q - 0.5) * 0.035); [a, b, c].forEach(v => { pos.push(...v); col.push(t0.r, t0.g, t0.b); });
    };
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1); if (j) tri(a, c, b); tri(b, c, d); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals();
    var ground = new Mesh(g, MAT); ground.receiveShadow = ground.castShadow = true; world.add(ground);
  }
  /* ── road ── */
  const flatRing = (r0, r1, col, y, n = 96, from = 0, part = 1) => { const pos = []; for (let i = 0; i < n; i++) { const a = from + i / n * TAU * part, b = from + (i + 1) / n * TAU * part, q = (r, t) => [sin(t) * r, y, cos(t) * r]; [q(r0, a), q(r1, a), q(r0, b), q(r0, b), q(r1, a), q(r1, b)].forEach(v => pos.push(...v)); } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals(); return [g, col]; };
  const S = batch(), G = batch();   // all that never moves; all that glows
  S.put(...flatRing(9.15, 12.45, '#f4e3bd', 1.02)); S.put(...flatRing(9.4, 12.2, '#4b5168', 1.045));
  for (let i = 0; i < 40; i++) S.put(...flatRing(10.72, 10.88, '#ffffff', 1.06, 2, i * TAU / 40, 0.012));

  /* ── the places, each in its own frame: +z looks out to sea ── */
  const at = (i, x, z) => { const a = spot(i), q = RING + z; return [sin(a) * q + cos(a) * x, cos(a) * q - sin(a) * x]; };
  const live = [], add = (i, m, x, y, z, ry = 0, s = 1) => { const [px, pz] = at(i, x, z); m.position.set(px, y, pz); m.rotation.y = spot(i) + ry; if (s !== 1) m.scale.setScalar(s); world.add(m); return m; };
  const place = (i, fn) => { const b = batch(), gl = batch(); fn(b, gl); const [x, z] = at(i, 0, 0); b.into(S, x, 0, z, spot(i)); gl.into(G, x, 0, z, spot(i)); };
  const hop = (m, y, sp, amp) => live.push((t) => { m.position.y = y + abs(sin(t * sp)) * amp; });
  const person = (i, name, x, z, ry = 0, wave = 1) => {
    const g = new Group(), body = kidB(name).mesh(MAT); g.add(body);
    if (wave) { const p = new Group(); p.position.set(0.3, 1.04, 0); p.add(armB(name).mesh(MAT)); g.add(p); live.push(t => { p.rotation.z = -0.55 - 0.45 * sin(t * 6 + x); }); }
    add(i, g, x, 1, z, ry, 1.15); live.push(t => { body.scale.y = 1 + 0.02 * sin(t * 4 + x * 3); }); return g;
  };

  // 0 · Salim's bakery
  place(0, (b, gl) => {
    omanHouse(b, gl, 0, -0.5, 4.6, 2.7, 2.8); b.box('#7a4a22', 1, 1.6, 0.1, 0, 1.8, 0.93); gl.box('#ffb84d', 0.74, 1.3, 0.1, 0, 1.72, 0.97);
    for (let k = 0; k < 8; k++) b.box(k % 2 ? '#ffffff' : '#e11d38', 0.6, 0.1, 1.15, -2.1 + k * 0.6, 2.72, 1.42, { rx: 0.35 });
    b.box('#8a5a2b', 1.7, 0.75, 0.7, -2.3, 1.38, 2.1); [-2.8, -2.3, -1.8].forEach(x => b.ball('#e09a45', 0.27, x, 1.86, 2.1, { k: 1, s: [1.25, 0.8, 0.9] }));
    b.tube('#c9a27a', 0.35, 0.42, 1.5, 1.6, 4.5, -1.1, { n: 8 }).tube('#8b5e3c', 0.46, 0.46, 0.2, 1.6, 5.25, -1.1, { n: 8 });
  });
  { const l = batch(); l.ball('#d98a35', 0.95, 0, 0, 0, { s: [1.75, 0.95, 0.95] }); [-0.9, -0.3, 0.3, 0.9].forEach(x => l.box('#fbe0ae', 0.13, 0.14, 1.05, x, 0.8 - abs(x) * 0.17, 0, { ry: 0.5 })); const m = add(0, l.mesh(MAT), -0.4, 5.1, -0.5); live.push(t => { m.rotation.y = t * 0.7; m.position.y = 5.05 + sin(t * 2) * 0.12; }); }
  person(0, 'salim', 2, 2.1, -0.2);

  // 1 · Maram and Sheikha's garage
  place(1, (b, gl) => {
    b.box('#ff8fc0', 5.2, 2.7, 2.9, 0.3, 2.35, -0.7).box('#ffffff', 5.5, 0.26, 3.2, 0.3, 3.78, -0.7).box('#3a1030', 3.4, 2, 0.1, 0.3, 2.05, 0.78); gl.box('#ffd9ec', 3.2, 0.16, 0.12, 0.3, 2.9, 0.84);
    for (let k = 0; k < 12; k++) b.box((k + (k > 5)) % 2 ? '#ffffff' : '#1b1b2c', 0.46, 0.3, 0.1, -2.2 + (k % 6) * 0.46 + (k > 5 ? 0 : 0) + 1.35, 4.35 + (k > 5 ? 0.3 : 0), 0.4);
    [[-3, 1.2], [-3.1, 1.85], [3.4, 1.2]].forEach(p => b.ring('#20232f', 0.4, 0.2, p[0], p[1] + 0.1, 1.5, { rx: Math.PI / 2 }));
    b.tube('#8a8fa3', 0.06, 0.06, 2.6, 3.6, 2.3, 2.1, { n: 6 });
  });
  person(1, 'maram', -1.9, 2, 0.2); person(1, 'sheikha', 2.5, 2.1, -0.2);

  // 2 · Adam's fort: a round tower like Nizwa's
  place(2, (b, gl) => {
    b.tube('#dcb27a', 2.25, 2.6, 4, 0.7, 3, -0.6, { n: 20 }).tube('#c99a60', 2.4, 2.4, 0.3, 0.7, 5, -0.6, { n: 20 });
    for (let k = 0; k < 14; k++) b.box('#dcb27a', 0.5, 0.55, 0.36, 0.7 + sin(k / 14 * TAU) * 2.2, 5.4, -0.6 + cos(k / 14 * TAU) * 2.2, { ry: k / 14 * TAU });
    b.box('#d3a76e', 3.4, 2, 1, -2.7, 2, 0.1); for (let k = 0; k < 5; k++) b.box('#d3a76e', 0.38, 0.38, 1, -4.2 + k * 0.75, 3.15, 0.1);
    b.box('#6b4020', 1, 1.55, 0.2, 0.7, 1.78, 1.86).tube('#6b4020', 0.5, 0.5, 0.2, 0.7, 2.55, 1.86, { rx: Math.PI / 2, n: 14 }); [-0.75, 2.15].forEach(x => gl.box('#ffc966', 0.34, 0.6, 0.2, x, 3.7, 1.18 + 0.12, { ry: (x - 0.7) * 0.35 }));
    b.tube('#ddd6c8', 0.05, 0.05, 2.6, 0.7, 6.5, -0.6, { n: 6 });
    b.tube('#2d3142', 0.24, 0.32, 1.5, -2.6, 1.72, 2.1, { rx: 1.15, n: 12 }).ring('#7a4a22', 0.4, 0.11, -3, 1.4, 1.7, { ry: Math.PI / 2 }).ring('#7a4a22', 0.4, 0.11, -2.2, 1.4, 1.7, { ry: Math.PI / 2 });
  });
  const flag = (i, x, y, z, s = 1) => { const b = batch(); for (let k = 0; k < 6; k++) { const X = 0.17 + k * 0.32; if (k < 2) b.box('#d8102c', 0.33, 1.05, 0.05, X, 0, 0); else b.box('#ffffff', 0.33, 0.35, 0.05, X, 0.35, 0).box('#d8102c', 0.33, 0.35, 0.05, X, 0, 0).box('#0b8a3e', 0.33, 0.35, 0.05, X, -0.35, 0); } const m = b.mesh(MAT), p = m.geometry.attributes.position, x0 = p.array.slice(); add(i, m, x, y, z, 0, s); live.push(t => { for (let k = 0; k < p.count; k++) p.array[k * 3 + 2] = x0[k * 3 + 2] + sin(t * 5 - x0[k * 3] * 2.4) * 0.13 * x0[k * 3]; p.needsUpdate = true; }); };
  flag(2, 0.74, 7.2, -0.6); person(2, 'adam', 2.9, 2.2, -0.3);
  { const m = batch().ball('#20232f', 0.24, 0, 0, 0, { k: 1 }).mesh(MAT); add(2, m, 0, 0, 0); live.push(t => { const q = (t % 5) / 1.5; m.visible = q < 1; if (q < 1) { const [x, z] = at(2, -2.6, 2.8 + q * 10); m.position.set(x, 2.1 + q * 5 - q * q * 7.4, z); } }); }

  // 3 · Khalid's rocket
  place(3, (b, gl) => {
    b.tube('#7b849c', 2.5, 2.7, 0.35, 0.3, 1.18, 0, { n: 24 }).tube('#ffc83d', 1.7, 1.7, 0.06, 0.3, 1.38, 0, { n: 24 }).tube('#5b647c', 1.45, 1.45, 0.07, 0.3, 1.39, 0, { n: 24 });
    b.box('#c8102e', 0.35, 6, 0.35, -1.9, 4.2, -0.6); for (let k = 0; k < 6; k++) b.box('#ffffff', 0.4, 0.22, 0.4, -1.9, 1.9 + k, -0.6); b.box('#c8102e', 1.2, 0.2, 0.3, -1.3, 5.6, -0.5);
    b.put(new SphereGeometry(1, 16, 8, 0, TAU, 0, 1.6), '#e8eefc', 3.3, 1, -0.7).tube('#aab4c6', 0.05, 0.05, 1.1, 3.3, 2.4, -0.7, { n: 6 }); gl.ball('#ff5252', 0.13, 3.3, 3, -0.7, { k: 1 }).box('#8fe8ff', 0.7, 0.5, 0.1, 3.3, 1.5, 0.26);
  });
  const rocket = new Group();
  { const b = batch(); b.tube('#f4f7ff', 0.72, 0.86, 2.9, 0, 2.2, 0, { n: 18 }).cone('#e11d38', 0.74, 1.35, 0, 4.32, 0, { n: 18 }).tube('#e11d38', 0.87, 0.87, 0.26, 0, 1.2, 0, { n: 18 }).tube('#4b5168', 0.5, 0.68, 0.45, 0, 0.55, 0, { n: 14 }); for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.5; b.box('#1d4ed8', 0.12, 1.3, 0.85, sin(a) * 1.05, 1.1, cos(a) * 1.05, { ry: a }); } b.ring('#ffc83d', 0.38, 0.09, 0, 2.75, 0.74).tube('#7fd8ff', 0.36, 0.36, 0.06, 0, 2.75, 0.74, { rx: Math.PI / 2, n: 18 }); const k = batch(); kidB('khalid', true).into(k, 0, 0, 0); const face = k.mesh(MAT); face.scale.setScalar(0.56); face.position.set(0, 2.2, 0.62); rocket.add(b.mesh(MAT), face); }
  const flame = batch().cone('#ffd23f', 0.42, 1.7, 0, -0.5, 0, { rz: Math.PI, n: 12 }).cone('#ff7a1a', 0.58, 2.3, 0, -0.75, 0, { rz: Math.PI, n: 12 }).mesh(GLOW, false); rocket.add(flame); add(3, rocket, 0.3, 1.3, 0); let lift = -1;
  live.push((t, dt) => { if (lift >= 0) { lift += dt; const q = lift / 5; if (q >= 1) lift = -1; const up = q < 0.5 ? smooth(q * 2) ** 2 : smooth((1 - q) * 2) ** 2; rocket.position.y = 1.3 + max(0, up) * 26; if (random() < 0.7) puff(rocket.position.x, rocket.position.y - 0.3, rocket.position.z, '#ffffff', 0.7); } flame.visible = lift >= 0; flame.scale.y = 0.8 + 0.4 * sin(t * 40); if (lift < 0) rocket.position.y = 1.3; });

  // 4 · Nizar's robot
  place(4, (b, gl) => {
    b.tube('#3b2a86', 3, 3.2, 0.4, 0, 1.2, -0.1, { n: 8 }).tube('#5a44c4', 2.7, 2.7, 0.06, 0, 1.43, -0.1, { n: 8 }); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; b.tube('#c9d2e6', 0.07, 0.07, 1, sin(a) * 2.85, 1.85, -0.1 + cos(a) * 2.85, { n: 6 }); gl.ball(k % 2 ? '#22d3ee' : '#ff66d9', 0.15, sin(a) * 2.85, 2.42, -0.1 + cos(a) * 2.85, { k: 1 }); }
    b.box('#64708c', 1.2, 1.3, 1.1, -3.9, 1.65, -1.3).ring('#ffc83d', 0.4, 0.13, -3.9, 2.6, -1.3).ring('#aab4c6', 0.55, 0.16, 3.9, 1.6, 0.6, { ry: 0.6 });
  });
  { const g = new Group(), b = batch(), blue = '#2f6bff', iron = '#aab4c6'; [-0.62, 0.62].forEach(x => b.tube(iron, 0.2, 0.2, 0.8, x, 0.7, 0, { n: 8 }).box(blue, 0.68, 0.4, 1, x, 0.2, 0.12)); b.box(blue, 2.2, 1.7, 1.3, 0, 1.95, 0).box('#12307f', 2.24, 0.26, 1.34, 0, 1.24, 0).ball('#ffc83d', 0.28, -1.28, 2.55, 0).ball('#ffc83d', 0.28, 1.28, 2.55, 0).tube(iron, 0.24, 0.24, 0.3, 0, 2.92, 0); g.add(b.mesh(MAT));
    const e = batch().ball('#7df3ff', 0.38, 0, 2.05, 0.56, { s: [1, 1, 0.4] }).mesh(GLOW, false), h = new Group(), hb = batch().box(blue, 1.45, 1.05, 1.1, 0, 0.58, 0).box('#0b1030', 1.12, 0.48, 0.1, 0, 0.64, 0.54).tube(iron, 0.05, 0.05, 0.5, 0, 1.3, 0, { n: 6 }).mesh(MAT), he = batch().ball('#7df3ff', 0.15, -0.28, 0.64, 0.6, { k: 1 }).ball('#7df3ff', 0.15, 0.28, 0.64, 0.6, { k: 1 }).ball('#ff5252', 0.15, 0, 1.58, 0, { k: 1 }).mesh(GLOW, false); h.position.y = 3; h.add(hb, he); g.add(e, h);
    const arms = [-1, 1].map(s => { const a = new Group(); a.position.set(s * 1.32, 2.55, 0); a.add(batch().tube(iron, 0.17, 0.17, 1, 0, -0.55, 0, { n: 8 }).box(blue, 0.62, 0.68, 0.68, 0, -1.25, 0).mesh(MAT)); g.add(a); return a; });
    add(4, g, 0, 1.42, -0.2); live.push(t => { h.rotation.y = sin(t * 0.9) * 0.45; const p = max(0, sin(t * 2.6)), q = max(0, sin(t * 2.6 + Math.PI)); arms[0].rotation.x = -0.4 - p * 1.5; arms[1].rotation.x = -0.4 - q * 1.5; g.position.y = 1.42 + abs(sin(t * 2.6)) * 0.06; }); }
  person(4, 'nizar', 3.2, 2.2, -0.35);

  // 5 · Numair's skate ramp
  place(5, (b, gl) => {
    const n = 14, R = 2.5; for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + (k + 0.5) / n * Math.PI, x = sin(a) * R * 1.35, y = 1.2 + R - cos(a) * R; b.box(k % 2 ? '#19b57c' : '#12a06c', 0.16 + 0.72 * abs(cos(a)) + 0.1, 0.16 + 0.55 * abs(sin(a)), 3, x, y, -0.3, {}); }
    [-1, 1].forEach(s => b.box('#0a5f41', 1.1, 2.45, 3, s * 4, 2.25, -0.3).box('#ffc83d', 1.2, 0.14, 3.1, s * 4, 3.55, -0.3).tube('#e5e7eb', 0.06, 0.06, 3, s * 3.42, 3.7, -0.3, { rx: Math.PI / 2, n: 6 }));
    [-4, 4].forEach(x => { b.tube('#e5e7eb', 0.05, 0.05, 1.7, x, 4.4, -1.5, { n: 6 }); gl.ball('#ffe9a8', 0.24, x, 5.3, -1.5, { k: 1 }); });
  });
  { const g = new Group(), b = batch(); kidB('numair').into(b, 0, 0.32, 0, 1.2); b.box('#e11d48', 1.5, 0.09, 0.46, 0, 0.28, 0); [-0.48, 0.48].forEach(x => b.tube('#ffd23f', 0.12, 0.12, 0.5, x, 0.13, 0, { rx: Math.PI / 2, n: 8 })); g.add(b.mesh(MAT)); g.rotation.order = 'YXZ'; add(5, g, 0, 0, 0); live.push(t => { const a = sin(t * 1.9) * 1.28, [x, z] = at(5, sin(a) * 3, -0.1); g.position.set(x, 1.36 + 2.4 - cos(a) * 2.4, z); g.rotation.set(0, spot(5), a * 0.8); }); }

  // 6 · Mayya and Malak's rainbow
  place(6, (b, gl) => {
    ['#ff5a5f', '#ff9f43', '#ffd93d', '#4cd97b', '#45b7ff', '#a66bff'].forEach((c, k) => b.ring(c, 3.5 - k * 0.3, 0.155, 0, 1, -0.9, { arc: Math.PI, n: 30, m: 7 }));
    [-3.2, 3.2].forEach(x => [[0, 0.3], [0.6, 0], [-0.6, 0], [0, 0.65]].forEach(p => b.ball('#ffffff', 0.62, x + p[0], 1.4 + p[1], -0.8, { k: 1 })));
    [[-1.7, '#ff5fa2', 0.25], [1.8, '#45b7ff', -0.22]].forEach(([x, c, r]) => b.tube(c, 0.26, 0.26, 2.3, x, 2.2, 0.5, { n: 6, rz: r }).cone('#ffe3bd', 0.26, 0.5, x - sin(r) * 1.38, 3.55, 0.5, { n: 6, rz: r }).cone('#33384c', 0.1, 0.2, x - sin(r) * 1.56, 3.74, 0.5, { n: 6, rz: r }).tube('#ffb3d1', 0.27, 0.27, 0.24, x + sin(r) * 1.2, 1.05, 0.5, { n: 6, rz: r }));
    for (let k = 0; k < 13; k++) { const x = -3.8 + k * 0.64, z = 1.6 + hash(k, 3) * 1.4; b.tube('#2fa04f', 0.03, 0.03, 0.4, x, 1.2, z, { n: 4 }); for (let q = 0; q < 5; q++) b.ball(['#ff7ab8', '#ffd23f', '#a98bff', '#ff6a5a'][k % 4], 0.1, x + sin(q * TAU / 5) * 0.13, 1.45, z + cos(q * TAU / 5) * 0.13, { k: 0 }); gl.ball('#fff3a8', 0.07, x, 1.48, z, { k: 0 }); }
  });
  person(6, 'mayya', -0.75, 1.3, 0.12); person(6, 'malak', 0.85, 1.3, -0.12);
  for (let k = 0; k < 4; k++) { const g = new Group(), c = ['#ff7ab8', '#ffd23f', '#8fd3ff', '#c4a5ff'][k], w = [-1, 1].map(s => { const p = new Group(); p.add(batch().ball(c, 0.24, s * 0.22, 0, 0, { k: 1, s: [1, 0.12, 1.3] }).mesh(MAT)); g.add(p); return p; }); add(6, g, 0, 3, 0); live.push(t => { const [x, z] = at(6, sin(t * 0.7 + k * 1.7) * 3, 1 + cos(t * 0.9 + k) * 1.6); g.position.set(x, 3 + sin(t * 1.3 + k * 2) * 0.8, z); g.rotation.y = t * 0.7 + k; w[0].rotation.z = -(w[1].rotation.z = sin(t * 16 + k) * 0.9); }); }

  /* ── palms, lamps, camels, an oasis ── */
  for (let i = 0, k = 0; k < 30 && i < 400; i++) { const a = hash(i, 1) * TAU, q = hash(i, 2), r = q < 0.3 ? 8.1 + q * 1.5 : 16.4 + q * 1.8, near = abs(wrap(a * 7)) / 7; if (r > 12 && near < 0.29) continue; if (r < 12 && height(sin(a) * r, cos(a) * r) > 1.3) continue; k++; palmInto(S, sin(a) * r, 0.9, cos(a) * r, 2.3 + hash(i, 5) * 1.7, 0.9, i * 1.3); }
  for (let i = 0; i < 14; i++) { const a = (i + 0.5) * TAU / 14, x = sin(a) * 12.9, z = cos(a) * 12.9; S.tube('#3a2b20', 0.05, 0.07, 1.7, x, 1.8, z, { n: 6 }).cone('#c98f1f', 0.24, 0.24, x, 2.95, z, { n: 6 }); G.tube('#ffd27a', 0.16, 0.12, 0.34, x, 2.68, z, { n: 6 }); }
  { const a = spot(2.5), x = sin(a) * 15.4, z = cos(a) * 15.4; S.tube('#e2bd7c', 1.9, 1.9, 0.12, x, 1.01, z, { n: 18 }); S.tube('#2cc6cf', 1.6, 1.6, 0.13, x, 1.03, z, { n: 18 }); }
  [[1.5, 15.6, 0.6], [1.62, 14.4, 2.4], [2.62, 17.3, -1]].forEach(([i, r, ry], k) => { const m = camelB().mesh(MAT), a = spot(i); m.position.set(sin(a) * r, 0.98, cos(a) * r); m.rotation.y = a + ry; m.scale.setScalar(k === 1 ? 0.7 : 1); world.add(m); live.push(t => { m.rotation.z = sin(t * 1.2 + k) * 0.025; }); });
  for (let i = 0; i < 24; i++) { const a = hash(i, 11) * TAU, r = shoreR(a) - 1.1 - hash(i, 12) * 1.2; S.ball(hash(i, 13) > 0.5 ? '#a98563' : '#cdb08a', 0.2 + hash(i, 14) * 0.35, sin(a) * r, 0.55, cos(a) * r, { k: 0 }); }
  world.add(S.mesh(MAT)); world.add(G.mesh(GLOW, false));

  /* ── cars on the ring road ── */
  const car = (body, trim, who, r) => {
    const g = new Group(), b = batch(), c = batch(), w = [];
    c.box(body, 1.3, 0.55, 2.5, 0, 0.72, 0).box(body, 1.26, 0.3, 0.75, 0, 1.05, 0.88).box(trim, 1.36, 0.16, 2.6, 0, 0.5, 0);
    b.box('#20232f', 0.08, 0.7, 0.08, -0.6, 1.5, 0.45).box('#20232f', 0.08, 0.7, 0.08, 0.6, 1.5, 0.45).box('#20232f', 1.28, 0.08, 0.08, 0, 1.86, 0.45).box('#9fe4ff', 1.1, 0.5, 0.04, 0, 1.5, 0.45).box('#20232f', 1.28, 0.1, 0.1, 0, 1.25, -1.2).ring('#20232f', 0.38, 0.17, 0, 1.05, -1.42);
    who.forEach((n, k) => kidB(n, true).into(b, who.length > 1 ? (k ? 0.34 : -0.34) : 0, 0.62, -0.25, 0, who.length > 1 ? 0.72 : 0.9));
    const paint = c.mesh(new MeshLambertMaterial({ vertexColors: true, flatShading: true })); g.add(paint, b.mesh(MAT)); [[-0.68, 0.8], [0.68, 0.8], [-0.68, -0.8], [0.68, -0.8]].forEach(p => { const m = batch().tube('#20232f', 0.4, 0.4, 0.3, 0, 0, 0, { rz: Math.PI / 2, n: 12 }).tube('#ffc83d', 0.17, 0.17, 0.32, 0, 0, 0, { rz: Math.PI / 2, n: 6 }).mesh(MAT); m.position.set(p[0], 0.42, p[1]); g.add(m); w.push(m); });
    const li = batch().ball('#fff3c4', 0.15, -0.42, 0.9, 1.27, { k: 1 }).ball('#fff3c4', 0.15, 0.42, 0.9, 1.27, { k: 1 }).mesh(GLOW, false); g.add(li); world.add(g);
    return { g, w, r, a: 0, v: 0, paint, set(a, v, dt) { this.a = a; const dir = v < 0 ? -1 : 1; g.position.set(sin(a) * r, 1.06 + abs(sin(a * 60)) * 0.03 * min(1, abs(v) * 3), cos(a) * r); const want = a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2); if (abs(v) > 0.01) g.rotation.y += wrap(want - g.rotation.y) * min(1, dt * 9); w.forEach(m => { m.rotation.x += abs(v) * r / 0.4 * dt; }); } };
  };
  const jeep = car('#f7f9ff', '#d8102c', ['salim'], 10.05), pink = car('#ff5fa2', '#ffffff', ['maram', 'sheikha'], 11.55); jeep.a = 0.55; jeep.g.rotation.y = 0.55 - Math.PI / 2; let pinkA = 2.2, going = null;
  if (opt.gold) goldCar();
  function goldCar() { jeep.paint.material.color.set('#ffb300'); jeep.paint.material.emissive.set('#6b3f00'); }

  /* ── sea ── */
  const U = { t: { value: 0 }, n: { value: 0 }, sky: { value: new Color() }, near: { value: new Color() }, far: { value: new Color() } };
  {
    const NA = 110, rs = [-3, -1.5, 0, 0.8, 1.8, 3, 4.5, 6.5, 9, 13, 18, 26, 38, 60, 100, 180, 380], pos = [], d = [], idx = [];
    rs.forEach(k => { for (let i = 0; i <= NA; i++) { const a = i / NA * TAU, r = max(0, k > 20 ? 21 + k : shoreR(a) + k); pos.push(sin(a) * r, 0, cos(a) * r); d.push(k); } });
    for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('d', new BufferAttribute(new Float32Array(d), 1)); g.setIndex(idx);
    const m = new ShaderMaterial({ uniforms: U,
      vertexShader: 'attribute float d; varying float vd; varying vec3 vp; uniform float t; void main(){ vd=d; vec3 p=position; p.y=.28+.10*sin(p.x*.5+t*1.1)*cos(p.z*.45+t*.9); vp=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: `varying float vd; varying vec3 vp; uniform float t,n; uniform vec3 sky,near,far;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ float w=ns(vp.xz*.55+vec2(t*.25,t*.18)), w2=ns(vp.xz*1.5-vec2(t*.35,0.)); vec3 c=mix(near,far,smoothstep(.5,15.,vd+w*2.));
        float dist=length(vp.xz); float w3=ns(vp.xz*1.15+w*1.6+vec2(-t*.22,t*.2)); float cau=smoothstep(.43,.5,w3)*(1.-smoothstep(.5,.57,w3)); c+=cau*.085*(1.-n*.55)*(1.-smoothstep(4.,42.,vd)); c+=(w2-.5)*.05*(1.-smoothstep(10.,60.,vd));
        float s=vd-.45*sin(t*.9)+w*.9; float f=1.-smoothstep(.55,.75,s); float f2=smoothstep(1.7,1.85,s+w2*.5)*(1.-smoothstep(2.05,2.2,s+w2*.5)); c=mix(c,mix(vec3(1.),vec3(.55,.68,1.),n),max(f,f2*.55)*(1.-n*.35));
        c=mix(c,sky,smoothstep(70.,330.,dist)); gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        }` });
    world.add(new Mesh(g, m));
  }

  const SK = { top: { value: new Color() }, low: U.sky };
  { const m = new Mesh(new SphereGeometry(390, 24, 12), new ShaderMaterial({ uniforms: SK, side: BackSide, depthWrite: false, vertexShader: 'varying float h; void main(){ h=position.y/390.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; uniform vec3 top,low; void main(){ gl_FragColor=vec4(mix(low,top,smoothstep(0.,.34,h)),1.);\n#include <colorspace_fragment>\n}' })); m.renderOrder = -5; m.frustumCulled = false; scene.add(m); var dome = m; }
  /* ── sky: clouds, stars, moon, and a dhow on the sea ── */
  const clouds = []; for (let i = 0; i < 8; i++) { const b = batch(), n = 4 + i % 3; for (let k = 0; k < n; k++) b.ball('#ffffff', 1.5 + hash(i, k) * 1.4, (k - n / 2) * 1.9, hash(k, i) * 1.1, hash(k + 3, i) * 1.4, { k: 1, s: [1, 0.72, 1] }); const m = b.mesh(new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.94, fog: false }), false); m.receiveShadow = false; m.userData = { a: i * TAU / 8, r: 48 + (i % 3) * 16, y: 13 + (i % 4) * 4.5 }; world.add(m); clouds.push(m); }
  { const p = []; for (let i = 0; i < 420; i++) { const a = random() * TAU, e = Math.pow(random(), 1.4) * 1.3, r = 300; p.push(sin(a) * cos(e) * r, sin(e) * r + 4, cos(a) * cos(e) * r); } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); var stars = new Points(g, new PointsMaterial({ color: '#ffffff', size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(stars); }
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new CanvasTexture(c); })();
  const halo = new SpriteMaterial({ map: glowTex, color: '#ffb84d', blending: AdditiveBlending, transparent: true, opacity: 0, depthWrite: false });
  for (let i = 0; i < 14; i++) { const a = (i + 0.5) * TAU / 14, s = new Sprite(halo); s.position.set(sin(a) * 12.9, 2.7, cos(a) * 12.9); s.scale.setScalar(3.4); world.add(s); }
  { const b = batch(); b.ball('#7a4a22', 1, 0, 0.5, 0, { s: [0.75, 0.55, 2.6] }).box('#a06c40', 1.1, 0.12, 3.6, 0, 0.92, 0).tube('#5b3a1e', 0.07, 0.09, 4.4, 0, 3, 0.2, { n: 6 }); const g = new BufferGeometry(), v = [[0, 5.3, 0.9], [0, 1.4, 2.3], [0, 1.5, -2.2]]; g.setAttribute('position', new BufferAttribute(new Float32Array([...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[1]].map((n, i) => n + (i % 3 === 0 ? (i > 8 ? -0.03 : 0.03) : 0))), 3)); g.computeVertexNormals(); b.put(g, '#fff4dc', 0, 0, 0, { ry: 0.6 }); const m = b.mesh(MAT); world.add(m); live.push(t => { const a = t * 0.045 + 2.2; m.visible = sel < 0 || cos(a - view.az) < 0.35; m.position.set(sin(a) * 30, 0.25 + sin(t * 1.4) * 0.12, cos(a) * 29); m.rotation.set(0, a + Math.PI / 2, sin(t * 1.1) * 0.07); }); }
  { const m = batch().ball('#5a86b8', 0.5, 0, 0, 0, { s: [0.62, 0.7, 2] }).cone('#5a86b8', 0.26, 0.6, 0, 0.42, -0.1, { n: 5, rx: -0.4 }).box('#5a86b8', 0.95, 0.09, 0.4, 0, 0, -1.05).ball('#dcebf8', 0.42, 0, -0.12, 0.1, { s: [0.6, 0.6, 1.8] }).ball('#1a120e', 0.05, 0.27, 0.1, 0.62, { k: 0 }).ball('#1a120e', 0.05, -0.27, 0.1, 0.62, { k: 0 }).mesh(MAT); world.add(m); live.push(t => { const k = floor(t / 6), q = (t % 6) / 1.5, a = k * 2.1 + q * 0.17; m.visible = q < 1; m.position.set(sin(a) * 26, -0.7 + sin(q * Math.PI) * 3.2, cos(a) * 26); m.rotation.set(-cos(q * Math.PI) * 1.05, a + Math.PI / 2, 0, 'YXZ'); }); }

  /* ── hidden pets ── */
  const cat = (c, c2) => { const b = batch(); b.ball(c, 0.4, 0, 0.42, -0.08, { s: [0.85, 0.9, 1.15] }).ball(c, 0.36, 0, 0.92, 0.3).cone(c, 0.13, 0.26, -0.2, 1.27, 0.28, { n: 4 }).cone(c, 0.13, 0.26, 0.2, 1.27, 0.28, { n: 4 }).ball(c2, 0.19, 0, 0.82, 0.55, { s: [1.1, 0.75, 0.6] }).ball('#ff8fa8', 0.05, 0, 0.87, 0.68, { k: 0 }).tube(c2, 0.06, 0.07, 0.75, 0.26, 0.75, -0.55, { rx: -0.45, rz: -0.2, n: 6 }); [-1, 1].forEach(s => b.ball('#8ff0a4', 0.08, s * 0.14, 0.97, 0.6, { k: 1, s: [1, 1.2, 0.5] }).ball('#111', 0.045, s * 0.14, 0.97, 0.645, { k: 0 }).ball(c2, 0.13, s * 0.18, 0.12, 0.3, { k: 1 })); return b; };
  const dog = (c, c2, ear, f) => { const b = batch(); b.ball(c, 0.45, 0, 0.55, -0.12, { s: [0.85, 0.85, 1.3], k: f }).ball(c, 0.4, 0, 1.12, 0.42, { k: f }).ball(c2, 0.22, 0, 1, 0.76, { s: [1, 0.8, 1.15] }).ball('#111', 0.09, 0, 1.08, 0.98, { k: 1 }).tube(c, 0.08, 0.1, 0.6, 0, 0.98, -0.75, { rx: -0.6, n: 6 }); [-1, 1].forEach(s => { b.ball('#111', 0.07, s * 0.17, 1.22, 0.76, { k: 1 }).tube(c2, 0.11, 0.1, 0.4, s * 0.22, 0.18, 0.25, { n: 6 }).tube(c2, 0.11, 0.1, 0.4, s * 0.22, 0.18, -0.45, { n: 6 }); if (ear) b.cone(c2, 0.16, 0.42, s * 0.25, 1.55, 0.36, { n: 4 }); else b.ball(c2, 0.2, s * 0.38, 1.05, 0.38, { s: [0.5, 1.3, 0.8], k: 1 }); }); return b; };
  const bird = (c, w, h, bk) => { const b = batch(); b.ball(c, 0.36, 0, 0.5, 0, { s: [0.85, 1.05, 1] }).ball(h, 0.27, 0, 0.98, 0.12).cone(bk, 0.11, 0.28, 0, 0.95, 0.44, { n: 5, rx: Math.PI / 2 }).box(w, 0.24, 0.06, 0.7, 0, 0.3, -0.5, { rx: 0.4 }); [-1, 1].forEach(s => b.ball(w, 0.27, s * 0.3, 0.52, -0.06, { s: [0.35, 1, 1.15] }).ball('#111', 0.05, s * 0.18, 1.04, 0.31, { k: 0 }).tube('#5b4030', 0.03, 0.03, 0.2, s * 0.1, 0.1, 0.04, { n: 4 })); return b; };
  const fish = () => batch().ball('#e11d48', 0.4, 0, 0, 0, { s: [0.55, 0.85, 1.35] }).ball('#ffb02e', 0.42, 0, 0, -0.72, { s: [0.14, 1.35, 0.9], k: 1 }).ball('#6d28d9', 0.36, 0, 0.42, -0.1, { s: [0.14, 0.95, 1], k: 1 }).ball('#6d28d9', 0.36, 0, -0.38, -0.1, { s: [0.14, 0.9, 0.9], k: 1 }).ball('#fff', 0.09, 0.19, 0.1, 0.34, { k: 1 }).ball('#fff', 0.09, -0.19, 0.1, 0.34, { k: 1 }).ball('#111', 0.05, 0.24, 0.1, 0.37, { k: 0 }).ball('#111', 0.05, -0.24, 0.1, 0.37, { k: 0 });
  const PETS = [   // key, model, place number, x, z, y
    ['Toast', dog('#c98a45', '#3a2a20', true, 2), 0.42, 1.6, 0.98], ['Muffin', dog('#fdfaf3', '#e9d9c0', false, 1), 0, -3.5, 0.98, 0.6], ['Mango', bird('#ffb01f', '#22b45b', '#ff7a1a', '#33302c'), 6, 0, 4.72, -0.9], ['Flame', fish(), 5.45, 8.6, 0.4],
    ['Sushi', bird('#d9b48a', '#6b4a33', '#c79c70', '#8fa4b8'), 5, 4, 3.62, -0.3], ['Mocha', cat('#8a5a3a', '#f3dcc0'), 1, 2.4, 3.9, -0.6], ['Cake', cat('#f7e0bd', '#ffffff'), 3, 2.9, 1, 1.5], ['Oreo', cat('#1d1d26', '#ffffff'), 2, -3.4, 3.35, 0.1]
  ];
  const pets = PETS.map(([id, b, i, x, y, z], k) => {
    const m = b.mesh(MAT); m.scale.setScalar(1.1); if (z === undefined) { const a = spot(i), r = RING + x; m.position.set(sin(a) * r, y, cos(a) * r); m.rotation.y = a; } else add(i, m, x, y, z, k === 2 ? 0.3 : 0, 1.1); if (!m.parent) world.add(m);
    const p = { id, m, y: m.position.y, ry: m.rotation.y, hop: 0, found: (opt.found || []).includes(id) };
    const hit = new Mesh(new SphereGeometry(1.15, 8, 6)); hit.position.copy(m.position); hit.position.y += 0.6; hit.userData.pet = p; hit.updateMatrixWorld(); p.hit = hit;
    live.push((t, dt) => { if (p.hop > 0) { p.hop -= dt; m.position.y = p.y + abs(sin(p.hop * 7)) * 1.3; m.rotation.y = p.ry + p.hop * 7; } else if (id === 'Flame') { const q = (t % 3.6) / 1.3; m.position.y = p.y + (q < 1 ? sin(q * Math.PI) * 1.7 : -0.2); m.rotation.x = q < 1 ? -cos(q * Math.PI) * 0.9 : 0; } else { m.position.y = p.y + max(0, sin(t * 3 + k * 1.9)) * 0.1; m.rotation.y = p.ry + sin(t * 0.8 + k) * 0.3; } });
    return p;
  });

  /* ── pins with the friends' faces ── */
  const pins = PLACES.map((id, i) => {
    const c = document.createElement('canvas'); c.width = 192; c.height = 224; const x = c.getContext('2d'), tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
    const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })), [px, pz] = at(i, 0, 0), h = [6.9, 6.2, 8.8, 7.6, 7.2, 6.7, 6][i]; s.center.set(0.5, 0); s.position.set(px, h, pz); s.renderOrder = 5; world.add(s);
    const paint = im => { x.clearRect(0, 0, 192, 224); const col = opt.colors[id]; x.fillStyle = 'rgba(10,16,50,.25)'; x.beginPath(); x.arc(96, 100, 90, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(66, 166); x.lineTo(96, 218); x.lineTo(126, 166); x.fill(); x.beginPath(); x.arc(96, 94, 88, 0, TAU); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(96, 94, 76, 0, TAU); x.fill(); if (im) { x.save(); x.beginPath(); x.arc(96, 94, 76, 0, TAU); x.clip(); x.drawImage(im, 20, 18, 152, 152 * im.height / im.width); x.restore(); } tex.needsUpdate = true; };
    paint(); const im = new Image(); im.onload = () => paint(im); im.src = opt.faces[id];
    const hit = new Mesh(new CylinderGeometry(4.2, 4.2, 6, 8)); hit.position.set(px, 3.6, pz); hit.userData.place = i; hit.updateMatrixWorld();
    const pinHit = new Mesh(new SphereGeometry(1.6, 8, 6)); pinHit.userData.place = i; return { s, h, hit, pinHit };
  });

  /* ── smoke, dust and fireworks ── */
  const MAXP = 700, pp = new Float32Array(MAXP * 3), pc = new Float32Array(MAXP * 3), ps = new Float32Array(MAXP), bits = Array.from({ length: MAXP }, () => ({ l: 0 })); let pi = 0;
  const pg = new BufferGeometry(); pg.setAttribute('position', new BufferAttribute(pp, 3)); pg.setAttribute('color', new BufferAttribute(pc, 3)); pg.setAttribute('size', new BufferAttribute(ps, 1));
  const pm = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 }, map: { value: glowTex } }, vertexShader: 'attribute float size; attribute vec3 color; varying vec3 c; uniform float k; void main(){ c=color; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=size*k/-p.z; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 c; uniform sampler2D map; void main(){ float a=texture2D(map,gl_PointCoord).a; if(a<.05) discard; gl_FragColor=vec4(c,a);\n#include <colorspace_fragment>\n}' });
  const points = new Points(pg, pm); points.frustumCulled = false; world.add(points); const tc = new Color();
  function bit(x, y, z, vx, vy, vz, col, size, life, grav) { const b = bits[pi]; tc.set(col); pc.set([tc.r, tc.g, tc.b], pi * 3); pi = (pi + 1) % MAXP; Object.assign(b, { x, y, z, vx, vy, vz, size, l: life, m: life, grav }); }
  function puff(x, y, z, col, s) { bit(x, y, z, (random() - 0.5) * 0.7, 0.9 + random() * 0.6, (random() - 0.5) * 0.7, col, s * 1.7, 1.4, -0.1); }
  function boom(x, y, z) { const col = ['#ffd23f', '#ff5a5f', '#4cd97b', '#45b7ff', '#ff7ab8', '#ffffff'], c = col[floor(random() * 6)], d = col[floor(random() * 6)]; for (let i = 0; i < 70; i++) { const a = random() * TAU, u = random() * 2 - 1, q = Math.sqrt(1 - u * u), v = 6 + random() * 2.5; bit(x, y, z, cos(a) * q * v, u * v, sin(a) * q * v, i % 3 ? c : d, 1.1, 1.5 + random() * 0.5, 3.4); } }
  let show = 0, nextBoom = 0;

  /* ── camera ── */
  const view = { az: still ? 0 : -2.6, pitch: still ? 0.33 : 0.9, dist: 0, look: new Vector3(0, 1.5, 0) }, goal = { az: 0, pitch: 0.33, dist: 60, look: new Vector3(0, 1.5, 0) };
  let sel = -1, W = 1, H = 1, spin = !still, touched = false, inset = { top: 120, bottom: 200 }, off = 0, dive = 0, night = opt.night ? 1 : 0, nightTo = night, intro = still ? 0 : 1, idleAt = 0;
  const free = () => max(0.35, (H - inset.top - inset.bottom) / H);
  function frameGoal() {
    const vf = cam.fov * Math.PI / 180, hw = Math.tan(vf / 2) * cam.aspect, hh = Math.tan(vf / 2) * free();
    if (sel < 0) { const tall = cam.aspect < 0.8; goal.look.set(0, 1.4, 0); goal.pitch = tall ? 0.56 : 0.4; goal.dist = max((tall ? 19.6 : 20) / hw, (tall ? 15 : 11.6) / hh); }
    else { const a = spot(sel), r = RING - 1.2; goal.look.set(sin(a) * r, 3.5, cos(a) * r); goal.pitch = 0.2; goal.dist = max(5.6 / hw, 5.4 / hh); }
    if (dive) { goal.dist *= 0.45; }
  }
  function resize() {
    W = max(1, host.clientWidth); H = max(1, host.clientHeight); cam.aspect = W / H; cam.fov = W < H ? 46 : 32; renderer.setSize(W, H); canvas.style.width = canvas.style.height = '100%'; pm.uniforms.k.value = H * ratio / (2 * Math.tan(cam.fov * Math.PI / 360));
    frameGoal(); if (!view.dist) view.dist = goal.dist * (still ? 1 : 2.1); if (still) { view.dist = goal.dist; view.look.copy(goal.look); } cam.updateProjectionMatrix(); need = 3;
  }
  const V = new Vector3(); let need = 3;

  /* ── time of day ── */
  const DAY = { top: '#3fb2f0', sky: '#c9f0fb', near: '#35d3d0', far: '#0c86c4', hemi: '#ffffff', land: '#e2bb84', sun: '#fff0cc' }, NIGHT = { top: '#0a0d38', sky: '#2c3580', near: '#1f8fa6', far: '#0d1f63', hemi: '#7f8cff', land: '#2b2a5e', sun: '#a9b8ff' }, DUSK = { top: '#6a5fc0', sky: '#ffb48a', near: '#3fb8bd', far: '#3a5fa8', hemi: '#ffd2b0', land: '#c98a6a', sun: '#ff9a4d' };
  const A = new Color(), Bc = new Color(), mix = (k, out) => { const n = night; if (n < 0.5) out.copy(A.set(DAY[k])).lerp(Bc.set(DUSK[k]), smooth(n * 2)); else out.copy(A.set(DUSK[k])).lerp(Bc.set(NIGHT[k]), smooth(n * 2 - 1)); return out; };
  function light() {
    mix('sky', scene.fog.color); U.sky.value.copy(scene.fog.color); mix('top', SK.top.value); mix('near', U.near.value); mix('far', U.far.value); mix('hemi', hemi.color); mix('land', hemi.groundColor); mix('sun', sun.color);
    hemi.intensity = lerp(1.7, 1.55, night); sun.intensity = lerp(2.7, 0.9, night); const a = lerp(0.9, 2.3, night), e = night < 0.5 ? lerp(0.95, 0.3, night * 2) : lerp(0.3, 0.9, night * 2 - 1); sun.position.set(cos(a) * cos(e) * 45, sin(e) * 45, sin(a) * cos(e) * 34 + 8);
    U.n.value = night; stars.material.opacity = smooth(night * 2 - 1); halo.opacity = smooth(night * 1.6 - 0.4) * 0.75; GLOW.color.setScalar(lerp(0.86, 1.25, night)); clouds.forEach(c => { c.material.color.set('#ffffff').lerp(Bc.set(night > 0.5 ? '#5560b0' : '#ffb08a'), night > 0.5 ? smooth(night) : smooth(night * 2)); });
    host.style.setProperty('--night', night.toFixed(3));
  }

  /* ── loop ── */
  let raf = 0, last = 0, T = 0, seen = true, held = false, slow = 0, frames = 0;
  function step(dt) {
    T += dt; U.t.value = T; live.forEach(f => f(T, dt));
    if (night !== nightTo) { night += clamp(nightTo - night, -dt / 1.5, dt / 1.5); if (still) night = nightTo; light(); }
    // cars
    pinkA += dt * 0.16; pink.set(pinkA, 0.16, dt); if (floor(T * 10) % 2 === 0) { const a = pinkA - 0.13; if (random() < dt * 9) puff(sin(a) * 11.55, 1.2, cos(a) * 11.55, '#e8cfa2', 0.45); }
    let v = 0; if (going !== null) { const d = wrap(going - jeep.a); if (abs(d) < 0.012) { going = null; } else { v = clamp(d * 2.6, -1.5, 1.5); v = (v < 0 ? -1 : 1) * max(0.12, abs(v)); if (random() < dt * 26) puff(jeep.g.position.x, 1.2, jeep.g.position.z, '#efd6a6', 0.6); } } jeep.set(jeep.a + v * dt, v, dt);
    if (random() < dt * 2.2) { const [x, z] = at(0, 1.6, -1.1); puff(x, 5.4, z, '#ffffff', 0.7); }
    clouds.forEach(c => { const u = c.userData; u.a += dt * 0.012; c.position.set(sin(u.a) * u.r, u.y, cos(u.a) * u.r); c.rotation.y = u.a; c.material.opacity = 0.94 * smooth((0.05 - cos(u.a - view.az)) / 0.35); c.visible = c.material.opacity > 0.02; });
    if (show > 0) { show -= dt; if ((nextBoom -= dt) <= 0) { nextBoom = 0.28; const a = view.az + (random() - 0.5) * 1.6, r = 6 + random() * 10; boom(sin(a) * -r * 0.3 + cos(a) * (random() - 0.5) * 24, 11 + random() * 7, cos(a) * -r * 0.3 - sin(a) * (random() - 0.5) * 24); } }
    for (let i = 0; i < MAXP; i++) { const b = bits[i]; if (b.l > 0) { b.l -= dt; b.vy -= b.grav * dt; const dr = 1 - (b.grav > 1 ? 1.1 : 0.4) * dt; b.vx *= dr; b.vy *= dr; b.vz *= dr; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; pp[i * 3] = b.x; pp[i * 3 + 1] = b.y; pp[i * 3 + 2] = b.z; ps[i] = max(0, b.size * (b.grav > 1 ? b.l / b.m : (1.3 - b.l / b.m * 0.6) * min(1, b.l * 2))); } else ps[i] = 0; }
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = pg.attributes.size.needsUpdate = true;
    // camera
    if (spin && sel < 0 && !drag && T > idleAt) goal.az += dt * 0.07;
    frameGoal(); const k = still ? 1 : 1 - Math.exp(-dt * (dive ? 5 : intro > 0 ? 1.9 : 3.4)); if (intro > 0) intro -= dt / 3;
    view.az += (goal.az - view.az) * k; view.pitch += (goal.pitch - view.pitch) * k; view.dist += (goal.dist - view.dist) * k; view.look.lerp(goal.look, k); aim();
    pins.forEach((p, i) => { const on = i === sel, far = view.dist, z = clamp(far * 0.062, 1.5, 6.4) * (small() ? 1 : 0.86) * (on ? 0.001 : 1); p.z = p.z === undefined ? z : lerp(p.z, z, min(1, dt * 9)); p.s.visible = p.z > 0.05; p.s.scale.set(p.z, p.z * 224 / 192, 1); p.s.position.y = p.h + (still ? 0 : sin(T * 2.2 + i) * 0.22); });
  }
  function aim() {
    const cp = cos(view.pitch); cam.position.set(view.look.x + sin(view.az) * cp * view.dist, view.look.y + sin(view.pitch) * view.dist, view.look.z + cos(view.az) * cp * view.dist); cam.lookAt(view.look); dome.position.set(cam.position.x, 0, cam.position.z); stars.position.copy(dome.position);
    const want = (inset.top - inset.bottom) / 2; off = want; cam.setViewOffset(W, H, 0, -off, W, H);
  }
  function loop(now) {
    raf = 0; if (!seen || held || document.hidden) { last = 0; return; }
    raf = requestAnimationFrame(loop); const raw = last ? (now - last) / 1000 : 0.016; last = now;
    if (still && need <= 0 && night === nightTo && !show) return;
    step(min(raw, 0.05)); renderer.render(scene, cam); need--;
    // a slower phone gets fewer pixels, then no moving shadows
    if (raw < 0.25) { slow = slow * 0.97 + raw * 0.03; if (++frames > 90 && slow > 0.026) { frames = 0; if (ratio > 1) { ratio = max(1, ratio * 0.75); renderer.setPixelRatio(ratio); resize(); } else if (renderer.shadowMap.autoUpdate) { renderer.shadowMap.autoUpdate = false; } else if (ratio > 0.7) { ratio = 0.7; renderer.setPixelRatio(ratio); resize(); } } }
  }
  const run = () => { if (!raf && seen && !held) { last = 0; need = 3; raf = requestAnimationFrame(loop); } };

  /* ── touch ── */
  let drag = null; const ray = new Raycaster(), mouse = new Vector2();
  function pickAt(cx, cy) {
    const r = canvas.getBoundingClientRect(); mouse.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2); ray.setFromCamera(mouse, cam);
    pins.forEach(p => { p.pinHit.position.copy(p.s.position); p.pinHit.position.y += p.z * 0.65; p.pinHit.scale.setScalar(max(0.01, p.z * 0.36)); p.pinHit.updateMatrixWorld(); }); pets.forEach(p => { p.hit.visible = true; });
    const L = ray.intersectObjects([ground, ...pets.map(p => p.hit), ...pins.map(p => p.hit), ...pins.filter((p, i) => i !== sel).map(p => p.pinHit)], false);
    // a pet standing inside a place's area wins over the place itself
    const wall = L.find(h => h.object === ground), lim = wall ? wall.distance + 1.2 : 1e9, ok = L.filter(h => h.distance <= lim);
    const pet = ok.find(h => h.object.userData.pet && (sel >= 0 || !h.object.userData.pet.found)); if (pet) return { pet: pet.object.userData.pet }; const pl = ok.find(h => h.object.userData.place !== undefined); return pl ? { place: pl.object.userData.place } : null;
  }
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, az: goal.az, id: e.pointerId, moved: false }; });
  window.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { const dx = e.clientX - drag.x; if (!drag.moved && abs(dx) > 8) { drag.moved = true; intro = 0; if (sel >= 0 && opt.onLeave) { api.select(-1, true); } } if (drag.moved) { goal.az = drag.az - dx * (small() ? 0.0085 : 0.005); idleAt = T + 4; run(); need = 3; } } else if (e.pointerType === 'mouse' && e.target === canvas) canvas.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : 'grab'; });
  const drop = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (e.type === 'pointercancel' || d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return; const h = pickAt(e.clientX, e.clientY); touched = true; if (!h) { if (sel >= 0) api.select(-1); return; } if (h.pet) { h.pet.hop = 1.35; need = 90; const fresh = !h.pet.found; h.pet.found = true; if (fresh) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; bit(h.pet.m.position.x, h.pet.m.position.y + 1, h.pet.m.position.z, cos(a) * 3, 3 + random() * 2, sin(a) * 3, i % 2 ? '#ffd23f' : '#ff7ab8', 0.7, 0.9, 6); } opt.onPet(h.pet.id, fresh); } else opt.onPick(PLACES[h.place]); };
  window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) run(); }, { threshold: 0.02 }).observe(host);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); }); new ResizeObserver(() => { resize(); run(); }).observe(host);

  const api = {
    places: PLACES,
    select(i, keep) { if (typeof i !== 'number') i = PLACES.indexOf(i); dive = 0; sel = i; intro = 0; need = 3; if (i >= 0) { goal.az = view.az + wrap(spot(i) - view.az); goal.az = goal.az; going = spot(i) + (wrap(jeep.a - spot(i)) > 0 ? 0.24 : -0.24); if (PLACES[i] === 'space' && lift < 0) lift = 0; } else { idleAt = T + 3; if (!keep) goal.az = view.az; } frameGoal(); if (opt.onSelect) opt.onSelect(i < 0 ? null : PLACES[i]); run(); },
    dive() { dive = 1; run(); }, back() { dive = 0; run(); },
    night(v) { nightTo = v ? 1 : 0; run(); }, hold(v) { held = v; if (!v) run(); }, insets(t, b) { inset = { top: t, bottom: b }; need = 3; run(); },
    fireworks(s) { if (!still) { show = s || 6; run(); } }, gold: goldCar,
    // for tests and for taking the poster picture
    debug: { pets, pins, cam, view, goal, renderer, jump() { for (let i = 0; i < 240; i++) step(0.03); renderer.render(scene, cam); }, info: () => ({ ratio, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, slow }), at: o => { V.copy(o); V.project(cam); const r = canvas.getBoundingClientRect(); return [r.left + (V.x + 1) / 2 * r.width, r.top + (1 - V.y) / 2 * r.height, V.z]; } }
  };
  resize(); light(); jeep.set(jeep.a, 0, 0.016); run();
  return api;
}
