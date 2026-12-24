// Nests inside the house (docs/HOUSE.md section 6). Every medium uses the same grid, chambers and workers; each adds
// one rule of its own. Paper (slice H2): chambers that touch make one comb, and a comb holds only as much as what
// it's stuck to. Rules only: no DOM, no renderer. Places are in cells, x across and y down.
import { beds } from './cloth.js';
import { has } from './lessons.js';
import { gnaw } from './tricks.js';

export const NW = 24, NH = 14;
export const CRACK = { x: 6.5, y: 13.6 };                         // where the crack comes in, at the foot of the wall
export const FLOOR = { queen: { x: 3, y: 13.3 }, scrap: { x: 9.6, y: 13.4 }, eggs: { x: 4.4, y: 13.5 }, crumbs: { x: 1.8, y: 13.5 } };
export const N = {
  walk: 3.4, chew: 2.6, creak: 14,                                // cells a second; chewing one scrap; how long an overloaded comb lasts
  crumbs: 20, scrap: 30, ants: 18, eggs: 2,                       // what the bare floor of the wall has room for
  reach: 6.3, aim: 1.15, jabs: 7, noisy: 8,                       // the needle: how far, its warning, how many; rows below this are heard
};
// Holds, per cell of contact: above it, beside it, beneath it.
export const HOLD = { timber: [3, 2.5, 3], hot: [1.5, 1.5, 1.5], cold: [1.5, 1.5, 1.5], wire: [1.2, 1.2, 0.6] };
export const ROOMS = {
  nook: { name: 'Queen’s nook', w: 3, h: 2, cost: 6, wt: 4, max: 1, text: 'She lives off the floor, and lays 2 more eggs at a time.' },
  nursery: { name: 'Nursery', w: 3, h: 2, cost: 6, wt: 3, text: 'Room for 4 more eggs, and they hatch faster. Best against the hot pipe.' },
  cache: { name: 'Crumb cache', w: 3, h: 2, cost: 7, wt: 3, text: 'Holds 30 more crumbs. It gets three times as heavy as it fills.' },
  roost: { name: 'Roost', w: 4, h: 2, cost: 6, wt: 3, text: 'Beds for 10 more ants.' },
  drip: { name: 'Drip hall', w: 2, h: 2, cost: 5, wt: 4, max: 1, cold: true, text: 'Must touch the cold pipe. With water to hand, eggs cost a crumb less.' },
  mill: { name: 'Paper mill', w: 3, h: 2, cost: 8, wt: 4, max: 1, text: 'Paper is chewed twice as fast.' },
  bolt: { name: 'Bolt-hole', w: 2, h: 2, cost: 5, wt: 1.5, max: 1, text: 'On Move! everyone runs here and brings the eggs. Hang it far from the crack.' },
};
export const ORDER = ['nook', 'nursery', 'roost', 'cache', 'mill', 'drip', 'bolt'];

// The kitchen wall: two bays. The left one, by the crack, has good timber and the hot pipe; the right one is safe
// from the needle, but it's a cable and a dripping pipe.
export const WALL = (() => {
  const g = Array.from({ length: NH }, () => Array(NW).fill('')), put = (x0, y0, x1, y1, k) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = k; };
  put(1, 4, 11, 4, 'timber'); put(13, 2, 22, 2, 'wire'); put(8, 0, 8, 13, 'hot'); put(17, 0, 17, 13, 'cold'); for (const x of [0, 12, 23]) put(x, 0, x, 13, 'timber');
  return g;
})();
export const fixAt = (x, y) => (y >= NH ? 'timber' : x < 0 || x >= NW || y < 0 ? '' : WALL[y][x]); // (the sole plate runs along the bottom)
export const damp = (x, y) => x >= 15 && x <= 19 && y >= 5;

