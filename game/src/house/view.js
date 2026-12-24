// Draws the kitchen from the house sim every frame (tile units: sim x → x, sim y → z). See docs/HOUSE.md, H1.
import { SPOT } from './cloth.js';
import * as THREE from 'three';
import { psx } from '../render/ps1/materials.js';
import { canvasTexture } from '../render/ps1/textures.js';
import { Crowd } from '../render/models/crowd.js';
import { antGeometry, FOOT, WALK_FRAMES } from '../render/models/creatures.js';
import { CAMERA, fitWide } from '../config.js';
import { disposeTree } from '../render/dispose.js';
import { buildKitchen, drawClock } from './kitchen.js';
import { makeFeet, makeHand } from './people.js';
import { CELLAR, DOOR, H, HOME, LAIR, PIECES, W } from './map.js';
import { BACK, T as TRICK } from './tricks.js';
import { has } from './lessons.js';
import { K, LAIR_NIGHT, seen, threat, visAt, you } from './sim.js';
import { F as FIGHT, fighting, M, window_ } from './fight.js';
import { matriarch } from './roach.js';
import { KIND, skin } from './wallview.js';

const ACROSS = 16.5, PITCH = CAMERA.surfacePitch, ANT = 1.7 / 16;
const UP = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), c0 = new THREE.Color(), c1 = new THREE.Color();
const lerp = (a, b, k) => a + (b - a) * k;
// Light by time of day: sky, ground, sun colour, strengths; `lamp` is the ceiling light on top.
const LIGHT = {
  night: { sky: '#6f86d8', gnd: '#1a1e34', h: 0.85, sun: '#a8bcff', s: 0.5, bg: '#05070f' }, morning: { sky: '#ffe8c8', gnd: '#6a5a48', h: 1.5, sun: '#ffd8a0', s: 1.1, bg: '#1c1610' },
  day: { sky: '#f4f4ea', gnd: '#7a7060', h: 1.9, sun: '#fff4da', s: 1.3, bg: '#221c16' }, evening: { sky: '#e8a878', gnd: '#4a3438', h: 1.05, sun: '#ff9a5a', s: 0.8, bg: '#140c0c' },
};
const LAMP = { sky: '#fff2d0', gnd: '#8a7a60', h: 2.1, sun: '#fff0c8', s: 1.35, bg: '#1e1812' };

// A lesson carried home shows over the ant, in its branch's colour.
export const LESSON = { shadow: '#9a8cff', bitter: '#b8e04a', kin: '#ff9ac0', paper: '#f0dcb0', cloth: '#7ad0f0' };

