// The kitchen as you see it (tile units; y up). Built once. Furniture you can walk under is a `lid`: it fades out
// while your ant is beneath or behind it. What's where comes from map.js.
import * as THREE from 'three';
import { psx, psxBasic } from '../render/ps1/materials.js';
import { canvasTexture, noise2, rng } from '../render/ps1/textures.js';
import { BLOCKS, CELLAR, DOOR, H, HALL, HOME, PIECES, W } from './map.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const tex = (w, h, draw, repeat, wrap = true) => canvasTexture(w, h, draw, { repeat, wrap });

// Lino: big checks, scuffed, with a darker line between tiles.
function lino() {
  const t = tex(256, 256, (g) => {
    const n = noise2(5), r = rng(9);
    for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 2) {
      const odd = (x < 128) !== (y < 128), k = n(x / 22, y / 22) * 7 + n(x / 5, y / 5) * 4 + (r() - 0.5) * 5, c = odd ? [116, 150, 142] : [222, 210, 180];
      g.fillStyle = `rgb(${c.map((v) => Math.round(v + k)).join(',')})`; g.fillRect(x, y, 2, 2);
    }
    g.fillStyle = 'rgba(70,60,45,0.55)'; for (const q of [0, 127]) { g.fillRect(q, 0, 2, 256); g.fillRect(0, q, 256, 2); }
    g.strokeStyle = 'rgba(80,70,60,0.18)'; for (let i = 0; i < 16; i++) { g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + r() * 40 - 20, y + r() * 40 - 20, x + r() * 70 - 35, y + r() * 70 - 35); g.stroke(); }
  }, [W / 28, H / 28]);
  t.anisotropy = 4; return t;
}
const wallpaper = () => tex(128, 128, (g) => { g.fillStyle = '#c9b98f'; g.fillRect(0, 0, 128, 128); for (let x = 0; x < 128; x += 32) { g.fillStyle = '#bda97a'; g.fillRect(x, 0, 14, 128); } g.fillStyle = '#a5603c'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 32 + 23, y = j * 32 + (i % 2) * 16; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = '#6a7f4a'; g.fillRect(x - 1, y + 4, 2, 9); g.fillStyle = '#a5603c'; } }, [16, 6]);
const planks = (a, b) => tex(128, 128, (g) => { const r = rng(4); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, i * 32, 128, 32); g.fillStyle = 'rgba(40,20,8,0.25)'; for (let k = 0; k < 12; k++) g.fillRect(r() * 128, i * 32 + r() * 32, 20 + r() * 50, 1); g.fillStyle = 'rgba(30,14,4,0.6)'; g.fillRect(0, i * 32, 128, 2); } }, [1, 1]);

