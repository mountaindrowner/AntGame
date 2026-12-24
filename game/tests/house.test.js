// The house, slice H1 (docs/HOUSE.md): the first night in the kitchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/house/sim.js';
import * as Q from '../src/house/nest.js';
import * as C from '../src/house/cloth.js';
import * as L from '../src/house/lessons.js';
import * as T3 from '../src/house/tricks.js';
import * as G from '../src/house/fight.js';
import * as D4 from '../src/house/fall.js';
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
test('behind the fridge: not on night one; on the third she wakes', () => { const s = home(); put(s, LAIR.x, LAIR.y + 9); run(s, 0.2); assert.equal(s.boss.on, false); s.nightN = 2; run(s, 0.2); assert.equal(s.boss.on, false); s.nightN = S.LAIR_NIGHT; run(s, 0.2); assert.ok(s.boss.on); });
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

// ---- the tea-towel drawer (slice H2b): building in cloth ----
const settle = (n = 5) => { const s = home(); s.drawer = C.newDrawer(); s.tut.bud = true; let k = 0; for (const a of s.ants) if (a.kind === 'runner' && a.state === 'home' && k < n + 1) { if (!k++) a.kind = 'princess'; a.state = 'den'; a.n = C.spot(); } put(s, 5, 70); s.forage = false; return s; };
const carve = (s, L) => L.map(([k, x, y, st = 0]) => { const r = C.plan(s.drawer, k, x, y); assert.ok(r, `${k} ${x},${y}: ${C.whyNot(s.drawer, k, x, y)}`); Object.assign(r, { got: C.ROOMS[k].cost, done: true, pulled: true, st, want: st }); return r; });
const shut = (s) => { C.beginSqueeze(s, () => {}); assert.ok(until(s, () => !s.drawer.squeeze, 12)); };
test('cloth: a pocket needs more stitches deep in the pile and beside other holes, the opposite of paper', () => {
  const s = settle(), [a] = carve(s, [['queen', 0, 0]]); assert.equal(C.press(s.drawer, a), 1); const [b] = carve(s, [['nursery', 6, 2]]); assert.equal(C.press(s.drawer, b), 3); assert.equal(C.press(s.drawer, a), 1); const [c] = carve(s, [['fold', 10, 2]]); assert.equal(C.press(s.drawer, b), 4, 'a hole close by weakens it'); assert.equal(C.press(s.drawer, c), 3); assert.ok(C.warm(b) > C.warm(a), 'deep is warm');
  assert.match(C.whyNot(s.drawer, 'fold', 3, 0), /cloth between/); assert.match(C.whyNot(s.drawer, 'fold', 1, 1), /already/); assert.match(C.whyNot(s.drawer, 'fold', 12, 0), /outside/); assert.match(C.whyNot(s.drawer, 'thread', 13, 5), /way in/); assert.match(C.whyNot(s.drawer, 'queen', 0, 4), /One/);
});
test('cloth: when the drawer shuts, stitched pockets hold and the rest close, with what was in them', () => {
  const s = settle(0); s.tut.squeezed = true; const [a, b] = carve(s, [['queen', 0, 0, 1], ['nursery', 6, 2, 2]]); s.drawer.eggs = [0, 1, 2].map(() => ({ t: 0, kind: 'runner' })); shut(s); assert.equal(a.done, true); assert.equal(b.done, false); assert.equal(s.drawer.eggs.length, 0); assert.ok(C.princess(s)); assert.ok(s.ev.some((e) => e.k === 'eggsCrushed'));
});
test('cloth: ants bracing are worth a stitch', () => { for (const on of [false, true]) { const s = settle(4), [a] = carve(s, [['queen', 0, 0, 0]]); s.drawer.want = 0; C.beginSqueeze(s, () => {}); S.setBrace(s, on); until(s, () => !s.drawer.squeeze, 12); assert.equal(a.done, on); assert.equal(s.drawer.brace, false, 'and they let go after'); } });
test('cloth: the young queen is spared the first squeeze, not the second', () => { const s = settle(0); carve(s, [['queen', 0, 0, 0]]); run(s, 8); shut(s); assert.ok(C.princess(s)); Object.assign(s.drawer.rooms[0], { got: 5, done: true }); run(s, 6); shut(s); assert.equal(C.princess(s), null); assert.ok(s.budT > 0 && !s.over, 'the colony goes on'); });
test('cloth: hollowing gives lint once, and lint pays for stitches', () => { const s = settle(5), l0 = s.drawer.lint; const r = C.plan(s.drawer, 'fold', 0, 4); assert.ok(until(s, () => r.done, 40)); assert.equal(s.drawer.lint, l0 + 2); assert.ok(C.stitch(s.drawer, r.id)); assert.equal(s.drawer.lint, l0 + 2 - C.N.lint); assert.ok(until(s, () => r.st === 1, 20)); r.st = r.want = 0; shut(s); const l1 = s.drawer.lint; assert.ok(until(s, () => r.done, 40), 'they open it again by themselves'); assert.equal(s.drawer.lint, l1, 'no lint the second time'); s.drawer.lint = 1; assert.ok(!C.stitch(s.drawer, r.id)); });
test('a young queen follows you to the drawer, even with a big crew behind you', () => {
  const s = home(); s.crumbs = 9; s.tut.bud = true; put(s, HOME.x + 1, HOME.y); for (let i = 0; i < 8; i++) s.ants.push({ id: s.nextId++, kind: 'runner', x: 4, y: 41, dx: 0, dy: -1, state: 'follow', bud: false, carry: null, j: 0, spd: 1 });
  assert.ok(S.canBud(s)); assert.ok(S.act(s)); assert.equal(s.crumbs, 4); assert.equal(S.buds(s).length, 6); S.moveTo(s, C.SPOT.x, C.SPOT.y); assert.ok(until(s, () => s.drawer, 60)); run(s, 25); assert.ok(C.princess(s)); assert.equal(C.crew(s).length, 5); assert.equal(S.buds(s).length, 0);
});
test('a young queen can be sent back in, and her crumbs come back', () => { const s = home(); s.crumbs = 9; s.tut.bud = true; put(s, HOME.x + 1, HOME.y); S.act(s); S.act(s); assert.equal(s.crumbs, 9); assert.equal(S.princess(s), null); assert.ok(!s.drawer); });
test('if she dies on the way the crew carries on, and another can be raised later', () => { const s = home(); s.crumbs = 9; s.tut.bud = true; put(s, HOME.x + 1, HOME.y); S.act(s); S.princess(s).state = 'dead'; run(s, 0.2); assert.equal(S.buds(s).length, 0); assert.ok(S.budLock(s)); run(s, 41); s.crumbs = 9; assert.equal(S.budLock(s), ''); });
test('drawer eggs hatch faster in a deep nursery; Minders stay, the rest walk home', () => {
  const s = settle(2); carve(s, [['queen', 0, 0, 1], ['nursery', 6, 2, 3]]); s.crumbs = 9; assert.ok(S.denEgg(s, 'minder') && S.denEgg(s, 'runner')); assert.equal(s.crumbs, 9 - 2 * C.N.egg); const den = C.crew(s).length, t = s.t; assert.ok(until(s, () => !s.drawer.eggs.length, 18)); assert.ok(s.t - t < S.K.hatch / 2); assert.equal(C.crew(s).length, den + 1); const w = s.ants.find((a) => a.state === 'walk'); assert.ok(w); assert.ok(until(s, () => w.state === 'home', 40));
});
test('nobody in the drawer can be seen or trodden on', () => { const s = settle(4); for (const a of C.crew(s)) assert.ok(!S.isOut(a)); });
test('people use the drawer at breakfast, at dinner and for the washing-up, and not the wall’s needle', () => { for (const [route, n] of [['breakfast', 1], ['dinner', 1], ['dry', 2]]) { const s = settle(2); s.tut.needle = true; S.startVisit(s, 'slippers', route); assert.ok(until(s, () => !s.visit, 200)); assert.equal(s.drawer.squeezes, n, route); } });
test('a save keeps the drawer, half-sewn and mid-squeeze; older saves have none', () => { const s = settle(3); carve(s, [['queen', 0, 0, 1]]); C.plan(s.drawer, 'fold', 5, 4); C.beginSqueeze(s, () => {}); run(s, 2); const t = S.deserialize(S.serialize(s)); assert.deepEqual(t.drawer, s.drawer); run(t, 20); const o = JSON.parse(S.serialize(home())); delete o.drawer; delete o.budT; const u = S.deserialize(JSON.stringify(o)); run(u, 5); assert.ok(!u.drawer); assert.equal(S.budLock({ ...u, crumbs: 20, ants: u.ants }), ''); });

