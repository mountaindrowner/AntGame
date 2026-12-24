// The people, as an ant sees them: two feet and a hand (tile units). A foot's toes point to +X and its sole sits at
// y = 0; the leg fades away as it rises, out of the ant's world.
import * as THREE from '../render/models/lowpoly.js';
import { psx } from '../render/ps1/materials.js';
import { rng } from '../render/ps1/textures.js';

const FADE0 = 13, FADE1 = 27; // where a leg starts to fade, and is gone
// Vertex colours with alpha by height.
function tint(geo, fn) { const p = geo.attributes.position, c = new Float32Array(p.count * 4), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { const y = p.getY(i); q.set(fn(p.getX(i), y, p.getZ(i))); c.set([q.r, q.g, q.b, Math.max(0, Math.min(1, (FADE1 - y) / (FADE1 - FADE0)))], i * 4); } geo.setAttribute('color', new THREE.BufferAttribute(c, 4)); geo.computeVertexNormals(); return geo; }
const legM = () => psx({ vertexColors: true, transparent: true });
function leg(fn, r0, r1) { const n = 13; return tint(new THREE.LatheGeometry(Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(r0 + (r1 - r0) * i / n + Math.sin(i * 1.9) * 0.12, i / n * 25)), 12), fn); }
function sole(k = 1) { const s = new THREE.Shape(); s.moveTo(-10.5, 0); s.quadraticCurveTo(-10.6, 3.6, -7, 3.7); s.quadraticCurveTo(-1, 3.2, 3, 4.2); s.quadraticCurveTo(10.6, 5, 10.9, 0.2); s.quadraticCurveTo(10.6, -4.4, 3, -4.1); s.quadraticCurveTo(-1, -3.2, -7, -3.7); s.quadraticCurveTo(-10.6, -3.6, -10.5, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 1.1 * k, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 1, curveSegments: 8 }); g.rotateX(-Math.PI / 2); return g; }

function slipper(side) { // pink and fluffy, with a pom-pom; a bare ankle, a striped pyjama leg
  const g = new THREE.Group(), r = rng(3 + side), add = (geo, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, psx({ color: c })); m.position.set(x, y, z); g.add(m); return m; };
  add(sole(), '#8a5a66');
  const top = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(7.2, 4.6, 4.5); const p = top.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + (r() - 0.5) * 0.05), p.getY(i) * (1 + (r() - 0.5) * 0.08), p.getZ(i) * (1 + (r() - 0.5) * 0.06)); top.computeVertexNormals(); add(top, '#e88aa6', 3.2, 1.1, 0);
  const fluff = ['#f4a8be', '#ee98b2', '#f8b8ca'];
  for (let i = 0; i < 15; i++) { const a = i / 14 * Math.PI - Math.PI / 2; add(new THREE.IcosahedronGeometry(0.95 + r() * 0.35), fluff[i % 3], -2.6 + Math.abs(Math.cos(a)) * 0.6, 1.6 + Math.cos(a) * 4, Math.sin(a) * 4.2); }
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; add(new THREE.IcosahedronGeometry(0.75), fluff[(i + 1) % 3], 4.4 + Math.cos(a) * 1.1, 5.9 + Math.sin(a * 2) * 0.4, Math.sin(a) * 1.1); } add(new THREE.SphereGeometry(1.3, 8, 6), '#fbd0dc', 4.4, 6.4, 0);
  const heel = new THREE.SphereGeometry(1, 12, 8); heel.scale(4.6, 3.1, 2.9); add(heel, '#d8a284', -5, 3.6, 0);
  const L = new THREE.Group(); L.position.set(-5.4, 4.5, 0); g.add(L); L.add(new THREE.Mesh(leg((x, y) => '#d8a284', 2.2, 2.6), legM()));
  const pj = leg((x, y, z) => (Math.round(Math.atan2(z, x) / (Math.PI / 6)) % 2 ? '#f0ece0' : '#7a9ccc'), 3.5, 4.6); pj.translate(0, 5, 0); L.add(new THREE.Mesh(pj, legM()));
  return g;
}
function sock(side) { // the Professor: one striped sock, one spotted, in worn rubber clogs; a stained trouser leg
  const g = new THREE.Group(), add = (geo, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, psx({ color: c })); m.position.set(x, y, z); g.add(m); return m; };
  const A = side ? ['#d8882a', '#7a3a6a'] : ['#4a9a6a', '#e8e0c8'], clog = '#4a5a4e';
  add(sole(1.3), '#2e3a32');
  const top = new THREE.SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(6.8, 4.4, 4.6); add(top, clog, 3.4, 1.3, 0);
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.42, 6, 4), '#18201a', 2.4 + (i % 3) * 1.8, 4.9 - (i % 3) * 0.45, i < 3 ? 1.4 : -1.4);
  const rim = new THREE.TorusGeometry(3.4, 0.5, 6, 16, Math.PI * 1.1).rotateX(Math.PI / 2); add(rim, '#5a6c5e', -5, 3, 0).rotation.y = Math.PI * 1.55;
  const foot = new THREE.SphereGeometry(1, 14, 10); foot.scale(5.6, 3.2, 3); const m = new THREE.Mesh(tint(foot, (x) => (Math.floor(x * 0.9 + 20) % 2 ? A[0] : A[1])), psx({ vertexColors: true })); m.position.set(-3.8, 3.9, 0); g.add(m);
  const L = new THREE.Group(); L.position.set(-5.6, 5, 0); g.add(L); L.add(new THREE.Mesh(leg((x, y) => (Math.floor(y / 1.6) % 2 ? A[0] : A[1]), 2.5, 2.9), legM()));
  const tr = leg((x, y, z) => (y < 1.4 ? '#4e4638' : Math.sin(x * 3 + z * 5 + y) > 0.93 ? '#7ada6a' : '#6a604c'), 4, 4.8); tr.translate(0, 7.5, 0); L.add(new THREE.Mesh(tr, legM()));
  return g;
}
export const makeFeet = (who) => [0, 1].map((i) => { const g = who === 'slippers' ? slipper(i) : sock(i); if (i) g.scale.z = -1; return g; });

