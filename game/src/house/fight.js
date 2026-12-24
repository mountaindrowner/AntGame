// Fighting back (docs/HOUSE.md, slice H4): the Sting that turns a foot or a hand aside, and the Roach Matriarch under
// the fridge. Rules only. Nobody in the house is ever hurt by a sting: they flinch, drop what they hold, and go.
import { HOME } from './map.js';

export const F = {
  near: 11, open: 0.55, biter: 0.04, most: 0.75, cd: 1.3, // Sting: how close you must be, how late (seconds before it lands), what each Biter by you adds, up to; and the wait after a miss
  cost: 12, crew: 8,                                     // the Notice a sting costs; the most ants in a crew
  flat: 3, flatCd: 14,                                   // Flatten
};
export const M = { hp: 480, walk: 4.2, dash: 27, lane: 3.4, aim: 1.25, lock: 0.4, reach: 7, heal: 2, sip: 10, spill: 22, snap: 3.4 };
export const VIAL = { x: 130.4, y: 17.5 };
const BOX = { x0: 119, x1: 141, y0: 7, y1: 28 }, LAIR0 = { x: 129, y: 9 };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const alive = (s) => s.boss && s.boss.st !== 'dead' && s.boss.st !== 'dying';
export const fighting = (s) => !!(alive(s) && s.boss.on);
export const biters = (s, p) => s.ants.filter((a) => a.kind === 'biter' && a.state === 'follow' && far(a, p) < 12).length;

// What's about to land near you: where, in how many seconds, and what it is.
export function threat(s, warn = 1.35) {
  const a = s.ants.find((q) => q.id === s.you); if (!a || a.state === 'dead') return null;
  const B = s.boss; if (fighting(s) && (B.st === 'aim' || B.st === 'charge')) {
    const c = Math.cos(B.yaw), n = Math.sin(B.yaw), dx = a.x - B.x, dy = a.y - B.y, on = dx * c + dy * n, off = Math.abs(-dx * n + dy * c);
    if (on < 0 || off > M.lane + 0.8) return null; return { k: 'charge', x: a.x, y: a.y, left: (B.st === 'aim' ? M.aim - B.t : 0) + Math.max(0, on - 6) / M.dash, of: M.aim };
  }
  const v = s.visit; if (!v || v.st !== 'in') return null; let T = null;
  if (v.stomp && v.stomp.st === 'up') T = { k: 'foot', x: v.stomp.x, y: v.stomp.y, left: warn - v.stomp.t, of: warn };
  else if (v.hand && v.hand.st === 'down') T = { k: v.hand.bait ? 'bait' : 'sponge', x: v.hand.x, y: v.hand.y, left: v.hand.of - v.hand.t, of: v.hand.of };
  else if (v.busy === 'caulk' && !v.done && v.wait > 4 && v.wait < 6.2) T = { k: 'caulk', x: HOME.x + 3.5, y: HOME.y, left: v.wait - 4, of: 2.2 };
  return T && far(T, a) < F.near ? T : null;
}
export const window_ = (s) => { const a = s.ants.find((q) => q.id === s.you); return Math.min(F.most, F.open + F.biter * (a ? biters(s, a) : 0)); };

// ---- the Roach Matriarch ----
export const newBoss = () => ({ hp: M.hp, x: LAIR0.x, y: LAIR0.y, yaw: Math.PI / 2, st: 'sleep', t: 0, on: false, sips: 0, n: 0, hurt: 0, snap: 0, away: 0 });
const set = (B, st) => { B.st = st; B.t = 0; };
const angle = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const keep = (B) => { const x = Math.max(BOX.x0, Math.min(BOX.x1, B.x)), y = Math.max(BOX.y0, Math.min(BOX.y1, B.y)), hit = x !== B.x || y !== B.y; B.x = x; B.y = y; return hit; };
export const soft = (B) => ({ flip: 2.6, stuck: 1.7, sip: 1.5 }[B.st] || 1);
export function flip(s, say) { const B = s.boss; set(B, 'flip'); say(s, 'flipped', '', B.x, B.y); }
export function wake(s, say) { const B = s.boss; B.on = true; B.away = 0; if (!s.tut.boss) { s.tut.boss = true; set(B, 'wake'); say(s, 'bossWakes', '', B.x, B.y); } else { set(B, 'stalk'); say(s, 'bossBack', '', B.x, B.y); } }
// Is this ant in the way of her charge?
export function inLane(s, a, wide = M.lane + 1.6) { const B = s.boss; if (!fighting(s) || (B.st !== 'aim' && B.st !== 'charge')) return false; const c = Math.cos(B.yaw), n = Math.sin(B.yaw), dx = a.x - B.x, dy = a.y - B.y; return dx * c + dy * n > -3 && Math.abs(-dx * n + dy * c) < wide; }
export const sideOf = (B, a) => { const c = Math.cos(B.yaw), n = Math.sin(B.yaw), k = -(a.x - B.x) * n + (a.y - B.y) * c >= 0 ? 1 : -1; return [-n * k, c * k]; };