// ---- H3: lessons, and people who learn ----
const know = (s, ...ids) => { for (const id of ids) s.mind.know[id] = true; };
const evs = (s, k) => s.ev.filter((e) => e.k === k);
test('lessons: twenty, bought in order with their own branch, and worth less each time in a day', () => {
  const s = home(); assert.equal(Object.values(L.TREE).flat().length, 20); assert.ok(Object.values(L.TREE).every((q) => q.length === 4));
  assert.deepEqual([0, 0, 0, 0, 0, 0, 0].map(() => L.learn(s, 'shadow')), [3, 2, 1, 1, 1, 1, 0]); assert.equal(s.mind.points.shadow, 9);
  assert.ok(!S.learnNode(s, 'quiet'), 'not before Dim'); assert.ok(S.learnNode(s, 'dim')); assert.equal(s.mind.points.shadow, 6); assert.ok(!S.learnNode(s, 'dim')); assert.ok(!S.learnNode(s, 'quiet'), 'not enough yet'); s.mind.points.shadow = 8; assert.ok(S.learnNode(s, 'quiet')); assert.ok(!S.learnNode(s, 'tongue'), 'shadow lessons don’t buy Bitter');
  s.phase = 'evening'; s.phaseT = 1e6; s.plan = []; run(s, 0.1); assert.equal(s.phase, 'night'); assert.equal(L.learn(s, 'shadow'), 3, 'a new day');
});
test('a survivor carries the lesson, and it only counts once she is home', () => {
  const s = home(); S.startVisit(s, 'professor', 'poke'); until(s, () => s.visit.st === 'in'); const v = s.visit, a = put(s, 110, 58); v.x = 98; v.y = 62; v.path = []; v.stomp = { k: 0, t: 0, x: 110, y: 50, fx: v.x, fy: v.y, fyaw: 0, yaw: 0, st: 'up' }; v.eye = 0; run(s, S.K.stompWarn + 0.6);
  assert.equal(a.state, 'you'); assert.equal(a.les, 'shadow'); assert.equal(s.mind.points.shadow, 0); s.visit = null; s.light = false; put(s, HOME.x, HOME.y); run(s, 0.2); assert.equal(a.les, null); assert.equal(s.mind.points.shadow, 3);
});
test('the dead teach nothing', () => { const s = home(), a = S.you(s); put(s, 110, 50); a.les = 'shadow'; a.state = 'dead'; a.deadT = 0; s.respawnT = 0.1; run(s, 30); assert.equal(s.mind.points.shadow, 0); });
test('bait goes by your busiest trail, a runner brings it home, and somebody dies of it', () => {
  const s = home(); trail(s); run(s, 5); S.startVisit(s, 'professor', 'bait'); s.forage = false; assert.ok(until(s, () => T3.baits(s).length, 60)); const b = T3.baits(s)[0]; assert.ok(s.trails[0].pts.some((p) => Math.hypot(p[0] - b.x, p[1] - b.y) < 3)); until(s, () => !s.visit, 90);
  s.forage = true; s.bad = 0; s.crumbs = 0; const n = S.counts(s).all; assert.ok(until(s, () => s.bad > 0, 90)); assert.ok(until(s, () => s.stats.poisoned > 0, 60)); assert.ok(S.counts(s).all < n);
});
test('a Taster eats it first: nobody dies, she is ill for a while, and the colony learns', () => {
  const s = home(); s.forage = false; s.crumbs = 10; s.bad = 2; const t = s.ants.find((a) => a.kind === 'runner'); t.kind = 'taster'; const n = S.counts(s).all; assert.ok(until(s, () => t.sick > 0, 10)); assert.ok(until(s, () => s.bad === 0, 60)); assert.equal(S.counts(s).all, n); assert.equal(s.stats.poisoned, 0); assert.equal(s.mind.points.bitter, 5); assert.equal(s.crumbs, 8);
});
test('ten bad crumbs are too many for one Taster, but two lose far fewer than none', () => { const n = [0, 1, 2].map((k) => { const s = home(); s.forage = false; s.crumbs = 20; s.bad = 10; for (const a of s.ants.filter((q) => q.kind === 'runner').slice(0, k)) a.kind = 'taster'; until(s, () => s.bad === 0, 300); return s.stats.poisoned; }); assert.ok(n[0] > n[1] && n[1] > n[2] && n[2] <= 2, n.join()); });
test('bait in the store pays for nothing', () => { const s = home(); s.crumbs = 5; s.bad = 3; assert.equal(S.good(s), 2); assert.match(S.eggLock(s), /good crumbs/); assert.ok(!S.layEgg(s)); });
test('Bitter: the second stomach makes food of it, and the born bitter don’t die of it', () => {
  const s = home(); know(s, 'tongue', 'skin', 'stomach'); s.forage = false; s.crumbs = 10; s.bad = 2; s.ants.find((a) => a.kind === 'runner').kind = 'taster'; until(s, () => s.bad === 0, 40); assert.equal(s.crumbs, 12);
  const t = home(); t.forage = false; t.crumbs = 10; t.bad = 5; for (const a of t.ants) a.imm = true; until(t, () => t.bad === 0, 90); assert.equal(t.stats.poisoned, 0); assert.equal(t.crumbs, 5);
});
test('caulk shuts ants out until Chewers are through; then they come home', () => {
  const s = home(); trail(s); run(s, 6); const out = s.ants.filter((a) => a.state === 'out').length; assert.ok(out); T3.seal(s, () => {}); s.forage = false; assert.ok(until(s, () => s.ants.some((a) => a.state === 'shut'), 40)); assert.ok(T3.shut(s));
  assert.ok(until(s, () => !s.seal, 120), 'chewed through'); assert.ok(until(s, () => !s.ants.some((a) => a.state === 'shut' || a.state === 'back' || a.state === 'walk'), 60)); assert.ok(evs(s, 'unsealed').length);
});
test('sealed in with no Chewers, the others still get out in the end', () => { const s = home(); for (const a of s.ants) if (a.kind === 'chewer') a.kind = 'runner'; T3.seal(s, () => {}); put(s, 60, 60); assert.ok(until(s, () => !s.seal, 400)); });
test('the back door: caulk doesn’t stop the runners', () => { const s = home(); trail(s); know(s, 'door'); for (const a of s.ants) if (a.kind === 'chewer') a.kind = 'minder'; T3.seal(s, () => {}); s.seal.left = 1e6; const c = s.stats.stored; run(s, 60); assert.ok(s.stats.stored > c + 2, 'stored ' + s.stats.stored); });
test('they remember where they saw you, go and look there, and forget in time', () => {
  const s = home(); T3.remember(s, 60, 60); T3.remember(s, 62, 60); assert.equal(s.seenAt.length, 1); assert.ok(T3.watched(s, 61, 62)); assert.ok(!T3.watched(s, 100, 60)); S.startVisit(s, 'slippers', 'water'); assert.equal(evs(s, 'recall').length, 1); assert.ok(until(s, () => !s.visit, 200));
  for (let i = 0; i < 5; i++) T3.forget(s); assert.equal(s.seenAt.length, 0);
});
test('Dim makes ants harder to see, and a place they watch makes it easier', () => {
  const s = home(); S.startVisit(s, 'professor', 'poke'); until(s, () => s.visit.st === 'in'); put(s, 150, 45); const a = S.marks(s, s.visit).sum; know(s, 'dim'); const b = S.marks(s, s.visit).sum; assert.ok(Math.abs(b / a - 0.6) < 0.01); T3.remember(s, 150, 45); assert.ok(Math.abs(S.marks(s, s.visit).sum / b - 1.5) < 0.01);
});
test('the crafts change the rules of paper and cloth', () => {
  const s = home(), r = { k: 'nook', x: 1, y: 2 }, g = Q.grip(r, s); know(s, 'paste'); assert.ok(Math.abs(Q.grip(r, s) / g - 4 / 3) < 0.01);
  const d = C.newDrawer(), q = { id: 1, k: 'nursery', x: 5, y: 2 }; d.rooms.push(q); const p = C.press(d, q); d.easy = 1; assert.equal(C.press(d, q), p - 1);
  s.drawer = C.newDrawer(); s.mind.points.cloth = 3; assert.ok(S.learnNode(s, 'double')); assert.equal(s.drawer.easy, 1);
});
test('a save from before the lessons still opens', () => { const s = home(), j = JSON.parse(S.serialize(s)); for (const k of ['mind', 'seenAt', 'bad', 'eatT', 'seal']) delete j[k]; const t = S.deserialize(JSON.stringify(j)); run(t, 20); assert.equal(L.known(t), 0); assert.ok(!Number.isNaN(t.notice) && !Number.isNaN(t.crumbs)); });

