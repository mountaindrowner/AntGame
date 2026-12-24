// The tea-towel drawer: building in cloth (docs/HOUSE.md section 6, slice H2b). The same grid, cards and workers as
// the wall (nest.js), and the opposite habit. The drawer is full; you hollow pockets out of it. Each time someone uses
// it, it shuts on you: a pocket holds only if it has as many stitches as the squeeze pushes on it. Rules only: no DOM,
// no renderer. Places are in cells, x across and y down.
import { has } from './lessons.js';

export const NW = 14, NH = 6;
export const SPOT = { x: 106, y: 22 };                            // where ants climb up to it: under the counter by the fridge
export const MOUTH = { x: 13.6, y: 5.6 };                         // where they come into the pile
export const N = {
  walk: 2.6, hollow: 1.7, stitch: 2.4, lint: 2,                   // cells a second in cloth; seconds of work; what a stitch costs
  maxLint: 16, maxStitch: 6, beds: 6, eggs: 1, warn: 5.5, bud: 5, guards: 5, minCrowd: 12, egg: 2,
};
// lint: what hollowing it out gives, the first time.
export const ROOMS = {
  queen: { name: 'Young queen’s pocket', w: 3, h: 2, cost: 5, lint: 2, max: 1, text: 'She settles in, and has room for 2 more eggs. In the warm an egg takes only 2 crumbs.' },
  nursery: { name: 'Lint nursery', w: 3, h: 2, cost: 6, lint: 2, text: 'Room for 5 more eggs. The deeper in the pile, the warmer, and the faster they hatch.' },
  fold: { name: 'Fold', w: 3, h: 2, cost: 5, lint: 2, text: 'Beds for 8 more ants.' },
  thread: { name: 'Pulled thread', w: 1, h: 1, cost: 3, lint: 4, text: 'Nobody lives here. It gives lint for stitching, but it’s one more hole in the cloth.' },
};
export const ORDER = ['queen', 'nursery', 'fold', 'thread'];

export const newDrawer = () => ({ medium: 'cloth', rooms: [], nextId: 1, lint: 4, eggs: [], brace: false, squeeze: null, squeezes: 0, lost: 0 });
export const done = (d, k) => d.rooms.filter((r) => r.k === k && r.done);
const area = (r) => ROOMS[r.k];
export const middle = (r) => ({ x: r.x + area(r).w / 2, y: r.y + area(r).h / 2 });
export const roomAt = (d, x, y) => d.rooms.find((r) => x >= r.x && y >= r.y && x < r.x + area(r).w && y < r.y + area(r).h) || null;
// How far in it is from the drawer's wood: 0 against a side or the bottom, 1 near, 2 deep.
export function depth(r) { const { w, h } = area(r); return Math.min(2, r.x, NW - r.x - w, NH - r.y - h); }
const gap = (a, b) => { const A = area(a), B = area(b); return Math.max(a.x - b.x - B.w, b.x - a.x - A.w, a.y - b.y - B.h, b.y - a.y - A.h); };
export const beside = (d, r) => d.rooms.filter((q) => q !== r && q.id !== r.id && gap(q, r) < 2);
// The stitches it needs: the wood takes the strain at the sides, and every hole close by makes it worse.
// (Double stitch, once learned, takes one off.)
export const press = (d, r) => Math.max(0, 1 + depth(r) + beside(d, r).length - (d.easy || 0));
export const warm = (r) => [1.3, 1.8, 2.6][depth(r)];

export const beds = (d) => (d ? N.beds + 8 * done(d, 'fold').length : 0);
export const eggRoom = (d) => N.eggs + 2 * done(d, 'queen').length + 5 * done(d, 'nursery').length;