export const newNest = () => ({ medium: 'paper', rooms: [], nextId: 1, scrap: 0, creakT: 0, move: false, needle: null });
export const done = (n, k) => n.rooms.filter((r) => r.k === k && r.done);
export const cap = (s) => { const n = s.nest; return { crumbs: N.crumbs + 30 * done(n, 'cache').length, scrap: N.scrap, ants: N.ants + 10 * done(n, 'roost').length + beds(s.drawer), eggs: N.eggs + 4 * done(n, 'nursery').length + 2 * done(n, 'nook').length + (has(s, 'mothers') ? 3 : 0) }; };
export const eggCost = (s) => 4 - (done(s.nest, 'drip').length ? 1 : 0) - (has(s, 'mothers') ? 1 : 0);
// How fast eggs hatch: a nursery helps, the hot pipe more, and each Minder at home.
export function warmth(s) { const L = done(s.nest, 'nursery'), m = Math.min(4, s.ants.filter((a) => a.kind === 'minder' && a.state === 'home').length); return ((L.some((r) => touches(r, 'hot')) ? 1.7 : L.length ? 1.3 : 1) + (L.length && has(s, 'lined') ? 0.7 : 0)) * (1 + 0.15 * m); }

const area = (r) => ROOMS[r.k];
export function contacts(r) { const { w, h } = area(r), out = []; for (let i = 0; i < w; i++) { out.push([r.x + i, r.y - 1, 0, r.x + i, r.y], [r.x + i, r.y + h, 2, r.x + i, r.y + h - 1]); } for (let j = 0; j < h; j++) out.push([r.x - 1, r.y + j, 1, r.x, r.y + j], [r.x + w, r.y + j, 1, r.x + w - 1, r.y + j]); return out; }
export const touches = (r, k) => contacts(r).some(([x, y]) => fixAt(x, y) === k);
// What this one chamber is stuck to. Damp paper grips half as well.
export function grip(r, s) { const wet = s && has(s, 'wax') ? 1 : 0.5; let v = 0; for (const [x, y, side, ix, iy] of contacts(r)) { const k = fixAt(x, y); if (k) v += HOLD[k][side] * (damp(ix, iy) ? wet : 1); } return s && has(s, 'paste') ? v * 4 / 3 : v; }
const beside = (a, b) => { const A = area(a), B = area(b), ox = Math.min(a.x + A.w, b.x + B.w) - Math.max(a.x, b.x), oy = Math.min(a.y + A.h, b.y + B.h) - Math.max(a.y, b.y); return (ox > 0 && oy === 0) || (oy > 0 && ox === 0); };
// Weight: the paper itself, and what's in it now (or, `full`, what it could hold).
export function weight(s, r, full) {
  const n = s.nest, w = area(r).wt; if (!r.done && !full) return w * Math.max(0.3, r.got / area(r).cost);
  if (r.k === 'cache') return w + (full ? 6 : Math.max(0, s.crumbs - N.crumbs) / Math.max(1, done(n, 'cache').length) / 5);
  if (r.k === 'roost') return w + (full ? 4 : Math.max(0, Math.min(10, (s.ants.filter((a) => a.state === 'home').length - 8) / Math.max(1, done(n, 'roost').length))) * 0.4);
  if (r.k === 'nursery') return w + (full ? 2 : Math.min(4, s.eggs.length / Math.max(1, done(n, 'nursery').length)) * 0.5);
  return w;
}
// The combs: groups of touching chambers, with what each holds, weighs, and would weigh full.
export function combs(s, extra) {
  const L = extra ? [...s.nest.rooms, extra] : s.nest.rooms, seen = new Set(), out = [];
  for (const r of L) { if (seen.has(r)) continue; const g = [r]; seen.add(r); for (let i = 0; i < g.length; i++) for (const q of L) if (!seen.has(q) && beside(g[i], q)) { seen.add(q); g.push(q); }
    const c = { rooms: g, hold: 0, wt: 0, full: 0 }; for (const q of g) { c.hold += grip(q, s); c.wt += weight(s, q); c.full += weight(s, q, true); } out.push(c); }
  return out;
}
// Can it go here? '' if so, else why not. (Checked as if every plan were finished.)
export function whyNot(s, k, x, y) {
  const R = ROOMS[k], n = s.nest, r = { k, x, y, got: R.cost, done: true };
  if (R.max && n.rooms.filter((q) => q.k === k).length >= R.max) return 'One is enough.';
  for (let j = 0; j < R.h; j++) for (let i = 0; i < R.w; i++) { const cx = x + i, cy = y + j; if (cx < 0 || cy < 0 || cx >= NW || cy >= NH) return 'That’s outside the wall.'; if (fixAt(cx, cy)) return 'Something’s in the way.'; if (n.rooms.some((q) => cx >= q.x && cx < q.x + area(q).w && cy >= q.y && cy < q.y + area(q).h)) return 'There’s a chamber there already.'; }
  if (y + R.h >= NH && x <= CRACK.x && x + R.w > CRACK.x - 0.5) return 'That would block the crack.';
  if (R.cold && !touches(r, 'cold')) return 'It has to touch the cold pipe.';
  const c = combs(s, r).find((q) => q.rooms.includes(r)); if (!c.hold) return 'Nothing to hang it from.';
  let bare = 0; for (const q of c.rooms) bare += area(q).wt; if (bare > c.hold) return `Too heavy: ${Math.ceil(bare)} on a hold of ${Math.floor(c.hold)}.`;
  return '';
}
export function preview(s, k, x, y) { const r = { k, x, y, got: 0, done: false }, c = combs(s, r).find((q) => q.rooms.includes(r)); return { hold: c.hold, full: c.full, why: whyNot(s, k, x, y), low: reached(r) }; }
export function plan(s, k, x, y) { if (whyNot(s, k, x, y)) return null; const r = { id: s.nest.nextId++, k, x, y, got: 0, done: false }; s.nest.rooms.push(r); return r; }
export function remove(s, id) { const n = s.nest, r = n.rooms.find((q) => q.id === id); if (!r) return false; n.rooms = n.rooms.filter((q) => q !== r); n.scrap = Math.min(N.scrap, n.scrap + Math.floor(r.got / 2)); return true; }
export const roomAt = (n, x, y) => n.rooms.find((r) => x >= r.x && y >= r.y && x < r.x + area(r).w && y < r.y + area(r).h) || null;
export const middle = (r) => ({ x: r.x + area(r).w / 2, y: r.y + area(r).h / 2 });
const far = (x, y) => Math.hypot(x - CRACK.x, y - CRACK.y);
// Is any of it near enough for the needle?
export function reached(r) { const { w, h } = area(r), x = Math.max(r.x, Math.min(r.x + w, CRACK.x)), y = Math.max(r.y, Math.min(r.y + h, CRACK.y)); return far(x, y) < N.reach && x < 12; }
// Where everyone runs: the bolt-hole, or else the finished chamber farthest from the crack, or a high corner of bare plaster.
export function refuge(n) { const b = done(n, 'bolt')[0]; if (b) return middle(b); const r = n.rooms.filter((q) => q.done && !reached(q)).sort((p, q) => far(middle(q).x, middle(q).y) - far(middle(p).x, middle(p).y))[0]; return r ? middle(r) : { x: 1.6, y: 6 }; }