// A yellow rubber glove holding a sponge; the sponge's underside is at y = 0.
export function makeHand() {
  const g = new THREE.Group(), add = (geo, m, x, y, z, p = g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; }, glove = psx({ color: '#e8c838' }), shade = psx({ color: '#cfae28' });
  const pad = new THREE.Group(); g.add(pad); g.userData.pad = pad; // (the sponge: hidden when the hand brings something else)
  add(new THREE.BoxGeometry(9, 1, 6.2), psx({ color: '#4a8a4a' }), 0, 0.5, 0, pad); add(new THREE.BoxGeometry(9, 1.9, 6.2), psx({ color: '#f0d868' }), 0, 1.95, 0, pad);
  const r = rng(8); for (let i = 0; i < 18; i++) add(new THREE.SphereGeometry(0.2 + r() * 0.2, 5, 4), psx({ color: '#c8a838' }), -4 + r() * 8, 1.4 + r() * 1.4, r() < 0.5 ? 3.1 : -3.1, pad);
  const palm = new THREE.SphereGeometry(1, 12, 8); palm.scale(3.9, 1.7, 3.3); add(palm, glove, 1.2, 4.2, 0);
  for (let i = 0; i < 4; i++) { const z = -2.4 + i * 1.6, f = add(new THREE.CapsuleGeometry(0.78, 3.4, 3, 7), i % 2 ? glove : shade, -2.6, 3.7, z); f.rotation.z = Math.PI / 2 - 0.35; const t = add(new THREE.CapsuleGeometry(0.72, 1.6, 3, 7), i % 2 ? glove : shade, -4.9, 2.4, z); t.rotation.z = 0.35; }
  const th = add(new THREE.CapsuleGeometry(0.85, 2.6, 3, 7), glove, 1, 3, 3.6); th.rotation.set(0.5, 0, 1.2);
  const arm = new THREE.Group(); arm.position.set(3.6, 4.4, 0); arm.rotation.z = -0.62; g.add(arm); const cuff = leg((x, y) => (y < 6 ? '#e8c838' : '#7a9ccc'), 2.3, 3); arm.add(new THREE.Mesh(cuff, legM())); add(new THREE.TorusGeometry(2.7, 0.4, 5, 12).rotateX(Math.PI / 2), glove, 0, 6, 0, arm);
  return g;
}
