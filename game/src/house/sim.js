// The house, slice H1: the first night in the kitchen (docs/HOUSE.md). Rules only: no DOM, no renderer. It shares
// nothing with the yard's sim. Positions are in tiles, times in seconds; tick(s, dt) moves everything on.
import { beginNeedle, cap, eggCost, newNest, nestSpot, tickNest, warmth } from './nest.js';
import * as C from './cloth.js';
import { has, known, learn, lock as whyNotLearn, newMind, take } from './lessons.js';
import { F, fighting, flip, inLane, newBoss, sideOf, threat as threat0, tickBoss, wake, window_ } from './fight.js';
import { D, newList, spottedLine, stung, tickList, ticked, underTable } from './fall.js';
import { BACK, baitSpot, floor, forget, gnaw, hottest, putBait, remember, seal, shut, tempted, tickTricks, watched, wayTo } from './tricks.js';
import { ahead, BLOCKS, CELLAR, clear, DOOR, field, FOODS, H, HALL, HOME, idx, LAIR, makeGrid, open, W } from './map.js';

export const K = {
  you: 8.5, runner: 8, queen: 5.6, dash: 11,      // speeds, tiles a second
  scatterCd: 12, scatterDark: 5,                  // Scatter: seconds between uses, and how long it lasts with nobody about
  hatch: 18,                                      // seconds for an egg with no help (what it costs and where it fits: nest.js)
  reach: 2.6, home: 3.4,                          // how near counts as touching food, and as being home
  footL: 11, footW: 4.6, step: 13, stepT: 0.72,   // a foot: half length, half width, its stride and how long that takes
  stompWarn: 1.35, sight: 62, warn: 6,          // a stomp's warning, how far they see, footsteps before the light
  handR: 3.6, wipeR: 5, handV: 15,                // the sponge
  night: 200, morning: 105, day: 60, evening: 105,
};
export const LAIR_NIGHT = 3;                      // the night the Matriarch wakes
export const PHASES = ['night', 'morning', 'day', 'evening'];

let grid = null, denF = null, backF = null;
export const theGrid = () => grid || (grid = makeGrid());
const rnd = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const visAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : theGrid().vis[idx(x, y)]);

// The nearest hiding place from here, the way an ant would walk.
export function nearestShade(x, y) { const g = theGrid(); let a = { x, y }; for (let i = 0; i < 40; i++) { const n = ahead(g, g.toShade, a.x, a.y); if (!n) break; a = { x: n[0], y: n[1] }; } return a; }

function mkAnt(s, state, x, y, kind = 'runner') { const a = { id: s.nextId++, kind, x, y, dx: 0, dy: -1, state, carry: null, j: rnd(-1, 1), spd: rnd(0.92, 1.08) }; s.ants.push(a); return a; }

export function create() {
  const s = { v: 1, t: 0, phase: 'enter', phaseT: 0, nightN: 1, settled: false, ants: [], nextId: 1, you: 0, queen: 0,
    foods: FOODS.map((f, i) => ({ id: i + 1, ...f, max: f.amt })), nextFood: FOODS.length + 1, trails: [], rec: null, nest: newNest(), drawer: null, budT: 0, mind: newMind(), seenAt: [], bad: 0, eatT: 0, seal: null,
    form: 0, moult: null, flat: null, flatCd: 0, stingCd: 0, boss: newBoss(), list: null, fallen: null,
    crumbs: 0, eggs: [], forage: true, outT: 0, scatter: null, scatterCd: 0, tx: null, ty: null, crumbPath: [],
    light: false, visit: null, plan: [], notice: 0, noticeOn: false, msg: '', ev: [], goal: 'cross', tut: {},
    stats: { stepped: 0, swept: 0, hatched: 0, stored: 0, scrap: 0, rooms: 0, poked: 0, needled: 0, squeezed: 0, poisoned: 0, tasted: 0, mauled: 0, stings: 0, spotted: 0, visits: 0 }, over: null, ending: null, respawnT: 0 };
  const you = mkAnt(s, 'you', DOOR.x, DOOR.y + 4, 'you'); s.you = you.id;
  const q = mkAnt(s, 'follow', DOOR.x, DOOR.y + 7, 'queen'); s.queen = q.id;
  for (let i = 0; i < 12; i++) mkAnt(s, 'follow', DOOR.x + rnd(-3, 3), DOOR.y + 6 + i * 0.5);
  return s;
}
export const you = (s) => s.ants.find((a) => a.id === s.you) || null;
export const queen = (s) => s.ants.find((a) => a.id === s.queen) || null;
export const isOut = (a) => a.state !== 'home' && a.state !== 'den' && a.state !== 'dead';
export const counts = (s) => { let home = 0, out = 0, lost = 0, crew = 0, den = 0; for (const a of s.ants) { if (a.kind === 'queen' || a.kind === 'princess' || a.state === 'dead') continue; if (a.state === 'home') home++; else if (a.state === 'den') den++; else { out++; if (a.state === 'lost') lost++; if (a.state === 'follow') crew++; } } return { home, out, lost, crew, den, all: home + out + den }; };
const say = (s, k, text, x, y) => { s.ev.push({ k, text, x, y }); teach(s, k, text); };
// What happens at home teaches too: building and still hanging in the morning (paper), hollowing out and holding
// (cloth), and getting everyone clear of the needle, or founding a nest (kin).
function teach(s, k) {
  const L = k === 'built' ? ['paper'] : k === 'hollowed' ? ['cloth'] : k === 'founded' ? ['kin'] : k === 'needleGone' ? [s.stats.needled === s.pricked && 'kin', s.nest.rooms.some((r) => r.done) && 'paper'] : k === 'phase' && s.phase === 'morning' ? [s.nest.rooms.filter((r) => r.done).length > 2 && 'paper'] : k === 'squeezeOver' ? s.drawer.rooms.filter((r) => r.done && r.k !== 'thread').map(() => 'cloth') : [];
  for (const b of L) if (b) lesson(s, b);
}
function lesson(s, b) { const w = learn(s, b); if (w) s.ev.push({ k: 'learned', text: b + ':' + w }); }
// She lived through something: the lesson goes home with her, or not at all.
const mark = (s, a, b) => { if (!a.les) { a.les = b; s.ev.push({ k: 'marked', text: b, x: a.x, y: a.y }); } };
const bring = (s, a) => { if (a.les) { const b = a.les; a.les = null; lesson(s, b); } };
export const learnNode = (s, id) => { const ok = take(s, id); if (ok) s.ev.push({ k: 'known', text: id }); return ok; };
export function stitchLock(s, r) { const w = C.stitchLock(s.drawer, r); return w && r && r.want < C.N.maxStitch && has(s, 'patch') && s.nest.scrap >= 2 ? '' : w; }
export function stitch(s, id) { const d = s.drawer, r = d.rooms.find((q) => q.id === id); if (C.stitch(d, id)) return 'lint'; if (stitchLock(s, r)) return ''; s.nest.scrap -= 2; r.want++; return 'paper'; }

