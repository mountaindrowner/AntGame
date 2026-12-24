// What the people learn (docs/HOUSE.md section 3, slice H3): they remember where they saw you, leave bait beside your
// busiest trail, and caulk the crack. And what the colony does about it: Tasters, and chewing the way out. Rules only.
import { HOME, idx, makeGrid } from './map.js';
import { has, learn } from './lessons.js';

export const T = {
  near: 15, keep: 4,                              // a remembered place: how wide, and how many they hold in mind
  bait: 10, sniff: 5, tempt: 0.85, dry: 260,        // bait: loads, how near a runner is drawn to it, how often, and when it dries up
  eat: 10, taste: 4, sick: 5, more: 2.5, most: 16, ill: 14, // seconds: between ants eating from a bad store; a Taster's test, how long she's ill after it, and how much longer after each one more
  seal: 75,                                       // how much chewing caulk takes, in Chewer-seconds
};
export const BACK = { x: 5, y: 61 };              // under the radiator: where ants wait when they're shut out, and the Back door
const rnd = (a, b) => a + Math.random() * (b - a), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
let vis = null; const open = (x, y) => (vis || (vis = makeGrid().vis))[idx(x, y)];

// ---- they remember ----
export function remember(s, x, y) {
  const m = s.seenAt.find((q) => far(q, { x, y }) < T.near); if (m) { m.x += (x - m.x) * 0.4; m.y += (y - m.y) * 0.4; m.n = Math.min(3, m.n + 1); return m; }
  const q = { x, y, n: 1 }; s.seenAt.push(q); s.seenAt.sort((a, b) => b.n - a.n); s.seenAt.length = Math.min(s.seenAt.length, T.keep); return q;
}
export function forget(s) { const k = has(s, 'quiet') ? 0.3 : 0.6; for (const q of s.seenAt) q.n *= k; s.seenAt = s.seenAt.filter((q) => q.n > 0.45); }
export const watched = (s, x, y) => s.seenAt.some((q) => Math.hypot(q.x - x, q.y - y) < T.near);
export const hottest = (s) => s.seenAt.reduce((a, q) => (!a || q.n > a.n ? q : a), null);
// Where a person stands to reach somewhere, and how they walk there round the table.
const STANDS = [{ at: [150, 50], by: [] }, { at: [100, 46], by: [] }, { at: [60, 64], by: [[100, 48]] }, { at: [46, 45], by: [[100, 46]] }, { at: [22, 46], by: [[100, 48], [60, 52]] }, { at: [76, 93], by: [[100, 48], [62, 62]] }, { at: [40, 90], by: [[100, 48], [56, 58]] }, { at: [107, 99], by: [[100, 48], [62, 62], [76, 93]] }, { at: [143, 100], by: [[156, 60]] }];
export function wayTo(p) { return STANDS.reduce((a, q) => { const d = Math.hypot(q.at[0] - p.x, q.at[1] - p.y); return !a || d < a.d ? { ...q, d } : a; }, null); }

// ---- bait ----
export const baits = (s) => s.foods.filter((f) => f.type === 'syrup' && f.amt > 0);
// Beside the trail that's used most, out where they can see it. (One with plenty left at the end of it, if they can.)
export function baitSpot(s) {
  const left = (t) => { const f = s.foods.find((q) => q.id === t.food); return f ? Math.min(12, f.amt) : 0; }, L = s.trails.slice().sort((a, b) => (b.use || 0) + left(b) - (a.use || 0) - left(a));
  for (const t of L) { const P = t.pts.filter((p) => p[2] && open(p[0], p[1]) > 0.4 && Math.hypot(p[0] - HOME.x, p[1] - HOME.y) > 12); if (P.length < 3) continue; const p = P[Math.floor(P.length * rnd(0.3, 0.7))]; return { x: p[0] + rnd(-1.5, 1.5), y: p[1] + rnd(-1.5, 1.5) }; }
  return null;
}
export function putBait(s, x, y, say) { s.foods.push({ id: s.nextFood++, type: 'syrup', x, y, amt: T.bait, max: T.bait, t: s.t }); say(s, 'baited', s.tut.bait ? 'again' : '', x, y); s.tut.bait = true; }
// A runner on her way out smells it. One sniff each, and she turns straight round with it.
export function tempted(s, a) {
  for (const f of s.foods) if (f.type === 'syrup' && f.amt > 0 && a.sniff !== f.id && far(f, a) < T.sniff) { a.sniff = f.id; if (Math.random() < T.tempt) { f.amt--; a.carry = 'syrup'; a.state = 'back'; say_(s, 'nip', a); return true; } }
  return false;
}
const say_ = (s, k, a, text = '') => s.ev.push({ k, text, x: a.x, y: a.y });
export const tasters = (s) => s.ants.filter((a) => a.kind === 'taster' && a.state === 'home');