export function buildKitchen() {
  const g = new THREE.Group(), lids = {};
  const mat = (o) => psx(o), add = (geo, m, x, y, z, p = g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; };
  // Each piece's fading parts share materials of their own.
  const lid = (key) => { const P = PIECES.find((p) => p.key === key), G = new THREE.Group(); g.add(G); const mats = []; lids[key] = { group: G, mats, r: P.r, kind: P.kind, k: 1 };
    return { r: P.r, G, m: (o) => { const m = psx({ transparent: true, ...o }); mats.push(m); return m; }, b: (o) => { const m = psxBasic({ transparent: true, ...o }); mats.push(m); return m; }, add: (geo, m, x, y, z) => add(geo, m, x, y, z, G) }; };

  // ---- the room ----
  const floor = add(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), mat({ map: lino() }), W / 2, 0, H / 2);
  floor.receiveShadow = false;
  const wallM = mat({ map: wallpaper() }), wood = mat({ color: '#e6dcc4' }), dark = mat({ color: '#15100c' });
  add(new THREE.PlaneGeometry(W + 40, 80), wallM, W / 2, 40, -0.1);
  const side = (x, ry) => { const m = add(new THREE.PlaneGeometry(H, 80), wallM, x, 40, H / 2); m.rotation.y = ry; };
  side(-0.1, Math.PI / 2); side(W + 0.1, -Math.PI / 2);
  // Skirting boards, with the crack in the west one.
  const skirt = (x0, z0, x1, z1) => { const w = Math.max(0.9, x1 - x0), d = Math.max(0.9, z1 - z0), m = add(box(w, 5, d), wood, (x0 + x1) / 2, 2.5, (z0 + z1) / 2); add(box(w + 0.2, 0.7, d + 0.2), mat({ color: '#cfc3a6' }), m.position.x, 5, m.position.z); };
  skirt(0, -0.6, W, 0.3); skirt(-0.6, 0, 0.3, HOME.y - 1.7); skirt(-0.6, HOME.y + 1.5, 0.3, H); skirt(W - 0.3, 0, W + 0.6, HALL.y - 13); skirt(W - 0.3, HALL.y + 13, W + 0.6, H);
  // The south wall is cut away low, so you can see in: a cream lip with its skirting.
  for (const [a, b] of [[0, DOOR.x - 13], [DOOR.x + 13, W]]) { add(box(b - a, 2.2, 1.6), wood, (a + b) / 2, 1.1, H + 0.6); add(box(b - a, 0.3, 26), dark, (a + b) / 2, 1.9, H + 14); }
  add(box(26, 0.3, 26), dark, DOOR.x, 0.2, H + 15);
  // The crack: splintered dark, with the hollow of the wall behind it.
  { const sh = new THREE.Shape(); [[-1.9, 0], [-1.2, 2.1], [-1.5, 3], [-0.4, 4.4], [0.1, 6.2], [0.5, 4.1], [1.3, 3.1], [1.1, 1.8], [1.8, 0]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); const m = add(new THREE.ShapeGeometry(sh), psxBasic({ color: '#0a0705' }), 0.42, 0, HOME.y); m.rotation.y = Math.PI / 2;
    add(new THREE.CircleGeometry(2.6, 14, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), psxBasic({ color: '#0a0705', transparent: true, opacity: 0.5, depthWrite: false }), 0.3, 0.04, HOME.y);
    for (const [y, z, r] of [[1.3, 1.8, 0.5], [2.6, -1.7, -0.6], [0.8, -1.9, 0.3]]) { const c = add(box(0.35, 1.5, 0.4), wood, 0.7, y, HOME.y + z); c.rotation.x = r; } }

  // ---- cabinets, cooker, fridge ----
  const teal = '#4f8f8a', tealD = '#3d736f';
  const towelDrawer = []; // (the one with the tea towels in: it slides)
  const cab = (key, n, sink) => {
    const L = lid(key), { r } = L, w = r.x1 - r.x0, cx = (r.x0 + r.x1) / 2, body = L.m({ color: teal }), dk = L.m({ color: tealD }), top = L.m({ color: '#d9cfae' }), knob = L.m({ color: '#e8c060' });
    L.add(box(w, 34, 26), body, cx, 22, 13); L.add(box(w + 1, 2, 27.5), top, cx, 40, 13.6); add(box(w, 5, 1), mat({ color: '#241c16' }), cx, 2.5, r.y0 + 18.8);
    for (let i = 0; i < n; i++) { const dw = w / n, x = r.x0 + dw * (i + 0.5); L.add(box(dw - 2, 20, 0.8), dk, x, 17, 26.2); L.add(box(dw - 6, 15, 0.8), body, x, 17, 26.6); const front = L.add(box(dw - 2, 7, 0.8), dk, x, 33, 26.2); L.add(new THREE.SphereGeometry(0.9, 8, 6), knob, x + (i % 2 ? -1 : 1) * (dw / 2 - 3), 24, 27.4); const kn = L.add(new THREE.SphereGeometry(0.9, 8, 6), knob, x, 33, 27.2); if (key === 'cabR' && i) { const tw = L.m({ color: '#d8d0bc' }), rd = L.m({ color: '#b8443a' }); towelDrawer.push(front, kn, L.add(box(dw - 3, 6, 18), dk, x, 33, 17), L.add(box(5, 24, 0.5), tw, x - 1, 24.5, 27), L.add(box(5.1, 1.4, 0.6), rd, x - 1, 15, 27), L.add(box(5.1, 1.4, 0.6), rd, x - 1, 18, 27), L.add(box(4.4, 0.4, 5), tw, x - 1, 36.4, 25)); for (const m of towelDrawer) m.userData.z = m.position.z; } }
    if (sink) { const st = L.m({ color: '#c4ccd0' }); L.add(box(20, 1, 16), st, cx + 6, 41.2, 13); L.add(cyl(0.9, 0.9, 12), st, cx + 6, 47, 3); const sp = L.add(cyl(0.8, 0.8, 8), st, cx + 6, 53, 7); sp.rotation.x = Math.PI / 2; }
  };
  cab('cabL', 4, true); cab('cabR', 2, false);
  { const L = lid('stove'), { r } = L, cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0 - 1, white = L.m({ color: '#e9e4d6' }), blk = L.m({ color: '#1c1a1c' }), steel = L.m({ color: '#b9bec2' });
    L.add(box(w, 34, 26), white, cx, 22, 13.4); L.add(box(w - 5, 17, 0.8), blk, cx, 20, 26.7); L.add(box(w - 9, 11, 0.6), L.m({ color: '#33262a', emissive: '#1a0a04' }), cx, 20, 27); const bar = L.add(cyl(0.7, 0.7, w - 6), steel, cx, 30.5, 28.2); bar.rotation.z = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const k = L.add(cyl(1.3, 1.3, 1.4, 10), blk, r.x0 + 6 + i * 5.2, 35.5, 27.2); k.rotation.x = Math.PI / 2; L.add(cyl(4.6, 4.6, 0.6, 14), blk, r.x0 + 7.5 + (i % 2) * 13, 39.6, 7 + (i >> 1) * 12); }
    L.add(box(w, 12, 2), white, cx, 45, 1.5); L.clock = null;
    // A tea towel over the oven's bar (its fallen twin lies on the floor).
    L.add(box(8, 11, 0.5), L.m({ map: gingham('#b8443a') }), cx - 5, 25.5, 29); for (const x of [r.x0 + 2, r.x1 - 2]) add(cyl(0.8, 0.8, 5), dark, x, 2.5, 25); }
  { const L = lid('fridge'), { r } = L, cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0, cream = L.m({ color: '#efe6cc' }), edge = L.m({ color: '#d8ccac' }), chrome = L.m({ color: '#c8cdd0' });
    L.add(box(w, 62, 30), cream, cx, 36, 15); L.add(box(w + 0.4, 0.8, 30.6), edge, cx, 50, 15.2); L.add(box(w - 1, 36, 1.4), cream, cx, 30, 31); L.add(box(w - 1, 15, 1.4), cream, cx, 58, 31);
    L.add(box(1.4, 15, 2), chrome, r.x0 + 4, 40, 32.6); L.add(box(1.4, 7, 2), chrome, r.x0 + 4, 55, 32.6); L.add(box(w - 2, 2.2, 0.8), L.m({ color: '#4a4640' }), cx, 6.4, 30.6);
    for (const x of [r.x0 + 2, r.x1 - 2]) for (const z of [29, 5]) add(cyl(1.6, 1.9, 5), dark, x, 2.5, z);
    // The Professor's note, held by a magnet, and the shopping list.
    L.add(new THREE.PlaneGeometry(9, 11), L.m({ map: note() }), cx + 5, 37, 31.9); L.add(new THREE.SphereGeometry(0.9, 8, 6), L.m({ color: '#c8302a' }), cx + 5, 42, 32);
    L.add(new THREE.PlaneGeometry(7, 9), L.m({ map: shopping() }), cx - 5, 33, 31.9); L.add(new THREE.SphereGeometry(0.9, 8, 6), L.m({ color: '#3a7ad8' }), cx - 5, 37, 32); }
  { const L = lid('radiator'), { r } = L, white = L.m({ color: '#ded6c4' }); for (let z = r.y0 + 2; z < r.y1; z += 3.1) L.add(box(5, 22, 2.1), white, 4.4, 17, z); L.add(box(4, 1.4, r.y1 - r.y0), white, 4.4, 6.5, (r.y0 + r.y1) / 2); L.add(box(4, 1.4, r.y1 - r.y0), white, 4.4, 27, (r.y0 + r.y1) / 2); for (const z of [r.y0 + 1, r.y1 - 1]) add(cyl(0.8, 0.8, 6), mat({ color: '#a4804a' }), 4.4, 3, z); }

  // ---- table and chairs: legs like tree trunks ----
  const oak = planks('#9a6a3c', '#8c5e34');
  { const L = lid('table'), { r } = L, cx = (r.x0 + r.x1) / 2, cz = (r.y0 + r.y1) / 2, leg = mat({ color: '#7a4e2a' }), up = L.m({ color: '#7a4e2a' }), m = L.m({ map: oak }); L.add(box(r.x1 - r.x0, 2, r.y1 - r.y0), m, cx, 33, cz); L.add(box(r.x1 - r.x0 - 6, 3.5, r.y1 - r.y0 - 6), L.m({ color: '#6e4524' }), cx, 30.6, cz);
    for (const x of [89, 125]) for (const z of [63, 85]) { add(cyl(1.4, 1.3, 6, 10), leg, x, 3, z); L.add(cyl(1.8, 1.4, 24, 10), up, x, 18, z); L.add(cyl(2.2, 2.2, 1.2, 10), up, x, 22, z); add(new THREE.SphereGeometry(1.7, 10, 6), leg, x, 1.4, z); } }
  for (const [key, back] of [['chairW', -1], ['chairE', 1]]) { const L = lid(key), { r } = L, cx = (r.x0 + r.x1) / 2, cz = (r.y0 + r.y1) / 2, leg = mat({ color: '#8a5a30' }), up = L.m({ color: '#8a5a30' }), m = L.m({ color: '#9a6838' }); L.add(box(15, 1.4, 15), m, cx, 19, cz); L.add(box(13, 1.6, 13), L.m({ color: '#a8443a' }), cx, 20.2, cz);
    for (const x of [r.x0 + 2, r.x1 - 2]) for (const z of [r.y0 + 2, r.y1 - 2]) { add(cyl(0.88, 0.8, 5, 8), leg, x, 2.5, z); L.add(cyl(1, 0.88, 14, 8), up, x, 12, z); } for (let i = 0; i < 4; i++) L.add(box(1, 16, 1.6), m, cx + back * 7, 28, r.y0 + 2 + i * 3.7); L.add(box(1.4, 3, 15), m, cx + back * 7, 37, cz); }

  // ---- things on the floor to hide under ----
  { const L = lid('towel'), { r } = L; L.add(crumple(r, 2.3, 3), L.m({ map: gingham('#3a6a9a'), side: THREE.DoubleSide }), 0, 0, 0); }
  { const L = lid('paper'), { r } = L, geo = crumple(r, 1.8, 8, true); L.add(geo, L.m({ map: newspaper(), side: THREE.DoubleSide }), 0, 0, 0); }
  // Mat by the sink, bowls, bin.
  { const m = add(new THREE.PlaneGeometry(34, 11).rotateX(-Math.PI / 2), mat({ map: matTex(), polygonOffset: true, polygonOffsetFactor: -1 }), 42, 0.05, 36.5); m.renderOrder = 1; }
  for (const b of BLOCKS) {
    if (b.key === 'bin') { add(cyl(b.r, b.r * 0.86, 26, 16), mat({ color: '#8a9094' }), b.x, 13, b.y); add(cyl(b.r + 0.5, b.r + 0.5, 2, 16), mat({ color: '#6a7074' }), b.x, 26.6, b.y); continue; }
    const red = b.key === 'bowl', m = mat({ color: red ? '#b8382e' : '#3a72a8' }); add(cyl(b.r * 0.82, b.r, 3.4, 18), m, b.x, 1.7, b.y); add(new THREE.TorusGeometry(b.r * 0.82, 0.45, 6, 20).rotateX(Math.PI / 2), m, b.x, 3.4, b.y);
    add(new THREE.CircleGeometry(b.r * 0.76, 18).rotateX(-Math.PI / 2), red ? mat({ color: '#5c3a20' }) : mat({ color: '#6cb8ea', emissive: '#123044' }), b.x, 3.46, b.y);
    if (red) { const r = rng(6); for (let i = 0; i < 16; i++) { const a = r() * 7, q = Math.sqrt(r()) * 3.4; add(cyl(0.62, 0.62, 0.7, 8), mat({ color: i % 2 ? '#8a5a30' : '#a06a38' }), b.x + Math.cos(a) * q, 3.8 + r() * 0.7, b.y + Math.sin(a) * q).rotation.set(r() * 2, 0, r() * 2); } }
  }
  // Doors: the hall (light comes under it), the basement (green, and shut), the back door behind you.
  const strips = {};
  const strip = (key, w, d, color, x, z) => { const m = psxBasic({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: fan() }); const q = add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, x, 0.09, z); q.renderOrder = 3; strips[key] = q; return q; };
  const doorM = mat({ map: planks('#b89a6a', '#ad8f60') });
  add(box(1.2, 62, 25), doorM, W + 0.4, 32.4, HALL.y); add(box(1.6, 66, 2.4), wood, W, 33, HALL.y - 13.4); add(box(1.6, 66, 2.4), wood, W, 33, HALL.y + 13.4); add(new THREE.SphereGeometry(1.5, 10, 8), mat({ color: '#e8c060' }), W - 1.6, 30, HALL.y + 9);
  strip('hall', 30, 24, '#ffd890', W - 12, HALL.y).rotation.y = -Math.PI / 2;
  add(box(23, 60, 1.2), mat({ color: '#5a3a26' }), CELLAR.x, 31.4, 0.4); add(box(2.2, 64, 1.6), wood, CELLAR.x - 12.4, 32, 0.4); add(box(2.2, 64, 1.6), wood, CELLAR.x + 12.4, 32, 0.4); add(new THREE.SphereGeometry(1.4, 10, 8), mat({ color: '#9aa0a4' }), CELLAR.x - 8, 29, 2);
  add(new THREE.PlaneGeometry(13, 7), mat({ map: keepOut() }), CELLAR.x, 40, 1.2);
  strip('cellar', 24, 16, '#6dff7a', CELLAR.x, 8.4);
  add(box(24, 4, 1), mat({ color: '#e0d6bc' }), DOOR.x, 3.2, H + 0.3); // the back door's foot, over the gap
  strip('back', 26, 18, '#9db8ff', DOOR.x, H - 8).rotation.y = Math.PI;
  const stopper = add(new THREE.CapsuleGeometry(1.5, 24, 4, 10).rotateZ(Math.PI / 2), mat({ map: gingham('#6a4a7a') }), DOOR.x + 40, 1.4, H - 1.4); stopper.visible = false;
  strip('fridge', 32, 17, '#ffe6a8', 130, 40); strip('oven', 14, 12, '#ff8a4a', 76, 33); strip('moon', 36, 26, '#9ab6ff', 46, 47).material.map = panes();
  // The oven clock (its time is drawn as the night goes on).
  const clockT = tex(64, 24, () => {}); clockT.generateMipmaps = false; clockT.minFilter = THREE.LinearFilter; const clock = add(new THREE.PlaneGeometry(9, 3.4), psxBasic({ map: clockT, transparent: true }), 76, 45.6, 2.7);

  // Small things that say how small you are.
  { const r = rng(12); add(cyl(3.6, 3.6, 0.5, 20), mat({ color: '#b8763a' }), 97, 0.26, 50); add(cyl(2.6, 2.6, 0.12, 16), mat({ color: '#d89a5a' }), 97, 0.56, 50); // a penny
    { const cap = add(cyl(3.2, 3.6, 1.3, 18), mat({ color: '#c8a02a' }), 21, 0.7, 76); cap.rotation.z = 0.05; } // a bottle cap
    add(new THREE.SphereGeometry(2, 12, 9), mat({ color: '#3a9a8a', emissive: '#0a2a24' }), 150, 2, 87); // a marble
    for (let i = 0; i < 26; i++) { const x = 4 + r() * (W - 8), z = 28 + r() * (H - 34), m = add(new THREE.TetrahedronGeometry(0.25 + r() * 0.3), mat({ color: ['#c89a58', '#e0c890', '#7a6a50', '#d8d0c0'][i % 4] }), x, 0.2, z); m.rotation.set(r() * 6, r() * 6, 0); }
    for (let i = 0; i < 9; i++) { const pts = []; let x = 6 + r() * (W - 12), z = 30 + r() * 88, a = r() * 7; for (let k = 0; k < 7; k++) { pts.push(new THREE.Vector3(x, 0.12, z)); a += r() - 0.5; x += Math.cos(a) * 2.6; z += Math.sin(a) * 2.6; } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.09, 3), mat({ color: i % 3 ? '#3a2a20' : '#b8a888' }), 0, 0, 0); } // hairs
    for (let i = 0; i < 12; i++) add(new THREE.IcosahedronGeometry(0.9 + r() * 1.1, 1), mat({ color: '#8a8680', transparent: true, opacity: 0.55 }), [66 + r() * 20, 118 + r() * 22][i % 2], 0.7, 6 + r() * 14).scale.set(1.3, 0.6, 1); } // dust balls under the cooker and fridge
  return { group: g, lids, strips, stopper, clock, clockT, towelDrawer };
}

