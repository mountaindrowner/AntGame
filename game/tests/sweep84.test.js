// Bug sweep (build 84): each test is a reviewer's reproduction of a bug, which now must not happen.
import test from 'node:test';
import assert from 'node:assert/strict';
import SIM from '../src/sim/sim.js';
import { mkAnt } from '../src/sim/world.js';
import { hurtAnt } from '../src/sim/combat.js';
import { bite } from '../src/sim/progress.js';
import { tickMaintenance } from '../src/sim/nest.js';

const rnd0 = Math.random; test.after(() => { Math.random = rnd0; });
const seedA = (n) => { let sd = n; Math.random = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; }; };
const seedB = (n) => { let sd = n; Math.random = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; }; };
const { T, REGION, NW, nidx, SHAFT } = SIM;
const step = (s, sec, f) => { for (let i = 0; i < sec * 20; i++) { if (f) f(); SIM.tick(s, 0.05); } };
const place = (a, x, y) => { a.x = x; a.y = y; a.tx = Math.floor(x / T); a.ty = Math.floor(y / T); };

// ---------- combat: a founded colony with the yard quietened ----------
function founded(sd = 7) {
  seedA(12345);
  const s = SIM.create(sd), q = s.queen;
  SIM.queenDig(s, q.x, q.y + 1); SIM.queenDig(s, q.x, q.y + 1); SIM.buildNest(s); s.seen.intro = 'done';
  step(s, 25);
  s.spider = null; s.spiderRespawn = 1e9; s.director.next = 1e9; s.critters = []; s.bugT = -1e9; s.strikeT = s.strikeT.map(() => 1e9); s.rain.next = 1e9;
  return s;
}
const daughter = (s, key, dx) => ({ key, oid: 0, region: 0, ex: s.world.ex + dx, ey: s.world.ey, state: 'ready', tunnel: { progress: 1, need: 1 }, pop: {}, real: false, eggT: -1e9, hatched: 0, rooms: [null, null] });
function wild() { const s = founded(); s.daughters = ['war', 'garden', 'quarry'].map((k, i) => daughter(s, k, 200 + i * 10)); s.active[REGION.drain] = true; step(s, 3); return s; }
function soldiers(s, n, x, y) {
  SIM.stress(s, n); const out = s.ants.slice(-n);
  out.forEach((a, i) => Object.assign(a, { caste: 'soldier', state: 'patrol', hp: 99, x: x + (i % 6 - 3) * 6, y: y + Math.floor(i / 6) * 6, tx: Math.floor(x / T), ty: Math.floor(y / T) }));
  return out;
}
function gulped() {
  const s = wild(), b = s.bosses.duke; b.mode = 'fight';
  s.muster = { x: Math.floor(b.hx / T), y: Math.floor(b.hy / T), t0: 0, sent: 9, from: { main: 3, war: 3, garden: 3 } };
  const out = soldiers(s, 9, b.x, b.y); out.forEach((a) => { a.muster = true; }); b.cd = 99; b.diveCd = 99;
  b.atk = { kind: 'grab', x: b.x, y: b.y, r: 4 * T, t: 0, at: 0.05 }; step(s, 0.2, () => { s.colony.protein = 200; });
  return { s, b, ids: new Set(b.belly.ids) };
}

test('a spray no longer wakes a wild boss without its muster', () => {
  const s = wild(), b = s.bosses.duke, P = s.player; s.colony.evo.formic = true;
  P.inNest = false; P.ant.state = 'player'; place(P.ant, b.x + 3 * T, b.y); P.tx = null; step(s, 1);
  assert.ok(SIM.useAbility(s, 'spray', b.x, b.y)); step(s, 0.2);
  assert.equal(b.mode, 'idle');
});

test('dying on the Oak does not leave the next hatchling climbing', () => {
  const s = founded(), P = s.player; P.inNest = false; const me = P.ant; me.state = 'climb'; me.climb = 300; P.climb = 'up';
  hurtAnt(s, me, 999, 'hornet'); assert.equal(P.climb, null);
  let n = 0; while (!P.ant && n++ < 2000) step(s, 0.05, () => { s.colony.store = 200; s.colony.water = 50; });
  assert.ok(P.ant); step(s, 3); assert.notEqual(P.ant.state, 'climb'); assert.ok(!P.ant.climb);
});

test("ants in the Duke's belly stay there through a save, and through End muster", () => {
  { const { s, ids } = gulped(); assert.ok(ids.size > 0);
    const s2 = SIM.deserialize(SIM.serialize(s)); assert.ok(s2.ants.filter((a) => ids.has(a.id)).every((a) => a.state === 'away')); }
  { const { s, b, ids } = gulped(); const d0 = s.colony.deaths.duke || 0; SIM.endMuster(s);
    assert.ok(s.ants.filter((a) => ids.has(a.id)).every((a) => a.state === 'away'));
    step(s, 6, () => { s.colony.protein = 200; b.cd = 99; b.diveCd = 99; }); assert.equal((s.colony.deaths.duke || 0) - d0, ids.size); }
});