// ---- your orders ----
export function moveTo(s, x, y) { s.tx = Math.max(0.5, Math.min(W - 0.5, x)); s.ty = Math.max(0.5, Math.min(H - 0.5, y)); s.tf = null; }
export function stop(s) { s.tx = s.ty = null; }
// ---- fighting back: Sting, Flatten and a crew (fight.js) ----
export const threat = (s) => (s.moult || (s.nightN < 2 && !fighting(s)) ? null : threat0(s, K.stompWarn));
export const stingNow = (s) => { const T = threat(s); return T ? (T.left <= window_(s) ? 2 : 1) : 0; }; // 1: something's coming, 2: now!
export function sting(s) {
  const T = threat(s), a = you(s); if (!T || s.stingCd > 0) return false; s.stingCd = F.cd;
  if (T.left > window_(s)) { say(s, 'tooSoon', T.k, a.x, a.y); return true; }
  s.stingCd = 0.3; s.stats.stings = (s.stats.stings || 0) + 1; if (T.k === 'charge') { flip(s, say); return true; }
  const v = s.visit; s.noticeOn = true; s.notice = Math.min(100, s.notice + F.cost); mark(s, a, 'shadow'); say(s, 'stung', T.k, T.x, T.y);
  if (T.k === 'sponge') { s.foods.push({ id: s.nextFood++, type: 'sponge', x: T.x, y: T.y, amt: 8, max: 8 }); say(s, 'dropped', 'sponge', T.x, T.y); } else if (T.k === 'bait') { s.tut.bait = true; lesson(s, 'bitter'); } else if (T.k === 'caulk') { v.done = true; s.tut.caulk = true; }
  if (!stung(s, say, flee)) flee(s, v); return true;
}
// Whoever it is hops back, and leaves the way they'd have gone in the end.
function flee(s, v) {
  if (v.stomp || v.swing) { const k = v.stomp ? v.stomp.k : v.swing.k, f = v.feet[k], b = footAt(v.x, v.y, v.yaw, k ? 1 : -1); v.swing = { k, u: 0, dur: 0.45, fx: f.x, fy: f.y, fyaw: f.yaw, tx: b.x, ty: b.y, tyaw: v.yaw }; }
  v.stomp = null; v.chase = null; if (v.hand) { v.hand.st = 'up'; v.hand.t = 0; v.hand.fled = true; } v.eye = 0; v.fled = true; v.path = v.path.slice(-2); v.i = 0; v.wait = 0.7; v.busy = 'ow';
}
export const flatLock = (s) => (!s.form ? 'Not in this body.' : s.flatCd > 0 ? 'Not yet.' : '');
export function flatten(s) { if (flatLock(s) || s.flat || s.phase === 'enter') return false; s.flat = { t: 0 }; s.flatCd = F.flatCd; const a = you(s); say(s, 'flat', '', a && a.x, a && a.y); return true; }
export const crew = (s) => s.ants.filter((a) => a.crew && a.state !== 'dead');
export const crewLock = (s) => (!s.settled ? 'The queen needs a home first.' : s.moult ? 'They’re too soft to go out.' : shut(s) ? 'The crack is sealed.' : !s.ants.some(canCrew) ? 'Nobody’s free at home. Runners, Biters and Tasters can come.' : '');
const canCrew = (a) => a.state === 'home' && !a.sick && (a.kind === 'biter' || a.kind === 'runner' || a.kind === 'taster');
export function setCrew(s, on) {
  if (!on) { for (const a of crew(s)) { a.crew = false; if (a.state === 'follow') a.state = 'walk'; } say(s, 'crewOff'); return true; }
  if (crewLock(s)) return false; const R = { biter: 0, runner: 1, taster: 2 }, L = s.ants.filter(canCrew).sort((a, b) => R[a.kind] - R[b.kind]).slice(0, F.crew - crew(s).length); if (!L.length) return false;
  const from = s.seal ? BACK : HOME; for (const a of L) { a.state = 'follow'; a.crew = true; a.trail = null; a.job = null; a.n = null; a.x = from.x + rnd(0, 0.8); a.y = from.y + rnd(-0.8, 0.8); } say(s, 'crew', String(L.length), from.x, from.y); return true;
}
// How well whoever's in the room could see this ant now: nobody sitting at the table sees under it.
export const seen = (s, a) => (s.visit && s.visit.busy === 'sit' && s.visit.wait > 0 && underTable(a) ? 0 : visAt(a.x, a.y));
export const pace = (s) => (s.moult ? 0.65 : 1);
export const foodNear = (s, a = you(s)) => { let b = null, bd = K.reach + 1.4; if (a) for (const f of s.foods) { const d = dist(f, a); if (f.amt > 0 && d < bd) { bd = d; b = f; } } return b; };
export function act(s) {
  const a = you(s); if (!a || s.phase === 'enter') return false; if (threat(s)) return sting(s);
  if (a.carry) { drop(s, a); say(s, 'drop', '', a.x, a.y); return true; }
  if (!s.settled) return false;
  if (buds(s).length && near(a, HOME, K.home + 1.5)) { unbud(s); return true; }
  if (canBud(s)) return !budLock(s) && bud(s);
  const f = foodNear(s); if (!f) return false;
  f.amt--; a.carry = f.type; s.rec = { food: f.id, pts: [[f.x, f.y], [a.x, a.y]] }; say(s, 'pickup', '', a.x, a.y);
  return true;
}
function drop(s, a) { s.rec = null; let f = s.foods.find((q) => q.type === a.carry && dist(q, a) < 3); if (f) f.amt++; else s.foods.push({ id: s.nextFood++, type: a.carry, x: a.x, y: a.y, amt: 1, max: 1 }); a.carry = null; }
// Scatter: everyone outside bolts for the nearest shade and stays there until it's dark again.
export function scatter(s) {
  if (s.scatter) { regroup(s); return true; }
  if (s.scatterCd > 0 || s.phase === 'enter') return false;
  s.scatter = { t: 0 }; s.scatterCd = fighting(s) ? 5 : K.scatterCd; const a = you(s); say(s, 'scatter', '', a && a.x, a && a.y); return true;
}
function regroup(s) { s.scatter = null; say(s, 'regroup'); }
export function setForage(s, on) { s.forage = on; say(s, on ? 'forageOn' : 'forageOff'); }
// Bait in the store pays for nothing.
export const good = (s) => s.crumbs - s.bad;
// (A Taster is squeezed in even when the beds are full: you need her most when you can't plan for her.)
export function eggLock(s, kind) { const c = cap(s), k = eggCost(s); return !s.settled ? 'The queen needs a home first.' : s.eggs.length >= c.eggs ? 'No room for more eggs. Hang a Nursery.' : counts(s).all + allEggs(s) >= c.ants + (kind === 'taster' ? 3 : 0) ? 'No beds left. Hang a Roost.' : good(s) < k ? (s.bad ? `Needs ${k} good crumbs. ${s.bad} are bait.` : `Needs ${k} crumbs.`) : ''; }
export function layEgg(s, kind = 'runner') { if (eggLock(s, kind)) return false; s.crumbs -= eggCost(s); s.eggs.push({ t: 0, kind }); say(s, 'egg', kind); return true; }
const allEggs = (s) => s.eggs.length + (s.drawer ? s.drawer.eggs.length : 0);
// ---- a second nest: a young queen and a few workers follow you to the tea-towel drawer ----
export const princess = (s) => s.ants.find((a) => a.kind === 'princess' && a.state !== 'dead') || null;
export const buds = (s) => s.ants.filter((a) => a.bud && a.state !== 'dead');
export const canBud = (s) => { const a = you(s); return !!(a && !a.carry && s.settled && near(a, HOME, K.home + 1.5) && s.tut.bud && !princess(s) && !shut(s)); };
export const budLock = (s) => (s.budT > 0 ? 'The next young queen isn’t ready yet.' : good(s) < C.N.bud ? `Raising a young queen takes ${C.N.bud} crumbs.` : counts(s).all < C.N.minCrowd ? `The colony is too small to share. It takes ${C.N.minCrowd} ants.` : '');
function bud(s) {
  s.crumbs -= C.N.bud; s.crumbPath = []; const q = mkAnt(s, 'follow', HOME.x + 0.5, HOME.y, 'princess'); q.bud = true;
  const L = s.ants.filter((a) => a.state === 'home' && a.kind === 'minder').slice(0, 2); const R = s.ants.filter((a) => a.kind === 'runner' && !a.carry && (a.state === 'home' || a.state === 'out' || a.state === 'follow')).sort((a, b) => dist(a, HOME) - dist(b, HOME)); L.push(...R.slice(0, C.N.guards - L.length)); // (runners on their way out turn back to join)
  for (const a of L) { if (a.state === 'home') { a.x = HOME.x + rnd(0, 0.8); a.y = HOME.y + rnd(-0.8, 0.8); } a.state = 'follow'; a.bud = true; a.trail = null; a.job = null; a.n = null; }
  say(s, 'bud', '', HOME.x, HOME.y); return true;
}
function unbud(s) { for (const a of buds(s)) { a.bud = false; if (a.kind === 'princess') { s.ants = s.ants.filter((q) => q !== a); s.crumbs = Math.min(cap(s).crumbs, s.crumbs + C.N.bud); } else goHome(s, a); } say(s, 'unbud'); }
function tickBud(s, dt) {
  s.budT = Math.max(0, s.budT - dt); const L = buds(s); if (!L.length) return; const q = L.find((a) => a.kind === 'princess');
  if (!q) { for (const a of L) a.bud = false; s.budT = 40; say(s, 'princessLost'); return; }
  if (q.state === 'follow' && near(q, C.SPOT, 5)) { const again = !!s.drawer; if (!again) { s.drawer = C.newDrawer(); s.drawer.easy = has(s, 'double') ? 1 : 0; } for (const a of L) if (near(a, C.SPOT, 8)) { bring(s, a); moveIn(a); } else { a.bud = false; a.state = 'walk'; a.den = true; } if (s.goal === 'bud') s.goal = 'cloth'; if (!s.visit && s.phaseT < K[s.phase] - 20) s.plan = [{ at: s.phaseT + 42, who: 'slippers', route: 'dry' }, ...s.plan.filter((p) => p.at > s.phaseT + 80)]; say(s, 'founded', '', C.SPOT.x, C.SPOT.y); }
}
function moveIn(a) { a.bud = false; a.state = 'den'; a.trail = null; a.job = null; a.idle = null; a.n = C.spot(); a.x = C.SPOT.x; a.y = C.SPOT.y; }
export function denLock(s, kind) { const d = s.drawer, k = C.N.egg; return !d ? 'No nest there yet.' : !C.princess(s) ? 'There’s no queen in the drawer.' : d.eggs.length >= C.eggRoom(d) ? 'No room for more eggs. Hollow out a nursery.' : counts(s).all + allEggs(s) >= cap(s).ants + (kind === 'taster' ? 3 : 0) ? 'No beds left. Hang a Roost, or hollow out a Fold.' : good(s) < k ? (s.bad ? `Needs ${k} good crumbs. ${s.bad} are bait.` : `Needs ${k} crumbs.`) : ''; }
export function denEgg(s, kind = 'runner') { if (denLock(s, kind)) return false; s.crumbs -= C.N.egg; s.drawer.eggs.push({ t: 0, kind }); say(s, 'denEgg', kind); return true; }
export function setBrace(s, on) { s.drawer.brace = on; say(s, on ? 'braceOn' : 'braceOff'); }
// Hatched in the drawer: Minders stay, everyone else sets off for the wall.
const DEN_BORN = (s) => ({ time: K.hatch, born: (kind) => { const a = mkAnt(s, 'den', C.SPOT.x, C.SPOT.y, kind); a.n = C.spot(); a.imm = has(s, 'born'); s.stats.hatched++; if (kind !== 'minder') { a.state = 'walk'; a.n = null; } say(s, 'denHatch', kind, C.SPOT.x, C.SPOT.y); } });
export function setMove(s, on) { s.nest.move = on; say(s, on ? 'moveOn' : 'moveOff'); }

