// The house's tree (docs/HOUSE.md section 5, slice H3). What doesn't kill the colony teaches it: an ant that lives
// through something carries the lesson, and it counts once she's home. Three branches are learned from what hunts
// you, and one craft for each thing you build in. Rules only: no DOM, no renderer.
export const COST = [3, 8, 14, 22];
export const WORTH = [3, 2, 1, 1, 1, 1];                          // the first lesson of a kind each day, the second, and so on; then nothing till nightfall
export const BRANCHES = {
  shadow: { name: 'Shadow', how: 'Learned by ants that live through a foot or a hand coming down close by.' },
  bitter: { name: 'Bitter', how: 'Learned from bait: every bad crumb a Taster finds.' },
  kin: { name: 'Kin', how: 'Learned by bringing lost ants home, getting everyone clear of the needle, and founding nests.' },
  paper: { name: 'Paper craft', how: 'Learned by living in the wall: building there, and what still hangs in the morning.' },
  cloth: { name: 'Cloth craft', how: 'Learned by living in the drawer: hollowing it out, and pockets that hold.' },
};
export const TREE = {
  shadow: [
    { id: 'dim', name: 'Dim', text: 'People see your ants 40% less clearly.' },
    { id: 'quiet', name: 'Quiet feet', text: 'Being spotted raises Notice a third less, and they forget where they saw you twice as fast.' },
    { id: 'ears', name: 'Long ears', text: 'You hear footsteps 3 seconds sooner.' },
    { id: 'bolt', name: 'Bolt', text: 'When the light comes on, ants on a trail run for cover by themselves.' },
  ],
  bitter: [
    { id: 'tongue', name: 'Quick tongue', text: 'Tasters test and recover twice as fast.' },
    { id: 'skin', name: 'Thick skin', text: 'Half the ants that eat bait only fall sick, and learn from it.' },
    { id: 'stomach', name: 'Second stomach', text: 'Tasters turn each bad crumb into 2 good ones.' },
    { id: 'born', name: 'Born bitter', text: 'Ants hatched from now on can’t be poisoned.' },
  ],
  kin: [
    { id: 'carry', name: 'Carry the brood', text: 'On Move! the eggs always come too, with or without a Bolt-hole.' },
    { id: 'door', name: 'Back door', text: 'A second way in, under the radiator. Caulk can’t shut you in or out.' },
    { id: 'scent', name: 'Home scent', text: 'Lost ants find their own way home.' },
    { id: 'mothers', name: 'Two mothers', text: 'A daughter stays in the wall: 3 more eggs at a time, and each costs a crumb less.' },
  ],
  paper: [
    { id: 'paste', name: 'Thick paste', text: 'Everything in the wall holds a third more.' },
    { id: 'wax', name: 'Waxed', text: 'Damp doesn’t weaken your paper.' },
    { id: 'fast', name: 'Fast fold', text: 'Each scrap of paper goes twice as far.' },
    { id: 'patch', name: 'Patchwork', text: 'Paper works in any nest: with no lint, a stitch in the drawer can cost 2 paper instead.' },
  ],
  cloth: [
    { id: 'double', name: 'Double stitch', text: 'Every pocket needs one stitch less.' },
    { id: 'spring', name: 'Springy', text: 'Pockets that close open again by themselves.' },
    { id: 'pile', name: 'Deep pile', text: 'Eggs in the drawer hatch 40% faster.' },
    { id: 'lined', name: 'Lined', text: 'Lint works in any nest: Nurseries in the wall hatch much faster.' },
  ],
};
const WHERE = {}; for (const [b, L] of Object.entries(TREE)) L.forEach((n, i) => { WHERE[n.id] = { b, i, ...n, cost: COST[i] }; });
export const node = (id) => WHERE[id];
export const newMind = () => ({ points: { shadow: 0, bitter: 0, kin: 0, paper: 0, cloth: 0 }, today: {}, know: {} });
export const has = (s, id) => !!(s.mind && s.mind.know[id]);
export const known = (s) => Object.keys(s.mind.know).length;
// A lesson reaches home. Returns what it was worth: the same thing twice in a day teaches less.
export function learn(s, k) { const m = s.mind, n = (m.today[k] = (m.today[k] || 0) + 1), w = WORTH[n - 1] || 0; m.points[k] += w; return w; }
export function lock(s, id) {
  const n = WHERE[id], m = s.mind; if (!n) return 'No such thing.'; if (m.know[id]) return 'Known.';
  if (n.i && !m.know[TREE[n.b][n.i - 1].id]) return `Learn ${TREE[n.b][n.i - 1].name} first.`;
  return m.points[n.b] < n.cost ? `Needs ${n.cost} ${BRANCHES[n.b].name} lessons. You have ${m.points[n.b]}.` : '';
}
export function take(s, id) { if (lock(s, id)) return false; const n = WHERE[id]; s.mind.points[n.b] -= n.cost; s.mind.know[id] = true; if (id === 'double' && s.drawer) s.drawer.easy = 1; return true; }
export const ready = (s) => Object.keys(WHERE).filter((id) => !lock(s, id));
