// Inside the tea-towel drawer, seen from the side: folded towels packed to the top, and the pockets hollowed out of
// them. Reads the drawer (cloth.js) every frame. When it's opened light falls in; when it shuts, the whole pile is squeezed.
import * as THREE from 'three';
import { psx } from '../render/ps1/materials.js';
import { canvasTexture, noise2, rng } from '../render/ps1/textures.js';
import { Crowd } from '../render/models/crowd.js';
import { antGeometry, FOOT, WALK_FRAMES } from '../render/models/creatures.js';
import { braced, eggSlots, MOUTH, NH, NW, press, ROOMS } from './cloth.js';
import { ANT, C, hash, KIND, NestView, SICK, X, Y } from './wallview.js';

const W = NW * C, H = NH * C, v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), UP = new THREE.Vector3(0, 1, 0), FRONT = new THREE.Vector3(0, 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
// The towels: a check, a stripe, a plain one with a band, and so on.
const TOWELS = [['#d8d0bc', '#b8443a', 'check'], ['#e6dfcc', '#3f6f9a', 'stripe'], ['#d9b24a', '#f0e2b4', 'band'], ['#e2dcca', '#4f8a5a', 'check'], ['#8fb0b8', '#e8e4d4', 'stripe'], ['#c9694a', '#f0dcc0', 'band']];
const weave = ([a, b, k], i) => canvasTexture(128, 32, (g) => {
  const n = noise2(20 + i), r = rng(i + 5); g.fillStyle = a; g.fillRect(0, 0, 128, 32); g.fillStyle = b;
  if (k === 'check') for (let x = 0; x < 128; x += 16) { g.globalAlpha = 0.75; g.fillRect(x, 0, 6, 32); } else if (k === 'stripe') for (const y of [5, 9, 23]) { g.globalAlpha = 0.9; g.fillRect(0, y, 128, y === 9 ? 5 : 2); } else { g.globalAlpha = 0.9; g.fillRect(0, 12, 128, 8); }
  if (k === 'check') { g.globalAlpha = 0.5; g.fillRect(0, 6, 128, 6); g.fillRect(0, 22, 128, 6); }
  g.globalAlpha = 0.12; g.fillStyle = '#000'; for (let y = 0; y < 32; y += 2) for (let x = (y / 2) % 2; x < 128; x += 2) if (n(x / 7, y / 7) > -0.2) g.fillRect(x, y, 1, 1);
  g.globalAlpha = 0.25; for (let j = 0; j < 9; j++) g.fillRect(r() * 128, r() * 32, 8 + r() * 26, 1); g.globalAlpha = 0.35; g.fillRect(0, 30, 128, 2); g.fillStyle = '#fff'; g.globalAlpha = 0.25; g.fillRect(0, 0, 128, 2); g.globalAlpha = 1;
}, { repeat: [1 / 14, 1 / (C * 0.97)] });
const wood = () => canvasTexture(128, 32, (g) => { const r = rng(9); g.fillStyle = '#a9835a'; g.fillRect(0, 0, 128, 32); for (let i = 0; i < 26; i++) { g.globalAlpha = 0.15 + r() * 0.3; g.fillStyle = i % 2 ? '#7c5a38' : '#c09a6c'; g.fillRect(r() * 90 - 10, r() * 32, 40 + r() * 90, 1 + r() * 1.5); } g.globalAlpha = 1; });
const fluff = () => canvasTexture(64, 64, (g) => { const r = rng(4); g.fillStyle = '#d9d2c2'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 260; i++) { g.strokeStyle = ['#f2ecdd', '#c4bba8', '#e6dfce', '#b9c4c8'][i % 4]; g.globalAlpha = 0.7; g.beginPath(); const x = r() * 64, y = r() * 64; g.arc(x, y, 2 + r() * 5, r() * 6, r() * 6 + 1.6); g.stroke(); } g.globalAlpha = 1; }, { repeat: [1 / 4, 1 / 4] });

