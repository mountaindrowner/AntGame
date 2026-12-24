// Inside the wall, seen from the side (docs/HOUSE.md section 6): the plaster's rough back, the studs and pipes, and
// the paper chambers hung between them. Reads the nest (nest.js) every frame. One cell is 2 units; cell y runs down.
import * as THREE from 'three';
import { psx, psxBasic } from '../render/ps1/materials.js';
import { canvasTexture, noise2, rng } from '../render/ps1/textures.js';
import { Crowd } from '../render/models/crowd.js';
import { antGeometry, FOOT, WALK_FRAMES } from '../render/models/creatures.js';
import { disposeTree } from '../render/dispose.js';
import { T as TRICK } from './tricks.js';
import { combs, contacts, CRACK, damp, done, fixAt, FLOOR, middle, N, needleTip, NH, NW, ROOMS } from './nest.js';

export const C = 2, ANT = 2.1 / 16, DEEP = 4.2;
export const X = (x) => x * C, Y = (y) => -y * C, hash = (i) => { const q = Math.sin(i * 127.1 + 311.7) * 43758.5453; return q - Math.floor(q); };
const W = NW * C, H = NH * C;
const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), UP = new THREE.Vector3(0, 1, 0), FRONT = new THREE.Vector3(0, 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;

const lath = () => canvasTexture(256, 256, (g) => { const r = rng(3), n = noise2(8); g.fillStyle = '#1c130d'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) { const y = i * 64; g.fillStyle = ['#5a3f28', '#634730', '#553a24', '#5e432b'][i]; g.fillRect(0, y + 3, 256, 44); g.fillStyle = 'rgba(30,16,6,0.4)'; for (let k = 0; k < 14; k++) g.fillRect(r() * 256, y + 5 + r() * 38, 30 + r() * 90, 1 + r()); g.fillStyle = 'rgba(255,220,170,0.09)'; g.fillRect(0, y + 3, 256, 3);
    for (let x = 0; x < 256; x += 3) { const h = 13 + n(x / 14, i * 7) * 9; g.fillStyle = n(x / 5, i) > 0.1 ? '#a89c88' : '#978b78'; g.fillRect(x, y + 55 - h / 2, 3, h); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + 53 + h / 2, 3, 3); } } }, { repeat: [W / 16, H / 16] });
const grain = (a, b) => canvasTexture(64, 256, (g) => { const r = rng(6); g.fillStyle = a; g.fillRect(0, 0, 64, 256); g.fillStyle = b; for (let i = 0; i < 40; i++) { g.globalAlpha = 0.2 + r() * 0.4; g.fillRect(r() * 64, r() * 256, 1 + r() * 2, 40 + r() * 150); } g.globalAlpha = 0.7; for (const [x, y] of [[20, 60], [44, 190]]) { g.beginPath(); g.ellipse(x, y, 5, 9, 0, 0, 7); g.fill(); } g.globalAlpha = 1; });
// Chewed newspaper: pale bands laid one on another, with a word showing here and there.
const carton = (dark) => canvasTexture(128, 128, (g) => { const r = rng(dark ? 12 : 4), T = dark ? ['#5e5646', '#6a6150', '#544c3e'] : ['#c9bd9e', '#b5a888', '#d8cdb0', '#a39677']; g.fillStyle = T[0]; g.fillRect(0, 0, 128, 128); for (let y = -8; y < 136; y += 7) { g.strokeStyle = T[Math.floor(r() * T.length)]; g.lineWidth = 7; g.beginPath(); for (let x = 0; x <= 128; x += 8) g.lineTo(x, y + Math.sin(x / 128 * Math.PI * 4 + y) * 2.5); g.stroke(); g.strokeStyle = 'rgba(50,38,20,0.35)'; g.lineWidth = 1; g.stroke(); } g.fillStyle = dark ? 'rgba(20,16,10,0.5)' : 'rgba(40,34,26,0.55)'; g.font = 'bold 11px serif'; const w = ['GLOW', 'yard', 'ants', 'STRANGE', 'local', 'the', 'odd']; for (let i = 0; i < 9; i++) { g.save(); g.translate(r() * 110, r() * 120); g.rotate((r() - 0.5) * 1.2); g.fillText(w[i % w.length], 0, 0); g.restore(); } }, { repeat: [1 / 9, 1 / 9] });