export function whyNot(d, k, x, y) {
  const R = ROOMS[k], r = { k, x, y };
  if (R.max && d.rooms.filter((q) => q.k === k).length >= R.max) return 'One is enough.';
  if (x < 0 || y < 0 || x + R.w > NW || y + R.h > NH) return 'That’s outside the drawer.';
  if (x + R.w > MOUTH.x && y + R.h > MOUTH.y) return 'That would block the way in.';
  for (const q of d.rooms) { const g = gap(q, r); if (g < 0) return 'There’s a pocket there already.'; if (g < 1) return 'Leave some cloth between pockets.'; }
  return '';
}
export function preview(d, k, x, y) { const r = { id: -1, k, x, y }, b = beside(d, r); return { why: whyNot(d, k, x, y), press: press(d, r), beside: b.length, depth: depth(r) }; }
export function plan(d, k, x, y) { if (whyNot(d, k, x, y)) return null; const r = { id: d.nextId++, k, x, y, got: 0, done: false, st: 0, want: 0, pulled: false }; d.rooms.push(r); return r; }
export function remove(d, id) { const r = d.rooms.find((q) => q.id === id); if (!r) return false; d.rooms = d.rooms.filter((q) => q !== r); d.lint = Math.min(N.maxLint, d.lint + (r.want - r.st) * N.lint); return true; }
// Order one more stitch: paid for now, sewn when someone gets there.
export function stitchLock(d, r) { return !r ? 'No pocket.' : r.want >= N.maxStitch ? 'It can’t take more stitches.' : d.lint < N.lint ? 'Not enough lint. Hollow out another pocket, or pull a thread.' : ''; }
export function stitch(d, id) { const r = d.rooms.find((q) => q.id === id); if (stitchLock(d, r)) return false; d.lint -= N.lint; r.want++; return true; }

// ---- every tick ----
const rnd = (a, b) => a + Math.random() * (b - a);
export const spot = () => ({ x: MOUTH.x + rnd(-0.3, 0.2), y: MOUTH.y - rnd(0, 0.4), dx: -1, dy: 0, m: false });
function go(n, p, v, dt) { const dx = p.x - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy); if (d < 0.05) { n.m = false; return true; } const st = Math.min(d, v * dt); n.x += dx / d * st; n.y += dy / d * st; n.dx = dx / d; n.dy = dy / d; n.m = true; return d - st < 0.05; }
const inRoom = (r, a) => ({ x: r.x + 0.4 + ((a.id * 37) % 100) / 100 * (area(r).w - 0.8), y: r.y + 0.5 + ((a.id * 61) % 100) / 100 * (area(r).h - 0.8) });
export const crew = (s) => s.ants.filter((a) => a.state === 'den' && a.kind !== 'princess');
export const princess = (s) => s.ants.find((a) => a.state === 'den' && a.kind === 'princess') || null;
// Braced: two ants with their backs to the cloth are worth a stitch. The weakest pockets first.
export function braced(s) {
  const d = s.drawer, out = new Map(); if (!d || !d.brace) return out; let n = Math.floor(crew(s).length / 2);
  for (const r of d.rooms.filter((q) => q.done && q.k !== 'thread' && q.st < press(d, q)).sort((p, q) => (press(d, p) - p.st) - (press(d, q) - q.st) || (q.k === 'queen') - (p.k === 'queen'))) { const k = Math.min(n, press(d, r) - r.st); if (!k) break; out.set(r.id, k); n -= k; }
  return out;
}

export function tickDrawer(s, dt, say, kill, hatch) {
  const d = s.drawer; if (!d) return; const q = princess(s), L = crew(s), br = braced(s), posts = []; for (const [id, k] of br) for (let i = 0; i < k * 2; i++) posts.push(d.rooms.find((r) => r.id === id));
  L.forEach((a, i) => {
    if (!a.n) a.n = spot(); const v = N.walk * a.spd;
    if (d.brace) { a.job = null; const r = posts[i] || d.rooms.find((p) => p.done && p.st >= press(d, p)); go(a.n, r ? inRoom(r, a) : MOUTH, v * 2, dt); return; }
    if (work(s, d, a, v, dt, say)) return;
    if (!a.idle || (a.idle.t -= dt) < 0) { const R = d.rooms.filter((r) => r.done && r.k !== 'thread' && (a.kind !== 'minder' || r.k === 'nursery' || !done(d, 'nursery').length)), r = R[Math.floor(Math.random() * R.length)]; a.idle = { t: rnd(3, 10), p: r ? { x: r.x + rnd(0.5, area(r).w - 0.5), y: r.y + rnd(0.6, area(r).h - 0.4) } : { x: MOUTH.x - rnd(0, 1.2), y: MOUTH.y } }; }
    go(a.n, a.idle.p, v * 0.5, dt);
  });
  if (q) { if (!q.n) q.n = spot(); const r = done(d, 'queen')[0]; go(q.n, r ? middle(r) : { x: MOUTH.x - 0.8, y: MOUTH.y - 0.2 }, N.walk * (d.brace ? 1.4 : 0.7), dt); }
  // Eggs: each lies in a pocket, and the pocket's warmth hatches it.
  const slots = eggSlots(d), mind = (1 + 0.1 * Math.min(4, L.filter((a) => a.kind === 'minder').length)) * (has(s, 'pile') ? 1.4 : 1);
  d.eggs.forEach((e, i) => { e.t += dt * (slots[i] && slots[i].k === 'nursery' ? warm(slots[i]) : 1) * mind; });
  for (const e of d.eggs.filter((g) => g.t >= hatch.time)) { d.eggs.splice(d.eggs.indexOf(e), 1); hatch.born(e.kind); }
  if (d.squeeze) tickSqueeze(s, d, dt, say, kill);
}
// Which pocket each egg lies in: the warmest nursery first.
export function eggSlots(d) { const out = []; for (const r of done(d, 'nursery').slice().sort((a, b) => warm(b) - warm(a))) for (let i = 0; i < 5; i++) out.push(r); for (const r of done(d, 'queen')) out.push(r, r); return out; }

