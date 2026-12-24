// How a room falls (docs/HOUSE.md section 7, slice H4): the moult, and the list of things people can't stand. Four
// of the five and they give the kitchen up. Rules only.
import { BLOCKS } from './map.js';

export const D = { moult: 42, need: 4, dim: 0.6 };
const BOWL = BLOCKS.find((b) => b.key === 'bowl');
export const LIST = [
  { id: 'table', name: 'Breakfast guests', text: 'Get eight ants under the table once someone sits down to eat. Sitting, they can’t see you there.', need: 8, hold: 4, at: [107, 74] },
  { id: 'fridge', name: 'Something in the fridge', text: 'Six ants under the fridge when its door opens.', need: 6, hold: 1.5, at: [130, 24] },
  { id: 'line', name: 'A whole line of them', text: 'Let someone spot eight ants in the open at once, and be there when the foot comes down.', need: 8 },
  { id: 'bowl', name: 'The dog’s bowl', text: 'Six ants round the red bowl while someone’s in the room. Go when their back is turned.', need: 6, hold: 4, at: [20, 103] },
  { id: 'sting', name: 'It bit me!', text: 'Sting them three times.', need: 3 },
];
const inside = (a, x0, y0, x1, y1) => a.x > x0 && a.x < x1 && a.y > y0 && a.y < y1;
export const underTable = (a) => inside(a, 82, 56, 132, 92);
const out = (s) => s.ants.filter((a) => a.state !== 'home' && a.state !== 'den' && a.state !== 'dead' && a.state !== 'shut');
export const newList = () => ({ done: {}, got: { sting: 0 }, held: {} });
export const ticked = (s) => (s.list ? Object.keys(s.list.done).length : 0);
// How many ants are in place for one of them right now.
export function placed(s, id) {
  const L = out(s), v = s.visit; if (id === 'table') return L.filter(underTable).length; if (id === 'fridge') return L.filter((a) => inside(a, 113, 3, 147, 35)).length;
  if (id === 'bowl') return L.filter((a) => Math.hypot(a.x - BOWL.x, a.y - BOWL.y) < 13).length; if (id === 'line') return v && v.st === 'in' ? v.n || 0 : 0; return s.list.got.sting;
}
const live = (v, id) => v && v.st === 'in' && (id === 'bowl' || (v.busy === (id === 'table' ? 'sit' : 'fridge') && v.wait > 0));
// Ticks one off if everything's in place. `flee` sends whoever saw it out of the room.
export function tickList(s, dt, say, flee) {
  const L = s.list; if (!L || s.fallen || !s.visit || s.visit.fled) return;
  for (const q of LIST) { if (L.done[q.id] || q.id === 'sting' || q.id === 'line') continue; if (!live(s.visit, q.id) || placed(s, q.id) < q.need) { L.held[q.id] = 0; continue; } if ((L.held[q.id] = (L.held[q.id] || 0) + dt) >= q.hold) return tick(s, q.id, say, flee); }
}
export function tick(s, id, say, flee) { const L = s.list; if (!L || s.fallen || L.done[id]) return false; L.done[id] = true; const q = LIST.find((p) => p.id === id), v = s.visit; say(s, 'nuisance', id, v ? v.x : q.at?.[0], v ? v.y : q.at?.[1]); if (v) flee(s, v); return true; }
export const spottedLine = (s, n, say, flee) => n >= 8 && tick(s, 'line', say, flee);
export function stung(s, say, flee) { const L = s.list; if (L && !L.done.sting && ++L.got.sting >= 3) return tick(s, 'sting', say, flee); return false; }