// ---- fighting back, the Matriarch, the moult and the fall of the kitchen (slice H4) ----
const foot = (s, left = 0.3) => { S.startVisit(s, 'professor', 'poke'); const a = put(s, 100, 48); assert.ok(until(s, () => { const v = s.visit; if (v && v.st === 'in' && v.sum > 0.02 && !v.stomp && !v.chase) v.eye = 1; return v && v.stomp && v.stomp.st === 'up' && S.K.stompWarn - s.visit.stomp.t <= left && S.threat(s); }, 60)); return a; };
const brood = (s, n, kind = 'runner') => { const q = s.ants.find((a) => a.kind === 'runner'); for (let i = 0; i < n; i++) s.ants.push({ ...q, id: s.nextId++, kind, state: 'home' }); };
const called = (s, n = 8) => { brood(s, n); put(s, HOME.x + 3, HOME.y); assert.ok(S.setCrew(s, true)); return S.crew(s); };
const group = (s, x, y) => { const a = put(s, x, y); for (const [i, q] of S.crew(s).entries()) { q.x = x + Math.cos(i) * 2; q.y = y + Math.sin(i) * 2; } return a; };
const boss = (s) => { s.nightN = 3; s.goal = 'lair'; put(s, 129, 22); run(s, 0.1); assert.ok(s.boss.on); run(s, 3); return s.boss; };
const oust = () => { const s = home(); s.nightN = 4; s.boss.st = 'dead'; s.form = 1; s.goal = 'oust'; s.list = D4.newList(); return s; };
test('a sting just before the foot lands: they flinch, nobody dies, Notice goes up, and they leave', () => { const s = home(); s.nightN = 2; foot(s); const n = S.counts(s).all, w = s.notice; assert.equal(S.stingNow(s), 2); assert.ok(S.act(s)); assert.equal(s.stats.stings, 1); assert.ok(s.notice >= w + G.F.cost - 1); assert.equal(s.visit.stomp, null); assert.ok(until(s, () => !s.visit, 40)); assert.equal(S.counts(s).all, n); });
test('a sting too soon does nothing, and you must wait to try again', () => { const s = home(); s.nightN = 2; foot(s, 1.3); assert.equal(S.stingNow(s), 1); assert.ok(S.sting(s)); assert.equal(s.stats.stings, 0); assert.ok(s.visit.stomp); assert.equal(S.sting(s), false); });
test('on the first night there is no Sting: that night is for hiding', () => { const s = home(); s.nightN = 1; S.startVisit(s, 'professor', 'poke'); put(s, 100, 48); until(s, () => s.visit && s.visit.stomp, 60); assert.equal(S.threat(s), null); });
test('each Biter beside you makes the moment to sting longer, up to a limit', () => { const s = home(); s.nightN = 2; const w0 = G.window_(s); brood(s, 3, 'biter'); put(s, HOME.x + 3, HOME.y); S.setCrew(s, true); assert.ok(G.window_(s) > w0); brood(s, 20, 'biter'); for (const a of s.ants) if (a.kind === 'biter') { a.state = 'follow'; a.x = 5; a.y = 40; } assert.equal(G.window_(s), G.F.most); });
test('stinging the hand with the sponge makes it drop the sponge, and the Chewers can build with it', () => { const s = home(); s.nightN = 2; S.startVisit(s, 'professor', 'poke'); until(s, () => s.visit.st === 'in'); put(s, 60, 60); s.visit.hand = { x: 61, y: 60, t: 1.1, of: 1.4, h: 4, st: 'down', pts: [], i: 0 }; assert.equal(S.stingNow(s), 2); assert.ok(S.sting(s)); const f = s.foods.find((q) => q.type === 'sponge'); assert.ok(f); s.visit = null; s.light = false; put(s, f.x, f.y); assert.ok(S.act(s)); const p = s.nest.scrap; S.moveTo(s, HOME.x, HOME.y); until(s, () => !S.you(s).carry, 30); assert.equal(s.nest.scrap, p + 2); });
test('a crew: fighters first, at most eight, they gather when you stop, and go home when told', () => { const s = home(); s.forage = false; brood(s, 6); brood(s, 3, 'biter'); put(s, HOME.x + 3, HOME.y); assert.ok(S.setCrew(s, true)); const L = S.crew(s); assert.equal(L.length, 8); assert.equal(L.filter((a) => a.kind === 'biter').length, 3); S.moveTo(s, 40, 40); run(s, 9); for (const a of L) assert.ok(Math.hypot(a.x - S.you(s).x, a.y - S.you(s).y) < 5.5, 'gathered'); S.setCrew(s, false); assert.ok(until(s, () => L.every((a) => a.state === 'home'), 30)); });
test('the Matriarch charges down a straight lane: in it you die, beside it you live', () => { for (const beside of [false, true]) { const s = home(), B = boss(s), me = s.you; assert.ok(until(s, () => B.st === 'aim' && B.t > G.M.aim - 0.2, 20)); const [ux, uy] = G.sideOf(B, S.you(s)), a = S.you(s); assert.equal(a.id, me); if (beside) { a.x += ux * 7; a.y += uy * 7; } S.stop(s); until(s, () => B.st !== 'aim' && B.st !== 'charge', 5); assert.equal(a.state !== 'dead', beside); } });
test('stung as she reaches you, she lands on her back, and bites count far more', () => { const s = home(), B = boss(s); assert.ok(until(s, () => S.stingNow(s) === 2, 20)); assert.ok(S.act(s)); assert.equal(B.st, 'flip'); assert.ok(G.soft(B) > 2); });
test('leave her and she goes back to the vial and heals', () => { const s = home(), B = boss(s); B.hp = 200; put(s, 60, 60); run(s, 6); assert.equal(B.on, false); const h = B.hp; run(s, 10); assert.ok(B.hp > h); });
test('nobody walks in during the fight', () => { const s = home(); boss(s); s.plan = [{ at: 0, who: 'professor', route: 'poke' }]; run(s, 3); assert.equal(s.visit, null); });
test('beaten, she leaves the vial; carried home it starts the moult, and the colony wakes changed', () => {
  const s = home(), B = boss(s); B.hp = 1; called(s); group(s, B.x, B.y + 4); assert.ok(until(s, () => B.st === 'dead', 20)); const f = s.foods.find((q) => q.type === 'glow'); assert.ok(f); run(s, 0.1); assert.equal(s.goal, 'vial'); put(s, f.x, f.y); assert.ok(S.act(s)); assert.equal(S.you(s).carry, 'glow');
  S.moveTo(s, HOME.x, HOME.y); assert.ok(until(s, () => s.moult, 40)); assert.equal(S.flatten(s), false); assert.ok(S.crewLock(s)); s.plan = []; run(s, D4.D.moult + 0.5); assert.equal(s.form, 1); assert.equal(s.goal, 'oust'); assert.ok(s.list);
});
test('the vial is never lost: die carrying it and it lies where you fell', () => { const s = home(); s.nightN = 3; s.boss.st = 'dead'; const a = put(s, 60, 60); a.carry = 'glow'; S.startVisit(s, 'professor', 'poke'); until(s, () => { put(s, 60, 60).carry = 'glow'; return s.visit && s.visit.stomp && s.visit.stomp.st === 'fall'; }, 60); run(s, 0.5); if (!S.you(s) || S.you(s).carry !== 'glow') assert.ok(s.foods.some((f) => f.type === 'glow')); });
test('Flatten: three seconds when nothing can crush you, then a wait; not in the old body', () => { const s = home(); s.nightN = 2; assert.equal(S.flatten(s), false); s.form = 1; foot(s, 0.25); const me = s.you, n = S.counts(s).all; assert.ok(S.flatten(s)); run(s, 1.2); assert.equal(s.you, me); assert.equal(S.counts(s).all, n); assert.equal(S.flatten(s), false); run(s, 3); assert.equal(s.flat, null); });
test('the new body is harder to see', () => { const see = (form) => { const s = home(); s.form = form; S.startVisit(s, 'professor', 'poke'); until(s, () => s.visit.st === 'in'); put(s, s.visit.x - 12, s.visit.y); run(s, 0.05); return s.visit.sum; }; assert.ok(see(1) < see(0) * 0.7); });
test('someone sitting at the table can’t see under it, and eight ants there drive them out', () => { const s = oust(); called(s); S.startVisit(s, 'slippers', 'breakfast'); group(s, 69, 46); for (let i = 0; i < 1600 && !(s.visit.busy === 'sit' && s.visit.wait > 0); i++) { S.tick(s, 0.05); s.visit.eye = 0; s.visit.chase = null; } group(s, 106, 74); run(s, 0.2); assert.equal(s.visit.n, 0); assert.ok(until(s, () => s.list.done.table, 10)); assert.ok(s.visit.fled); });
test('three stings tick one off the list; a seen line of eight ticks another', () => { const s = oust(); for (let i = 0; i < 3; i++) { s.visit = null; foot(s); S.sting(s); until(s, () => !s.visit, 40); } assert.ok(s.list.done.sting); });
test('four of the five and they give the kitchen up for good', () => { const s = oust(); s.list.done = { table: true, fridge: true, sting: true }; run(s, 1); assert.equal(s.fallen, null); s.list.done.bowl = true; run(s, 1); assert.ok(s.fallen); assert.equal(s.goal, 'yours'); s.stats.visits = 0; s.phase = 'evening'; s.phaseT = 104; run(s, 420); assert.equal(s.visit, null); assert.ok(s.foods.some((f) => f.type === 'sugar')); });
test('saves from before the Matriarch carry on, and one that saw the old ending meets her', () => { const s = home(); s.nightN = 3; const o = JSON.parse(S.serialize(s)); for (const k of ['form', 'moult', 'flat', 'flatCd', 'stingCd', 'boss', 'list', 'fallen']) delete o[k]; o.tut.ended = true; o.ending = { t: 9 }; const t = S.deserialize(JSON.stringify(o)); assert.equal(t.goal, 'lair'); assert.equal(t.ending, null); assert.ok(t.boss.hp > 0); run(t, 5); });
test('a fight, a moult and a half-done list all survive saving', () => { const s = home(), B = boss(s); B.hp = 123; let t = S.deserialize(S.serialize(s)); assert.equal(Math.round(t.boss.hp), 123); assert.ok(t.boss.on); run(t, 2); const m = home(); m.moult = { t: 5 }; t = S.deserialize(S.serialize(m)); run(t, D4.D.moult); assert.equal(t.form, 1); t.list.done.bowl = true; t = S.deserialize(S.serialize(t)); assert.ok(t.list.done.bowl); });
