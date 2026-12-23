// The house, slice H1 (docs/HOUSE.md): the first night in the kitchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/house/sim.js';
import * as Q from '../src/house/nest.js';
import { ahead, clear, field, HOME, idx, LAIR, makeGrid, open, PIECES } from '../src/house/map.js';

const run = (s, sec) => { for (let i = 0; i < sec * 20; i++) S.tick(s, 0.05); };
const until = (s, fn, max = 60) => { for (let i = 0; i < max * 20; i++) { if (fn()) return true; S.tick(s, 0.05); } return fn(); };
// A kitchen already settled, at night, with nobody due.
function home() { const s = S.create(); run(s, 7); s.tut.first = s.tut.visit = true; s.settled = true; for (const a of s.ants) if (a.id !== s.you) { a.state = 'home'; a.x = HOME.x; a.y = HOME.y; } s.phase = 'night'; s.phaseT = 0; s.plan = []; s.goal = 'food'; return s; }
const put = (s, x, y) => { const a = S.you(s); a.x = x; a.y = y; S.stop(s); return a; };
function trail(s) { const f = s.foods.find((q) => q.type === 'cereal'); put(s, f.x + 1, f.y); assert.ok(S.act(s)); S.moveTo(s, HOME.x, HOME.y); assert.ok(until(s, () => s.trails.length)); return s.trails[0]; }