// ---- every tick ----
const rnd = (a, b) => a + Math.random() * (b - a);
function go(a, p, v, dt) { const n = a.n, dx = p.x - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy); if (d < 0.05) { n.m = false; return true; } const st = Math.min(d, v * dt); n.x += dx / d * st; n.y += dy / d * st; n.dx = dx / d; n.dy = dy / d; n.m = true; return d - st < 0.05; }
const inRoom = (r, a) => ({ x: r.x + 0.5 + ((a.id * 37) % 100) / 100 * (area(r).w - 1), y: r.y + 0.6 + ((a.id * 61) % 100) / 100 * (area(r).h - 1) });
export const nestSpot = () => ({ x: CRACK.x + rnd(-0.4, 0.4), y: CRACK.y, dx: 0, dy: -1, m: false });

export function tickNest(s, dt, say, kill) {
  const n = s.nest, hush = !!s.scatter; let loud = 0; const safe = n.move ? refuge(n) : null, biters = s.seal && s.ants.some((a) => a.kind === 'chewer' && a.state === 'home' && !a.sick);
  for (const a of s.ants) {
    if (a.state === 'den') continue;
    if (a.state !== 'home') { if (a.job) { drop(s, a); } a.n = null; continue; }
    if (!a.n) a.n = nestSpot(); const v = N.walk * a.spd * (a.kind === 'queen' ? 0.6 : 1);
    if (safe) { if (a.job) drop(s, a); go(a, { x: safe.x + a.j * 0.8, y: safe.y + ((a.id * 61) % 100) / 100 - 0.5 }, v * 1.5, dt); continue; }
    if (a.kind === 'queen') { const r = done(n, 'nook')[0]; go(a, r ? middle(r) : FLOOR.queen, v, dt); continue; }
    if (hush) { a.n.m = false; continue; }
    if (a.sick > 0) { if (a.job) drop(s, a); go(a, { x: 2.6 + a.j * 0.9, y: 13.4 }, v * 0.3, dt); continue; }
    // Caulked in: every Chewer bites at the plug. With no Chewers the others do, four times as slowly.
    if (s.seal && (a.kind === 'chewer' || !biters)) { if (a.job) drop(s, a); if (go(a, { x: CRACK.x + a.j * 0.7, y: CRACK.y - 0.1 }, v, dt)) { a.n.m = true; a.n.dx = 0; a.n.dy = 1; loud++; gnaw(s, a.kind === 'chewer' ? dt : dt / 4, say); } continue; }
    if (a.kind === 'chewer') { if (chew(s, a, v, dt, say)) { const r = a.job && n.rooms.find((q) => q.id === a.job.id); if (r && r.y + area(r).h > N.noisy) loud++; continue; } }
    // Otherwise: Minders keep to the nursery, the rest to the roosts, wandering now and then.
    if (!a.idle || (a.idle.t -= dt) < 0) { const L = a.kind === 'minder' ? done(n, 'nursery') : done(n, 'roost'), r = L.length ? L[Math.floor(Math.random() * L.length)] : null; a.idle = { t: rnd(3, 11), p: r && Math.random() < 0.85 ? { x: r.x + rnd(0.5, area(r).w - 0.5), y: r.y + rnd(0.5, area(r).h - 0.4) } : { x: rnd(1.3, 11.6), y: rnd(12.9, 13.6) } }; }
    go(a, a.idle.p, v * 0.55, dt);
  }
  // Chewing low down is heard by anyone in the kitchen, unless you Scatter: then the whole wall goes quiet.
  n.loud = loud && s.visit && s.visit.st === 'in' ? loud : 0;
  if (n.loud) { s.notice = Math.min(100, s.notice + 0.45 * loud * dt); s.noticeOn = true; if (!s.visit.heard) { s.visit.heard = true; say(s, 'heard'); } }
  // Too heavy: it creaks, then the worst-held chamber tears off.
  const bad = combs(s).filter((c) => c.wt > c.hold + 0.01); n.bad = bad.flatMap((c) => c.rooms.map((r) => r.id));
  if (!bad.length) n.creakT = Math.max(0, n.creakT - dt * 2);
  else { if (!n.creakT) say(s, 'creak'); n.creakT += dt; if (n.creakT > N.creak) { n.creakT = 0.01; const r = bad[0].rooms.slice().sort((p, q) => grip(p, s) - grip(q, s) || q.y - p.y)[0]; fall(s, r, say); s.notice = Math.min(100, s.notice + 6); s.noticeOn = true; } }
  if (n.needle) tickNeedle(s, dt, say, kill);
  trim(s, say);
}
// Gone: half its paper ends up on the floor.
export function fall(s, r, say) { const n = s.nest; n.rooms = n.rooms.filter((q) => q !== r); n.scrap = Math.min(N.scrap, n.scrap + Math.floor(r.got / 2)); for (const a of s.ants) if (a.job && a.job.id === r.id) a.job.id = 0; n.falls = (n.falls || 0) + 1; say(s, 'collapse', ROOMS[r.k].name, middle(r).x, middle(r).y); }
// What no longer fits is lost.
function trim(s, say) { const c = cap(s); if (s.crumbs > c.crumbs) { const k = s.crumbs - c.crumbs; s.crumbs = c.crumbs; say(s, 'spilt', String(k)); } if (s.eggs.length > c.eggs + 1) { s.eggs.length = c.eggs + 1; say(s, 'eggsLost'); } }