test('Old Blind surfaces again after an eruption everyone walked away from', () => {
  const s = founded(); s.daughters = ['war', 'garden', 'quarry'].map((k, i) => daughter(s, k, 200 + i * 10));
  s.colony.zones = { ...(s.colony.zones || {}), fire: 1 }; step(s, 4);
  const b = s.bosses.blind; assert.ok(b); s.colony.evo.supercolony = true;
  const from = {}; ['main', 'war', 'garden', 'quarry', 'brood'].forEach((k) => { from[k] = 3; });
  s.muster = { x: Math.floor(b.hx / T), y: Math.floor(b.hy / T), t0: s.t, sent: 15, from, arrived: 0 };
  const out = soldiers(s, 6, b.x + 6 * T, b.y);
  const keep = () => { s.colony.store = 150; s.colony.protein = 200; out.forEach((a, i) => { if (a.state !== 'dead') { a.hp = 999; place(a, b.hx + 6 * T + i * 3, b.hy); } }); };
  let n = 0; while (!(b.under && b.atk) && n++ < 400) step(s, 0.05, keep);
  assert.ok(b.atk, 'an eruption was called');
  step(s, 10, () => { s.colony.store = 150; for (const a of s.ants) if (!a.team && a.state !== 'dead' && a.x != null && Math.hypot(a.x - b.x, a.y - b.y) < 32 * T) place(a, b.x + 40 * T, b.y); });
  assert.equal(b.mode, 'idle'); assert.ok(b.burrowT <= 3.5);
  const hp0 = b.hp; step(s, 30, keep); assert.ok(hp0 - b.hp > 0, 'it can be hurt again');
});

test("patrol soldiers who join the antlion's fight keep off her sand", () => {
  const s = founded(); s.active[REGION.sandbox] = true; const b = SIM.ensureBoss(s, 'antlion'), p = s.world.pits[b.pit]; b.mode = 'fight';
  const sol = []; for (let i = 0; i < 6; i++) { const a = mkAnt(s, 'soldier', 'patrol', 0, 0, 0); place(a, p.x * T + Math.cos(i) * 6 * T, p.y * T + Math.sin(i) * 6 * T); a.explore = -1e9; a.hp = 999; s.ants.push(a); sol.push(a); }
  const d0 = s.colony.deaths.antlion || 0; step(s, 20, () => { b.cd = 99; b.atk = null; s.colony.protein = 200; s.colony.store = 150; });
  assert.equal((s.colony.deaths.antlion || 0) - d0, 0);
});

test('you bite the caterpillar once a tick, not twice', () => {
  const s = founded(), P = s.player; P.inNest = false; P.ant.state = 'player';
  if (!s.cat) { s.catRespawn = 0; step(s, 0.1); }
  const c = s.cat; assert.ok(c); c.hp = c.maxHp = 1e6; c.wander = 1e9; c.gx = c.x; c.gy = c.y;
  for (const a of s.ants) if (!a.isPlayer && a.x != null && Math.hypot(a.x - c.x, a.y - c.y) < 10 * T) place(a, a.x + 60 * T, a.y);
  place(P.ant, c.x + T, c.y); P.tx = null;
  const hp0 = c.hp; step(s, 1, () => { place(P.ant, c.x + T, c.y); P.hunger = 100; P.ant.hp = 99; });
  assert.ok(Math.abs((hp0 - c.hp) - bite(s, P.ant, 'cat')) < 0.05);
});

// ---------- the nest: a small colony ----------
const run = (s, sec) => { for (let i = 0; i < sec * 20; i++) { if (i % 100 === 0) Object.assign(s.colony, { store: 40, water: 10, protein: 40 }); SIM.tick(s, 0.05); } };
function colony(n = 5, caste = 'soldier') {
  seedB(81);
  const s = SIM.create(7), q = s.queen;
  SIM.queenDig(s, q.x, q.y + 1); SIM.queenDig(s, q.x, q.y + 1); SIM.buildNest(s); s.seen.intro = 'done';
  run(s, 30); for (let k = 0; k < n; k++) { SIM.queueEgg(s, 'forager'); run(s, 25); }
  if (caste) for (const a of s.ants) if (!a.team && !a.isPlayer && a.state !== 'dead') { a.caste = caste; a.hp = SIM.CASTES[caste].hp; }
  s.spider = null; s.director.next = 1e9;
  return s;
}