export function tickBoss(s, dt, say, kill, open) {
  const B = s.boss; if (!B || B.st === 'dead') return; B.t += dt;
  if (B.st === 'dying') { if (B.t > 2.6) { set(B, 'dead'); B.on = false; s.foods.push({ id: s.nextFood++, type: 'glow', x: VIAL.x, y: VIAL.y, amt: 1, max: 1 }); say(s, 'bossDead', '', VIAL.x, VIAL.y); } return; }
  const a = s.ants.find((q) => q.id === s.you), here = a && a.state !== 'dead';
  if (!B.on) { B.hp = Math.min(M.hp, B.hp + M.heal * dt); const d = far(B, LAIR0); if (d > 0.5) { const k = Math.min(1, M.walk * dt / d); B.x += (LAIR0.x - B.x) * k; B.y += (LAIR0.y - B.y) * k; } B.yaw += angle(B.yaw, Math.PI / 2) * Math.min(1, dt * 2); return; }
  if (B.st === 'wake') { if (B.t > 2.8) set(B, 'stalk'); return; }
  // Leave her for a few seconds and she goes back to the vial.
  B.away = !here || far(a, LAIR0) > 36 ? B.away + dt : 0; if (B.away > 4) { B.on = false; set(B, 'sleep'); say(s, 'bossRests'); return; }
  // Everyone close enough bites.
  let bite = 0; const close = []; for (const q of s.ants) { if ((q.state !== 'follow' && q.state !== 'you') || q.stun > 0 || far(q, B) > M.reach) continue; close.push(q); bite += q.kind === 'biter' ? 2.2 : q.state === 'you' ? 2 : 0.6; }
  const dmg = bite * soft(B) * dt; B.hp -= dmg; B.hurt += dmg;
  if (B.hp <= 0) { B.hp = 0; set(B, 'dying'); say(s, 'bossFalls', '', B.x, B.y); return; }
  // She snaps at whoever's on her, never at you, and not when she's helpless.
  if (soft(B) === 1 && B.st !== 'charge' && (B.snap += dt) > M.snap) { B.snap = 0; const L = close.filter((q) => q.state === 'follow' && q.kind !== 'princess'); if (L.length) { kill(s, L[Math.floor(Math.random() * L.length)], 'mauled'); } }
  const to = here ? Math.atan2(a.y - B.y, a.x - B.x) : B.yaw;
  if (B.st === 'stalk') {
    B.yaw += angle(B.yaw, to) * Math.min(1, dt * 3.2); if (here && far(a, B) > 9) { B.x += Math.cos(B.yaw) * M.walk * dt; B.y += Math.sin(B.yaw) * M.walk * dt; keep(B); }
    const thirsty = B.hp < M.hp * (B.sips ? 0.33 : 0.66) && B.sips < 2; if (thirsty) { B.sips++; set(B, 'thirst'); say(s, 'bossThirst', '', VIAL.x, VIAL.y); return; }
    if (B.t > 1.7) { B.n++; if (B.n % 3 === 0 && close.length > 2) { set(B, 'hiss'); say(s, 'bossHiss', '', B.x, B.y); } else { set(B, 'aim'); B.yaw = to; say(s, 'bossAim', '', B.x, B.y); } }
  } else if (B.st === 'aim') { if (B.t < M.aim - M.lock) B.yaw += angle(B.yaw, to) * Math.min(1, dt * 5); if (B.t >= M.aim) { set(B, 'charge'); B.run = 0; say(s, 'bossCharge', '', B.x, B.y); } } else if (B.st === 'charge') {
    const st = M.dash * dt, c = Math.cos(B.yaw), n = Math.sin(B.yaw); B.x += c * st; B.y += n * st; B.run += st; const hit = keep(B);
    for (const q of s.ants) { if ((q.state !== 'follow' && q.state !== 'you' && q.state !== 'lost') || s.flat) continue; const dx = q.x - B.x, dy = q.y - B.y, on = dx * c + dy * n; if (on > -3 && on < 6 && Math.abs(-dx * n + dy * c) < M.lane) kill(s, q, 'mauled'); }
    if (hit) { set(B, 'stuck'); say(s, 'bossStuck', '', B.x, B.y); } else if (B.run > 17) set(B, 'stalk');
  } else if (B.st === 'hiss') { if (B.t > 1.1) { for (const q of close) { const d = far(q, B) || 1, x = q.x + (q.x - B.x) / d * 6, y = q.y + (q.y - B.y) / d * 6; if (open(x, y)) { q.x = x; q.y = y; } q.stun = q.state === 'you' ? 0.7 : 1.6; } say(s, 'bossBlast', '', B.x, B.y); set(B, 'stalk'); } } else if (B.st === 'thirst') { // to the vial, for a drink
    const d = far(B, VIAL); B.yaw += angle(B.yaw, Math.atan2(VIAL.y - B.y, VIAL.x - B.x)) * Math.min(1, dt * 6); if (d > 7.5) { const k = Math.min(1, 9 * dt / d); B.x += (VIAL.x - B.x) * k; B.y += (VIAL.y - B.y) * k; } else { set(B, 'sip'); B.hurt = 0; }
  } else if (B.st === 'sip') { B.hp = Math.min(M.hp, B.hp + M.sip * dt); if (B.hurt > M.spill) { set(B, 'stuck'); say(s, 'bossSpill', '', B.x, B.y); } else if (B.t > 5) set(B, 'stalk'); } else if (B.st === 'stuck') { if (B.t > 2.4) set(B, 'stalk'); } else if (B.st === 'flip') { if (B.t > 4.6) set(B, 'stalk'); }
}