// ---- moving ----
function walkTo(a, x, y, v, dt) {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy); if (d < 1e-3) return true;
  const st = Math.min(d, v * dt), nx = a.x + dx / d * st, ny = a.y + dy / d * st; a.dx = dx / d; a.dy = dy / d;
  const g = theGrid();
  if (open(g, nx, ny) || !open(g, a.x, a.y)) { a.x = nx; a.y = ny; } else if (open(g, nx, a.y)) a.x = nx; else if (open(g, a.x, ny)) a.y = ny; else return false;
  a.moved = true; return d <= st + 0.05;
}
function down(a, f, v, dt) { const n = ahead(theGrid(), f, a.x, a.y); if (!n) return true; walkTo(a, n[0], n[1], v, dt); return false; }

function tickYou(s, a, dt) {
  if (s.tx == null) return;
  const g = theGrid();
  const v = K.you * pace(s); if (clear(g, a.x, a.y, s.tx, s.ty)) { if (walkTo(a, s.tx, s.ty, v, dt)) s.tx = s.ty = null; }
  else {
    const c = nearestOpen(s.tx, s.ty); if (!s.tf || s.tfc !== c) { s.tf = field(g, [c]); s.tfc = c; }
    if (down(a, s.tf, v, dt)) s.tx = s.ty = null;
  }
}
function nearestOpen(x, y) { const g = theGrid(); for (let r = 0; r < 40; r++) for (let k = 0; k < (r ? r * 8 : 1); k++) { const t = r ? k / (r * 8) * Math.PI * 2 : 0, nx = x + Math.cos(t) * r, ny = y + Math.sin(t) * r; if (open(g, nx, ny)) return idx(nx, ny); } return idx(HOME.x, HOME.y); }