// What every nest view shares: the side-on camera, dragging, picking a cell, and puffs of dust. `w`, `h` in units.
export class NestView {
  constructor(w, h, bg) {
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(bg); this.camera = new THREE.PerspectiveCamera(32, 1, 1, 400); this.w = w; this.h = h;
    this.cam = { x: w / 2, y: -h / 2, zoom: 1 }; this.t = 0; this.shake = 0; this.puffs = []; this.target = new THREE.Vector3(w / 2, -h / 2, 0); this.ray = new THREE.Raycaster();
  }
  dispose() { disposeTree(this.scene); }
  puff(cx, cy, n, r = 1, c = '#c8bda0') { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 2 + Math.random() * 5; this.puffs.push({ x: X(cx) + Math.cos(a) * r, y: Y(cy) + Math.sin(a) * r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, d: 0.5 + Math.random() * 0.6, s: 0.4 + Math.random() * 0.6, c }); } if (this.puffs.length > 120) this.puffs.splice(0, 40); }
  // The camera: the whole nest if it fits, or drag about.
  frame(dt, aspect, insets) {
    const cam = this.camera, W = this.w, H = this.h, vf = cam.fov * Math.PI / 180, ins = insets || { top: 0, bottom: 0, h: 1 }, free = Math.max(0.35, 1 - (ins.top + ins.bottom) / ins.h), tall = (H + 2.5) / free / this.cam.zoom, D = tall / 2 / Math.tan(vf / 2), wide = tall * aspect, hw = Math.max(0, (W + 3 - wide) / 2), hh = Math.max(0, (H + 2 - tall * free) / 2);
    this.cam.x = Math.max(W / 2 - hw, Math.min(W / 2 + hw, this.cam.x)); this.cam.y = Math.max(-H / 2 - hh, Math.min(-H / 2 + hh, this.cam.y)); const off = (ins.top - ins.bottom) / 2 / ins.h * tall; this.target.lerp(v3.set(this.cam.x, this.cam.y + off, 0), this.camInit ? 1 - Math.exp(-dt * 12) : 1); this.camInit = true; this.per = tall / ins.h;
    cam.aspect = aspect; cam.position.set(this.target.x, this.target.y + D * 0.05, D + 3); cam.lookAt(this.target.x, this.target.y, 1.5); if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.6); cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; } cam.far = D * 2 + 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  drag(dx, dy) { this.cam.x -= dx * this.per; this.cam.y += dy * this.per; }
  // The cell under the pointer (fractional), on the plane through the chambers' fronts.
  pick(nx, ny) { this.ray.setFromCamera({ x: nx, y: ny }, this.camera); const r = this.ray.ray, k = (DEEP - r.origin.z) / r.direction.z; return { x: (r.origin.x + r.direction.x * k) / C, y: -(r.origin.y + r.direction.y * k) / C }; }
  project(x, y) { v3.set(X(x), Y(y), DEEP).project(this.camera); return { x: v3.x, y: v3.y }; }
}