function drop(s, a) { if (a.job && a.job.has) s.nest.scrap++; a.job = null; }
// A Chewer: take a scrap from the pile, chew it soft, carry it up, press it on.
function chew(s, a, v, dt, say) {
  const n = s.nest, per = has(s, 'fast') ? 2 : 1, need = (r) => Math.ceil((area(r).cost - r.got) / per) - s.ants.filter((q) => q !== a && q.job && q.job.id === r.id).length;
  if (!a.job) { if (n.scrap < 1) return false; const r = n.rooms.find((q) => !q.done && need(q) > 0); if (!r) return false; a.job = { id: r.id, st: 'fetch', t: 0, has: false }; }
  const J = a.job, r = n.rooms.find((q) => q.id === J.id); if (!r || r.done) { drop(s, a); return false; }
  const mill = done(n, 'mill')[0];
  if (J.st === 'fetch') { if (go(a, { x: FLOOR.scrap.x + a.j * 0.9, y: FLOOR.scrap.y }, v, dt)) { if (n.scrap < 1) { a.job = null; return false; } n.scrap--; J.has = true; J.st = 'chew'; J.t = 0; } }
  else if (J.st === 'chew') { a.n.m = false; if ((J.t += dt) > N.chew / (mill ? 2 : 1)) J.st = 'carry'; }
  else if (go(a, inRoom(r, a), v * 0.8, dt)) { r.got = Math.min(area(r).cost, r.got + per); J.has = false; a.job = null; say(s, 'press', '', middle(r).x, middle(r).y); if (r.got >= area(r).cost) { r.done = true; s.stats.rooms = (s.stats.rooms || 0) + 1; say(s, 'built', r.k, middle(r).x, middle(r).y); } }
  return true;
}