function tickAnts(s, dt) {
  const me = you(s), g = theGrid(), bolt = canSee(s) && has(s, 'bolt');
  if (me) { const L = s.crumbPath, l = L[L.length - 1]; if (!l || Math.hypot(l[0] - me.x, l[1] - me.y) > 0.8) { L.push([me.x, me.y]); if (L.length > 90) L.shift(); } }
  let rank = 0; const B = fighting(s) ? s.boss : null, still = you(s); s.stillT = still && s.tx === null && !still.moved ? (s.stillT || 0) + dt : 0;
  for (const a of s.ants) {
    a.moved = false;
    if (a.state === 'dead') { a.deadT = (a.deadT || 0) + dt; continue; }
    if (a.stun > 0) { a.stun = Math.max(0, a.stun - dt); continue; } if (s.flat && isOut(a)) continue;
    if (a.state === 'you') { tickYou(s, a, dt); continue; }
    if (a.state === 'home' || a.state === 'den') continue;
    const v = (a.kind === 'queen' || a.kind === 'princess' ? K.queen : K.runner) * a.spd * pace(s);
    // Under the fridge: the crew swarms her, and Scatter means jump out of her way.
    if (B && a.state === 'follow' && !a.bud && me && Math.hypot(a.x - B.x, a.y - B.y) < 26 && B.st !== 'wake') {
      if (s.scatter && inLane(s, a)) { const [ux, uy] = sideOf(B, a); walkTo(a, a.x + ux * 4, a.y + uy * 4, K.dash * 1.2, dt); continue; }
      const w = a.id * 2.4, R2 = s.scatter ? 9 : 4.6, x = B.x + Math.cos(w) * R2, y = B.y + Math.sin(w) * R2 * 0.8; if (open(g, x, y) && walkTo(a, x, y, v * 1.1, dt)) { a.dx = B.x - a.x; a.dy = B.y - a.y; const d = Math.hypot(a.dx, a.dy) || 1; a.dx /= d; a.dy /= d; } continue;
    }
    // Scattered: to the nearest shade, then a little further in, and still.
    if ((s.scatter || (bolt && a.state !== 'follow' && a.state !== 'lost')) && s.phase !== 'enter') {
      const deep = g.toShade[idx(a.x, a.y)] === 0;
      if (!deep) { down(a, g.toShade, K.dash * (a.kind === 'queen' ? 0.6 : 1) * a.spd, dt); a.tuck = null; }
      else { if (!a.tuck) a.tuck = { x: a.x + rnd(-2, 2), y: a.y - rnd(0, 2.5), t: 0.6 }; if ((a.tuck.t -= dt) > 0 && visAt(a.tuck.x, a.tuck.y) === 0 && open(g, a.tuck.x, a.tuck.y)) walkTo(a, a.tuck.x, a.tuck.y, v, dt); }
      continue;
    }
    a.tuck = null;
    if (a.state === 'walk' && a.den) { if (!denF) denF = field(g, [idx(C.SPOT.x, C.SPOT.y)]); if (down(a, denF, v, dt) || near(a, C.SPOT, 2)) { a.den = false; bring(s, a); moveIn(a); } continue; }
    if (a.state === 'shut') { if (!s.seal) { a.state = 'walk'; continue; } if (!backF) backF = field(g, [idx(BACK.x, BACK.y)]); if (Math.hypot(a.x - BACK.x - a.j * 1.5, a.y - BACK.y - a.j * 4 - 3) > 1.2 && !a.wait) { if (down(a, backF, v, dt) || near(a, BACK, 2.5)) { if (has(s, 'door')) goHome(s, a, true); else a.wait = true; } } continue; }
    if (a.state === 'walk') { if (down(a, g.toHome, v, dt) || Math.hypot(a.x - HOME.x, a.y - HOME.y) < K.home) goHome(s, a); continue; }
    if (a.state === 'follow') {
      rank++; if (!me) continue;
      if (a.crew && s.stillT > 0.4) { // you've stopped: the crew gathers round, so a hiding place hides all of them
        const w = rank * 2.4, r = 1.3 * Math.sqrt(rank), x = me.x + Math.cos(w) * r, y = me.y + Math.sin(w) * r; if (clear(g, a.x, a.y, x, y) && visAt(x, y) <= visAt(me.x, me.y)) { if (Math.hypot(x - a.x, y - a.y) > 0.4) walkTo(a, x, y, v, dt); continue; }
      }
      const L = s.crumbPath, back = Math.max(0, L.length - 1 - Math.round(a.kind === 'princess' ? 2 : 2 + rank * 0.9)), p = L[back] || [me.x, me.y], d = Math.hypot(p[0] - a.x, p[1] - a.y);
      if (d > 14 || !clear(g, a.x, a.y, p[0], p[1])) { if (!s.ff || s.t - s.fft > 0.4) { s.ff = field(g, [nearestOpen(me.x, me.y)]); s.fft = s.t; } down(a, s.ff, v * 1.15, dt); }
      else if (d > 0.7) walkTo(a, p[0] + a.j * 0.7, p[1] + a.j * 0.5, v * (d > 4 ? 1.25 : 1), dt);
      if (s.settled && !a.bud && !a.crew && !shut(s) && Math.hypot(a.x - HOME.x, a.y - HOME.y) < K.home) goHome(s, a);
    } else if (a.state === 'lost') {
      if ((a.lt = (a.lt || 0) - dt) < 0) { a.lt = rnd(0.8, 2.5); a.lx = a.x + rnd(-2, 2); a.ly = a.y + rnd(-2, 2); }
      if (a.lx != null && Math.random() < 0.6 && clear(g, a.x, a.y, a.lx, a.ly)) walkTo(a, a.lx, a.ly, v * 0.35, dt);
      if (me && dist(me, a) < 3.5) { a.state = 'follow'; mark(s, a, 'kin'); say(s, 'found', '', a.x, a.y); }
      else if (has(s, 'scent') && (a.lostT = (a.lostT || 0) + dt) > 3) { a.lostT = 0; a.state = 'walk'; }
      else rejoin(s, a);
    } else runTrail(s, a, v, dt);
  }
  s.ants = s.ants.filter((a) => a.state !== 'dead' || a.deadT < 40);
}
// Home, unless the crack is caulked: then she waits under the radiator (or goes in there, with a Back door).
function goHome(s, a, back) { if (s.seal && !back && a.state !== 'home') { a.state = 'shut'; a.wait = false; a.trail = null; return; } bring(s, a); a.sniff = 0; a.crew = false; if (a.carry) store(s, a.carry); a.n = nestSpot(); a.carry = null; a.state = 'home'; a.trail = null; a.x = HOME.x; a.y = HOME.y; }
function store(s, type) { const c = cap(s); if (type === 'glow') { s.moult = { t: 0 }; s.goal = 'moult'; say(s, 'moult', '', HOME.x, HOME.y); return; } if (type === 'scrap' || type === 'sponge') { s.nest.scrap = Math.min(c.scrap, s.nest.scrap + (type === 'sponge' ? 2 : 1)); s.stats.scrap++; } else { s.crumbs = Math.min(c.crumbs, s.crumbs + 1); s.stats.stored++; if (type === 'syrup') { s.bad++; if (!s.tut.bad) { s.tut.bad = true; s.ev.push({ k: 'badFood' }); } } } say(s, 'store', type, HOME.x, HOME.y); }
// No sense fetching what there's no room for.
export const wants = (s, type) => (type === 'scrap' || type === 'sponge' ? s.nest.scrap < cap(s).scrap : s.crumbs < cap(s).crumbs);
// A lost ant that finds an unbroken stretch leading home picks the trail up again.
function rejoin(s, a) { const T = s.trails.find((t) => t.id === a.trail); if (!T || a.i == null) return; const i = Math.max(0, Math.min(T.pts.length - 1, Math.round(a.i))); if (T.pts[i][2] && (a.i >= T.pts.length - 1 || i === 0 || T.pts[i + (a.carry ? -1 : 1)]?.[2])) if (Math.hypot(T.pts[i][0] - a.x, T.pts[i][1] - a.y) < 7) a.state = a.carry || !s.forage ? 'back' : 'out'; }

// Trails: pts run from home to the food; [x, y, laid]. A runner walks them one by one and is lost where one's wiped.
function runTrail(s, a, v, dt) {
  const T = s.trails.find((t) => t.id === a.trail); if (!T) { a.state = 'lost'; return; }
  if (a.state === 'out' && !s.forage) a.state = 'back';
  if (a.state === 'out' && !a.carry && tempted(s, a)) return;
  const dir = a.state === 'back' ? -1 : 1, n = T.pts.length;
  if (a.i == null) a.i = 0;
  const p = T.pts[Math.max(0, Math.min(n - 1, a.i))];
  if (!p[2]) { a.state = 'lost'; a.lx = null; say(s, 'lostAnt', '', a.x, a.y); return; }
  const side = a.j * 0.7;
  if (walkTo(a, p[0] + side, p[1] + side * 0.6, v * (a.carry ? 0.9 : 1), dt) || Math.hypot(p[0] - a.x, p[1] - a.y) < 0.9) a.i += dir; else if (!a.moved) a.i += dir;
  if (dir > 0 && a.i >= n) {
    const f = s.foods.find((q) => q.id === T.food); a.i = n - 1; a.state = 'back';
    if (f && f.amt > 0) { f.amt--; a.carry = f.type; say(s, 'nip', '', a.x, a.y); }
  } else if (dir < 0 && a.i < 0) goHome(s, a);
}
function tickHome(s, dt) {
  const wm = warmth(s) * (s.nest.move ? 0 : 1); for (const e of s.eggs) e.t += dt * wm;
  for (const e of s.eggs.filter((q) => q.t >= K.hatch)) { s.eggs.splice(s.eggs.indexOf(e), 1); mkAnt(s, 'home', HOME.x, HOME.y, e.kind || 'runner').imm = has(s, 'born'); s.stats.hatched++; say(s, 'hatch', e.kind || 'runner', HOME.x, HOME.y); }
  for (const f of s.foods) if (f.amt <= 0 && !f.gone) { f.gone = true; const T = s.trails.find((t) => t.food === f.id); if (T) say(s, 'eaten', f.type, f.x, f.y); }
  s.trails = s.trails.filter((T) => (s.foods.some((f) => f.id === T.food && f.amt > 0)) || s.ants.some((a) => a.trail === T.id && a.state !== 'dead' && a.state !== 'home'));
  s.foods = s.foods.filter((f) => f.amt > 0);
  // Out they go, one at a time, along the trails with food left at the end.
  if (!s.forage || !s.settled || s.scatter || s.moult || s.nest.move || shut(s) || (canSee(s) && has(s, 'bolt'))) return;
  if ((s.outT -= dt) > 0) return; s.outT = 0.55;
  const live = s.trails.filter((T) => T.pts[0][2] && s.foods.some((f) => f.id === T.food && f.amt > 0 && wants(s, f.type))); if (!live.length) return;
  const a = s.ants.find((q) => q.state === 'home' && q.kind === 'runner' && !q.sick); if (!a) return;
  const on = (T) => s.ants.filter((q) => q.trail === T.id && q.state === 'out').length;
  const T = live.map((q) => [q, on(q), s.foods.find((f) => f.id === q.food).amt]).filter((q) => q[1] < q[2]).sort((p, q) => p[1] - q[1])[0]; if (!T) return;
  a.state = 'out'; a.trail = T[0].id; a.i = 0; a.carry = null; const from = s.seal ? BACK : HOME; a.x = from.x; a.y = from.y; T[0].use = (T[0].use || 0) + 1;
}