function work(s, d, a, v, dt, say) {
  const need = (r) => (!r.done ? 3 : r.want > r.st ? 2 : 0) - s.ants.filter((b) => b !== a && b.state === 'den' && b.job && b.job.id === r.id).length;
  if (!a.job) { const r = d.rooms.filter((p) => need(p) > 0).sort((p, q) => (p.done && p.want > p.st ? 0 : 1) - (q.done && q.want > q.st ? 0 : 1) || p.id - q.id)[0]; if (!r) return false; a.job = { id: r.id, t: 0 }; }
  const r = d.rooms.find((p) => p.id === a.job.id); if (!r || (r.done && r.want <= r.st)) { a.job = null; return false; }
  if (!go(a.n, inRoom(r, a), v, dt)) return true; a.n.m = false; a.job.t += dt * (a.kind === 'minder' ? 1.6 : 1);
  if (!r.done) { if (a.job.t >= N.hollow) { a.job = null; r.got++; say(s, 'tease', '', middle(r).x, middle(r).y); if (r.got >= area(r).cost) { r.done = true; if (!r.pulled) { r.pulled = true; d.lint = Math.min(N.maxLint, d.lint + area(r).lint); } s.stats.rooms = (s.stats.rooms || 0) + 1; say(s, 'hollowed', r.k, middle(r).x, middle(r).y); } } }
  else if (a.job.t >= N.stitch) { a.job = null; r.st++; say(s, 'stitched', '', middle(r).x, middle(r).y); }
  return true;
}

// ---- someone wants a tea towel ----
export function beginSqueeze(s, say) { const d = s.drawer; if (!d || d.squeeze) return; d.squeeze = { st: 'open', t: 0 }; say(s, 'drawerOpen', '', SPOT.x, SPOT.y); }
function tickSqueeze(s, d, dt, say, kill) {
  const q = d.squeeze; q.t += dt;
  if (q.st === 'open') { if (q.t < N.warn) return; q.st = 'shut'; q.t = 0; d.squeezes++; say(s, 'drawerShut', '', SPOT.x, SPOT.y); squash(s, d, say, kill); return; }
  if (q.t > 1.1) { if (has(s, 'spring')) for (const r of d.rooms) if (r.pulled && !r.done && !r.got) { r.got = area(r).cost; r.done = true; } d.squeeze = null; d.brace = false; say(s, 'squeezeOver', String(q.fell || 0)); }
}
function squash(s, d, say, kill) {
  const br = braced(s), bad = d.rooms.filter((r) => r.got > 0 && r.st + (br.get(r.id) || 0) < press(d, r)), slots = eggSlots(d); d.squeeze.fell = bad.length;
  const dead = new Set(d.eggs.map((e, i) => (bad.includes(slots[i]) ? e : null)).filter(Boolean)); if (dead.size) { d.eggs = d.eggs.filter((e) => !dead.has(e)); say(s, 'eggsCrushed', String(dead.size)); }
  for (const r of bad) {
    for (const a of s.ants) if (a.state === 'den' && a.n && a.n.x > r.x && a.n.x < r.x + area(r).w && a.n.y > r.y && a.n.y < r.y + area(r).h) { if (a.kind === 'princess' ? s.tut.squeezed : a.id % 2) { d.lost++; kill(s, a, 'squeezed'); } else if (a.kind === 'princess') { s.tut.squeezed = true; say(s, 'princessSpared'); } }
    if (r.k === 'thread') { d.rooms = d.rooms.filter((q) => q !== r); say(s, 'closed', '', middle(r).x, middle(r).y); continue; } // (a pulled thread just closes up again)
    const lost = r.st; r.got = 0; r.done = false; r.want -= lost; r.st = 0; say(s, 'closed', ROOMS[r.k].name, middle(r).x, middle(r).y);
  }
}