export class WallView extends NestView {
  constructor() {
    super(W, H, '#050406'); const sc = this.scene;
    this.hemi = new THREE.HemisphereLight('#a8b0e0', '#4a3828', 1.5); this.sun = new THREE.DirectionalLight('#ffe6c0', 1.5); this.sun.position.set(-20, 30, 50); sc.add(this.hemi, this.sun);
    const pt = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, i, d, 1.3); l.position.set(x, y, z); sc.add(l); return l; };
    this.pt = { crack: pt('#ffd890', 0, 30, X(CRACK.x), Y(NH) + 2, 4), hot: pt('#ff9a5a', 16, 17, X(8.5), Y(8), 7), hot2: pt('#ff9a5a', 14, 15, X(8.5), Y(2), 7) };
    const add = (geo, m, x, y, z, p = sc) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r, h, n = 14) => new THREE.CylinderGeometry(r, r, h, n);
    add(new THREE.PlaneGeometry(W, H + 8), psx({ map: lath() }), W / 2, -H / 2 + 4, 0);
    const pine = psx({ map: grain('#a8794a', '#7c5530') }), pine2 = psx({ map: grain('#97693e', '#6a4626') });
    for (const x of [0, 12, 23]) add(box(C * 0.96, H + 8, 5), pine, X(x + 0.5), -H / 2 + 4, 2.4);
    { const m = add(box(C * 0.9, X(11), 4.4), pine2, X(6.5), Y(4.5), 2.1); m.rotation.z = Math.PI / 2; for (const x of [1.4, 11.6]) add(cyl(0.22, 0.3, 7).rotateX(Math.PI / 2), psx({ color: '#8a8a90' }), X(x), Y(4.5), 4.4); }
    { const m = add(box(3, W, 5.4), pine, W / 2, Y(NH) - 1.5, 2.4); m.rotation.z = Math.PI / 2; add(box(W + 60, 20, 5), psxBasic({ color: '#0a0806' }), W / 2, Y(NH) - 13, 2.2); }
    // The pipes: copper, warm; and lead-grey, sweating, with a joint that drips.
    const cu = psx({ color: '#b8683a', emissive: '#240a02' }), pb = psx({ color: '#8a96a0' }); add(cyl(0.62, H + 8), cu, X(8.5), -H / 2 + 4, 1.7); for (const y of [1.6, 9.4]) add(box(2, 0.7, 1.2), pb, X(8.5), Y(y), 1.4);
    add(cyl(0.7, H + 8), pb, X(17.5), -H / 2 + 4, 1.7); add(cyl(1.05, 1.5), psx({ color: '#a4aeb6' }), X(17.5), Y(5.2), 1.7); add(cyl(0.95, 0.5), psx({ color: '#6a747c' }), X(17.5), Y(5.8), 1.7);
    { const st = canvasTexture(64, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, 'rgba(30,52,66,0)'); r.addColorStop(0.1, 'rgba(30,52,66,0.75)'); r.addColorStop(1, 'rgba(26,60,60,0.55)'); g.fillStyle = r; g.beginPath(); g.moveTo(32, 0); g.quadraticCurveTo(0, 20, 4, 128); g.lineTo(60, 128); g.quadraticCurveTo(64, 20, 32, 0); g.fill(); g.fillStyle = 'rgba(90,140,90,0.35)'; const q = rng(2); for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(8 + q() * 48, 30 + q() * 96, 1 + q() * 4, 0, 7); g.fill(); } }, { wrap: false }); const m = add(new THREE.PlaneGeometry(X(5), X(9)), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false }), X(17.5), Y(9.5), 0.05); m.renderOrder = 1; }
    { const pts = []; for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(X(13) + i * X(1), Y(2.5) - Math.sin(i / 10 * Math.PI * 2.5) * 0.35, 1.2)); const c = new THREE.CatmullRomCurve3(pts); add(new THREE.TubeGeometry(c, 40, 0.42, 7), psx({ color: '#d8d4c4' }), 0, 0, 0); for (const i of [2, 5, 8]) add(box(0.5, 1.4, 1.6), psx({ color: '#4a4a52' }), pts[i].x, pts[i].y, 1.1); }
    // The crack, with the kitchen's light coming up through it.
    { const s = new THREE.Shape(); s.moveTo(-2, 0); s.lineTo(-1.7, 1.1); s.lineTo(-0.7, 2); s.lineTo(0.2, 1.7); s.lineTo(1.1, 2.3); s.lineTo(1.6, 0.9); s.lineTo(2.1, 0); add(new THREE.ShapeGeometry(s), psxBasic({ color: '#020203' }), X(CRACK.x), Y(NH) - 0.05, 0.12); this.glow = add(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#ffd890', transparent: true, opacity: 0, depthWrite: false }), X(CRACK.x), Y(NH) - 0.05, 0.16);
      const bt = canvasTexture(64, 64, (g) => { g.scale(1, 2); const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.5, 'rgba(255,255,255,0.3)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 32); }, { wrap: false }); this.beam = add(new THREE.PlaneGeometry(13, 11), new THREE.MeshBasicMaterial({ map: bt, color: '#ffd890', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), X(CRACK.x), Y(NH) + 5.4, 0.3); }
    // How far the needle reaches.
    this.zone = add(new THREE.RingGeometry(N.reach * C - 0.18, N.reach * C, 40, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#ff5a3a', transparent: true, opacity: 0, depthWrite: false }), X(CRACK.x), Y(CRACK.y), 4.6); this.zone.renderOrder = 6;
    this.ray0 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#ff4a2a', transparent: true, opacity: 0.5, depthWrite: false })); this.ray0.renderOrder = 6; sc.add(this.ray0);
    this.needle = new THREE.Group(); sc.add(this.needle); { const m = psx({ color: '#d4dae4', emissive: '#30343c' }), L = N.reach * C; add(cyl(0.34, L).rotateZ(Math.PI / 2), m, -L / 2 - 1, 0, 0, this.needle); const t = new THREE.ConeGeometry(0.34, 1.4, 12).rotateZ(-Math.PI / 2); add(t, m, -0.4, 0, 0, this.needle); }
    this.paper = psx({ map: carton() }); this.inside = psx({ map: carton(true) }); this.wet = psx({ map: this.paper.map, color: '#8a9a94' }); this.wetIn = psx({ map: this.inside.map, color: '#8a9a94' }); this.strand = psx({ color: '#8a7c5e' });
    this.plan = new THREE.LineBasicMaterial({ color: '#ffe28a', transparent: true, opacity: 0.8 }); this.geoms = {}; this.meshes = new Map(); this.fallers = [];
    this.ghost = new THREE.Group(); sc.add(this.ghost); this.ghostM = new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.35, depthWrite: false }); this.ghostBox = add(box(1, 1, 1), this.ghostM, 0, 0, 0, this.ghost); this.ghostBox.renderOrder = 7; this.ghost.visible = false;
    this.pick_ = new THREE.LineSegments(new THREE.EdgesGeometry(box(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffd34d' })); this.pick_.visible = false; sc.add(this.pick_);
    this.dyn = new THREE.Group(); sc.add(this.dyn); this.crowd = new Crowd(this.dyn, psx({ vertexColors: true })); this.stuff = new Crowd(this.dyn, psx({})); this.soft = new Crowd(this.dyn, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }));
    this.geo = { cube: box(0.62, 0.62, 0.62), egg: new THREE.SphereGeometry(0.42, 8, 6).scale(1.45, 1, 1), scrap: box(1.1, 0.12, 0.8), puff: new THREE.IcosahedronGeometry(1, 1), drop: new THREE.SphereGeometry(0.3, 8, 6), bead: new THREE.SphereGeometry(1, 14, 9), disc: new THREE.CircleGeometry(1, 14), ring: new THREE.RingGeometry(0.8, 1, 20), pulp: new THREE.DodecahedronGeometry(0.8, 0) };
  }
  // One chamber's shell: an open-fronted paper pod, lumpy and layered.
  shell(k) {
    if (this.geoms[k]) return this.geoms[k]; const { w, h } = ROOMS[k], a = w * C / 2 - 0.06, b = h * C / 2 - 0.06, sd = k.length * 7 + w;
    const loop = (ra, rb, wob, S) => { const m = 34; for (let i = 0; i < m; i++) { const t = i / m * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = 0.42, q = 1 + (hash(i % m + sd) - 0.5) * wob, x = Math.sign(c) * Math.abs(c) ** p * ra * q, y = Math.sign(s) * Math.abs(s) ** p * rb * q; if (i) S.lineTo(x, y); else S.moveTo(x, y); } S.closePath(); return S; };
    const s = loop(a, b, 0.03, new THREE.Shape()); s.holes.push(loop(a - 0.52, b - 0.5, 0.05, new THREE.Path())); const g = new THREE.ExtrudeGeometry(s, { depth: DEEP, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.1, bevelSegments: 1, curveSegments: 2 });
    return (this.geoms[k] = { shell: g, back: new THREE.ShapeGeometry(loop(a - 0.3, b - 0.3, 0, new THREE.Shape())), frame: new THREE.EdgesGeometry(new THREE.BoxGeometry(w * C - 0.2, h * C - 0.2, DEEP)) });
  }
  room(r) {
    const { w, h } = ROOMS[r.k], G = this.shell(r.k), g = new THREE.Group(); g.position.set(X(r.x) + w * C / 2, Y(r.y) - h * C / 2, 0); const wet = damp(r.x + w / 2, r.y + h / 2), body = new THREE.Group(); g.add(body);
    const m = new THREE.Mesh(G.shell, wet ? this.wet : this.paper), bk = new THREE.Mesh(G.back, wet ? this.wetIn : this.inside); m.position.z = 0.1; bk.position.z = 0.14; body.add(m, bk); const fr = new THREE.LineSegments(G.frame, this.plan); fr.position.z = DEEP / 2; g.add(fr);
    // Stalks of paper where it's stuck on.
    for (const [x, y, side, ix, iy] of contacts(r)) if (fixAt(x, y)) for (const z of [0.9, 2.6]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.9, 6), this.strand), cx = X((x + ix + 1) / 2) - g.position.x, cy = Y((y + iy + 1) / 2) - g.position.y; q.position.set(cx + (side === 1 ? 0 : (hash(ix + z) - 0.5) * 0.9), cy + (side === 1 ? (hash(iy + z) - 0.5) * 0.9 : 0), z); if (side === 1) q.rotation.z = Math.PI / 2; body.add(q); }
    this.scene.add(g); return { g, body, fr, k: r.k };
  }
  crash(cx, cy) { for (let i = 0; i < 9; i++) this.fallers.push({ x: X(cx) + (Math.random() - 0.5) * 5, y: Y(cy) + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 7, vy: 3 * Math.random(), r: Math.random() * 6, w: (Math.random() - 0.5) * 12, s: 0.8 + Math.random() * 1.1, t: 0 }); this.puff(cx, cy, 12, 2); }

  // `ui`: { ghost: {k, x, y, why, tight, low} or null, sel: a chamber's id, warn }
  update(s, dt, aspect, insets, ui = {}) {
    this.t += dt; const t = this.t, n = s.nest, v = s.visit, D2 = done;
    // ---- light: the wall's own gloom, and whatever comes in at the crack ----
    const lit = s.light ? 1 : v && v.st === 'coming' ? 0.18 : 0, day = s.phase === 'day' ? 0.75 : s.phase === 'morning' ? 0.6 : s.phase === 'evening' ? 0.35 : 0.06; this.lit = lerp(this.lit ?? 0, Math.max(lit, day), Math.min(1, dt * 10));
    let fl = 1; if (v && v.st === 'in' && Math.hypot(v.x - 8, v.y - 40) < 22) fl = 0.55 + 0.25 * Math.sin(t * 5); const L = this.lit * fl; this.glow.material.opacity = 0.1 + 0.85 * L; this.beam.material.opacity = 0.05 + 0.5 * L; const gc = s.light ? '#ffe2a0' : s.phase === 'evening' ? '#ffb070' : s.phase === 'night' ? '#7a9aff' : '#fff0d0'; this.glow.material.color.set(gc); this.beam.material.color.set(gc); this.pt.crack.color.set(gc); this.pt.crack.intensity = 6 + 70 * L; this.pt.hot.intensity = 16 + 3 * Math.sin(t * 0.8);
    const z1 = n.needle || (v && v.busy === 'needle') ? 0.85 : ui.ghost || ui.warn ? 0.5 : 0; this.zone.material.opacity = lerp(this.zone.material.opacity, z1 * (0.8 + 0.2 * Math.sin(t * 5)), Math.min(1, dt * 7)); this.zone.visible = this.zone.material.opacity > 0.02 && (s.tut.needle || !!ui.ghost);
    // ---- chambers ----
    for (const [id, m] of this.meshes) if (!n.rooms.some((r) => r.id === id && r.k === m.k)) { this.scene.remove(m.g); this.meshes.delete(id); }
    const strain = Math.min(1, n.creakT / N.creak);
    for (const r of n.rooms) { let m = this.meshes.get(r.id); if (!m) this.meshes.set(r.id, (m = this.room(r))); const u = r.done ? 1 : r.got / ROOMS[r.k].cost, h = ROOMS[r.k].h * C; m.u = lerp(m.u ?? u, u, Math.min(1, dt * 5)); m.body.visible = m.u > 0.02; m.fr.visible = !r.done; const up = [0, 1, 2].some((i) => i < ROOMS[r.k].w && fixAt(r.x + i, r.y + ROOMS[r.k].h)) && !fixAt(r.x, r.y - 1) ? -1 : 1; m.body.scale.y = Math.max(0.08, m.u); m.body.position.y = up * (h / 2) * (1 - m.body.scale.y);
      const bad = n.bad && n.bad.includes(r.id); m.g.rotation.z = (bad ? Math.sin(t * 13 + r.id) * 0.012 * (1 + strain * 2) + 0.03 * strain : 0) + (r.torn ? 0.09 : 0); }
    // ---- who and what is in them ----
    this.crowd.begin(); this.stuff.begin(); this.soft.begin(); const fr = Math.floor(t * 14);
    const put = (B, key, geo, x, y, z, sx, sy, sz, c, rz = 0) => { v3.set(x, y, z); q4.setFromAxisAngle(FRONT, rz); B.pushAtScale(key, geo, v3, q4, sx, sy, sz, c); };
    for (const a of s.ants) if (a.state === 'home' && a.n) { const p = a.n, kd = a.kind === 'queen' ? 1.75 : 1, sc = ANT * kd, f = p.m ? (fr + a.id) % WALK_FRAMES : -1; v3.set(X(p.x), Y(p.y), 0.3 + FOOT * sc); q4.setFromAxisAngle(UP, Math.atan2(-(p.dy || 0), p.dx || 0.01)).premultiply(qx); this.crowd.pushAtScale('w' + f, antGeometry('worker', f), v3, q4, sc, sc, sc, a.sick > 0 ? SICK : skin(s, a.kind)); put(this.soft, 'sh', this.geo.disc, X(p.x) + 0.15, Y(p.y) - 0.2, 0.24, 0.62 * kd, 0.62 * kd, 1, '#08060a');
      if (a.job && a.job.has) { const w = a.job.st === 'chew'; put(this.stuff, w ? 'scrap' : 'pulp', w ? this.geo.scrap : this.geo.pulp, X(p.x) + (p.dx || 0) * 0.9, Y(p.y) - (p.dy || 0) * 0.9, 0.8, w ? 0.7 : 0.45, w ? 0.7 : 0.45, w ? 0.7 : 0.45, w ? '#efe9da' : '#b8ab8a', t * (w ? 3 : 0) + a.id); } }
    for (let i = 0; i < n.scrap; i++) { const o = i % 10, y = Math.floor(i / 10); put(this.stuff, 'scrap', this.geo.scrap, X(FLOOR.scrap.x) - 1.8 + (o % 5) * 0.85 + hash(i) * 0.5, Y(NH) + 0.2 + y * 0.5 + (o > 4 ? 0.22 : 0), 1 + (o > 4 ? 1.4 : 0) + hash(i + 9), 1, 1, 1, i % 3 ? '#efe9da' : '#cfc6ae', (hash(i + 3) - 0.5) * 0.9); }
    const heap = (x, y, k, w, c, bad = 0) => { for (let i = 0; i < k; i++) { const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2), o = i - row * (row + 1) / 2, per = Math.max(3, Math.floor(w / 0.7)); put(this.stuff, 'cube', this.geo.cube, x - w / 2 + (i % per + 0.5 + (hash(i + 5) - 0.5) * 0.7) * (w / per), y + 0.32 + Math.floor(i / (per * 2)) * 0.52 + hash(i + 2) * 0.12, 1 + (Math.floor(i / per) % 2) * 1.1 + o * 0.01, 1, 1, 1, i < bad ? '#c8e83a' : c[Math.floor(hash(i * 3 + 1) * c.length)], hash(i) * 1.5); } }, CR = ['#e0a040', '#f4e4c0', '#c88a48', '#e8c060'];
    const caches = D2(n, 'cache'), onFloor = Math.min(N.crumbs, s.crumbs); heap(X(FLOOR.crumbs.x) + 0.4, Y(NH), onFloor, 3.2, CR, s.bad);
    if (s.seal) { const k = 0.5 + 0.5 * s.seal.left / TRICK.seal; for (const [x, y, r] of [[0, 0.7, 1.5], [-1.3, 0.5, 1.1], [1.3, 0.6, 1.2], [0.4, 1.7, 1], [-0.6, 1.5, 0.9]]) put(this.stuff, 'caulk', this.geo.puff, X(CRACK.x) + x * k, Y(NH) + y * k, 0.9, r * k, r * k * 0.85, r * k, '#f4f1ea', x); } caches.forEach((r) => { const m = middle(r); heap(X(m.x), Y(r.y + 2) + 0.55, Math.min(30, Math.round((s.crumbs - onFloor) / caches.length)), 4.6, CR); });
    const nur = D2(n, 'nursery'), flE = N.eggs + (D2(n, 'nook').length ? 2 : 0), queen = D2(n, 'nook')[0]; let i = 0;
    for (const e of s.eggs) { const k = Math.min(1, e.t / 18), sc = 0.8 + 0.45 * k, w = i - (nur.length ? 0 : 99); let x, y; if (w >= 0 && w < nur.length * 4) { const r = nur[w % nur.length], o = Math.floor(w / nur.length); x = X(r.x) + 1.4 + o * 1.05; y = Y(r.y + 2) + 1; } else { const o = nur.length ? i - nur.length * 4 : i; x = queen && o < flE ? X(queen.x) + 1.2 + o * 0.9 : X(FLOOR.eggs.x) + o * 1; y = queen ? Y(queen.y + 2) + 0.95 : Y(NH) + 0.5; } put(this.stuff, 'egg', this.geo.egg, x, y, 2.1, sc, sc, sc, k > 0.85 ? '#ffe9b0' : '#f6efdc', 0.5 + Math.sin(t * 2 + i) * (k > 0.8 ? 0.16 : 0.03)); i++; }
    for (const r of D2(n, 'drip')) { const m = middle(r); put(this.stuff, 'bead', this.geo.bead, X(m.x), Y(m.y) - 0.7, 1.6, 0.95, 0.65 + 0.03 * Math.sin(t * 3), 0.9, '#8ad0f0'); } for (const r of D2(n, 'mill')) { const m = middle(r); for (let j = 0; j < 6; j++) put(this.stuff, 'pulp', this.geo.pulp, X(m.x) - 1.7 + j * 0.68, Y(r.y + 2) + 0.95 + (j % 2) * 0.35, 1.4 + (j % 3) * 0.5, 0.8, 0.7, 0.8, j % 2 ? '#c8bc9c' : '#a89c7c', j); } for (const r of D2(n, 'bolt')) { const m = middle(r); put(this.soft, 'hole', this.geo.disc, X(m.x), Y(m.y), 0.3, 1, 1, 1, '#000000'); put(this.soft, 'hole2', this.geo.ring, X(m.x), Y(m.y), 0.34, 1.15, 1.15, 1, '#58e8d8'); }
    { const u = (t * 0.45) % 1, y = u < 0.35 ? Y(6) - u : Y(6) - 0.35 - ((u - 0.35) / 0.65) ** 2 * (H - 13); put(this.stuff, 'drop', this.geo.drop, X(17.5), y, 2.6, 0.7, u < 0.35 ? 0.4 + u : 1.1, 0.7, '#9ae0ff'); }
    for (const p of this.puffs) { p.t += dt; const w = p.t / p.d; put(this.soft, 'p', this.geo.puff, p.x + p.vx * w * 0.5, p.y + p.vy * w * 0.4, 4.6, p.s * (0.5 + w), p.s * (0.5 + w), 0.4, p.c); } this.puffs = this.puffs.filter((p) => p.t < p.d);
    for (const f of this.fallers) { f.t += dt; f.vy -= 38 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.r += f.w * dt; if (f.y < Y(NH) + 0.3) { f.y = Y(NH) + 0.3; f.vy *= -0.2; f.vx *= 0.7; f.w *= 0.6; } put(this.stuff, 'scrap', this.geo.scrap, f.x, f.y, 4.4, f.s, f.s * 2, f.s, '#b8ab8a', f.r); } this.fallers = this.fallers.filter((f) => f.t < 1.6);
    this.crowd.end(); this.stuff.end(); this.soft.end();
    // ---- the needle ----
    const q = n.needle; this.needle.visible = !!q && q.u > 0.03; this.ray0.visible = !!q && q.st === 'aim'; if (q) { const p = needleTip(q); this.needle.position.set(X(p.x), Y(p.y), 2.6); this.needle.rotation.z = q.a; this.ray0.position.set(X(CRACK.x), Y(CRACK.y), 4.5); this.ray0.rotation.z = q.a; this.ray0.scale.set(N.reach * C, 0.35 + 0.9 * (1 - q.wait / N.aim), 1); this.ray0.material.opacity = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 22)); }
    // ---- the chamber being placed, or picked ----
    const g = ui.ghost; this.ghost.visible = !!g; if (g) { const R = ROOMS[g.k]; this.ghost.position.set(X(g.x) + R.w * C / 2, Y(g.y) - R.h * C / 2, DEEP / 2); this.ghostBox.scale.set(R.w * C - 0.1, R.h * C - 0.1, DEEP); this.ghostM.color.set(g.why ? '#ff5a4a' : g.tight ? '#ffc04a' : '#7dff9a'); this.ghostM.opacity = 0.34 + 0.1 * Math.sin(t * 6); }
    const sel = ui.sel && n.rooms.find((r) => r.id === ui.sel); this.pick_.visible = !!sel; if (sel) { const R = ROOMS[sel.k]; this.pick_.position.set(X(sel.x) + R.w * C / 2, Y(sel.y) - R.h * C / 2, DEEP / 2); this.pick_.scale.set(R.w * C + 0.3, R.h * C + 0.3, DEEP + 0.4); }
    this.frame(dt, aspect, insets); this.combs = combs(s);
  }
}
export const KIND = { runner: '#8a4a2c', chewer: '#c8903a', minder: '#d8b0a0', queen: '#c8603a', princess: '#e0905a', taster: '#9ab04a', biter: '#6a2418' };
// After the moult they're see-through amber; while it lasts, soft and white.
const PALE = { you: '#ffe68a', runner: '#f0b468', chewer: '#ffd488', minder: '#ffeedc', queen: '#ffa868', princess: '#ffc890', taster: '#dce878', biter: '#ff8a58' };
export const skin = (s, kind, base = KIND[kind]) => (s.moult ? '#f4ece0' : s.form ? PALE[kind] || base : base);
export const SICK = '#c4d4a8';