// Carrying food home lays the trail, right where you walked. Walking over a wiped stretch lays it again.
function tickTrail(s) {
  const a = you(s); if (!a) return; if (a.les && s.settled && near(a, HOME, K.home)) bring(s, a);
  if (a.carry && s.rec) {
    const L = s.rec.pts, l = L[L.length - 1]; if (Math.hypot(l[0] - a.x, l[1] - a.y) > 1.4) L.push([a.x, a.y]);
    if (!shut(s) && Math.hypot(a.x - HOME.x, a.y - HOME.y) < K.home) {
      const pts = L.slice().reverse().map((p) => [p[0], p[1], 1]); pts.unshift([HOME.x, HOME.y, 1]);
      const old = s.trails.find((t) => t.food === s.rec.food); if (old) for (const q of s.ants) if (q.trail === old.id && q.state !== 'home' && q.state !== 'dead') { q.trail = null; q.state = 'lost'; }
      s.trails = s.trails.filter((t) => t !== old); const T = { id: s.nextId++, food: s.rec.food, pts: loopless(pts) };
      if (s.foods.some((f) => f.id === T.food && f.amt > 0)) { s.trails.push(T); say(s, 'trail', '', a.x, a.y); if (old) for (const q of s.ants) if (q.state === 'lost' && q.trail == null) q.state = 'follow'; }
      store(s, a.carry); a.carry = null; s.rec = null;
    }
  }
  if (a.moved) for (const T of s.trails) for (const p of T.pts) if (!p[2] && Math.hypot(p[0] - a.x, p[1] - a.y) < 3) { p[2] = 1; s.mended = true; }
}
// Cut the loops out of a walked path (you may have doubled back to hide).
export function loopless(pts) { const out = []; for (let i = 0; i < pts.length; i++) { let j = i; for (let k = pts.length - 1; k > i + 3; k--) if (Math.hypot(pts[k][0] - pts[i][0], pts[k][1] - pts[i][1]) < 1.3) { j = k; break; } out.push(pts[i]); i = j; } return out; }

// ---- people ----
const P = (x, y, wait = 0, act = '') => ({ x, y, wait, act });
// Where they go. (Bodies keep to open floor; toes may poke under a cabinet, where you're safe.)
const ROUTES = {
  snack: () => [P(150, 50), P(96, 54), P(60, 72, 3), P(98, 48), P(132, 46, 4, 'fridge'), P(152, 40), P(CELLAR.x, 20)],
  water: (s) => [P(150, 50), P(100, 46), P(46, 42, 5, 'sink'), ...(s && s.drawer ? [P(101, 42, 7, 'drawer')] : []), P(104, 48), P(152, 52), P(HALL.x, HALL.y)],
  poke: () => [P(158, 24), P(150, 44), P(100, 48, 2), P(56, 58, 3, 'look'), P(40, 92, 3, 'look'), P(84, 100), P(140, 100, 1.5), P(156, 60), P(CELLAR.x, 20)],
  breakfast: () => [P(152, 52), P(130, 46, 4, 'fridge'), P(100, 42, 7, 'drawer'), P(60, 50), P(76, 92), P(107, 98, 17, 'sit'), P(70, 88), P(44, 44, 3, 'wipe'), P(100, 46), P(152, 52), P(HALL.x, HALL.y)],
  pass: () => [P(152, 56), P(110, 48), P(40, 88, 1.5, 'look'), P(40, 106, 2), P(70, 92), P(110, 48), P(HALL.x, HALL.y)],
  dinner: () => [P(152, 52), P(78, 42, 9, 'counter'), P(101, 42, 7, 'drawer'), P(130, 46, 3, 'fridge'), P(70, 54), P(76, 92), P(107, 98, 20, 'sit'), P(60, 70), P(42, 44, 4, 'wipe'), P(100, 46), P(152, 52), P(HALL.x, HALL.y)],
  dry: () => [P(152, 52), P(101, 42, 7, 'drawer'), P(60, 46, 6, 'sink'), P(101, 42, 7, 'drawer'), P(150, 52), P(HALL.x, HALL.y)], // (the washing-up)
  bait: (s) => { const p = s.visit0 = baitSpot(s); if (!p) return ROUTES.poke(s); return [P(158, 24), ...there(p, 4, 'bait'), P(152, 40), P(CELLAR.x, 20)]; },
};
// Round the table to where someone can reach `p`, and back the same way.
function there(p, wait, act) { const w = wayTo(p), L = [[150, 48], ...w.by].map(([x, y]) => P(x, y)); return [...L, P(w.at[0], w.at[1], wait, act), ...L.slice(1).reverse().map((q) => P(q.x, q.y))]; }
const DOOR_OF = { bait: CELLAR, dry: HALL, snack: HALL, water: HALL, poke: CELLAR, breakfast: HALL, pass: HALL, dinner: HALL };

// What's coming this phase. The more they've noticed, the more often someone looks in.
function planPhase(s) {
  if (s.fallen) return [];
  const more = Math.floor(s.notice / 25), lure = (s.nightN > 1 && !s.tut.bait) || s.notice >= 25; // (bait comes on the second night, and whenever they've noticed enough)
  if (s.phase === 'night') { const n = 1 + (s.nightN > 1 ? 1 : 0) + more, out = []; for (let i = 0; i < n; i++) out.push({ at: 55 + (i + rnd(0.2, 0.7)) * (K.night - 75) / n, who: i % 2 ? 'slippers' : 'professor', route: i % 2 ? 'water' : !i && lure ? 'bait' : 'poke' }); return out; }
  if (s.phase === 'morning') return [{ at: 9, who: 'slippers', route: 'breakfast' }];
  if (s.phase === 'day' && s.drawer) return [{ at: 24, who: 'slippers', route: 'dry' }];
  if (s.phase === 'day') return more ? [{ at: 22, who: 'professor', route: lure ? 'bait' : 'poke' }] : [];
  return [{ at: 8, who: 'slippers', route: 'dinner' }];
}
export function startVisit(s, who, route) {
  const from = DOOR_OF[route];
  s.visit = { who, route, st: 'coming', t: 0, warn: s.tut.visit ? K.warn - Math.min(2, s.notice / 40) : K.warn + 3, from: { ...from }, path: ROUTES[route](s), i: 0, x: from.x, y: from.y, yaw: from === HALL ? Math.PI : Math.PI / 2, feet: null, swing: null, side: 0, wait: 0, eye: 0, seen: 0, stomp: null, hand: null, chase: null, spotted: 0 };
  const V = s.visit, when = s.nightN * 10 + PHASES.indexOf(s.phase); V.spot = route === 'bait' ? s.visit0 : null; s.visit0 = undefined; if (has(s, 'ears')) V.warn += 3;
  // They go and look where they last saw you.
  const h = hottest(s); if (h && route !== 'dry' && route !== 'bait' && route !== 'snack') { const w = there(h, 3.5, 'look'); V.path.splice(1, 0, ...w); say(s, 'recall', who, h.x, h.y); }
  // The crack, caulked: always once, on the second morning.
  if (who === 'slippers' && s.settled && !s.seal && s.phase === 'morning' && s.caulked !== s.nightN && ((s.nightN > 1 && !s.tut.caulk) || s.notice >= 45)) { s.caulked = s.nightN; s.poked = when; V.path.splice(-3, 0, P(20, 44, 9, 'caulk')); }
  // She's seen where you go in: at the end of her visit she pokes about in the crack. Always once, on the first evening.
  if (who === 'slippers' && route !== 'water' && route !== 'dry' && s.settled && !s.seal && s.poked !== when && ((route === 'dinner' && !s.tut.needle) || s.notice >= 35)) { s.poked = when; s.visit.path.splice(-3, 0, P(20, 44, 15, 'needle')); }
  s.stats.visits++; say(s, 'coming', '', from.x, from.y);
}
const footAt = (x, y, yaw, side) => ({ x: x - Math.sin(yaw) * 5.6 * side, y: y + Math.cos(yaw) * 5.6 * side });
// The light they turned on, or daylight with someone in the room.
export const canSee = (s) => !!(s.visit && s.visit.st === 'in');