test('every food and hiding place can be reached from home', () => {
  const g = makeGrid(); for (const f of S.create().foods) assert.ok(open(g, f.x, f.y) && g.toHome[idx(f.x, f.y)] > 0, f.type + ' at ' + f.x + ',' + f.y);
  for (const p of PIECES) for (const r of p.shade || []) { const x = (r.x0 + r.x1) / 2, y = (r.y0 + r.y1) / 2; assert.ok(g.toHome[idx(x, y)] > 0, p.key); }
  assert.ok(g.toHome[idx(LAIR.x, LAIR.y)] > 0);
});
test('the crossing: the queen follows you to the crack, and the colony settles', () => {
  const s = S.create(); run(s, 7); assert.equal(s.phase, 'cross'); s.tut.first = true; S.moveTo(s, HOME.x, HOME.y); assert.ok(until(s, () => s.settled, 40)); assert.equal(s.phase, 'night'); assert.equal(S.queen(s).state, 'home');
});
test('the first light comes on during the crossing', () => { const s = S.create(); run(s, 7); S.moveTo(s, 38, 90); run(s, 6); assert.ok(s.visit && s.visit.st === 'coming'); });
test('your walk home becomes the trail, and runners bring the food in along it', () => {
  const s = home(), T = trail(s); assert.equal(s.crumbs, 1); assert.ok(Math.hypot(T.pts[0][0] - HOME.x, T.pts[0][1] - HOME.y) < 1); run(s, 40); assert.ok(s.crumbs > 6, 'crumbs ' + s.crumbs);
});
test('no crumb is made from nothing', () => { const s = home(), n0 = s.foods.reduce((n, f) => n + f.amt, 0); trail(s); run(s, 60); const carried = s.ants.filter((a) => a.carry).length; assert.equal(s.foods.reduce((n, f) => n + f.amt, 0) + carried + s.crumbs + s.nest.scrap, n0); });
test('under cover nobody sees you; in the open they do', () => {
  const s = home(); S.startVisit(s, 'professor', 'poke'); put(s, 5, 70); until(s, () => s.visit.st === 'in'); assert.equal(S.marks(s, s.visit).n, 0); put(s, 150, 45); assert.equal(S.marks(s, s.visit).n, 1);
  const still = S.marks(s, s.visit).sum; S.you(s).moved = true; assert.ok(S.marks(s, s.visit).sum > still * 2, 'moving shows more');
});
test('a stomp gives its warning, kills in the open and never under cover', () => {
  for (const [x, y, dies] of [[110, 50, true], [100, 23, false]]) { const s = home(); S.startVisit(s, 'professor', 'poke'); until(s, () => s.visit.st === 'in'); const v = s.visit, a = put(s, x, y); v.x = x - 12; v.y = y + 12; v.path = []; v.stomp = { k: 0, t: 0, x, y, fx: v.x, fy: v.y, fyaw: 0, yaw: 0, st: 'up' }; v.eye = 0; run(s, S.K.stompWarn - 0.1); assert.notEqual(a.state, 'dead'); run(s, 0.6); assert.equal(a.state === 'dead', dies); }
});
test('Scatter gets everyone under cover before the light comes on', () => {
  const s = home(); trail(s); run(s, 6); assert.ok(s.ants.some((a) => a.state === 'out')); S.startVisit(s, 'professor', 'poke'); assert.ok(S.scatter(s)); put(s, HOME.x, HOME.y); until(s, () => s.visit.st === 'in');
  for (const a of s.ants) if (S.isOut(a)) assert.equal(S.visAt(a.x, a.y), 0); until(s, () => !s.visit, 120); assert.equal(s.stats.spotted, 0); assert.equal(s.scatter, null, 'all clear'); run(s, 12); assert.ok(!s.ants.some((a) => a.state === 'lost'), 'back on the trail');
});
test('the sponge breaks a trail; walking the gap mends it and gathers the lost', () => {
  const s = home(), T = trail(s); run(s, 5); for (let i = 8; i < 14; i++) T.pts[i][2] = 0; assert.ok(until(s, () => s.ants.some((a) => a.state === 'lost'), 20)); const m = T.pts[8]; put(s, m[0], m[1]); S.moveTo(s, T.pts[15][0], T.pts[15][1]); run(s, 4); assert.ok(T.pts.every((p) => p[2])); run(s, 6); assert.ok(!s.ants.some((a) => a.state === 'lost'));
});
test('when you die you become another ant; without the queen it is over', () => {
  const s = home(), a = S.you(s); a.state = 'dead'; a.deadT = 0; s.respawnT = 1; run(s, 2); assert.notEqual(s.you, a.id); assert.equal(S.you(s).kind, 'you'); assert.equal(s.ants.filter((q) => q.kind === 'you').length, 1);
  const t = S.create(); run(t, 7); S.startVisit(t, 'professor', 'poke'); until(t, () => t.visit.st === 'in'); const q = S.queen(t), v = t.visit; q.x = v.x; q.y = v.y + 30; v.stomp = { k: 0, t: 0, x: q.x, y: q.y, fx: v.x, fy: v.y, fyaw: 0, yaw: 0, st: 'up' }; q.state = 'lost'; q.trail = null; until(t, () => t.over, 3); assert.ok(t.over);
});
test('eggs cost crumbs and hatch runners', () => { const s = home(); s.crumbs = 9; assert.ok(S.layEgg(s) && S.layEgg(s, 'minder')); assert.ok(!S.layEgg(s)); assert.equal(s.crumbs, 1); const n = S.counts(s).all; run(s, S.K.hatch * 1 + 1); assert.equal(S.counts(s).all, n + 2); });
test('being spotted brings them after you, and Notice rises', () => { const s = home(); S.startVisit(s, 'professor', 'poke'); put(s, 140, 60); let n = 0; assert.ok(until(s, () => { if (n++ % 20 === 0) S.moveTo(s, n % 40 < 20 ? 145 : 135, 60); return s.stats.spotted; }, 40)); assert.ok(s.notice > 0 && s.noticeOn); });
test('a visit always ends, however many ants are in the open', () => { for (const [w, r] of [['professor', 'poke'], ['slippers', 'breakfast'], ['slippers', 'water'], ['professor', 'snack'], ['slippers', 'dinner'], ['slippers', 'pass']]) { const s = home(); trail(s); S.startVisit(s, w, r); assert.ok(until(s, () => !s.visit, 200), r); } });
test('nobody walks through furniture', () => { const s = home(), g = S.theGrid(); trail(s); S.startVisit(s, 'slippers', 'breakfast'); for (let i = 0; i < 1600; i++) { S.tick(s, 0.05); for (const a of s.ants) if (a.state !== 'dead') assert.ok(open(g, a.x, a.y), a.state); } });
test('saves: a night in progress comes back and plays on the same', () => { const s = home(); trail(s); S.startVisit(s, 'slippers', 'breakfast'); run(s, 14); const t = S.deserialize(S.serialize(s)); assert.equal(t.crumbs, s.crumbs); assert.equal(t.ants.length, s.ants.length); assert.equal(t.visit.st, 'in'); run(t, 60); assert.throws(() => S.deserialize('{"v":99}')); });
test('behind the fridge: not on night one; on night two she wakes', () => { const s = home(); put(s, LAIR.x, LAIR.y + 6); run(s, 0.2); assert.equal(s.ending, null); s.nightN = 2; run(s, 0.2); assert.ok(s.ending); });
test('paths go round things', () => { const g = makeGrid(), f = field(g, [idx(150, 20)]); let a = [20, 100]; for (let i = 0; i < 80; i++) { const n = ahead(g, f, a[0], a[1]); if (!n) break; assert.ok(clear(g, a[0], a[1], n[0], n[1])); a = n; } assert.ok(Math.hypot(a[0] - 150, a[1] - 20) < 2); });
test('a whole day passes and the next night is night two', () => { const s = home(); put(s, HOME.x, HOME.y); s.forage = false; assert.ok(until(s, () => s.nightN === 2, 900)); assert.equal(s.stats.stepped, 0); });