// ---- the needle: she has found the crack ----
export function beginNeedle(s) { s.nest.needle = { t: 0, n: 0, st: 'rest', wait: 0.6, a: Math.PI / 2, u: 0 }; }
const seg = (q, u) => ({ x: CRACK.x + Math.cos(q.a) * N.reach * u, y: CRACK.y - Math.sin(q.a) * N.reach * u });
export const needleTip = (q) => seg(q, q.u);
function tickNeedle(s, dt, say, kill) {
  const n = s.nest, q = n.needle; q.t += dt; q.wait -= dt;
  if (q.st === 'rest') { q.u = Math.max(0, q.u - dt * 5); if (q.wait > 0) return; if (q.n >= N.jabs) { n.needle = null; say(s, 'needleGone'); return; } q.n++; q.st = 'aim'; q.wait = N.aim; q.a = rnd(0.12, 0.88) * Math.PI; const L = n.rooms.filter((r) => reached(r)); if (L.length && Math.random() < 0.55) { const m = middle(L[Math.floor(Math.random() * L.length)]); q.a = Math.atan2(CRACK.y - m.y, m.x - CRACK.x); } say(s, 'aim', '', CRACK.x, CRACK.y); return; }
  if (q.st === 'aim') { if (q.wait > 0) return; q.st = 'jab'; q.wait = 0.2; say(s, 'jab', '', CRACK.x, CRACK.y); return; }
  q.u = Math.min(1, q.u + dt * 9); if (q.wait > 0) return; q.st = 'rest'; q.wait = 0.55;
  // Whatever's along it is hit. A chamber tears the first time and comes down the second.
  const hit = new Set(), near = (a) => { for (let u = 0.08; u <= 1; u += 0.05) { const p = seg(q, u); if (Math.hypot(a.x - p.x, a.y - p.y) < 0.75) return true; } return false; };
  for (let u = 0.05; u <= 1; u += 0.04) { const p = seg(q, u), r = roomAt(n, p.x, p.y); if (r) hit.add(r); }
  for (const r of hit) { if (r.torn || !r.done) fall(s, r, say); else { r.torn = true; r.done = false; r.got = Math.ceil(area(r).cost / 2); say(s, 'torn', ROOMS[r.k].name, middle(r).x, middle(r).y); if (r.k === 'nursery' && !(n.move && (done(n, 'bolt').length || has(s, 'carry'))) && s.eggs.length) { s.eggs.pop(); say(s, 'eggsLost'); } } }
  for (const a of s.ants) if (a.state === 'home' && a.n && near(a.n)) { if (a.kind === 'queen' && !s.tut.needled) { s.tut.needled = true; n.move = true; say(s, 'queenRuns'); } else kill(s, a, 'needled'); }
}