function tickVisit(s, dt) {
  const v = s.visit; if (!v && fighting(s)) return; if (!v) { while (s.plan.length && s.phaseT >= s.plan[0].at) { const p = s.plan.shift(); startVisit(s, p.who, p.route); break; } return; }
  v.t += dt;
  if (v.st === 'coming') {
    if (v.t < v.warn) return;
    v.st = 'in'; v.t = 0; s.light = true; say(s, 'light', '', v.x, v.y);
    v.feet = [-1, 1].map((sd) => { const f = footAt(v.x, v.y, v.yaw, sd); return { x: f.x, y: f.y, h: 0, yaw: v.yaw }; });
    return;
  }
  if (v.fled) v.eye = 0; else look(s, v, dt);
  if (v.stomp) return tickStomp(s, v, dt);
  if (v.hand) return tickHand(s, v, dt);
  if (v.swing) return tickSwing(s, v, dt);
  if (v.chase) {
    const c = v.chase, m = marks(s, v); c.t += dt;
    if (!m.best) { if ((c.blind = (c.blind || 0) + dt) > 1.6) { v.chase = null; say(s, 'gaveUp', '', v.x, v.y); } return; }
    c.blind = 0; c.x = m.best.x; c.y = m.best.y;
    if (Math.hypot(c.x - v.x, c.y - v.y) < 19 || c.t > 9) { v.chase = null; if (Math.hypot(c.x - v.x, c.y - v.y) < 26) beginStomp(s, v, c.x, c.y); return; }
    return beginStep(v, c.x, c.y, 0.8);
  }
  if (v.wait > 0) { v.wait -= dt; if (v.busy === 'caulk' && !v.done && v.wait < 4) { v.done = true; seal(s, say); } if (v.busy === 'needle') { if (!v.poke && v.wait < 15 - 4.5) { v.poke = true; beginNeedle(s); } if (s.nest.needle && v.wait < 0.2) v.wait = 0.2; } if (v.busy === 'sit' && Math.random() < dt * 0.22) dropFood(s, 107 + rnd(-24, 24), 86 + rnd(-4, 16)); return; }
  const p = v.path[v.i];
  if (!p) { s.visit = null; s.light = false; say(s, 'gone', '', v.x, v.y); if (s.scatter) regroup(s); s.tut.visit = true; return; }
  if (Math.hypot(p.x - v.x, p.y - v.y) > 1) return beginStep(v, p.x, p.y, 1);
  v.i++; v.wait = p.wait; v.busy = p.act;
  if (p.act === 'drawer') C.beginSqueeze(s, say);
  if (p.act === 'bait' && v.spot) v.hand = { bait: true, of: 2, pts: [], i: 0, t: 0, x: v.spot.x, y: v.spot.y, h: 18, st: 'down' };
  if (p.act === 'caulk') say(s, 'caulking', v.who, HOME.x, HOME.y);
  if (p.act === 'needle') { s.tut.needle = true; s.pricked = s.stats.needled; s.stats.poked++; say(s, 'foundCrack', v.who, HOME.x, HOME.y); }
  if (v.poke && !v.poked) { v.poked = true; s.notice = Math.max(0, s.notice - 15); }
  if (v.fled) return; if (p.act === 'fridge') dropFood(s, v.x + rnd(-10, 10), v.y + rnd(2, 10));
  if (p.act === 'wipe' || (p.act === 'look' && s.notice >= 15)) beginWipe(s, v);
}
function dropFood(s, x, y) { if (!open(theGrid(), x, y) || s.foods.length > 14) return; const t = ['toast', 'cereal', 'pea', 'sugar', 'scrap'][Math.floor(rnd(0, 5))]; s.foods.push({ id: s.nextFood++, type: t, x, y, amt: 5, max: 8, fellT: s.t }); say(s, 'fell', '', x, y); }

function beginStep(v, x, y, k) {
  const yaw = Math.atan2(y - v.y, x - v.x), d = Math.min(K.step, Math.hypot(x - v.x, y - v.y));
  v.x += Math.cos(yaw) * d; v.y += Math.sin(yaw) * d; v.yaw = yaw; v.side = v.side === 1 ? 0 : 1;
  const f = v.feet[v.side], to = footAt(v.x, v.y, yaw, v.side ? 1 : -1);
  v.swing = { k: v.side, u: 0, dur: K.stepT * k, fx: f.x, fy: f.y, fyaw: f.yaw, tx: to.x, ty: to.y, tyaw: yaw };
}
const turn = (a, b, u) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * u; };
function tickSwing(s, v, dt) {
  const w = v.swing, f = v.feet[w.k]; w.u = Math.min(1, w.u + dt / w.dur); const e = w.u * w.u * (3 - 2 * w.u);
  f.x = w.fx + (w.tx - w.fx) * e; f.y = w.fy + (w.ty - w.fy) * e; f.h = Math.sin(w.u * Math.PI) * 6; f.yaw = turn(w.fyaw, w.tyaw, e);
  if (w.u >= 1) { f.h = 0; v.swing = null; land(s, f, 'step'); }
}
// A foot comes down: anything in the open under it is gone. Under furniture you're always safe.
function land(s, f, k) {
  say(s, k, '', f.x, f.y); const c = Math.cos(f.yaw), n = Math.sin(f.yaw); let hit = 0;
  for (const a of s.ants) { if (!isOut(a)) continue; const dx = a.x - f.x, dy = a.y - f.y; if (visAt(a.x, a.y) === 0) { if (s.settled && Math.hypot(dx, dy) < 9.5) mark(s, a, 'shadow'); continue; } const u = (dx * c + dy * n) / K.footL, w = (-dx * n + dy * c) / K.footW; if (u * u + w * w < 1 && !s.flat && !(s.visit && s.visit.fled)) { /* running from a sting, they mind their feet */ kill(s, a, 'stepped'); hit++; } else if (s.settled && Math.hypot(dx, dy) < (k === 'stomp' ? 14 : 9.5)) mark(s, a, 'shadow'); }
  return hit;
}
function kill(s, a, how) {
  if (a.state === 'dead') return; const was = a.state; a.state = 'dead'; a.deadT = 0; a.how = how; s.stats[how] = (s.stats[how] || 0) + 1; say(s, 'dead', how, a.x, a.y); a.n = null; a.job = null;
  if (a.carry === 'glow') s.foods.push({ id: s.nextFood++, type: 'glow', x: a.x, y: a.y, amt: 1, max: 1 }); a.carry = null; a.crew = false;
  if (a.kind === 'princess' && was === 'den') { s.budT = 40; say(s, 'princessLost'); }
  if (a.kind === 'queen') { s.over = { why: how, t: s.t }; say(s, 'lost'); }
  else if (was === 'you') { s.rec = null; stop(s); s.respawnT = 1.6; say(s, 'youDied', how, a.x, a.y); }
}