export class ClothView extends NestView {
  constructor() {
    super(W, H, '#080605'); const sc = this.scene; this.hemi = new THREE.HemisphereLight('#c8c0d8', '#5a4634', 1.5); this.sun = new THREE.DirectionalLight('#ffe8c8', 1.4); this.sun.position.set(-14, 26, 40); this.top = new THREE.PointLight('#ffe8b0', 0, 60, 1.1); this.top.position.set(W / 2, 7, 9); sc.add(this.hemi, this.sun, this.top);
    const add = (geo, m, x, y, z, p = sc) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), wd = psx({ map: wood() }), dk = psx({ color: '#2a1c12' });
    // The drawer: back, sides, bottom, and the dark of the cupboard over it.
    add(box(W + 4, H + 5, 0.6), dk, W / 2, -H / 2 + 1, -1.4); for (const x of [-1, W + 1]) add(box(2, H + 3, 7), wd, x, -H / 2 + 0.5, 2); add(box(W + 4, 1.6, 7), wd, W / 2, -H - 0.8, 2); this.lid = add(box(W + 8, 2.4, 7), psx({ color: '#6a4a30' }), W / 2, 2.6, 2);
    // The pile. Everything in it is squeezed together.
    this.pile = new THREE.Group(); this.pile.position.y = -H; sc.add(this.pile); this.inner = new THREE.Group(); this.inner.position.y = H; this.pile.add(this.inner); this.slabs = [];
    for (let i = 0; i < NH; i++) { const s = new THREE.Shape(), h = C * 0.97, n = 26, w = W - 0.1, wob = (x, k) => Math.sin(x * 0.9 + i * 2.1 + k) * 0.09 + Math.sin(x * 0.37 + i + k) * 0.08; s.moveTo(0.4, -h / 2); for (let j = 0; j <= n; j++) { const x = 0.4 + (w - 0.8) * j / n; s.lineTo(x, -h / 2 + wob(x, 0)); } s.quadraticCurveTo(w + 0.05, 0, w - 0.4, h / 2 + wob(w, 1)); for (let j = n; j >= 0; j--) { const x = 0.4 + (w - 0.8) * j / n; s.lineTo(x, h / 2 + wob(x, 1)); } s.quadraticCurveTo(-0.05, 0, 0.4, -h / 2);
      const m = add(new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.14, bevelSegments: 2, curveSegments: 3 }), psx({ map: weave(TOWELS[i % TOWELS.length], i) }), 0.05, Y(i + 0.5), -0.6 + (i % 2) * 0.12, this.inner); this.slabs.push(m); }
    // The way in, at the front corner.
    this.hole = add(new THREE.CircleGeometry(0.8, 14), new THREE.MeshBasicMaterial({ color: '#0a0604' }), X(MOUTH.x) - 0.3, Y(MOUTH.y) + 0.05, 1.52, this.inner);
    this.rimM = psx({ map: fluff() }); this.weakM = psx({ map: this.rimM.map, color: '#ff9a80' }); this.darkM = psx({ color: '#4a3226' }); this.warmM = [psx({ color: '#4a3a36' }), psx({ color: '#5e3c2c' }), psx({ color: '#7a4426' })]; this.plan = new THREE.LineBasicMaterial({ color: '#ffe28a', transparent: true, opacity: 0.85 }); this.threadM = psx({ color: '#ffffff', emissive: '#4a4a44' }); this.wantM = new THREE.MeshBasicMaterial({ color: '#ffe28a', transparent: true, opacity: 0.55 });
    this.geoms = {}; this.meshes = new Map(); this.bar = box(0.17, 0.9, 0.17);
    this.ghostM = new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.4, depthWrite: false }); this.ghost = add(box(1, 1, 0.5), this.ghostM, 0, 0, 2.4, this.inner); this.ghost.visible = false; this.ghost.renderOrder = 7; this.near = add(box(1, 1, 0.4), new THREE.MeshBasicMaterial({ color: '#ffb04a', transparent: true, opacity: 0.22, depthWrite: false }), 0, 0, 2.2, this.inner); this.near.visible = false; this.near.renderOrder = 6;
    this.pick_ = new THREE.LineSegments(new THREE.EdgesGeometry(box(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffd34d' })); this.pick_.visible = false; this.inner.add(this.pick_);
    this.dyn = new THREE.Group(); this.inner.add(this.dyn); this.crowd = new Crowd(this.dyn, psx({ vertexColors: true })); this.stuff = new Crowd(this.dyn, psx({})); this.soft = new Crowd(this.dyn, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }));
    this.geo = { egg: new THREE.SphereGeometry(0.42, 8, 6).scale(1.45, 1, 1), lint: new THREE.IcosahedronGeometry(0.5, 1), puff: new THREE.IcosahedronGeometry(1, 1), disc: new THREE.CircleGeometry(1, 14) }; this.sq = 0;
  }
  // One pocket: a fluffy rim round a dark hollow.
  pocket(k) {
    if (this.geoms[k]) return this.geoms[k]; const { w, h } = ROOMS[k], a = w * C / 2 - 0.12, b = h * C / 2 - 0.12, m = 30;
    const loop = (ra, rb, wob, S) => { for (let i = 0; i < m; i++) { const t = i / m * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = 0.6, q = 1 + (hash(i + w * 3) - 0.5) * wob, x = Math.sign(c) * Math.abs(c) ** p * ra * q, y = Math.sign(s) * Math.abs(s) ** p * rb * q; if (i) S.lineTo(x, y); else S.moveTo(x, y); } S.closePath(); return S; };
    const s = loop(a, b, 0.07, new THREE.Shape()), t = Math.min(0.42, a * 0.4); s.holes.push(loop(a - t, b - t, 0.09, new THREE.Path()));
    return (this.geoms[k] = { rim: new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.13, bevelSegments: 2, curveSegments: 1 }), back: new THREE.ShapeGeometry(loop(a - 0.1, b - 0.1, 0, new THREE.Shape())), frame: new THREE.EdgesGeometry(new THREE.PlaneGeometry(w * C - 0.2, h * C - 0.2)), a, b });
  }
  room(d, r) {
    const G = this.pocket(r.k), { w, h } = ROOMS[r.k], g = new THREE.Group(); g.position.set(X(r.x) + w * C / 2, Y(r.y) - h * C / 2, 1.45); const body = new THREE.Group(); g.add(body); const rim = new THREE.Mesh(G.rim, this.rimM), bk = new THREE.Mesh(G.back, r.k === 'nursery' ? this.warmM[press({ rooms: [] }, r) - 1] : this.darkM); bk.position.z = 0.03; body.add(rim, bk); const fr = new THREE.LineSegments(G.frame, this.plan); fr.position.z = 0.5; g.add(fr); const st = new THREE.Group(); g.add(st);
    this.inner.add(g); return { g, body, rim, fr, st, k: r.k, a: G.a, b: G.b, u: 0, n: '' };
  }
  // The stitches round its rim: white crosses, and pale ones where one's still wanted.
  stitches(m, have, want) {
    const key = have + '/' + want; if (m.n === key) return; m.n = key; while (m.st.children.length) m.st.remove(m.st.children[0]); const n = Math.max(have, want);
    for (let i = 0; i < n; i++) for (const sd of [1, -1]) { const x = (i - (n - 1) / 2) * Math.min(1, (m.a * 1.7) / n), mat = i < have ? this.threadM : this.wantM; for (const z of [0.7, -0.7]) { const q = new THREE.Mesh(this.bar, mat); q.position.set(x, sd * (m.b - 0.1), 0.72); q.rotation.z = z; m.st.add(q); } }
  }

  update(s, dt, aspect, insets, ui = {}) {
    this.t += dt; const t = this.t, d = s.drawer || { rooms: [], eggs: [] }, sq = d.squeeze;
    // ---- open: light from above; shut: everything's pressed down ----
    const lit = sq && sq.st === 'open' ? Math.min(1, sq.t * 3) : s.light ? 0.12 : 0; this.lit = lerp(this.lit ?? 0, lit, Math.min(1, dt * 12)); this.top.intensity = 260 * this.lit; this.lid.position.y = lerp(this.lid.position.y, sq && sq.st === 'open' ? 14 : 2.6, Math.min(1, dt * 7)); this.hemi.intensity = 1.35 + 0.5 * this.lit;
    const to = sq && sq.st === 'shut' ? (sq.t < 0.5 ? 0.24 : 0.1) : 0; this.sq = lerp(this.sq, to, Math.min(1, dt * (to > this.sq ? 26 : 6))); const wob = sq && sq.st === 'open' ? Math.sin(t * 9) * 0.012 : 0; this.pile.scale.set(1 + this.sq * 0.06, 1 - this.sq + wob, 1); if (sq && sq.st === 'open') this.pile.position.x = Math.sin(t * 5.3) * 0.12; else this.pile.position.x = 0;
    // ---- pockets ----
    for (const [id, m] of this.meshes) if (!d.rooms.some((r) => r.id === id)) { this.inner.remove(m.g); this.meshes.delete(id); }
    const br = braced(s);
    for (const r of d.rooms) { let m = this.meshes.get(r.id); if (!m) this.meshes.set(r.id, (m = this.room(d, r))); const u = r.done ? 1 : r.got / ROOMS[r.k].cost * 0.85, need = press(d, r); m.u = lerp(m.u, u, Math.min(1, dt * (u < m.u ? 18 : 5))); m.body.visible = m.u > 0.03; m.body.scale.set(0.25 + 0.75 * m.u, Math.max(0.04, m.u), 1); m.fr.visible = !r.done; m.rim.material = r.done && r.k !== 'thread' && r.st + (br.get(r.id) || 0) < need && (ui.card || ui.sel || sq) ? this.weakM : this.rimM; this.stitches(m, r.st, Math.max(r.want, 0)); m.st.visible = r.done; }
    // ---- ants, eggs, lint ----
    this.crowd.begin(); this.stuff.begin(); this.soft.begin(); const fr = Math.floor(t * 12), put = (B, key, geo, x, y, z, sx, sy, sz, c, rz = 0) => { v3.set(x, y, z); q4.setFromAxisAngle(FRONT, rz); B.pushAtScale(key, geo, v3, q4, sx, sy, sz, c); };
    for (const a of s.ants) if (a.state === 'den' && a.n) { const p = a.n, kd = a.kind === 'princess' ? 1.5 : 1, sc = ANT * kd, f = p.m || d.brace ? (fr + a.id) % WALK_FRAMES : -1; v3.set(X(p.x), Y(p.y), 1.62 + FOOT * sc); q4.setFromAxisAngle(UP, Math.atan2(-(p.dy || 0), p.dx || 0.01)).premultiply(qx); this.crowd.pushAtScale('w' + f, antGeometry('worker', f), v3, q4, sc, sc, sc, a.sick > 0 ? SICK : KIND[a.kind] || KIND.runner); put(this.soft, 'sh', this.geo.disc, X(p.x) + 0.12, Y(p.y) - 0.16, 1.56, 0.6 * kd, 0.6 * kd, 1, '#120a08'); if (a.job && !p.m) put(this.stuff, 'lint', this.geo.lint, X(p.x) + (p.dx || 0) * 0.95, Y(p.y) - (p.dy || 0) * 0.95, 2, 0.5, 0.5, 0.5, '#efe9da', t * 5 + a.id); }
    const slots = eggSlots(d), at = new Map(); d.eggs.forEach((e, i) => { const r = slots[i], o = r ? at.get(r.id) || 0 : i; if (r) at.set(r.id, o + 1); const x = r ? X(r.x) + 1.1 + o * 0.95 : X(MOUTH.x) - 2 - o, y = r ? Y(r.y + 2) + 0.95 : Y(MOUTH.y), k = Math.min(1, e.t / 18), sc = 0.75 + 0.4 * k; put(this.stuff, 'egg', this.geo.egg, x, y, 2, sc, sc, sc, k > 0.85 ? '#ffe9b0' : '#f6efdc', 0.5 + Math.sin(t * 2 + i) * (k > 0.8 ? 0.16 : 0.03)); });
    for (let i = 0; i < (d.lint || 0); i++) put(this.stuff, 'lint', this.geo.lint, X(MOUTH.x) - 1.6 - (i % 6) * 0.62 + hash(i) * 0.2, Y(NH) + 0.45 + Math.floor(i / 6) * 0.55, 1.9 + hash(i + 4) * 0.3, 0.8, 0.7, 0.7, i % 3 ? '#e6dfce' : '#c8d0d2', hash(i) * 6);
    for (const p of this.puffs) { p.t += dt; const w = p.t / p.d; put(this.soft, 'p', this.geo.puff, p.x + p.vx * w * 0.5, p.y + p.vy * w * 0.4, 2.8, p.s * (0.5 + w), p.s * (0.5 + w), 0.4, p.c); } this.puffs = this.puffs.filter((p) => p.t < p.d);
    this.crowd.end(); this.stuff.end(); this.soft.end();
    // ---- the pocket being placed, or picked ----
    const g = ui.ghost, show = (m, r, pad, z) => { const R = ROOMS[r.k]; m.position.set(X(r.x) + R.w * C / 2, Y(r.y) - R.h * C / 2, z); m.scale.set(R.w * C + pad, R.h * C + pad, 1); m.visible = true; };
    this.ghost.visible = this.near.visible = false; if (g) { show(this.ghost, g, -0.1, 2.4); show(this.near, g, C * 2 - 0.2, 2.2); this.ghostM.color.set(g.why ? '#ff5a4a' : g.tight ? '#ffc04a' : '#7dff9a'); this.ghostM.opacity = 0.42 + 0.1 * Math.sin(t * 6); }
    const sel = ui.sel && d.rooms.find((r) => r.id === ui.sel); this.pick_.visible = false; if (sel) show(this.pick_, sel, 0.3, 2.2);
    this.frame(dt, aspect, insets);
  }
}