// ---- the wall (slice H2): building in paper ----
const hang = (s, L) => { for (const [k, x, y] of L) { const r = Q.plan(s, k, x, y); assert.ok(r, `${k} ${x},${y}: ${Q.whyNot(s, k, x, y)}`); r.got = Q.ROOMS[k].cost; r.done = true; } };
test('a chamber must hang from something, fit, and not be too heavy for what holds it', () => {
  const s = home(); assert.match(Q.whyNot(s, 'nook', 3, 8), /hang/); assert.match(Q.whyNot(s, 'nook', 7, 5), /way/); assert.match(Q.whyNot(s, 'nook', 5, 12), /crack/); assert.match(Q.whyNot(s, 'nook', 22, 0), /way|outside/); assert.equal(Q.whyNot(s, 'nook', 1, 5), ''); assert.match(Q.whyNot(s, 'nook', 5, 8), /Too heavy|hang/, 'the pipe alone is too weak'); hang(s, [['nook', 1, 5]]); assert.match(Q.whyNot(s, 'roost', 2, 6), /already/); assert.match(Q.whyNot(s, 'nook', 9, 5), /One/);
});
test('chambers that touch share their hold', () => { const s = home(); hang(s, [['nook', 1, 5]]); const a = Q.combs(s)[0].hold; hang(s, [['roost', 4, 5]]); const c = Q.combs(s); assert.equal(c.length, 1); assert.ok(c[0].hold > a); assert.ok(Math.abs(c[0].hold - s.nest.rooms.reduce((n, r) => n + Q.grip(r), 0)) < 1e-9); });
test('damp paper grips half as well', () => { const wet = Q.grip({ k: 'drip', x: 18, y: 8 }), dry = Q.grip({ k: 'drip', x: 9, y: 8 }); assert.equal(dry, 3, 'two cells of dry pipe'); assert.equal(wet, dry / 2); });
test('Chewers carry paper up and finish what you planned', () => { const s = home(); let c = 0; for (const a of s.ants) if (a.kind === 'runner' && c++ < 3) a.kind = 'chewer'; put(s, HOME.x, HOME.y); s.nest.scrap = 7; Q.plan(s, 'nook', 1, 5); assert.ok(until(s, () => s.nest.rooms[0].done, 60)); assert.equal(s.nest.scrap, 1); run(s, 8); const q = S.queen(s).n; assert.ok(q.y < 7.5, 'the queen moves in'); });
test('paper is gathered like food, and never becomes crumbs', () => { const s = home(); const f = s.foods.find((q) => q.type === 'scrap'); put(s, f.x + 1, f.y); assert.ok(S.act(s)); S.moveTo(s, HOME.x, HOME.y); assert.ok(until(s, () => s.trails.length)); run(s, 30); assert.ok(s.nest.scrap > 5); assert.equal(s.crumbs, 0); });
test('Runners stop fetching what there is no room for', () => { const s = home(); trail(s); s.crumbs = Q.cap(s).crumbs; assert.ok(until(s, () => !s.ants.some((a) => a.state === 'out' || a.state === 'back'), 40)); run(s, 5); assert.ok(!s.ants.some((a) => a.state === 'out')); });
test('too much weight: it creaks first, then the worst-held chamber falls', () => { const s = home(); hang(s, [['cache', 9, 10]]); s.crumbs = 50; s.nest.scrap = 0; run(s, 2); assert.ok(s.ev.some((e) => e.k === 'creak')); assert.equal(s.nest.rooms.length, 1); run(s, Q.N.creak); assert.equal(s.nest.rooms.length, 0); assert.ok(s.crumbs <= 20 && s.nest.scrap > 0); });
test('emptying it in time saves it', () => { const s = home(); hang(s, [['cache', 9, 10]]); s.crumbs = 50; run(s, 6); s.crumbs = 22; run(s, 20); assert.equal(s.nest.rooms.length, 1); });
test('the needle tears what is low and never touches what is out of reach', () => {
  const s = home(); hang(s, [['nook', 1, 5], ['cache', 9, 2], ['bolt', 13, 0], ['roost', 1, 10], ['nursery', 9, 12]]); s.tut.needled = true; S.setMove(s, true); run(s, 6); Q.beginNeedle(s); const n = s.ants.length; assert.ok(until(s, () => !s.nest.needle, 40)); assert.equal(s.ants.filter((a) => a.state !== 'dead').length, n, 'everyone got clear'); for (const k of ['nook', 'cache', 'bolt']) assert.ok(s.nest.rooms.some((r) => r.k === k && r.done), k); assert.ok(s.nest.rooms.length < 5 || s.nest.rooms.some((r) => r.torn), 'the low ones were hit');
});
test('Move! always finds somewhere out of reach, even with nothing built', () => { for (const L of [[], [['roost', 1, 11]], [['roost', 1, 11], ['bolt', 13, 0]]]) { const s = home(); hang(s, L); const p = Q.refuge(s.nest); assert.ok(p.x > 12 || Math.hypot(p.x - Q.CRACK.x, p.y - Q.CRACK.y) > Q.N.reach + 1); } });
test('the first evening, Slippers finds the crack; the queen is spared once', () => { const s = home(); hang(s, [['nook', 1, 12]]); s.phase = 'evening'; s.phaseT = 0; s.plan = [{ at: 1, who: 'slippers', route: 'dinner' }]; assert.ok(until(s, () => s.nest.needle, 200)); assert.ok(until(s, () => !s.nest.needle, 60)); assert.equal(s.over, null); assert.ok(until(s, () => !s.visit, 120)); });
test('chewing low down is heard; Hush stops it', () => { const s = home(); for (const a of s.ants) if (a.kind === 'runner') a.kind = 'chewer'; put(s, 5, 70); s.forage = false; s.nest.scrap = 30; Q.plan(s, 'cache', 9, 12); Q.plan(s, 'roost', 1, 12); s.notice = 0; const go = (hush) => { S.startVisit(s, 'professor', 'poke'); until(s, () => s.visit.st === 'in'); if (hush) S.scatter(s); const a = s.notice; run(s, 3); return s.notice - a; }; assert.equal(go(true), 0); s.visit = null; s.light = false; s.scatter = null; s.scatterCd = 0; for (const r of s.nest.rooms) { r.done = false; r.got = 0; } s.nest.scrap = 30; assert.ok(go(false) > 0.3); });
test('beds and egg room limit the colony; rooms raise the limits', () => { const s = home(); const a = Q.cap(s); hang(s, [['roost', 1, 5], ['nursery', 9, 5], ['cache', 9, 2]]); const b = Q.cap(s); assert.deepEqual([b.ants - a.ants, b.eggs - a.eggs, b.crumbs - a.crumbs], [10, 4, 30]); assert.ok(Q.warmth(s) > 1.5, 'the hot pipe warms it'); });
test('a save from before the wall gets one, and Chewers to build it', () => { const s = home(); const o = JSON.parse(S.serialize(s)); delete o.nest; o.foods = o.foods.filter((f) => f.type !== 'scrap'); const t = S.deserialize(JSON.stringify(o)); assert.ok(t.nest && t.foods.some((f) => f.type === 'scrap') && t.ants.filter((a) => a.kind === 'chewer').length === 3); run(t, 5); });
test('a half-built wall survives a save', () => { const s = home(); hang(s, [['nook', 1, 5]]); Q.plan(s, 'roost', 4, 5); s.nest.scrap = 5; run(s, 4); const t = S.deserialize(S.serialize(s)); assert.deepEqual(t.nest.rooms.map((r) => [r.k, r.x, r.y, r.done]), s.nest.rooms.map((r) => [r.k, r.x, r.y, r.done])); run(t, 20); });