// How much of you they can see: each ant in the open counts, more when it's moving, less far off.
export function marks(s, v) {
  let sum = 0, n = 0, best = null, bs = 0; const L = [], dim = (has(s, 'dim') ? 0.6 : 1) * (s.form ? D.dim : 1) * (s.flat ? 0.3 : 1);
  const sat = v.busy === 'sit' && v.wait > 0; // at the table, they can't see under it
  for (const a of s.ants) { if (!isOut(a)) continue; const q = visAt(a.x, a.y); if (!q || (sat && underTable(a))) continue; const d = Math.hypot(a.x - v.x, a.y - v.y); if (d > K.sight) continue; const w = q * (a.moved ? 1 : 0.28) * (1 - 0.65 * d / K.sight) * (a.kind === 'queen' ? 1.3 : 1) * dim * (watched(s, a.x, a.y) ? 1.5 : 1); L.push([a, w]); sum += w; n++; }
  for (const [a, w] of L) { let t = w; for (const [b, z] of L) if (a !== b && Math.abs(a.x - b.x) < 6 && Math.abs(a.y - b.y) < 6) t += z * 0.6; if (t > bs) { bs = t; best = a; } }
  return { sum, n, best };
}
function look(s, v, dt) {
  const m = marks(s, v); v.sum = m.sum; v.n = m.n;
  const busy = v.stomp || v.hand || v.chase;
  if (m.sum > 0.02) { v.seen = 0; v.eye = Math.min(1, v.eye + Math.min(0.85, 0.05 + m.sum * 0.16) * (1 + s.notice / 120) * (v.spotted >= 3 ? 0.3 : 1) * dt); }
  else { v.seen += dt; v.eye = Math.max(0, v.eye - 0.22 * dt); }
  if (v.eye >= 1 && !busy) {
    v.chase = { x: m.best ? m.best.x : v.x, y: m.best ? m.best.y : v.y, t: 0 }; v.spotted++; s.stats.spotted++; s.noticeOn = true;
    s.notice = Math.min(100, s.notice + Math.min(13, 5 + m.n) * (has(s, 'quiet') ? 2 / 3 : 1)); remember(s, v.chase.x, v.chase.y); say(s, 'spotted', v.who, v.chase.x, v.chase.y); if (m.n >= 8) v.saw = m.n;
  }
}
function beginStomp(s, v, x, y) { const k = Math.hypot(v.feet[0].x - x, v.feet[0].y - y) < Math.hypot(v.feet[1].x - x, v.feet[1].y - y) ? 0 : 1, f = v.feet[k]; v.stomp = { k, t: 0, x, y, fx: f.x, fy: f.y, fyaw: f.yaw, yaw: Math.atan2(y - v.y, x - v.x), st: 'up' }; say(s, 'raise', '', x, y); }
function tickStomp(s, v, dt) {
  const q = v.stomp, f = v.feet[q.k]; q.t += dt;
  if (q.st === 'up') { const u = Math.min(1, q.t / K.stompWarn), e = Math.min(1, u * 1.7); f.x = q.fx + (q.x - q.fx) * e; f.y = q.fy + (q.y - q.fy) * e; f.yaw = turn(q.fyaw, q.yaw, e); f.h = 20 * Math.sin(Math.min(1, u * 1.4) * Math.PI / 2); if (u >= 1) { q.st = 'fall'; q.t = 0; } }
  else if (q.st === 'fall') { f.h = 20 * Math.max(0, 1 - (q.t / 0.13) ** 2); if (q.t >= 0.13) { f.h = 0; q.st = 'down'; q.t = 0; const n = land(s, f, 'stomp'); if (!n) say(s, 'missed', '', f.x, f.y); if (v.saw) spottedLine(s, v.saw, say, flee); } }
  else if (q.t > 0.7) { v.stomp = null; v.eye = 0.15; const b = footAt(v.x, v.y, v.yaw, q.k ? 1 : -1); v.swing = { k: q.k, u: 0, dur: 0.6, fx: f.x, fy: f.y, fyaw: f.yaw, tx: b.x, ty: b.y, tyaw: v.yaw }; }
}
// The sponge: along whatever trail they can see.
function beginWipe(s, v) {
  let best = null, bn = 3;
  for (const T of s.trails) { const pts = T.pts.map((p, i) => i).filter((i) => T.pts[i][2] && visAt(T.pts[i][0], T.pts[i][1]) > 0.3 && Math.hypot(T.pts[i][0] - v.x, T.pts[i][1] - v.y) < 52); if (pts.length > bn) { bn = pts.length; best = { id: T.id, pts: pts.map((i) => [T.pts[i][0], T.pts[i][1]]) }; } }
  if (!best) return;
  v.hand = { pts: best.pts.slice(0, 60), i: 0, t: 0, x: best.pts[0][0], y: best.pts[0][1], h: 18, of: 2, st: 'down' }; s.noticeOn = true; s.notice = Math.min(100, s.notice + 4); say(s, 'sponge', v.who, v.hand.x, v.hand.y);
}
function tickHand(s, v, dt) {
  const h = v.hand; h.t += dt;
  if (h.st === 'down') { h.h = 18 * Math.max(0, 1 - h.t / h.of); if (h.t >= h.of) { h.st = 'wipe'; h.t = 0; if (h.bait) { h.st = 'up'; putBait(s, h.x, h.y, say); } } return; }
  if (h.st === 'up') { h.h = 24 * Math.min(1, h.t / 0.7); if (h.t > 0.7) { v.hand = null; if (!h.bait && !h.fled) say(s, 'wiped'); } return; }
  const p = h.pts[h.i]; if (!p || h.t > 9) { h.st = 'up'; h.t = 0; return; }
  const d = Math.hypot(p[0] - h.x, p[1] - h.y), st = K.handV * dt; if (d <= st) { h.x = p[0]; h.y = p[1]; h.i++; } else { h.x += (p[0] - h.x) / d * st; h.y += (p[1] - h.y) / d * st; }
  for (const T of s.trails) for (const q of T.pts) if (q[2] && Math.hypot(q[0] - h.x, q[1] - h.y) < K.wipeR && visAt(q[0], q[1]) > 0) { q[2] = 0; s.gap = true; }
  for (const a of s.ants) if (isOut(a) && visAt(a.x, a.y) > 0 && Math.hypot(a.x - h.x, a.y - h.y) < K.handR && !s.flat) kill(s, a, 'swept'); else if (s.settled && isOut(a) && visAt(a.x, a.y) > 0 && Math.hypot(a.x - h.x, a.y - h.y) < 9) mark(s, a, 'shadow');
}