export class HouseView {
  constructor() {
    const sc = (this.scene = new THREE.Scene()); sc.background = new THREE.Color('#05070f');
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
    this.kit = buildKitchen(); sc.add(this.kit.group);
    this.hemi = new THREE.HemisphereLight('#6f86d8', '#1a1e34', 0.8); this.sun = new THREE.DirectionalLight('#a8bcff', 0.5); this.sun.position.set(60, 90, 40); this.sun.target.position.set(40, 0, 50); sc.add(this.hemi, this.sun, this.sun.target);
    const pt = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, i, d, 1.2); l.position.set(x, y, z); sc.add(l); return l; };
    this.pt = { fridge: pt('#ffdf9a', 26, 44, 130, 4, 35), cellar: pt('#5aff6a', 0, 40, CELLAR.x, 4, 9), lair: pt('#4aff5a', 0, 26, LAIR.x + 5, 3, LAIR.y + 1), you: pt('#ffdca0', 6, 15, 0, 5, 0), hall: pt('#ffd890', 0, 50, W - 6, 8, 55) };
    // Where it's safe, in blue; its rim lights up when someone's coming.
    this.shade = new THREE.MeshBasicMaterial({ color: '#060a1c', transparent: true, opacity: 0.4, depthWrite: false });
    this.rim = new THREE.MeshBasicMaterial({ color: '#58e8d8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const flat = (w, d, m, x, z, y) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); q.position.set(x, y, z); q.renderOrder = 2; sc.add(q); return q; };
    this.dimShade = new THREE.MeshBasicMaterial({ color: '#060a1c', transparent: true, opacity: 0.2, depthWrite: false });
    for (const p of PIECES) { for (const r of p.dim || []) flat(r.x1 - r.x0, r.y1 - r.y0, this.dimShade, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.06);
      for (const r of p.shade || []) { const w = r.x1 - r.x0, d = r.y1 - r.y0, cx = (r.x0 + r.x1) / 2, cz = (r.y0 + r.y1) / 2, b = 0.5; flat(w, d, this.shade, cx, cz, 0.06); flat(w, b, this.rim, cx, r.y1, 0.1); if (r.y0 > 4) flat(w, b, this.rim, cx, r.y0, 0.1); flat(b, d, this.rim, r.x0, cz, 0.1); flat(b, d, this.rim, r.x1, cz, 0.1); } }
    this.dyn = new THREE.Group(); sc.add(this.dyn);
    this.crowd = new Crowd(this.dyn, (this.antM = psx({ vertexColors: true })));
    this.marks = new Crowd(this.dyn, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }));
    this.stuff = new Crowd(this.dyn, psx({}));
    this.dust = new Crowd(this.dyn, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false }));
    this.dust2 = new Crowd(this.dyn, new THREE.MeshBasicMaterial({}));
    this.geo = { disc: new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(0.78, 1, 22).rotateX(-Math.PI / 2), puff: new THREE.IcosahedronGeometry(1, 1), cereal: new THREE.TorusGeometry(1.7, 0.72, 7, 14).rotateX(Math.PI / 2), kibble: new THREE.CylinderGeometry(1, 1.05, 1.2, 9), sugar: new THREE.BoxGeometry(0.62, 0.62, 0.62), pea: new THREE.SphereGeometry(1.5, 12, 9), toast: new THREE.DodecahedronGeometry(1.35, 0), pasta: new THREE.TorusGeometry(2, 0.65, 7, 10, Math.PI * 1.1).rotateX(Math.PI / 2), scrap: new THREE.BoxGeometry(1.9, 0.08, 1.3), sponge: new THREE.BoxGeometry(3.6, 1.5, 2.5), vial: new THREE.CylinderGeometry(1.35, 1.35, 5.4, 12).rotateZ(Math.PI / 2), cork: new THREE.CylinderGeometry(1.45, 1.45, 1.2, 12).rotateZ(Math.PI / 2), arc: new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), cap: new THREE.CylinderGeometry(2.3, 2.1, 0.7, 18), gel: new THREE.SphereGeometry(1.8, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), star: new THREE.OctahedronGeometry(0.42, 0), blob: new THREE.IcosahedronGeometry(1, 2), bit: new THREE.DodecahedronGeometry(0.36, 0), egg: new THREE.SphereGeometry(0.42, 8, 6).scale(1.5, 1, 1), chevron: new THREE.ConeGeometry(0.8, 1.6, 4).rotateX(Math.PI) };
    this.people = {}; for (const w of ['slippers', 'professor']) { this.people[w] = makeFeet(w); for (const f of this.people[w]) { f.visible = false; sc.add(f); } }
    this.hand = makeHand(); this.hand.visible = false; sc.add(this.hand);
    this.rod = new THREE.Group(); { const m = psx({ color: '#d4dae4', emissive: '#262a32' }), q = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 14, 10).rotateZ(Math.PI / 2), m), e = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.8, 10).rotateZ(Math.PI / 2), m); q.position.x = -3; e.position.x = -10.9; this.rod.add(q, e); this.rod.visible = false; sc.add(this.rod); }
    const soft = canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.65, 'rgba(0,0,0,0.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, { wrap: false });
    this.shadows = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 4; m.position.y = 0.14; sc.add(m); return m; });
    this.target_ = new THREE.Mesh(this.geo.ring, new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.9, depthWrite: false })); this.target_.renderOrder = 5; sc.add(this.target_);
    // The places they remember: an eye on the floor, and a ring round what they watch.
    const eyeT = canvasTexture(128, 64, (g) => { g.clearRect(0, 0, 128, 64); g.strokeStyle = '#ff7a5a'; g.fillStyle = '#ff7a5a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(8, 32); g.quadraticCurveTo(64, -14, 120, 32); g.quadraticCurveTo(64, 78, 8, 32); g.stroke(); g.beginPath(); g.arc(64, 32, 12, 0, 7); g.fill(); }, { wrap: false });
    this.eyes = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: eyeT, transparent: true, opacity: 0.7, depthWrite: false }), r = new THREE.MeshBasicMaterial({ color: '#ff7a5a', transparent: true, opacity: 0.35, depthWrite: false }), e = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5).rotateX(-Math.PI / 2), m), c = new THREE.Mesh(new THREE.RingGeometry(TRICK.near - 0.45, TRICK.near, 48).rotateX(-Math.PI / 2), r); e.renderOrder = c.renderOrder = 3; g.add(e, c); g.position.y = 0.15; g.visible = false; g.userData = { m, r }; sc.add(g); return g; });
    this.tube = new THREE.Group(); { const m = psx({ color: '#f2f0ea' }), q = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 9, 12).rotateZ(Math.PI / 2), m), e = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4, 10).rotateZ(Math.PI / 2), psx({ color: '#c8453a' })); e.position.x = -6.4; this.tube.add(q, e); this.tube.visible = false; sc.add(this.tube); }
    this.matriarch = matriarch(); sc.add(this.matriarch.group);
    this.lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#ff4a2a', transparent: true, opacity: 0, depthWrite: false })); this.lane.position.y = 0.17; this.lane.renderOrder = 4; this.lane.visible = false; sc.add(this.lane);
    // Once the room is yours: tape over the hall door.
    this.tape = new THREE.Group(); { const m = new THREE.MeshBasicMaterial({ map: canvasTexture(256, 32, (g) => { g.fillStyle = '#ffd34d'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#1a1410'; for (let x = -32; x < 256; x += 48) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 20, 32); g.lineTo(x + 44, 0); g.lineTo(x + 24, 0); g.fill(); } }), side: THREE.DoubleSide }); for (const [y, r] of [[5, 0.09], [9, -0.12], [13, 0.05]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(38, 2.6), m); q.position.set(W - 4, y, 55); q.rotation.set(0, -Math.PI / 2, 0); q.rotateZ(r); this.tape.add(q); } this.tape.visible = false; sc.add(this.tape); }
    this.target = new THREE.Vector3(DOOR.x, 0, DOOR.y - 8); this.zoom = 1; this.shake = 0; this.puffs = []; this.lamp = 0; this.fridgeK = 0; this.cur = null; this.t = 0; this.ray = new THREE.Raycaster(); this.minute = '';
  }
  dispose() { disposeTree(this.scene); }

  puff(x, y, n, r, c = '#cfc6b0') { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 4 + Math.random() * 8; this.puffs.push({ x: x + Math.cos(a) * r, z: y + Math.sin(a) * r * 0.6, vx: Math.cos(a) * v, vz: Math.sin(a) * v, t: 0, d: 0.5 + Math.random() * 0.5, s: 0.7 + Math.random() * 0.9, c }); } if (this.puffs.length > 120) this.puffs.splice(0, 40); }

  update(s, dt, aspect, insets) {
    if (this.form !== (s.form || 0)) { this.form = s.form || 0; this.antM.transparent = this.form > 0; this.antM.opacity = this.form ? 0.74 : 1; this.antM.needsUpdate = true; } this.tape.visible = !!s.fallen;
    this.t += dt; const t = this.t, a = you(s), v = s.visit, K2 = this.kit;
    // ---- light ----
    const ph = LIGHT[s.phase] ? s.phase : 'night', len = K[ph] || 200, next = { night: 'morning', morning: 'day', day: 'evening', evening: 'night' }[ph], u = LIGHT[s.phase] ? Math.max(0, Math.min(1, (s.phaseT - len + 22) / 22)) : 0;
    const L = LIGHT[ph], N = LIGHT[next]; let want = s.light ? 1 : 0;
    if (s.light && v && v.st === 'in' && v.t < 0.5) want = v.t < 0.09 ? 0.7 : v.t < 0.2 ? 0.1 : v.t < 0.28 ? 0.8 : v.t < 0.36 ? 0.3 : 1; // the tube flickers on
    this.lamp = s.light ? want : Math.max(0, this.lamp - dt * 5); const k = this.lamp;
    const mix = (out, key) => out.copy(c0.set(L[key]).lerp(c1.set(N[key]), u)).lerp(c1.set(LAMP[key]), k), num = (key) => lerp(lerp(L[key], N[key], u), Math.max(LAMP[key], L[key]), k);
    mix(this.hemi.color, 'sky'); mix(this.hemi.groundColor, 'gnd'); mix(this.sun.color, 'sun'); mix(this.scene.background, 'bg'); this.hemi.intensity = num('h'); this.sun.intensity = num('s');
    const dark = (ph === 'night' ? 1 - u : next === 'night' ? u : 0) * (1 - k);
    this.dark = dark;
    this.fridgeK = lerp(this.fridgeK, v && v.busy === 'fridge' && v.wait > 0 ? 3 : 1, Math.min(1, dt * 6));
    this.pt.fridge.intensity = 26 * (0.25 + 0.75 * dark) * this.fridgeK; K2.strips.fridge.material.opacity = Math.min(1, 0.55 * dark * this.fridgeK + (this.fridgeK - 1) * 0.3);
    this.pt.cellar.intensity = (18 + 5 * Math.sin(t * 1.7)) * dark; K2.strips.cellar.material.opacity = (0.5 + 0.1 * Math.sin(t * 1.7)) * dark; K2.strips.oven.material.opacity = 0.35 * dark; K2.strips.moon.material.opacity = 0.2 * dark;
    const B = s.boss, fight = fighting(s), lair = B.st === 'dead' ? 0.3 : fight || (s.nightN >= LAIR_NIGHT && s.phase === 'night') ? 1 : 0.35; this.pt.lair.intensity = 30 * lair * (0.8 + 0.2 * Math.sin(t * 2.2));
    const inD = a && a.state !== 'dead' ? a : null; this.pt.you.intensity = inD ? 4 + 10 * dark : 0; if (inD) this.pt.you.position.set(inD.x, 4.5, inD.y + 1);
    // Footsteps: light under the hall door, or the basement's green brightening.
    const com = v && v.st === 'coming' ? Math.min(1, v.t / v.warn) : 0, hall = v && v.from.x > 165 && v.from.y > 30; const lit = com > 0 ? 0.35 + 0.65 * com * (0.8 + 0.2 * Math.sin(t * 9)) : 0;
    K2.strips.hall.material.opacity = hall ? lit : 0; this.pt.hall.intensity = hall ? lit * 60 : 0; if (com && !hall) { K2.strips.cellar.material.opacity = 0.6 + 0.4 * lit; this.pt.cellar.intensity = 30 + 50 * lit; }
    // The back door: light under it until the draught stopper goes down.
    const shut = s.phase === 'enter' ? Math.max(0, Math.min(1, (s.phaseT - 4.7) / 0.7)) : 1; K2.strips.back.material.opacity = 0.8 * (1 - shut); K2.stopper.visible = shut > 0; K2.stopper.position.x = DOOR.x + 42 * (1 - shut) ** 2;
    { const m = clockText(s); if (m !== this.minute) { this.minute = m; drawClock(K2.clockT, m); } }
    // ---- where's safe ----
    const alarm = v ? 1 : s.scatter ? 0.7 : 0; this.rim.opacity = lerp(this.rim.opacity, alarm * (0.45 + 0.25 * Math.sin(t * 6)), Math.min(1, dt * 6)); this.shade.opacity = lerp(this.shade.opacity, 0.34 + 0.24 * k, 0.2); this.dimShade.opacity = 0.12 + 0.14 * k;
    // ---- furniture fades while you're under or behind it ----
    for (const q of Object.values(K2.lids)) { const r = q.r, high = q.kind === 'table' || q.kind === 'chair' ? 34 : q.kind === 'radiator' ? 30 : q.kind === 'towel' || q.kind === 'paper' ? 0.5 : 3, f = this.focus || a, wide = q.kind === 'table' || q.kind === 'chair' ? 9 : 4, hid = f && f.x > r.x0 - wide && f.x < r.x1 + wide && f.y < r.y1 + (q.kind === 'table' || q.kind === 'chair' ? 2 : 0) && f.y > r.y0 - high;
      q.k = lerp(q.k, hid ? (q.kind === 'towel' || q.kind === 'paper' ? 0.42 : 0.13) : 1, Math.min(1, dt * 7)); for (const m of q.mats) { m.opacity = q.k; m.depthWrite = q.k > 0.9; } q.group.visible = q.k > 0.02; }

    // ---- ants, food, trails ----
    this.crowd.begin(); this.marks.begin(); this.stuff.begin(); this.dust.begin(); this.dust2.begin(); const fr = Math.floor(t * 14), see = v && v.st === 'in';
    const put = (B, key, geo, x, y, z, sx, sy, sz, c, ry = 0) => { v3.set(x, y, z); q4.setFromAxisAngle(UP, ry); B.pushAtScale(key, geo, v3, q4, sx, sy, sz, c); };
    for (const T of s.trails) for (let i = 0; i < T.pts.length; i++) { const p = T.pts[i]; put(this.marks, 'dot', this.geo.disc, p[0], 0.12, p[1], 0.3, 1, 0.3, p[2] ? (visAt(p[0], p[1]) === 0 ? '#4ac8b8' : '#9be86e') : '#8a2a22'); }
    if (s.rec) for (const p of s.rec.pts) put(this.marks, 'dot', this.geo.disc, p[0], 0.12, p[1], 0.28, 1, 0.28, '#ffe28a');
    const ant = (b) => {
      const kd = b.kind === 'queen' ? 1.75 : b.kind === 'princess' ? 1.45 : b.kind === 'you' ? 1.12 : 1, sc = ANT * kd, ry = Math.atan2(-b.dy, b.dx);
      if (b.state === 'dead') { put(this.crowd, 'd', antGeometry('worker', -1), b.x, 0.16, b.y, sc * 1.2, sc * 0.12, sc * 1.25, '#1a100c', ry + b.id); return; }
      const f = b.moved ? (fr + b.id) % WALK_FRAMES : -1, vis = seen(s, b), low = s.flat ? 0.34 : 1, wide = s.flat ? 1.25 : 1;
      put(this.crowd, 'w' + f, antGeometry('worker', f), b.x, FOOT * sc * low, b.y, sc * wide, sc * low, sc * wide, b.state === 'lost' ? '#7a8494' : skin(s, b.kind, b.kind === 'you' ? '#ffb347' : KIND[b.kind]), ry + (b.stun > 0 ? Math.sin(t * 30 + b.id) * 0.4 : 0));
      if (s.form) put(this.dust2, 'thr', this.geo.blob, b.x - b.dx * 0.42 * kd, 0.52 * kd * low, b.y - b.dy * 0.42 * kd, 0.34 * kd, 0.1, 0.1 * kd, '#6aff7a', ry); // what the vial left in them
      put(this.marks, 'sh', this.geo.disc, b.x, 0.08, b.y, 0.62 * kd, 1, 0.4 * kd, '#0a0a10', ry);
      if (b.carry) put(this.stuff, 'bit', this.geo.bit, b.x + b.dx * 0.75, 0.5, b.y + b.dy * 0.75, 1, 1, 1, FOODC[b.carry] || '#d8a24a', b.id);
      if (b.les) put(this.dust2, 'star', this.geo.star, b.x, 1.9 + Math.sin(t * 5 + b.id) * 0.2, b.y - 0.3, 1, 1.35, 1, LESSON[b.les], t * 3 + b.id);
      if (see && vis > 0 && b.kind !== 'you') put(this.marks, 'seen', this.geo.ring, b.x, 0.13, b.y, 1, 1, 1, vis > 0.6 ? '#ff5a3a' : '#e8a03a');
    };
    for (const b of s.ants) if (b.state !== 'home' && b.state !== 'den') ant(b);
    if (inD) { const vis = seen(s, inD), r = 1.25 + 0.08 * Math.sin(t * 5); put(this.marks, 'you', this.geo.ring, inD.x, 0.16, inD.y, r, 1, r, vis === 0 ? '#58e8d8' : see ? (Math.sin(t * 18) > 0 ? '#ff4a2a' : '#ffb04a') : '#ffd34d'); }
    // Something's about to land: a ring closes on you, and turns gold when it's time to sting.
    { const T = inD && threat(s), L = this.lane; if (T) { const w = window_(s), now = T.left <= w, r = 1.9 + 4.6 * Math.max(0, T.left - w) / Math.max(0.1, T.of - w); put(this.marks, now ? 'you' : 'arc', now ? this.geo.ring : this.geo.arc, inD.x, 0.2, inD.y, now ? 2.3 + 0.25 * Math.sin(t * 30) : r, 1, now ? 2.3 + 0.25 * Math.sin(t * 30) : r, now ? '#ffe04a' : '#ffffff', 0); if (!now) put(this.marks, 'arc', this.geo.arc, inD.x, 0.19, inD.y, 1.9, 1, 1.9, '#ffd34d', 0); }
      L.visible = fight && (B.st === 'aim' || B.st === 'charge'); if (L.visible) { L.position.x = B.x; L.position.z = B.y; L.rotation.y = -B.yaw; L.scale.set(24, 1, M.lane * 2); L.material.opacity = B.st === 'charge' ? 0.5 : 0.14 + 0.3 * Math.min(1, B.t / M.aim); } }
    if (s.flat) put(this.marks, 'arc', this.geo.arc, inD ? inD.x : 0, 0.2, inD ? inD.y : 0, 1.4 + 3 * (1 - s.flat.t / FIGHT.flat), 1, 1.4 + 3 * (1 - s.flat.t / FIGHT.flat), '#6aff7a', 0);
    for (const f of s.foods) drawFood(this, put, f, s, t);
    if (inD && !inD.carry && s.settled) for (const f of s.foods) if (Math.hypot(f.x - inD.x, f.y - inD.y) < K.reach + 1.4) put(this.stuff, 'chev', this.geo.chevron, f.x, 5 + Math.sin(t * 5) * 0.4, f.y, 1, 1, 1, f.type === 'syrup' ? '#ff6a4a' : f.type === 'glow' ? '#6aff7a' : '#ffd34d', t * 2);
    if (!s.settled && s.phase === 'cross' || (a && a.carry)) put(this.stuff, 'chev', this.geo.chevron, HOME.x + 1, 8.5 + Math.sin(t * 5) * 0.5, HOME.y, 1.5, 1.5, 1.5, '#ffd34d', t * 2);
    if (s.ants.some((b) => b.bud && b.kind === 'princess')) put(this.stuff, 'chev', this.geo.chevron, SPOT.x, 9 + Math.sin(t * 5) * 0.5, SPOT.y + 4, 1.5, 1.5, 1.5, '#ffd34d', t * 2);
    { const q = s.drawer && s.drawer.squeeze, w = q && q.st === 'open' ? 9 : 0; this.slide = lerp(this.slide || 0, w, Math.min(1, dt * (w ? 5 : 22))); for (const m of K2.towelDrawer) m.position.z = m.userData.z + this.slide; }
    this.eyes.forEach((g, i) => { const q = s.seenAt[i]; g.visible = !!q; if (q) { const o = Math.min(1, q.n / 1.5); g.position.x = q.x; g.position.z = q.y; g.userData.m.opacity = 0.35 + 0.4 * o; g.userData.r.opacity = (0.16 + 0.2 * o) * (v ? 1.4 : 1); } });
    if (s.seal) { const k = 0.55 + 0.45 * s.seal.left / TRICK.seal; for (const [y, z, r] of [[0.9, 0, 1.5], [1.9, 0.5, 1.2], [0.7, 1.4, 1.1], [0.8, -1.4, 1.2], [2.6, -0.3, 0.8]]) put(this.stuff, 'blob', this.geo.blob, HOME.x - 0.7, y * k, HOME.y + z * k, r * k * 0.8, r * k, r * k, '#f4f1ea'); }
    if (has(s, 'door')) put(this.marks, 'hole', this.geo.disc, BACK.x - 1.6, 0.14, BACK.y, 1, 1, 1.2, '#050305');
    for (const p of this.puffs) { p.t += dt; const w = p.t / p.d; put(this.dust, 'p', this.geo.puff, p.x + p.vx * w * 0.6, 0.4 + w * 1.6, p.z + p.vz * w * 0.6, p.s * (0.5 + w), p.s * (0.5 + w) * 0.6, p.s * (0.5 + w), p.c); } this.puffs = this.puffs.filter((p) => p.t < p.d);
    this.crowd.end(); this.marks.end(); this.stuff.end(); this.dust.end(); this.dust2.end();
    this.target_.visible = s.tx != null; if (s.tx != null) { this.target_.position.set(s.tx, 0.18, s.ty); this.target_.scale.setScalar(0.75 + 0.15 * Math.sin(t * 9)); }

    // ---- people ----
    for (const [w, feet] of Object.entries(this.people)) feet.forEach((f, i) => { const on = v && v.st === 'in' && v.who === w && v.feet; f.visible = !!on; if (on) { const q = v.feet[i]; f.position.set(q.x, q.h, q.y); f.rotation.y = -q.yaw; f.rotation.z = v.swing && v.swing.k === i ? Math.sin(v.swing.u * Math.PI) * 0.2 : v.busy === 'sit' && v.wait > 0 && i ? Math.max(0, Math.sin(t * 5)) * 0.12 : 0; } });
    // While someone sits, their legs go see-through: your crew is behind them.
    { const sit = !!(v && v.busy === 'sit' && v.wait > 0); if (sit !== !!this.sat) { this.sat = sit; for (const f of Object.values(this.people).flat()) f.traverse((q) => { if (q.material) { q.material.transparent = sit; q.material.opacity = sit ? 0.3 : 1; q.material.depthWrite = !sit; q.material.needsUpdate = true; } }); } }
    const sh = (i, x, z, sx, sz, ry, o) => { const m = this.shadows[i]; m.position.x = x; m.position.z = z; m.scale.set(sx, 1, sz); m.rotation.y = ry; m.material.opacity = o; };
    [0, 1].forEach((i) => { const q = v && v.st === 'in' && v.feet && v.feet[i], st = v && v.stomp && v.stomp.k === i ? v.stomp : null; if (!q) return sh(i, 0, 0, 1, 1, 0, 0);
      if (st && st.st !== 'down') { const g = st.st === 'fall' ? 1 : Math.min(1, st.t / K.stompWarn); sh(i, st.x, st.y, lerp(7, K.footL * 1.35, g), lerp(3, K.footW * 1.5, g), -st.yaw, 0.35 + 0.5 * g); }
      else if (v.swing && v.swing.k === i) sh(i, v.swing.tx, v.swing.ty, K.footL * 1.25, K.footW * 1.4, -v.swing.tyaw, 0.25 + 0.4 * v.swing.u); else sh(i, q.x, q.y, K.footL * 1.2, K.footW * 1.35, -q.yaw, 0.55); });
    const h = v && v.hand; this.hand.visible = !!h; this.hand.userData.pad.visible = !(h && h.bait); if (h) { const w = h.st === 'wipe' ? Math.sin(t * 22) * 0.9 : 0; this.hand.position.set(h.x + w, h.h, h.y); this.hand.rotation.y = -0.5 + w * 0.1; sh(2, h.x, h.y, 7.5, 6, 0, 0.6 * (1 - h.h / 26)); } else sh(2, 0, 0, 1, 1, 0, 0);
    // The knitting needle, in at the crack.
    const nq = s.nest.needle, nd = v && v.busy === 'needle' && v.wait > 0; this.rod.visible = !!nd; if (nd) { const u = nq ? nq.u : 0, hx = HOME.x + 10.5 - u * 5; this.rod.position.set(hx, 1.6, HOME.y); this.rod.rotation.y = nq ? (nq.a - Math.PI / 2) * 0.25 : 0; this.hand.visible = true; this.hand.position.set(hx + 2, 0.4, HOME.y); this.hand.rotation.y = -0.2; sh(2, hx + 2, HOME.y, 7.5, 6, 0, 0.6); }
    const ck = v && v.busy === 'caulk' && v.wait > 0; this.tube.visible = !!ck; if (ck) { const x = HOME.x + 9.5, z = HOME.y + Math.sin(t * 2.4) * 1.3; this.tube.position.set(x, 2.4, z); this.hand.visible = true; this.hand.userData.pad.visible = false; this.hand.position.set(x + 2, 1, z); this.hand.rotation.y = -0.2; sh(2, x + 2, z, 7.5, 6, 0, 0.6); }
    this.matriarch.pose(t, dt, B, lair);

    // ---- camera ----
    let fx = inD ? inD.x : this.target.x, fz = inD ? inD.y : this.target.z, zoom = this.zoom; this.focus = null;
    if (s.phase === 'enter') { fx = DOOR.x; fz = H - 9; zoom = 1.45 - 0.45 * Math.min(1, s.phaseT / 6); }
    if (fight && inD) { const near = B.st === 'wake' ? 0.8 : 0.42; fx = lerp(fx, B.x, near); fz = lerp(fz, B.y, near); this.fz = lerp(this.fz || 1, B.st === 'wake' ? 1.15 : 0.74, 1 - Math.exp(-dt * 3)); } else this.fz = lerp(this.fz || 1, 1, 1 - Math.exp(-dt * 3)); zoom *= this.fz;
    const vf = this.camera.fov * Math.PI / 180, across = (aspect < 0.8 ? 20 : ACROSS) * fitWide(aspect) ** 0.9 / zoom, D = across / 2 / (Math.tan(vf / 2) * aspect), viewH = across / aspect / Math.sin(PITCH), shift = insets ? (insets.top - insets.bottom) / 2 / insets.h * viewH : 0;
    fz -= shift; this.target.lerp(v3.set(fx, 0, fz), this.camInit ? 1 - Math.exp(-dt * (fight ? 4 : 9)) : 1); this.camInit = true;
    const cam = this.camera; cam.aspect = aspect; cam.position.set(this.target.x, Math.sin(PITCH) * D, this.target.z + Math.cos(PITCH) * D); cam.lookAt(this.target); this.D = D;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.6); const z = this.shake * 1.1; cam.position.x += (Math.random() - 0.5) * z; cam.position.y += (Math.random() - 0.5) * z; }
    cam.far = D * 3 + 90; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  pick(nx, ny) { this.ray.setFromCamera({ x: nx, y: ny }, this.camera); const r = this.ray.ray, k = -r.origin.y / r.direction.y; return k > 0 ? { x: r.origin.x + r.direction.x * k, y: r.origin.z + r.direction.z * k } : null; }
  project(x, y, h = 0) { v3.set(x, h, y).project(this.camera); return { x: v3.x, y: v3.y, behind: v3.z > 1 }; }
}

export function clockText(s) { const len = K[s.phase] || 1, a = { night: [22.5, 30.5], morning: [30.5, 33], day: [33, 41.5], evening: [41.5, 46.5] }[s.phase] || [22.3, 22.4], h = a[0] + (a[1] - a[0]) * Math.min(1, s.phaseT / len), m = Math.floor(((h % 1) * 60) / 5) * 5; return `${((Math.floor(h) + 11) % 12) + 1}:${String(m).padStart(2, '0')}`; }

const FOODC = { cereal: '#e0a040', kibble: '#9a6034', sugar: '#fffaf0', pea: '#7ac84a', toast: '#c88a48', pasta: '#f0dc98', scrap: '#efe9da', syrup: '#c8d83a', sponge: '#ffd84a', glow: '#63ff6e' };
function drawFood(V, put, f, s, t) {
  const c = FOODC[f.type], G = V.geo, k = 0.55 + 0.45 * Math.min(1, f.amt / f.max), fall = f.fellT != null ? Math.max(0, 1 - (s.t - f.fellT) / 0.5) : 0, y = fall * 24;
  if (f.type === 'syrup') { put(V.stuff, 'cap', G.cap, f.x, 0.35, f.y, 1, 1, 1, '#c84a3a'); put(V.stuff, 'gel', G.gel, f.x, 0.6, f.y, 1, 0.25 + 0.5 * k, 1, Math.sin(t * 3) > 0.6 ? '#e4f06a' : c); }
  else if (f.type === 'glow') { put(V.dust2, 'vial', G.vial, f.x, 1.35, f.y, 1, 1, 1, Math.sin(t * 4) > 0 ? '#63ff6e' : '#8aff90', -Math.PI / 2); put(V.stuff, 'cork', G.cork, f.x, 1.35, f.y + 3.2, 1, 1, 1, '#3a3a40', -Math.PI / 2); return; } else if (f.type === 'sponge') put(V.stuff, 'sponge', G.sponge, f.x, 0.75 * k + y, f.y, 0.6 + 0.4 * k, k, 1, c, f.id);
  else if (f.type === 'sugar') { for (let i = 0; i < f.amt; i++) { const a = i * 2.4, r = Math.sqrt(i) * 0.75; put(V.stuff, 'sugar', G.sugar, f.x + Math.cos(a) * r, 0.32 + y, f.y + Math.sin(a) * r, 1, 1, 1, i % 3 ? c : '#e8eef4', i); } }
  else if (f.type === 'toast') { const n = Math.ceil(f.amt / 3); for (let i = 0; i < n; i++) put(V.stuff, 'toast', G.toast, f.x + Math.cos(i * 2.1) * (i ? 1.8 : 0), 0.8 + y, f.y + Math.sin(i * 2.1) * (i ? 1.5 : 0), i ? 0.6 : 1, i ? 0.5 : 0.75, i ? 0.6 : 0.9, i % 2 ? '#a86a30' : c, i * 1.7); }
  else if (f.type === 'scrap') { const n = Math.min(12, Math.ceil(f.amt / 3) + 1); for (let i = 0; i < n; i++) { const a = i * 2.4, r = Math.sqrt(i) * 0.8; put(V.stuff, 'scrap', G.scrap, f.x + Math.cos(a) * r, 0.12 + i * 0.05 + y, f.y + Math.sin(a) * r * 0.8, 1, 1, 1, i % 3 ? c : '#cfc6ae', i * 1.9); } }
  else put(V.stuff, f.type, G[f.type], f.x, { cereal: 0.72, kibble: 0.6, pea: 1.5, pasta: 0.65 }[f.type] * k + y, f.y, k, k, k, c, f.id);
  put(V.marks, 'fs', G.disc, f.x, 0.09, f.y, 2.1 * k, 1, 1.7 * k, '#14100c');
}