test('a door guard sent home goes back out to its post', () => {
  const s = colony(12); run(s, 30);
  const a = SIM.posted(s)[0]; assert.ok(a);
  a.state = 'return'; place(a, (s.colony.ex + 5.5) * T, (s.colony.ey + 0.5) * T);
  let short = 0; for (let k = 0; k < 240; k++) { run(s, 1); if (SIM.posted(s).filter((o) => o.state === 'patrol' || o.state === 'fight').length < 2) short++; }
  assert.ok(short < 30, `door short-handed ${short} s of 240`);
});

test('a cave-in never lands on an ant', () => {
  const s = colony(4, 'forager'), b = s.ants.find((a) => !a.team && !a.isPlayer); b.caste = 'builder';
  for (let x = 13; x <= 34; x++) { s.nest.cells[nidx(x, 6)] = 1; s.nest.cells[nidx(x, 9)] = 1; }
  for (let y = 1; y <= 9; y++) s.nest.cells[nidx(SHAFT, y)] = 1; s.nest.ver++; s.t = Math.max(s.t, 300);
  let cand = null; for (let y = 2; y < SIM.NH && !cand; y++) for (let x = 1; x < NW - 1; x++) { if (s.nest.cells[nidx(x, y)] !== 1 || SIM.soilTier(y) >= 3) continue; cand = [x, y]; break; }
  Object.assign(b, { state: 'in', nx: cand[0] + 0.5, ny: cand[1] + 0.5, ntx: cand[0], nty: cand[1], goal: 'idle', rest: 0, task: null });
  const r = Math.random; Math.random = () => 0; s.colony.wearT = 1; tickMaintenance(s, 0.05); Math.random = r;
  assert.equal(s.nest.cells[nidx(...cand)], 1, "the builder's own cell stays open");
});

test('a builder filling a side tunnel stands on the shaft side, not in the pocket', () => {
  const s = colony(4, 'forager'), b = s.ants.find((a) => !a.team && !a.isPlayer); b.caste = 'builder';
  for (const a of s.ants) if (!a.team && !a.isPlayer && a !== b) a.caste = 'nurse';
  for (let x = SHAFT + 1; x <= 30; x++) s.nest.cells[nidx(x, 1)] = 1; s.nest.ver++;
  assert.ok(SIM.toggleFillOrder(s, 29, 1)); run(s, 120);
  assert.equal(s.nest.cells[nidx(29, 1)], 0, 'filled');
  assert.ok(Math.floor(b.nx) < 29, `builder at ${Math.floor(b.nx)},${Math.floor(b.ny)}, not walled in at 30,1`);
});

test("a room's work is credited only to builders standing at it", () => {
  const s = colony(3, 'builder'), r = s.queen.room, feed = () => Object.assign(s.colony, { store: 60, water: 20, grit: 40 });
  const carve = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) s.nest.cells[y * NW + x] = 1; s.nest.ver++; };
  feed(); const xe = r.x0 + r.w; carve(xe, r.y0 + 2, 6, 1); assert.ok(SIM.queueRoom(s, 'hatchery', [xe + 2, r.y0 + 5]));
  carve(r.x0 - 1, r.y0 + 1, 1, 1); carve(r.x0 - 6, r.y0, 5, 3); feed(); assert.ok(SIM.queueRoom(s, 'store', null, [r.x0 - 6, r.y0]));
  const [A] = s.colony.buildQueue;
  for (let i = 0; i < 400 && !s.ants.some((a) => a.task === 'j' && a.atWork); i++) SIM.tick(s, 0.05);
  for (let y = A.y0; y < A.y0 + A.h; y++) for (let x = A.x0; x < A.x0 + A.w; x++) s.nest.cells[y * NW + x] = 1; for (const d of A.doors) s.nest.cells[d[1] * NW + d[0]] = 1; s.nest.ver++;
  s.nest.digOrders = s.nest.digOrders.filter((o) => !(o.x >= A.x0 - 1 && o.x <= A.x0 + A.w && o.y >= A.y0 - 1 && o.y <= A.y0 + A.h));
  const a0 = A.progress; for (let i = 0; i < 20; i++) SIM.tick(s, 0.05);
  assert.ok(A.progress - a0 < 0.5, `the hatchery gained ${(A.progress - a0).toFixed(2)} in 1 s with no one in it`);
});

test('saves keep what an ant carries from a held region, Defend, and widow silk', () => {
  const s = colony(2, null), a = s.ants.find((o) => !o.team && !o.isPlayer && o.state !== 'dead');
  Object.assign(a, { ireg: 5, defendT: 12, lockT: 3 });
  const b = SIM.deserialize(SIM.serialize(s)).ants.find((o) => o.id === a.id);
  assert.deepEqual([b.ireg, b.defendT, b.lockT], [5, 12, 3]);
});
