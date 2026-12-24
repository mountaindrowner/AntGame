// The Roach Matriarch and her vial (H4): the model, and how she holds herself in each part of the fight (fight.js).
import * as THREE from 'three';
import { psx, psxBasic } from '../render/ps1/materials.js';

const lerp = (a, b, k) => a + (b - a) * k, c1 = new THREE.Color();
export function matriarch() {
  const root = new THREE.Group(), group = new THREE.Group(), vial = new THREE.Group(); root.add(group, vial); const M = (c, e) => psx({ color: c, emissive: e || '#000000' }), add = (geo, m, x, y, z, p) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; };
  const body = new THREE.Group(); group.add(body); const shell = M('#4a2412', '#050804'), pale = M('#a8703a');
  const ab = new THREE.SphereGeometry(1, 16, 10); ab.scale(6.6, 2.1, 3.7); add(ab, shell, -4, 2.6, 0, body);
  const wings = [-1, 1].map((z) => { const w = new THREE.SphereGeometry(1, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2); w.scale(7, 1.1, 2.1); w.translate(-6, 0, 0); return add(w, M('#6a3418'), 1.4, 3.9, z * 1.35, body); });
  // Swollen from the vial: green shows between the rings of her belly, brighter after a drink.
  const glow = psxBasic({ color: '#4adf5a', transparent: true, opacity: 0.5 }); for (const x of [-2.2, -4.4, -6.6]) { const r = new THREE.TorusGeometry(1, 0.07, 5, 20); r.scale(3.75 - Math.abs(x + 4) * 0.16, 2.16 - Math.abs(x + 4) * 0.08, 1); r.rotateY(Math.PI / 2); add(r, glow, x, 2.6, 0, body); }
  const pro = new THREE.SphereGeometry(1, 14, 8); pro.scale(2.6, 1.7, 3.4); add(pro, pale, 2.2, 3.5, 0, body); const pd = new THREE.SphereGeometry(1, 12, 7); pd.scale(1.7, 0.9, 2.2); add(pd, shell, 2.3, 4.7, 0, body);
  const head = new THREE.SphereGeometry(1, 12, 8); head.scale(1.3, 1.5, 1.7); add(head, M('#2e160c'), 4.7, 2.5, 0, body); const eyeM = psxBasic({ color: '#9aff7a' }), eyes = [-1, 1].map((z) => add(new THREE.SphereGeometry(0.42, 8, 6), eyeM, 5.5, 3.1, z * 1.05, body));
  const rod = (pts, r, m, p) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 10, r, 5), m, 0, 0, 0, p);
  const feel = [-1, 1].map((z) => { const g = new THREE.Group(); g.position.set(5.4, 3.6, z * 0.7); body.add(g); rod([[0, 0, 0], [3, 2, z * 1.6], [7, 2.6, z * 3], [12, 1.2, z * 3.8]], 0.13, pale, g); return g; });
  const legs = []; for (const z of [-1, 1]) for (const [x, r] of [[2.6, 2.4], [-1.5, -1.5], [-4.6, -5]]) { const g = new THREE.Group(); g.position.set(x, 2.4, z * 2.6); body.add(g); rod([[0, 0, 0], [r * 0.5, 1, z * 2.6], [r, -2.3, z * 4.8]], 0.32, shell, g); legs.push(g); }
  const glass = add(new THREE.CylinderGeometry(1.5, 1.5, 6, 12).rotateZ(Math.PI / 2), psxBasic({ color: '#63ff6e', transparent: true, opacity: 0.85 }), 9.5, 1.5, -1.5, vial), cap = add(new THREE.CylinderGeometry(1.6, 1.6, 1.4, 12).rotateZ(Math.PI / 2), M('#3a3a40'), 13, 1.5, -1.5, vial); add(new THREE.CircleGeometry(4.4, 18).rotateX(-Math.PI / 2), psxBasic({ color: '#3adf4a', transparent: true, opacity: 0.55, depthWrite: false }), 7, 0.13, 0.4, vial);
  vial.rotation.y = -Math.PI / 2; vial.position.set(129, 0, 9); vial.scale.setScalar(0.92); group.scale.setScalar(0.92); const p = { up: 0, roll: 0, x: 0, wing: 0, down: 0, on: false };
  return { group: root, body: group, pose(t, dt, B, lair) {
    const st = B.st, T = B.t, k = (r) => Math.min(1, dt * r), dead = st === 'dead' || st === 'dying', still = st === 'sleep' && !B.on; if (!p.on) { p.on = true; group.position.set(B.x, 0, B.y); group.rotation.y = -B.yaw; }
    group.position.x = lerp(group.position.x, B.x, k(20)); group.position.z = lerp(group.position.z, B.y, k(20)); let d = (-B.yaw - group.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; group.rotation.y += d * k(14);
    p.up = lerp(p.up, { wake: T > 0.6 ? 1.2 : 0, aim: 0.55, hiss: 1.3 }[st] || 0, k(6)); p.x = lerp(p.x, st === 'aim' ? -2.2 : st === 'charge' ? 1.4 : 0, k(8)); p.roll = lerp(p.roll, st === 'flip' || dead ? Math.PI : 0, k(9)); p.wing = lerp(p.wing, st === 'hiss' || st === 'wake' ? 1 : 0, k(8)); p.down = lerp(p.down, st === 'sip' || still ? 1 : 0, k(5));
    const shake = st === 'stuck' ? Math.sin(t * 40) * 0.12 : st === 'aim' ? Math.sin(t * 60) * 0.05 : 0; body.rotation.set(p.roll + shake, 0, p.up * 0.34 - p.down * 0.1); body.position.set(p.x, p.up * 2 + (p.roll / Math.PI) * 5.6 + (st === 'sleep' ? Math.sin(t * 1.4) * 0.08 : 0), 0);
    const rate = dead ? (st === 'dying' ? 24 * Math.max(0, 1 - T / 2.4) : 0) : { charge: 30, stalk: 11, thirst: 16, flip: 20, wake: 4 }[st] || 0, amp = st === 'flip' || st === 'dying' ? 0.55 : rate ? 0.34 : 0; legs.forEach((g, i) => { g.rotation.y = Math.sin(t * rate + i * 2.1) * amp; });
    wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.09 + p.wing * 0.75) * -1; w.rotation.x = (i ? 1 : -1) * p.wing * 0.3; }); feel.forEach((f, i) => { f.rotation.y = dead ? (i ? 0.5 : -0.5) : Math.sin(t * (B.on ? 4 : 1.1) + i * 2) * 0.35; f.rotation.z = dead ? -0.3 : Math.sin(t * 1.3 + i) * 0.12 + p.up * 0.2; });
    const bright = dead ? 0 : B.on ? 1 : 0.12 * lair; eyeM.color.setScalar(0).lerp(c1.set(st === 'aim' ? '#ff5a3a' : '#b8ff8a'), bright); for (const q of eyes) q.scale.setScalar(B.on && !dead ? 1.35 : 1); glow.opacity = st === 'dead' ? 0.08 : st === 'sip' ? 0.7 + 0.3 * Math.sin(t * 12) : 0.4 + 0.12 * Math.sin(t * 2); glass.visible = cap.visible = st !== 'dead';
  } };
}
