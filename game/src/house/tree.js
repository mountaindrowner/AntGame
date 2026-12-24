// The lessons sheet (docs/HOUSE.md, H3): what the colony has learned, and what it could learn next.
import { BRANCHES, COST, TREE, known, lock, ready } from './lessons.js';
import { LESSON } from './view.js';

const GROUP = { shadow: 'From what hunts you', bitter: 'From what hunts you', kin: 'From each other', paper: 'From where you live', cloth: 'From where you live' };
export const tag = (b, n) => `<b style="color:${LESSON[b]}">+${n} ${BRANCHES[b].name}</b>`;
export const readyIn = (s, b) => ready(s).some((id) => TREE[b].some((n) => n.id === id));

export function treeHtml(s, sel, note) {
  const m = s.mind, k = known(s);
  return `<div class="hl-in"><header><h2>Lessons</h2><p>${note || `${k ? `${k} of 20 learned. ` : ''}Ants that live through something bring it home. What hunts you, and where you nest, decide what you become.`}</p><button class="hl-x" data-h="tree" aria-label="Close">✕</button></header>
    <nav>${Object.keys(TREE).map((b) => `<button data-h="tab:${b}" class="${b === sel ? 'on' : ''}${readyIn(s, b) ? ' rdy' : ''}" style="--c:${LESSON[b]}"><span>${BRANCHES[b].name.replace(' craft', '')}</span><b>${m.points[b]}</b></button>`).join('')}</nav>
    <div class="hl-cols">${Object.entries(TREE).map(([b, L]) => `<section class="${b === sel ? 'sel' : ''}" style="--c:${LESSON[b]}"><h3><span>${BRANCHES[b].name}</span><b>${m.points[b]}</b></h3><small>${GROUP[b]}</small><p>${BRANCHES[b].how}</p>${L.map((n, i) => {
      const w = lock(s, n.id), has = m.know[n.id], open = !i || m.know[L[i - 1].id], c = has ? 'has' : !w ? 'rdy' : open ? 'next' : 'far';
      return `<button class="hl-n ${c}" data-h="learn:${n.id}"><b>${n.name}</b><span>${n.text}</span><i>${has ? 'Learned' : !w ? `Learn · ${COST[i]}` : open ? `<em style="width:${Math.min(100, (m.points[b] / COST[i]) * 100)}%"></em><u>${m.points[b]} / ${COST[i]}</u>` : `${COST[i]} lessons`}</i></button>`;
    }).join('')}</section>`).join('')}</div></div>`;
}