export function drawClock(t, text) { const c = t.image, g = c.getContext('2d'); g.fillStyle = '#0c0a0c'; g.fillRect(0, 0, 64, 24); g.fillStyle = '#ff7a3a'; g.font = '700 20px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 32, 13); t.needsUpdate = true; }

function gingham(c) { return tex(64, 64, (g) => { g.fillStyle = '#efe8d8'; g.fillRect(0, 0, 64, 64); g.fillStyle = c; g.globalAlpha = 0.5; for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 8, 64); g.fillRect(0, i, 64, 8); } }, [3, 2]); }
function matTex() { return tex(128, 48, (g) => { g.fillStyle = '#7a4a38'; g.fillRect(0, 0, 128, 48); ['#c8a058', '#4a6a5a', '#c8a058'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, 6 + i * 14, 128, 6); }); const r = rng(3); g.fillStyle = 'rgba(0,0,0,0.16)'; for (let i = 0; i < 700; i++) g.fillRect(r() * 128, r() * 48, 1, 2); }); }
// Light on the floor from under a door: bright at the foot, fading out.
function fan() { return tex(64, 64, (g) => { const im = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const v = (1 - y / 63) ** 1.8 * Math.min(1, Math.min(x, 63 - x) / (6 + y * 0.35)); const i = (y * 64 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }, null, false); }
function panes() { return tex(64, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; for (const [x, y] of [[7, 5], [35, 5], [3, 34], [33, 34]]) g.fillRect(x, y, 25, 25); }); }
const lines = (g, x, y, n, w, dy, c = '#4a4438') => { g.fillStyle = c; const r = rng(n * 7 + x); for (let i = 0; i < n; i++) g.fillRect(x, y + i * dy, w * (0.6 + r() * 0.4), Math.max(1, dy * 0.4)); };
function newspaper() { return tex(256, 192, (g) => { g.fillStyle = '#d9d2bc'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#1c1a16'; g.textAlign = 'center'; g.font = '700 26px Georgia, serif'; g.fillText('THE EVENING POST', 128, 26); g.fillRect(8, 33, 240, 2); g.font = '700 21px Georgia, serif'; g.fillText('STRANGE GREEN GLOW', 128, 57); g.fillText('IN LOCAL BACK YARD', 128, 80); g.fillStyle = '#6a665a'; g.fillRect(92, 90, 74, 52); g.fillStyle = '#a8e09a'; g.beginPath(); g.arc(129, 124, 11, 0, 7); g.fill(); for (const x of [10, 172]) lines(g, x, 92, 13, 74, 7); lines(g, 92, 150, 5, 74, 7); }); }
function note() { return tex(72, 88, (g) => { g.fillStyle = '#e8efc8'; g.fillRect(0, 0, 72, 88); g.fillStyle = '#2a4a2a'; g.font = '700 10px monospace'; g.fillText('SAMPLE 9', 9, 15); g.fillText('do NOT', 9, 29); g.fillText('eat!!', 9, 41); g.strokeStyle = '#2a8a3a'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](36 + Math.cos(a) * 13, 65 + Math.sin(a) * 13); } g.stroke(); g.fillStyle = '#4ada5a'; g.beginPath(); g.arc(36, 65, 5, 0, 7); g.fill(); }); }
function shopping() { return tex(56, 72, (g) => { g.fillStyle = '#f4f0e4'; g.fillRect(0, 0, 56, 72); g.fillStyle = '#8a3a3a'; g.font = '700 9px sans-serif'; ['milk', 'cereal', 'dog food', 'ANT', 'POWDER'].forEach((t, i) => g.fillText(t, 7, 14 + i * 12)); }); }
function keepOut() { return tex(104, 56, (g) => { g.fillStyle = '#e8c62a'; g.fillRect(0, 0, 104, 56); g.strokeStyle = '#1a1610'; g.lineWidth = 4; g.strokeRect(3, 3, 98, 50); g.fillStyle = '#1a1610'; g.font = '700 19px sans-serif'; g.textAlign = 'center'; g.fillText('KEEP OUT', 52, 25); g.font = '700 9px sans-serif'; g.fillText('SCIENCE IN PROGRESS', 52, 42); }); }
// A sheet of cloth or paper dropped on the floor: low humps, its edges down here and there.
function crumple(r, h, seed, folds) {
  const w = r.x1 - r.x0 + 2, d = r.y1 - r.y0 + 2, geo = new THREE.PlaneGeometry(w, d, 14, 10).rotateX(-Math.PI / 2), p = geo.attributes.position, n = noise2(seed);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.min(1, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)) / 3), fold = folds ? 0.8 * Math.exp(-(x * x) / 3) : 0; p.setY(i, 0.35 + h * (0.35 + 0.65 * e) * (0.62 + 0.38 * n(x / 3.4 + 9, z / 3.4)) + fold); if (e < 0.4) { p.setX(i, x + n(z / 2, 3) * 0.9); p.setZ(i, z + n(x / 2, 7) * 0.9); } }
  geo.translate((r.x0 + r.x1) / 2, 0, (r.y0 + r.y1) / 2); geo.computeVertexNormals(); return geo;
}