// ---- the clock and the story ----
function setPhase(s, p) { s.phase = p; s.phaseT = 0; if (p === 'night') { s.mind.today = {}; forget(s); } if (s.fallen && (p === 'night' || p === 'day') && s.foods.length < 14) for (const [type, x, y, amt] of [['sugar', 74, 33, 14], ['toast', 107, 78, 12]]) s.foods.push({ id: s.nextFood++, type, x: x + rnd(-6, 6), y: y + rnd(-1, 2), amt, max: amt, fellT: s.t }); s.plan = planPhase(s); say(s, 'phase', p); }
const near = (a, p, r) => a && Math.hypot(a.x - p.x, a.y - p.y) < r;
function tickStory(s, dt) {
  const a = you(s);
  if (s.phase === 'enter') { // under the door, by themselves
    for (const q of s.ants) walkTo2(q, dt);
    if (s.phaseT > 6.5) { s.phase = 'cross'; s.phaseT = 0; s.crumbPath = []; say(s, 'control'); }
    return;
  }
  if (s.phase === 'cross') {
    if (!s.tut.first && a && (a.y < DOOR.y - 17 || s.phaseT > 22) && !s.visit) { s.tut.first = true; startVisit(s, 'professor', 'snack'); }
    const q = queen(s);
    if (near(q, HOME, K.home + 1.5)) {
      s.settled = true; q.state = 'home'; q.x = HOME.x; q.y = HOME.y; for (const b of s.ants) if (b.state === 'follow') goHome(s, b);
      s.scatter = null; s.goal = 'food'; let c = 0; for (const b of s.ants) if (b.kind === 'runner' && b.state === 'home' && c < 3) { b.kind = 'chewer'; c++; } // three of them take to chewing
      setPhase(s, 'night'); say(s, 'settled', '', HOME.x, HOME.y);
    }
    return;
  }
  const len = K[s.phase];
  if (s.phaseT > len && !s.visit) { const i = PHASES.indexOf(s.phase); if (i === 3) s.nightN++; setPhase(s, PHASES[(i + 1) % 4]); if (s.phase === 'day' && s.goal === 'morning') { s.goal = 'comb'; say(s, 'survived'); } }
  const built = s.nest.rooms.filter((r) => r.done).length;
  if (s.goal === 'food' && s.trails.length) s.goal = 'paper';
  if (s.goal === 'paper' && s.stats.scrap >= 6) s.goal = 'nook';
  if (s.goal === 'nook' && s.nest.rooms.some((r) => r.k === 'nook' && r.done)) s.goal = 'store';
  if (s.goal === 'store' && s.stats.stored >= 12) s.goal = 'raise';
  if (s.goal === 'raise' && s.stats.hatched >= 4) s.goal = s.nightN > 1 ? 'comb' : s.phase === 'night' || s.phase === 'morning' ? 'morning' : 'comb';
  if (s.goal === 'comb' && !s.tut.bud) { s.tut.bud = true; s.goal = 'bud'; }
  if (s.goal === 'cloth' && s.drawer && C.done(s.drawer, 'nursery').length) s.goal = 'comb';
  if ((s.goal === 'bud' || s.goal === 'cloth') && s.nightN > 1 && s.phase === 'night') s.goal = 'comb';
  if (s.goal === 'comb' && (built >= 6 || (s.nightN > 1 && built >= 4))) s.goal = 'learn';
  if (s.goal === 'learn' && (known(s) >= 3 || s.nightN >= LAIR_NIGHT)) s.goal = 'lair';
  if (s.goal === 'lair' && s.boss.st === 'dead') s.goal = 'vial';
  // The back of the fridge.
  if (near(a, LAIR, 16) && !s.boss.on && s.boss.st === 'sleep') {
    if (s.nightN >= LAIR_NIGHT && (s.tut.boss || s.phase === 'night') && !s.visit) { if (!s.tut.boss) stop(s); wake(s, say); }
    else if (!s.tut.lair || s.t - s.tut.lair > 30) { s.tut.lair = s.t; say(s, 'notYet', '', LAIR.x, LAIR.y); }
  }
  // The moult: soft and slow, then a new body. Then the list of what they can't stand; and when it's done, the room is yours.
  if (s.moult && (s.moult.t += dt) > D.moult) { s.moult = null; s.form = 1; s.list = newList(); s.goal = 'oust'; for (const q of s.ants) q.sick = 0; say(s, 'moulted', '1', HOME.x, HOME.y); }
  if (s.list && !s.fallen && ticked(s) >= D.need && !s.visit) { s.fallen = { t: s.t }; s.goal = 'yours'; s.plan = []; s.seal = null; s.seenAt = []; say(s, 'fallen'); }
  if (s.fallen) { s.notice = Math.max(0, s.notice - dt); return; }
  const low = floor(counts(s).all); if (!s.visit && s.notice > low) s.notice = Math.max(low, s.notice - dt / 30); else if (s.notice < low) { s.notice = Math.min(low, s.notice + dt / 6); if (s.notice > 3) s.noticeOn = true; }
  if (s.seal && near(a, HOME, K.home) && a.state === 'you') gnaw(s, dt / 2, say); // (you can chew at it from outside)
}
function walkTo2(q, dt) { const ty = DOOR.y - 8 + (q.kind === 'you' ? -4 : q.kind === 'queen' ? 0 : 2 + q.j * 3), d = q.y - ty; q.moved = d > 0.1; q.dx = 0; q.dy = -1; if (q.moved) q.y -= Math.min(d, 2.6 * dt); }
function respawn(s, dt) {
  if (you(s) && you(s).state !== 'dead') return; if ((s.respawnT -= dt) > 0 || s.over) return;
  const me = s.ants.find((a) => a.id === s.you), from = me || HOME;
  const L = s.ants.filter((a) => a.kind !== 'queen' && a.kind !== 'princess' && !a.bud && a.state !== 'den' && a.kind !== 'you' && a.state !== 'dead').sort((a, b) => (a.kind !== 'runner') - (b.kind !== 'runner')); const near1 = L.filter((a) => a.state !== 'home').sort((a, b) => dist(a, from) - dist(b, from))[0], n = (!s.settled && near1) || L.find((a) => a.state === 'home') || near1;
  if (!n) { if (s.settled) { if (!s.spareT) s.spareT = 0; if ((s.spareT += dt) > 8) { s.spareT = 0; mkAnt(s, 'home', HOME.x, HOME.y); } } else s.over = { why: 'alone', t: s.t }; return; }
  if (n.state === 'home' && s.seal) { n.x = BACK.x; n.y = BACK.y; } n.sick = 0;
  if (me) me.kind = 'runner'; n.kind = 'you'; n.state = 'you'; n.trail = null; s.you = n.id; s.crumbPath = [[n.x, n.y]]; say(s, 'youAre', '', n.x, n.y);
}

export function tick(s, dt) {
  if (s.over) { s.t += dt; return; }
  s.t += dt; s.phaseT += dt; s.scatterCd = Math.max(0, s.scatterCd - dt); s.stingCd = Math.max(0, s.stingCd - dt); s.flatCd = Math.max(0, s.flatCd - dt); if (s.flat && (s.flat.t += dt) > F.flat) { s.flat = null; say(s, 'flatOff'); }
  if (s.scatter) { s.scatter.t += dt; if (!s.visit && s.scatter.t > (fighting(s) ? 1.8 : K.scatterDark)) regroup(s); }
  if (s.phase !== 'enter') { tickAnts(s, dt); tickVisit(s, dt); if (s.settled) { tickTrail(s); tickHome(s, dt); tickNest(s, dt, say, kill); tickBud(s, dt); tickTricks(s, dt, say, kill); tickBoss(s, dt, say, kill, (x, y) => open(theGrid(), x, y)); tickList(s, dt, say, flee); C.tickDrawer(s, dt, say, kill, DEN_BORN(s)); } respawn(s, dt); }
  tickStory(s, dt);
  if (s.ev.length > 200) s.ev.splice(0, s.ev.length - 200);
}

// ---- saves ----
export function serialize(s) { const o = { ...s, tf: null, tfc: null, ff: null, ev: [] }; return JSON.stringify(o); }
export function deserialize(j) { const s = JSON.parse(j); if (!s || s.v !== 1 || !Array.isArray(s.ants)) throw new Error('not a house save'); s.ev = []; if (!s.nest) { s.nest = newNest(); s.foods.push(...FOODS.filter((f) => f.type === 'scrap').map((f) => ({ id: s.nextFood++, ...f, max: f.amt }))); let c = 0; for (const a of s.ants) if (a.kind === 'runner' && c < 3) { a.kind = 'chewer'; if (a.state !== 'home') { a.state = 'home'; a.trail = null; } c++; } /* a save from before the wall */ } s.crumbPath = s.crumbPath || []; s.mind = s.mind || newMind(); s.seenAt = s.seenAt || []; s.bad = s.bad || 0; s.eatT = s.eatT || 0; s.seal = s.seal || null; /* from before the lessons */ s.form = s.form || 0; s.moult = s.moult || null; s.flat = s.flat || null; s.flatCd = s.flatCd || 0; s.stingCd = s.stingCd || 0; s.boss = s.boss || newBoss(); s.list = s.list || null; s.fallen = s.fallen || null; if (s.visit && s.visit.hand && !s.visit.hand.of) s.visit.hand.of = 2; /* from before the Matriarch */ s.ending = null; if (s.tut.ended) { delete s.tut.ended; if (s.goal !== 'lair') s.goal = 'lair'; } return s; }
export { whyNotLearn, BACK, BLOCKS, HOME, LAIR, H, W };