function tickPoison(s, dt, say, kill) {
  for (const a of s.ants) if (a.sick > 0) a.sick = Math.max(0, a.sick - dt);
  s.bad = Math.min(s.bad, s.crumbs); if (s.bad <= 0) { s.bad = 0; s.eatT = 0; for (const a of s.ants) { if (a.taste) a.taste = 0; if (a.ate && !a.sick) a.ate = 0; } return; }
  // The Tasters eat first. While one of them is well, nobody else touches it: one Taster can take a few bad crumbs,
  // then she's ill long enough for someone else to try. Two share it.
  const k = has(s, 'tongue') ? 2 : 1, well = tasters(s).filter((a) => !a.sick); let n = s.bad;
  for (const a of well) { if (n-- <= 0) break; a.taste = (a.taste || 0) + dt * k; if (a.taste < T.taste) continue; a.taste = 0; a.sick = Math.min(T.most, T.sick + T.more * (a.ate || 0)) / k; a.ate = (a.ate || 0) + 1; s.bad--; const good = has(s, 'stomach'); s.crumbs += good ? 1 : -1; s.stats.tasted = (s.stats.tasted || 0) + 1; const w = learn(s, 'bitter'); say(s, 'tasted', good ? 'good' : '', HOME.x, HOME.y); if (w) say(s, 'learned', 'bitter:' + w); }
  if (well.length) { s.eatT = 0; return; }
  if ((s.eatT += dt) < T.eat) return; s.eatT = 0;
  const L = s.ants.filter((a) => a.state === 'home' && a.kind !== 'queen' && a.kind !== 'taster' && !a.sick); if (!L.length) return; const a = L[Math.floor(Math.random() * L.length)]; s.bad--; s.crumbs--;
  if (a.imm) return; if (has(s, 'skin') && Math.random() < 0.5) { a.sick = T.ill; const w = learn(s, 'bitter'); say(s, 'illness', '', HOME.x, HOME.y); if (w) say(s, 'learned', 'bitter:' + w); return; }
  kill(s, a, 'poisoned');
}

// ---- caulk ----
export const shut = (s) => !!s.seal && !has(s, 'door');
export function seal(s, say) { s.seal = { left: T.seal }; s.tut.caulk = true; say(s, 'sealed', '', HOME.x, HOME.y); }
// Called for each Chewer that's at the caulk. True once she's through.
export function gnaw(s, dt, say) { const q = s.seal; if (!q) return true; q.left -= dt; if (q.left > 0) return false; s.seal = null; say(s, 'unsealed', '', HOME.x, HOME.y); return true; }

// The bigger the colony, the less they can ignore it: Notice never settles below this.
export const floor = (n) => Math.max(0, Math.min(40, (n - 14) * 0.9));

export function tickTricks(s, dt, say, kill) {
  tickPoison(s, dt, say, kill);
  for (const f of s.foods) if (f.type === 'syrup' && f.t != null && s.t - f.t > T.dry && f.amt > 0) { f.amt = 0; f.gone = true; say(s, 'baitDry', '', f.x, f.y); }
}
