// The house (Phase 2, docs/HOUSE.md): its own mode, with its own sim, view, HUD, input and save. main.js hands it the
// frame while it's on; the yard is left exactly as it was. Slice H1: the first night in the kitchen.
import * as S from './sim.js';
import { HouseView } from './view.js';
import { WallView } from './wallview.js';
import { ClothView } from './clothview.js';
import * as Q from './nest.js';
import * as C from './cloth.js';
import { BRANCHES, node, ready } from './lessons.js';
import { readyIn, tag, treeHtml } from './tree.js';
import { CELLAR, HALL, HOME, LAIR } from './map.js';
import { BACK } from './tricks.js';
import { ICONS } from '../ui/icons.js';
import './house.css';

const SAVE = 'underfoot-house';
const store = (v) => { try { if (v == null) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, v); return true; } catch (e) { return false; } };
const svg = (b) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const ICO = { scatter: ICONS.release, pick: ICONS.pick, drop: ICONS.drop, trail: ICONS.trail, egg: svg('<ellipse cx="12" cy="13" rx="5.5" ry="7.5"/><path d="M9.5 10c.4-1.6 1.2-2.6 2.4-3" opacity=".7"/>') };
const GOALS = {
  cross: ['Lead the queen to the crack in the skirting board', 'Hold to walk. She follows you.'], paper: ['Bring home paper to build with', 'A receipt lies near the crack. Carry one scrap home and they’ll fetch the rest.'], nook: ['Hang the Queen’s nook', 'Open the Wall, pick the nook, and place it.'], comb: ['Build up your home in the wall', 'Someone will find the crack before long.'],
  bud: ['Take a young queen to the tea-towel drawer', 'Stand at home and press Young queen. The drawer is under the counter by the fridge.'], cloth: ['Open a Lint nursery in the drawer', 'Deep in the pile is warm, but it’s squeezed when the drawer shuts. Stitch it.'],
  food: ['Find food and carry a piece home', 'The way you walk becomes the trail. Hidden ground is safest.'],
  store: ['Bring 12 crumbs home', 'Your runners follow your trail.'], raise: ['Hatch 4 runners', 'Lay eggs with crumbs.'], morning: ['Live through breakfast', 'Someone gets up when the night is over.'], learn: ['Learn three things', 'Survivors bring lessons home. Press Lessons to spend them.'], lair: ['On the third night, look behind the fridge', 'Something green is glowing at the back.'],
};
const WHOSE = { slippers: 'Slippers', professor: 'The Professor' };
const MUTTER = { slippers: ['“Ugh. Ants.”', '“Not in MY kitchen.”', '“There’s another one!”', '“I only just cleaned this floor.”'], professor: ['“…Fascinating.”', '“Oh! You’re quick, aren’t you?”', '“Hold still, little one.”', '“Now where did YOU come from?”'] };
const ROOM_ICON = { nook: '<path d="M4 18l2-10 4 5 2-8 2 8 4-5 2 10z"/>', nursery: '<ellipse cx="8" cy="14" rx="3" ry="4.5"/><ellipse cx="16" cy="14" rx="3" ry="4.5"/><path d="M4 21h16"/>', roost: '<path d="M3 7v12M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-8v5"/><circle cx="6.5" cy="11.5" r="1.6"/>', cache: '<path d="M4 9h16l-2 11H6z"/><path d="M8 9l4-5 4 5"/>', mill: '<path d="M5 4h9l5 5v11H5z"/><path d="M14 4v5h5M8 13h8M8 16.5h5"/>', drip: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>', bolt: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v8M8.5 12.5L12 9l3.5 3.5"/>' };
Object.assign(ICO, { wall: svg('<path d="M3 4h18v16H3zM9 4v16M15 4v16M3 9h6M9 14h6M15 9h6"/>'), floor: ICONS.back, move: svg('<path d="M4 12h11M11 7l5 5-5 5M20 5v14"/>'), chewer: svg('<circle cx="12" cy="14" r="4"/><path d="M9 11C7 8 7 5 10 4M15 11c2-3 2-6-1-7"/>'), taster: svg('<circle cx="12" cy="10" r="5"/><path d="M10 14.5v3a2 2 0 0 0 4 0v-3M8 6C6 5 5 3.5 5 2M16 6c2-1 3-2.5 3-4"/>'), minder: svg('<ellipse cx="12" cy="10" rx="3.4" ry="5"/><path d="M5 14c1 4 4 6 7 6s6-2 7-6"/>') });
Object.assign(ROOM_ICON, { queen: ROOM_ICON.nook, fold: ROOM_ICON.roost, thread: '<path d="M4 18c5 2 5-6 9-5s1 6 4 5 2-7-1-9-7-3-6-6"/>' }); Object.assign(ICO, { den: svg('<path d="M3 6h18v13H3z"/><path d="M9.5 9.5h5M3 14c4-2 6 2 9 0s6 2 9 0"/>'), queen: svg(ROOM_ICON.nook), brace: svg('<path d="M4 5h16M4 19h16M8 8v8M16 8v8M6 10l2-2 2 2M14 14l2 2 2-2"/>') });
const EGGS = { runner: 'Runner', chewer: 'Chewer', minder: 'Minder', taster: 'Taster' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class House {
  constructor({ app, pipeline, sfx, music, quiet, onExit }) {
    Object.assign(this, { app, pipeline, sfx, music, quietYard: quiet, onExit }); this.acc = 0; this.saveT = 0; this.paused = false; this.shown = {}; this.sayQ = [];
    let j = null; try { j = localStorage.getItem(SAVE); } catch (e) { /* blocked */ }
    try { this.s = j ? S.deserialize(j) : S.create(); } catch (e) { this.s = S.create(); }
    this.fresh = this.s.phase === 'enter';
    this.view = new HouseView(); this.wall = new WallView(); this.cloth = new ClothView(); this.mode = 'floor'; this.ui = { ghost: null, sel: 0, card: null }; this.ear0 = sfx.ear; sfx.ear = (x, y) => this.hearAt(x, y);
    this.dom(); document.body.classList.add('house-on'); this.key = (e) => this.onKey(e); this.up = (e) => { if (this.keys) this.keys.delete(e.key.toLowerCase()); }; window.addEventListener('keydown', this.key, true); window.addEventListener('keyup', this.up, true); this.hide = () => { if (document.hidden) { this.save(); } }; document.addEventListener('visibilitychange', this.hide); this.away = () => this.save(); window.addEventListener('pagehide', this.away);
    this.keys = new Set(); this.black(1, this.fresh ? '' : ''); this.ready = 0;
    pipeline.warm(this.view.scene, this.view.camera).then(() => pipeline.warm(this.wall.scene, this.wall.camera)).then(() => pipeline.warm(this.cloth.scene, this.cloth.camera)).catch(() => {}).then(() => { this.ready = 1; if (this.fresh) { this.black(1, '<div><b style="font:400 clamp(20px,5vw,34px) Bungee,Impact,sans-serif;color:#ffd34d">That night…</b><br>One young queen. Twelve workers. And you.<br>The door will not open again.</div>'); setTimeout(() => { this.ready = 2; this.black(0); }, this.app.quick ? 10 : 3200); } else { this.ready = 2; this.black(0); } });
  }
  exit() { this.save(); window.removeEventListener('keydown', this.key, true); window.removeEventListener('keyup', this.up, true); document.removeEventListener('visibilitychange', this.hide); window.removeEventListener('pagehide', this.away); this.sfx.loop('fridge', 0); this.sfx.ear = this.ear0; this.music.hush(false); document.body.classList.remove('house-on'); this.el.remove(); this.view.dispose(); this.wall.dispose(); this.cloth.dispose(); this.onExit(); }
  save() { if (this.s.over) return store(null); return store(S.serialize(this.s)); }
  restart() { store(null); this.s = S.create(); this.shown = {}; this.card(null); this.look('floor'); this.view.camInit = false; this.view.zoom = 1; this.sayQ = []; this.el.querySelector('.hh-say').classList.remove('on'); }

  dom() {
    const el = (this.el = document.createElement('div')); el.id = 'house';
    const b = (k, icon, label, key) => `<button class="hh-btn" data-h="${k}">${ICO[icon]}<span>${label}</span><small></small><kbd>${key}</kbd><i class="cd"></i></button>`;
    el.innerHTML = `<div class="hh-touch"></div><div class="hh-veil"></div><div class="hh-red"></div><div class="hh-hud"><div class="hh-top"><div class="hh-chips"><span class="hh-chip" data-c="crumbs"></span><span class="hh-chip" data-c="scrap"></span><span class="hh-chip" data-c="ants"></span><span class="hh-chip" data-c="time"></span></div><div class="hh-goal"></div></div>
      <div class="hh-eye"><svg viewBox="0 0 84 50"><path class="lid" fill="#f4ecd8" stroke="#0a080c" stroke-width="3"/><g class="iris"><circle cx="42" cy="25" r="10" fill="#5a8ab8" stroke="#0a080c" stroke-width="2"/><circle cx="42" cy="25" r="4.6" fill="#0a080c"/></g><path class="line" fill="none" stroke="#f4ecd8" stroke-width="3.5" stroke-linecap="round"/></svg><div class="who"></div><div class="hh-notice"><div class="bar"><i></i></div><span>Notice</span></div></div>
      <button class="hh-menu" data-h="menu" aria-label="Menu">${ICONS.menu}</button><button class="hh-learn" data-h="tree" aria-label="Lessons">${svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1.2 1.5 1.2 2.5h5.6c0-1 .4-1.7 1.2-2.5A6 6 0 0 0 12 3z"/>')}<span>Lessons</span><b></b><kbd>L</kbd></button><div class="hh-got"></div><div class="hh-ptr goal"><i></i><b>⌂</b></div><div class="hh-ptr bad feet"><i></i><b>👣</b></div>
      <div class="hh-big"></div><div class="hh-say" role="status"></div><div class="hh-bar">${b('act', 'pick', 'Pick up', 'Space')}${b('scatter', 'scatter', 'Scatter', '1')}${b('forage', 'trail', 'Runners', 'F')}${b('wall', 'wall', 'The wall', 'C')}${b('den', 'den', 'The drawer', 'V')}</div>
      <div class="hh-loads"></div><div class="hh-wallbar"><div class="hh-room"></div><div class="hh-cards for-wall">${Q.ORDER.map((k, i) => `<button class="hh-rc" data-h="room:${k}">${svg(ROOM_ICON[k])}<span>${Q.ROOMS[k].name}</span><small></small><kbd>${i + 1}</kbd></button>`).join('')}</div>
      <div class="hh-cards for-den">${C.ORDER.map((k, i) => `<button class="hh-rc" data-h="cloth:${k}">${svg(ROOM_ICON[k])}<span>${C.ROOMS[k].name}</span><small></small><kbd>${i + 1}</kbd></button>`).join('')}</div>
      <div class="hh-row for-den">${b('dfloor', 'floor', 'Kitchen', 'V')}${b('dwall', 'wall', 'The wall', 'C')}${Object.keys(EGGS).map((k) => b('degg:' + k, k === 'runner' ? 'egg' : k, EGGS[k], k === 'runner' ? 'E' : '')).join('')}${b('brace', 'brace', 'Brace!', 'M')}</div>
      <div class="hh-row for-wall">${b('floor', 'floor', 'Kitchen', 'C')}${b('hush', 'scatter', 'Hush', 'Q')}${Object.keys(EGGS).map((k) => b('egg:' + k, k === 'runner' ? 'egg' : k, EGGS[k], k === 'runner' ? 'E' : '')).join('')}${b('move', 'move', 'Move!', 'M')}</div></div></div><div class="hh-black"></div><div class="hh-tree"></div><div class="hh-card"></div>`;
    document.body.appendChild(el); this.q = (c) => el.querySelector(c);
    el.addEventListener('click', (e) => { const t = e.target.closest('[data-h]'); if (t) this.press(t.dataset.h); });
    const touch = this.q('.hh-touch'), pts = new Map(); let pinch = 0;
    const at = (e) => [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2];
    const go = (e) => { if (this.inside || this.paused || this.s.phase === 'enter' || this.s.ending) return; const p = this.view.pick((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2); if (p) S.moveTo(this.s, p.x, p.y); };
    touch.addEventListener('pointerdown', (e) => { try { touch.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } pts.set(e.pointerId, e); if (pts.size === 1) { this.held = e; go(e); } else { this.held = null; S.stop(this.s); const [a, b2] = [...pts.values()]; pinch = Math.hypot(a.clientX - b2.clientX, a.clientY - b2.clientY) / this.zoomNow(); this.down = null; } if (this.inside && pts.size === 1) { this.down = { x: e.clientX, y: e.clientY, far: 0 }; this.aim(at(e), e.pointerType === 'touch'); } });
    touch.addEventListener('pointermove', (e) => { if (this.inside && (!pts.size || (pts.size === 1 && this.down && this.ui.card))) this.aim(at(e), e.pointerType === 'touch'); if (!pts.has(e.pointerId)) return; const was = pts.get(e.pointerId); if (this.inside && pts.size === 1 && this.down) { this.down.far += Math.hypot(e.clientX - was.clientX, e.clientY - was.clientY); if (!this.ui.card && this.down.far > 6) this.nv.drag(e.clientX - was.clientX, e.clientY - was.clientY); } pts.set(e.pointerId, e); if (pts.size > 1) { const [a, b2] = [...pts.values()]; this.setZoom(Math.hypot(a.clientX - b2.clientX, a.clientY - b2.clientY) / pinch); } else if (this.held) this.held = e; });
    const end = (e) => { const D = this.down; if (this.inside && D && pts.size === 1 && e.type === 'pointerup' && !this.paused) { this.down = null; if (this.ui.card) this.place(); else if (D.far < 8) this.choose(at(e)); } pts.delete(e.pointerId); if (!this.held) return; const long = performance.now() - this.heldAt > 260; this.held = null; if (long && this.app.phone) S.stop(this.s); }; touch.addEventListener('pointerdown', () => { this.heldAt = performance.now(); }); touch.addEventListener('pointerup', end); touch.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => { if (!e.target.closest('.hh-cards')) this.setZoom(this.zoomNow() * (e.deltaY > 0 ? 0.9 : 1.11)); }, { passive: true }); el.addEventListener('contextmenu', (e) => e.preventDefault()); this.go = go;
  }
  // ---- the lessons sheet: the house waits while you read ----
  tree(on, note = '') { this.treeOn = on; this.q('.hh-tree').classList.toggle('on', on); this.el.classList.toggle('reading', on); if (!on) { this.paused = false; return this.hud(); } this.paused = true; S.stop(this.s); this.keys.clear(); if (!this.tab) this.tab = Object.keys(BRANCHES).find((b) => readyIn(this.s, b)) || 'shadow'; const el = this.q('.hh-tree'), y = el.scrollTop; el.innerHTML = treeHtml(this.s, this.tab, note); el.scrollTop = y; }
  got(b, n) { const el = this.q('.hh-got'), d = document.createElement('div'); d.innerHTML = tag(b, n); while (el.children.length > 3) el.firstChild.remove(); el.appendChild(d); setTimeout(() => d.remove(), 2600); this.once('learned', 'A lesson! What the colony lives through, it learns from. Press Lessons to see.', 'good', 7500); const r = ready(this.s).length; if (r > (this.rdy || 0)) { this.sfx.play('recruit', null, 2); if (this.s.tut.wlearned && r === 1) this.say('Your colony can learn something new.', 'good', 3500); } this.rdy = r; }
  // In the wall or in the drawer: the view, the rules and the nest you're looking at.
  get inside() { return this.mode !== 'floor'; } get nv() { return this.mode === 'drawer' ? this.cloth : this.wall; } get rules() { return this.mode === 'drawer' ? C : Q; } get home() { return this.mode === 'drawer' ? this.s.drawer : this.s.nest; } get sub() { return this.mode === 'drawer' ? this.s.drawer : this.s; }
  zoomNow() { return this.inside ? this.nv.cam.zoom : this.view.zoom; }
  setZoom(z) { if (this.inside) this.nv.cam.zoom = Math.max(0.8, Math.min(2.6, z)); else this.view.zoom = Math.max(0.6, Math.min(2.2, z)); }

  // ---- the wall: looking inside, picking a room, placing it ----
  look(mode) { if (mode === this.mode) return; if (mode === 'wall' && !this.s.settled) return this.say('Get the queen home first.'); if (mode === 'drawer' && !this.s.drawer) return; this.mode = mode; this.el.classList.toggle('in-wall', this.inside); this.el.classList.toggle('in-drawer', mode === 'drawer'); this.set(this.q('.hh-room'), ''); this.q('.hh-room').className = 'hh-room'; this.held = null; this.down = null; this.keys.clear(); S.stop(this.s); this.ui.card = this.ui.ghost = null; this.ui.sel = 0; if (mode === 'wall') { this.wall.camInit = false; this.wall.cam.x = window.innerWidth < window.innerHeight ? 13 : 24; this.once('wall', 'This is the inside of the wall. Rooms are made of chewed paper, and everything has to hang from something.', '', 8000); } if (mode === 'drawer') { this.cloth.camInit = false; this.cloth.cam.x = 14; this.once('drawer', 'The drawer is full of tea towels. You don’t hang rooms here: you hollow pockets out of the cloth, and stitch them so they stay open.', '', 9000); } this.sfx.play(this.inside ? 'enter' : 'exit'); this.hud(); }
  aim([nx, ny], touch) { const k = this.ui.card; if (!k) return; const R = this.rules.ROOMS[k], p = this.nv.pick(nx, ny), x = Math.round(p.x - R.w / 2), y = Math.round(p.y - R.h / 2 - (touch ? 2.2 : 0)), g = this.ui.ghost; if (g && g.x === x && g.y === y && g.k === k) return; const q = this.rules.preview(this.sub, k, x, y); this.ui.ghost = { k, x, y, ...q, tight: this.mode === 'drawer' ? q.beside > 0 || q.press > 2 : q.full > q.hold }; this.ghostHud(); }
  ghostHud() { const g = this.ui.ghost, el = this.q('.hh-room'), k = this.ui.card; if (!k) return; const R = this.rules.ROOMS[k]; el.className = 'hh-room on'; if (this.mode === 'drawer') return this.set(el, `<b>${R.name}</b> <span>${R.text}</span>${g ? `<em class="${g.why ? 'bad' : g.tight ? 'warn' : 'ok'}">${g.why || (k === 'thread' ? (g.beside ? `Gives ${R.lint} lint, but ${g.beside > 1 ? g.beside + ' pockets' : 'the pocket'} close by will need another stitch.` : `Gives ${R.lint} lint. Nothing close by to weaken.`) : `Needs ${g.press || 'no'} ${g.press === 1 ? 'stitch' : 'stitches'}: ${['by the wood', 'a little way in', 'deep in the pile'][g.depth]}${g.beside ? `, with ${g.beside} ${g.beside > 1 ? 'holes' : 'hole'} close by` : ''}.${k === 'nursery' ? [' Mild.', ' Warm.', ' Very warm.'][g.depth] : ''}`)}</em>` : `<em>${this.app.phone ? 'Drag over the towels and let go to place it.' : 'Click the towels to place it.'}</em>`}`); this.set(el, `<b>${R.name}</b> <span>${R.text}</span>${g ? `<em class="${g.why ? 'bad' : g.tight ? 'warn' : 'ok'}">${g.why || (g.tight ? `It fits, but full it weighs ${Math.ceil(g.full)} on a hold of ${Math.floor(g.hold)}. Stick it to more.` : `Holds ${Math.floor(g.hold)}, weighs ${Math.ceil(g.full)} full.${g.low && this.s.tut.needle ? ' The needle can reach it.' : g.low ? ' Close to the crack.' : ''}`)}</em>` : `<em>${this.app.phone ? 'Drag over the wall and let go to place it.' : 'Click the wall to place it.'}</em>`}`); }
  place() { const g = this.ui.ghost; if (!g) return; if (g.why || !this.rules.plan(this.sub, g.k, g.x, g.y)) { this.sfx.play('nope'); return this.say(g.why || 'It won’t go there.'); } this.sfx.play('buildNest'); this.ui.card = this.ui.ghost = null; this.set(this.q('.hh-room'), ''); this.q('.hh-room').className = 'hh-room'; if (this.mode === 'wall' && this.s.nest.scrap < 1) this.say('Planned. Your Chewers need paper: carry a scrap home and the Runners will fetch more.', '', 5500); this.hud(); }
  choose([nx, ny]) { const p = this.nv.pick(nx, ny), r = this.rules.roomAt(this.home, p.x, p.y); this.ui.sel = r ? r.id : 0; if (r) this.sfx.play('tap'); this.roomHud(); }
  roomHud() { const s = this.s, el = this.q('.hh-room'), r = this.ui.sel && this.home.rooms.find((q) => q.id === this.ui.sel); if (this.ui.card) return; if (!r) { el.className = 'hh-room'; this.ui.sel = 0; return; }
    if (this.mode === 'drawer') { const d = s.drawer, R = C.ROOMS[r.k], p = C.press(d, r), n = C.beside(d, r).length; el.className = 'hh-room on'; return this.set(el, `<b>${R.name}</b> <span>${r.done ? R.text : r.pulled ? 'Squeezed shut. They’re opening it up again.' : 'Being hollowed out.'}</span>${r.k === 'thread' ? '' : `<em class="${r.st >= p ? 'ok' : r.want >= p ? 'warn' : 'bad'}">${r.st} of ${p} stitches${r.want > r.st ? `, ${r.want - r.st} on the way` : ''}. ${r.st >= p ? 'It will hold.' : r.st + (C.braced(s).get(r.id) || 0) >= p ? 'It will hold while they brace it.' : 'It will close when the drawer shuts.'}${n ? ` ${n > 1 ? n + ' holes' : 'A hole'} close by ${n > 1 ? 'weaken' : 'weakens'} it.` : ''}</em><button data-h="stitch"${S.stitchLock(s, r) ? ' class="off"' : ''}>Stitch it · ${C.stitchLock(d, r) && !S.stitchLock(s, r) ? '2 paper' : C.N.lint + ' lint'}</button> `}<button data-h="pull">Fill it in</button>`); } const R = Q.ROOMS[r.k], c = Q.combs(s).find((q) => q.rooms.includes(r)); el.className = 'hh-room on'; this.set(el, `<b>${R.name}</b> <span>${r.torn ? 'Torn. Chewers will patch it.' : r.done ? R.text : `${r.got} of ${R.cost} paper.`}</span><em class="${c.wt > c.hold ? 'bad' : c.full > c.hold ? 'warn' : 'ok'}">${c.rooms.length > 1 ? 'This comb' : 'It'} weighs ${Math.ceil(c.wt)} on a hold of ${Math.floor(c.hold)}${c.full > c.hold ? `; ${Math.ceil(c.full)} when full` : ''}.</em><button data-h="pull">Take it down</button>`); }
  marks() { // each pocket's stitches against the squeeze on it
    const s = this.s, d = s.drawer, br = C.braced(s); return d.rooms.filter((r) => r.k !== 'thread' && (this.ui.card || this.ui.sel || d.squeeze || (r.done && r.st < C.press(d, r)))).map((r) => { const p = C.press(d, r), b = br.get(r.id) || 0; return { x: r.x + C.ROOMS[r.k].w / 2, y: r.y, c: r.st + b >= p ? (b ? 'warn' : '') : r.want >= p ? 'warn' : 'bad', t: `${r.st}${b ? '+' + b : ''} / ${p}` }; });
  }
  loads() { // each comb's weight against its hold, while you're building or one is in trouble
    const el = this.q('.hh-loads'), L = this.mode === 'drawer' ? this.marks() : this.mode === 'wall' && this.wall.combs ? this.wall.combs.filter((c) => this.ui.card || this.ui.sel || c.wt > c.hold).map((c) => ({ x: c.rooms.reduce((a, r) => a + r.x + Q.ROOMS[r.k].w / 2, 0) / c.rooms.length, y: Math.min(...c.rooms.map((r) => r.y)), c: c.wt > c.hold ? 'bad' : c.full > c.hold ? 'warn' : '', t: `${Math.ceil(c.wt)} / ${Math.floor(c.hold)}` })) : []; while (el.children.length < L.length) el.appendChild(document.createElement('div')); while (el.children.length > L.length) el.lastChild.remove();
    L.forEach((c, i) => { const d = el.children[i], p = this.nv.project(c.x, c.y); d.className = c.c; this.set(d, c.t); d.style.transform = `translate(${(p.x * 0.5 + 0.5) * window.innerWidth}px,${(0.5 - p.y * 0.5) * window.innerHeight}px) translate(-50%,-50%)`; }); }
  press(k) {
    const s = this.s, F = this.sfx; F.unlock?.();
    if (k === 'menu') return this.menu(); if (k === 'resume') { this.paused = false; return this.card(null); } if (k === 'title') return this.exit(); if (k === 'again') { this.paused = false; return this.restart(); } if (k === 'askagain') return this.card('Start the night over?', '<p>This colony’s house is lost for good.</p>', [['again', 'Start over', 1], ['resume', 'Keep playing']]);
    if (k === 'on') { s.ending = null; s.tut.ended = true; s.nightN = Math.max(S.LAIR_NIGHT, s.nightN); const a = S.you(s); if (a) { a.x = 126; a.y = 34; } s.crumbPath = []; this.paused = false; return this.card(null); }
    if (k === 'tree') { if (this.treeOn) { F.play('tap'); this.tab = null; return this.tree(false); } if (this.paused || s.ending || s.over || s.phase === 'enter') return; F.play('tap'); return this.tree(true); }
    if (k.startsWith('tab:')) { this.tab = k.slice(4); F.play('tap'); return this.tree(true); }
    if (k.startsWith('learn:')) { const id = k.slice(6), n = node(id); if (S.learnNode(s, id)) { F.play('queenUp'); this.rdy = ready(s).length; this.tree(true, `<b>Learned: ${n.name}.</b> ${n.text}`); this.save(); } else if (!s.mind.know[id]) { F.play('nope'); this.tree(true, s.mind.know[id] ? '' : S.whyNotLearn(s, id)); } return; }
    if (this.paused) return;
    if (k === 'wall') { if (s.nest.needle || (s.visit && s.visit.busy === 'needle')) { if (!s.nest.move) S.setMove(s, true); } return this.look('wall'); } if (k === 'dwall') return this.look('wall'); if (k === 'dfloor') k = 'floor';
    if (k === 'den') { if (!s.drawer) return; if (s.drawer.squeeze && s.drawer.squeeze.st === 'open' && !s.drawer.brace) S.setBrace(s, true); return this.look(this.mode === 'drawer' ? 'floor' : 'drawer'); }
    if (k === 'brace') { if (s.drawer) S.setBrace(s, !s.drawer.brace); return; }
    if (k === 'stitch') { const r = s.drawer && s.drawer.rooms.find((q) => q.id === this.ui.sel), w = S.stitchLock(s, r); if (w) { F.play('nope'); this.say(w); } else { S.stitch(s, r.id); F.play('snap'); } return this.roomHud(); }
    if (k === 'floor') return this.look('floor'); if (k === 'hush') k = 'scatter';
    if (k === 'move') { if (!s.settled) return; return S.setMove(s, !s.nest.move); }
    if (k === 'pull') { if (this.rules.remove(this.sub, this.ui.sel)) { F.play('digTick'); this.say(this.mode === 'drawer' ? 'Filled in.' : 'Taken down. Half its paper is back on the pile.'); } this.ui.sel = 0; return this.roomHud(); }
    if (k.startsWith('room:') || k.startsWith('cloth:')) { const c = k.slice(k.indexOf(':') + 1), R = this.rules.ROOMS[c]; if (this.ui.card === c) { this.ui.card = this.ui.ghost = null; this.q('.hh-room').className = 'hh-room'; } else if (R.max && this.home.rooms.some((q) => q.k === c)) { F.play('nope'); this.say('You have one already.'); } else { this.ui.card = c; this.ui.ghost = null; this.ui.sel = 0; this.ghostHud(); F.play('tap'); } return this.hud(); }
    if (k.startsWith('degg') || (k === 'egg' && this.mode === 'drawer')) { const c = k.slice(5) || 'runner', w = S.denLock(s, c); if (w) { F.play('nope'); this.say(w); } else S.denEgg(s, c); return; }
    if (k.startsWith('egg')) { const c = k.slice(4) || 'runner', w = S.eggLock(s, c); if (w) { F.play('nope'); this.say(w); } else S.layEgg(s, c); return; }
    if (k === 'act') { if (!S.act(s)) { F.play('nope'); this.say(S.canBud(s) ? S.budLock(s) : s.settled ? 'Stand next to some food first.' : 'Get the queen home first.'); } }
    else if (k === 'scatter') { if (!S.scatter(s)) F.play('nope'); }
    else if (k === 'forage') { S.setForage(s, !s.forage); F.play(s.forage ? 'toggleOn' : 'toggleOff'); this.say(s.forage ? 'Runners go out along your trails.' : 'Runners come home and stay in.'); }
  }
  onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'F3' || e.key === 'F12') return; e.stopImmediatePropagation(); const k = e.key.toLowerCase();
    if (k === 'escape' && this.inside && !this.paused) { if (this.ui.card) this.press('room:' + this.ui.card); else this.look('floor'); return; }
    if (k === 'escape') { if (!e.repeat && !this.s.over && !this.s.ending) this.press(this.treeOn ? 'tree' : this.paused ? 'resume' : 'menu'); return; }
    if (this.treeOn) { if (k === 'l' && !e.repeat) this.press('tree'); return; }
    if (this.paused || k === 'tab' || k === 'enter') return; if (k === ' ') e.preventDefault(); if ('wasd'.includes(k) || k.startsWith('arrow')) { this.keys.add(k); e.preventDefault(); return; }
    if (e.repeat) return; const w = this.inside, D = this.mode === 'drawer', O = this.rules.ORDER; if (w && O[+k - 1]) return this.press('room:' + O[+k - 1]); const m = { ' ': w ? '' : 'act', 1: 'scatter', q: 'scatter', f: 'forage', e: 'egg', c: this.mode === 'wall' ? 'floor' : D ? 'dwall' : 'wall', v: 'den', l: 'tree', t: D ? 'stitch' : '', m: D || (this.s.drawer && this.s.drawer.squeeze && !this.s.nest.needle) ? 'brace' : 'move' }[k]; if (m) this.press(m);
  }
  steer() { // WASD or the arrows
    const K = this.keys, x = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0), y = (K.has('s') || K.has('arrowdown') ? 1 : 0) - (K.has('w') || K.has('arrowup') ? 1 : 0), a = S.you(this.s);
    if (this.inside) { if (x || y) this.nv.drag(-x * 9, -y * 9); return; }
    if ((x || y) && a && this.s.phase !== 'enter') { S.moveTo(this.s, a.x + x * 2.2, a.y + y * 2.2); this.keyed = true; } else if (this.keyed) { this.keyed = false; S.stop(this.s); }
  }
  hearAt(x, y) { const t = this.mode === 'wall' ? { x: HOME.x, z: HOME.y } : this.mode === 'drawer' ? { x: C.SPOT.x, z: C.SPOT.y } : this.view.target, d = Math.hypot(x - t.x, y - t.z); return { gain: Math.max(0, 1 - d / 75) ** 1.4, pan: Math.max(-0.9, Math.min(0.9, (x - t.x) / 40)) }; }

  // ---- words ----
  say(text, cls = '', ms = 3800) { const el = this.q('.hh-say'); el.textContent = text; el.className = 'hh-say on ' + cls; clearTimeout(this.sayT); this.sayT = setTimeout(() => el.classList.remove('on'), ms); }
  once(k, text, cls, ms = 6500) { if (this.s.tut['w' + k]) return false; this.s.tut['w' + k] = true; this.say(text, cls, ms); return true; }
  big(text, sub = '', d = 3, bad) { const el = this.q('.hh-big'); el.className = 'hh-big'; void el.offsetWidth; el.innerHTML = text + (sub ? `<small>${sub}</small>` : ''); el.style.setProperty('--d', d + 's'); el.className = 'hh-big on' + (bad ? ' bad' : ''); }
  black(o, html) { const el = this.q('.hh-black'); el.style.opacity = o; if (html != null) el.innerHTML = html; }
  card(h, body = '', btns = []) { const el = this.q('.hh-card'); el.classList.toggle('on', !!h); if (h) el.innerHTML = `<div><h2>${h}</h2>${body}${btns.map(([k, t, p]) => `<button data-h="${k}"${p ? ' class="go"' : ''}>${t}</button>`).join('')}</div>`; }
  menu() { if (this.s.over || this.s.ending) return; this.paused = true; S.stop(this.s); this.save(); this.card('The house', '<p>An early look: the first nights in the kitchen. It saves itself.</p>', [['resume', 'Keep playing', 1], ['askagain', 'Start the night over'], ['title', 'Back to the title']]); }
  tally() { const s = this.s, n = S.counts(s); return `<dl><dt>Ants in the walls</dt><dd>${n.all}</dd><dt>Crumbs brought home</dt><dd>${s.stats.stored}</dd><dt>Times they spotted you</dt><dd>${s.stats.spotted}</dd><dt>Things learned</dt><dd>${Object.keys(s.mind.know).length}</dd><dt>Rooms built</dt><dd>${s.stats.rooms || 0}</dd><dt>Ants lost</dt><dd>${s.stats.stepped + s.stats.swept + (s.stats.needled || 0) + (s.stats.squeezed || 0) + (s.stats.poisoned || 0)}</dd></dl>`; }

  hear(e) {
    const F = this.sfx, s = this.s, at = e.x != null ? { x: e.x, y: e.y } : null, V = this.view;
    switch (e.k) {
      case 'control': this.once('go', this.app.phone ? 'Hold a finger down to walk. Lead her to the crack in the far wall.' : 'Hold the mouse button to walk (or use WASD). Lead her to the crack in the west wall.'); break;
      case 'coming': F.play('farStep', at, 0.5); this.stepT = 0.8; if (!s.tut.visit) this.big('Footsteps', 'Get everyone under something. The blue ground is safe.', 5, true); else if (s.stats.visits < 4) this.big('Footsteps', '', 2.6, true); break;
      case 'light': F.play('lightClick'); V.shake = Math.max(V.shake, 0.25); if (!s.scatter && !s.tut.visit) this.say('Press Scatter! Your ants will run for cover.', 'bad'); break;
      case 'gone': F.play('lightClick'); if (s.stats.visits === 1) this.say('Gone. While the light is off, the floor is yours.', 'good', 5000); else this.say('All clear.', 'good', 2200); break;
      case 'step': F.play('houseStep', at, 0.8); V.puff(e.x, e.y, 5, 4); V.shake = Math.max(V.shake, 0.55 * this.hearAt(e.x, e.y).gain); break;
      case 'stomp': F.play('slam', at); F.play('houseStep', at, 1.2); V.puff(e.x, e.y, 16, 7); V.shake = Math.max(V.shake, 1.7 * this.hearAt(e.x, e.y).gain); break;
      case 'raise': F.play('footWarn', at, S.K.stompWarn); break;
      case 'spotted': F.play('mutter', null, e.text); this.big('Spotted!', '', 1.6, true); this.say(`${WHOSE[e.text]}: ${pick(MUTTER[e.text])}`, 'them'); break;
      case 'missed': F.play('whoosh'); break;
      // ---- lessons, and what the people learn ----
      case 'marked': F.play('chirp', at); if (e.text === 'shadow') this.once('mark', 'She lived through that! If she gets home, the colony learns from it.', 'good', 6000); break;
      case 'learned': { const [b, n] = e.text.split(':'); this.got(b, n); break; } case 'known': break;
      case 'baited': F.play('mutter', null, 'professor'); if (e.text !== 'again') this.big('Something sweet', 'The Professor has left bait by your trail. What goes home with them is poison.', 5, true); else this.say('More bait beside your trail!', 'bad', 4500); setTimeout(() => this.once('taster', 'Lay a Taster egg: she eats first, and learns from it. One can take a few bad crumbs; for more, lay two.', 'bad', 9000), e.text === 'again' ? 4600 : 5200); break;
      case 'nip': F.play('pickup', at); break; case 'badFood': F.play('queenHit'); this.say(s.ants.some((a) => a.kind === 'taster' && a.state !== 'dead') ? 'Bait in the store. Your Tasters are on it.' : 'Bait in the store! Ants that eat it die. Lay a Taster egg, or keep the Runners in.', 'bad', 7000); break;
      case 'tasted': F.play('pickup', at); this.once('tasted', 'A Taster found a bad crumb. She’s sick for a little while, and the colony learns.', 'good', 5500); break;
      case 'illness': this.say('Someone ate bait and is only sick.', '', 3000); break;
      case 'recall': if (!this.once('recall', `${WHOSE[e.text]} remembers where you were seen. The red eyes mark the places they watch: they see you sooner there.`, 'them', 9000)) this.say(`${WHOSE[e.text]} is going to look where you were last seen.`, 'them'); break;
      case 'caulking': F.play('mutter', null, e.text); this.big('Caulk!', 'They’re sealing your crack.', 4, true); break;
      case 'sealed': F.play('pat', at); this.say(s.mind.know.door ? 'The crack is sealed. Your ants use the back door under the radiator.' : 'Sealed! Chewers will gnaw through from inside. Anyone outside waits under the radiator. Stand at the crack and you’ll chew too.', 'bad', 9000); break;
      case 'unsealed': F.play('crumble', at); F.play('roomDone'); this.big('Through!', 'The crack is open again.', 3); break;
      case 'baitDry': break;
      case 'gaveUp': F.play('mutter', null, s.visit && s.visit.who); this.say('They’ve lost you. Stay still.', 'good', 2500); break;
      case 'sponge': F.play('mutter', null, e.text); this.say(`${WHOSE[e.text]} is wiping your trail away!`, 'bad'); break;
      case 'wiped': if (s.gap) this.once('gap', 'Your trail is wiped. Walk over the red gap to lay it again; lost runners join you when you pass.', '', 8500); break;
      case 'dead': F.play(e.text === 'swept' ? 'splat' : 'antDies', at); V.puff(e.x, e.y, 3, 1, '#7a4a30'); break;
      case 'youDied': F.play('die'); this.big(e.text === 'swept' ? 'Swept away' : e.text === 'needled' ? 'Caught by the needle' : 'Stepped on', 'The colony goes on. You are another ant now.', 3.4, true); break;
      case 'youAre': F.play('hatchYou'); break;
      case 'lost': F.play('lost'); this.paused = true; store(null); setTimeout(() => this.card(s.over.why === 'alone' ? 'Nobody is left' : 'The queen is gone', '<p>Without her there is no colony. When you hear footsteps, get her under something and press Scatter. When a needle comes in at the crack, press Move!</p>', [['again', 'Try the night again', 1], ['title', 'Back to the title']]), 900); break;
      case 'settled': F.play('buildNest'); F.play('roomDone'); this.big('Home', 'A crack in the skirting board, and the hollow wall behind it.', 4.5); setTimeout(() => this.once('food', 'Go and find food. Stand by it and press Pick up, then carry it home.'), 4300); break;
      case 'pickup': F.play('pickup', at); this.once('carry', S.you(s).carry === 'scrap' ? 'Paper! Carry it home to build with.' : 'Now walk home. Your runners will follow exactly the way you go, so keep to the blue ground where you can.', '', 8000); break;
      case 'drop': F.play('drop', at); break;
      case 'trail': F.play('recruit', at, 2); if (!this.once('trail', 'A trail! Your runners will use it until the food is gone.', 'good')) this.say('A new trail.', 'good', 2200); break;
      case 'store': if (e.text === 'scrap') { F.play('drop', at); this.bump('scrap'); } else { F.play('deliver', at, 'food'); this.bump('crumbs'); if (!S.wants(s, 'cereal')) this.once('full', 'The floor is full of crumbs. Hang a Crumb cache in the wall to hold more.', '', 7000); } break;
      case 'press': if (this.mode === 'wall') { F.play('pat', at); this.wall.puff(e.x, e.y, 2, 1); } break;
      case 'built': F.play('roomDone'); if (this.mode === 'wall') this.wall.puff(e.x, e.y, 8, 2); this.say(`${Q.ROOMS[e.text].name} finished. ${e.text === 'nook' ? 'She climbs up to it.' : ''}`, 'good', 3500); if (e.text === 'nook') setTimeout(() => this.once('eggs', 'Lay eggs from the Wall: Runners fetch, Chewers build, Minders hatch the rest faster.', '', 8000), 3600); break;
      case 'creak': F.play('scrape', at); this.say('The paper is creaking: too much weight on too little hold! Empty it, or stick it to more.', 'bad', 6000); break;
      case 'collapse': F.play('crumbleBig', at); this.wall.crash(e.x, e.y); this.wall.shake = 1.6; this.say(`The ${e.text.replace('The ', '')} came down!`, 'bad', 4500); break;
      case 'torn': F.play('crumble', at); this.wall.puff(e.x, e.y, 9, 2); this.wall.shake = 1; this.say(`${e.text} is torn. One more like that and it falls.`, 'bad', 3000); break;
      case 'heard': this.say('They can hear chewing in the wall! Hush, or build higher up.', 'bad', 5000); break;
      case 'spilt': this.say(`${e.text} crumbs spilled with nowhere to put them.`, 'bad'); break;
      case 'eggsLost': this.say('Eggs were lost.', 'bad'); break;
      case 'foundCrack': F.play('mutter', null, e.text); this.big('She’s found the crack', 'A knitting needle is coming. Press Move!', 4.6, true); break;
      case 'aim': F.play('footWarn', at, Q.N.aim); break; case 'jab': F.play('whoosh', at); F.play('bonk', at); this.wall.shake = Math.max(this.wall.shake, 0.7); this.view.shake = Math.max(this.view.shake, 0.4 * this.hearAt(HOME.x, HOME.y).gain); break;
      case 'needleGone': this.big('She’s given up', s.nest.rooms.some((r) => r.torn) ? 'Your Chewers will patch what’s torn.' : 'Nothing lost.', 3.4); F.play('chirp'); if (s.nest.move) S.setMove(s, false); break;
      case 'queenRuns': this.say('That nearly had her! The queen runs. Next time, press Move! first.', 'bad', 6000); break;
      case 'moveOn': F.play('drum'); F.play('skitter', at); this.say(Q.done(s.nest, 'bolt').length ? 'Everyone to the bolt-hole, eggs and all!' : 'Everyone out of reach! The eggs stay behind without a Bolt-hole.', 'bad', 4500); break;
      case 'moveOff': F.play('chirp'); break;
      // ---- the drawer ----
      case 'bud': F.play('queenUp'); F.play('recruit', at, 2); this.say('A young queen! She and a few workers will follow you. Walk to the drawer under the counter, by the fridge.', 'good', 7000); break;
      case 'unbud': F.play('drop', at); this.say('She goes back inside.'); break;
      case 'founded': F.play('buildNest'); F.play('roomDone'); this.big('The tea-towel drawer', 'Warm and soft. But people use it too.', 4.5); setTimeout(() => this.mode === 'floor' && this.once('den', 'Press The drawer to look inside.', '', 6000), 4200); break;
      case 'princessLost': F.play('queenHit'); this.big('The young queen is gone', 'Another can be raised in a little while.', 3.6, true); break;
      case 'princessSpared': this.say('She crawled out just in time! Next time, stitch her pocket or press Brace!', 'bad', 6500); break;
      case 'tease': if (this.mode === 'drawer') { F.play('pat', at); this.cloth.puff(e.x, e.y, 2, 0.8, '#efe9da'); } break;
      case 'hollowed': F.play('roomDone'); if (this.mode === 'drawer') this.cloth.puff(e.x, e.y, 8, 1.8, '#efe9da'); if (e.text !== 'thread') this.say(`${C.ROOMS[e.text].name} is open. ${s.tut.wstitch ? '' : 'Tap it to stitch it.'}`, 'good', 3500); s.tut.wstitch = true; break;
      case 'stitched': F.play('snap', at); break;
      case 'drawerOpen': F.play('rumble', at); F.play('scrape', at); if (this.once('squeeze', 'She wants a tea towel. When the drawer shuts, any pocket without enough stitches closes. Press Brace! to hold the weakest open.', 'bad', 8000)) this.big('The drawer is open', 'Brace!', 3, true); else this.say('The drawer is open! Brace!', 'bad', 4500); break;
      case 'drawerShut': F.play('slam', at); F.play('thunder', null, 0.3); this.cloth.shake = 1.8; for (let i = 0; i < 5; i++) this.cloth.puff(1.5 + i * 2.8, 1 + (i % 2) * 3, 4, 2, '#efe9da'); this.view.shake = Math.max(this.view.shake, 0.8 * this.hearAt(C.SPOT.x, C.SPOT.y).gain); break;
      case 'closed': F.play('crumble', at); break;
      case 'eggsCrushed': this.say(`${e.text} ${e.text === '1' ? 'egg was' : 'eggs were'} crushed.`, 'bad', 4500); break;
      case 'squeezeOver': if (e.text === '0') { this.say('Every pocket held.', 'good', 3500); F.play('chirp'); } else this.say(`${e.text} ${e.text === '1' ? 'pocket' : 'pockets'} squeezed shut. They’ll open ${e.text === '1' ? 'it' : 'them'} again: stitch ${e.text === '1' ? 'it' : 'them'} this time.`, 'bad', 5500); break;
      case 'braceOn': F.play('drum'); F.play('skitter', at); break; case 'braceOff': F.play('chirp'); break;
      case 'denHatch': F.play('hatch', at); this.bump('ants'); if (e.text !== 'minder') this.once('walk', 'Hatched in the warm. Minders stay in the drawer; the others walk home to the wall.', '', 6500); break;
      case 'denEgg': F.play('layEgg', { x: C.SPOT.x, y: C.SPOT.y }); break;
      case 'hatch': F.play('hatch', at); this.bump('ants'); break;
      case 'egg': F.play('layEgg', { x: HOME.x, y: HOME.y }); break;
      case 'eaten': this.say(e.text === 'scrap' ? 'That paper is used up.' : 'That food is finished.', '', 2200); break;
      case 'fell': F.play('pat', at); V.puff(e.x, e.y, 3, 1); if (!this.once('fell', 'They drop food when they eat. Messy people feed ants.')) break; break;
      case 'scatter': F.play('skitter', at); F.play('whoosh', null, 1); break;
      case 'regroup': F.play('chirp'); break;
      case 'found': F.play('recruit', at, 1); break;
      case 'lostAnt': F.play('bonk', at); break;
      case 'survived': F.play('win'); this.big('You lived through breakfast', 'They know you’re here now.', 4.5); break;
      case 'phase': if (e.text === 'night' && s.nightN > 1) this.big('Night ' + s.nightN, s.goal === 'lair' && s.nightN >= S.LAIR_NIGHT && !s.tut.ended ? 'The glow behind the fridge is brighter.' : '', 4); else if (e.text === 'morning') this.big('Morning', 'Someone is getting up.', 3.5); else if (e.text === 'evening') this.big('Evening', 'Dinner time.', 3); else if (e.text === 'day') this.say('They’ve gone out. The kitchen is yours until dinner.', 'good', 5000); break;
      case 'notYet': F.play('growl', at); this.say(s.tut.ended ? 'It is watching you. Not yet.' : 'Something large is breathing back there. Not tonight.', 'bad'); break;
      case 'lair': this.endCard(); break;
    }
  }
  endCard() {
    const s = this.s; if (s.tut.ended) { s.ending = null; const a = S.you(s); if (a) { a.x = 126; a.y = 34; } S.stop(s); this.sfx.play('growl'); this.say('It is watching you. Not yet.', 'bad'); return; }
    this.sfx.play('growl'); setTimeout(() => this.sfx.play('roar', null, 0.7), 2300); setTimeout(() => this.big('The Roach Matriarch', 'She has been drinking from the vial.', 3.4, true), 2700);
    setTimeout(() => { if (!s.ending) return; this.paused = true; this.card('The third night', `<p>She guards the glow, and your colony needs it to change. That fight is still to come.</p>${this.tally()}`, [['on', 'Keep playing the kitchen', 1], ['title', 'Back to the title']]); }, 6400);
  }
  bump(c) { const el = this.q(`[data-c="${c}"]`); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  // ---- every frame ----
  frame(dt, aspect) {
    const s = this.s; if (this.ready < 2) dt = 0; this.quietYard();
    if (this.held && !this.paused) this.go(this.held); if (!this.paused) this.steer();
    if (!this.paused && dt) { this.acc += dt; while (this.acc >= 0.05) { for (const a of s.ants) { a.x0 = a.x; a.y0 = a.y; } S.tick(s, 0.05); this.acc -= 0.05; } }
    const evs = s.ev.splice(0); for (const e of evs) this.hear(e);
    // Far footsteps, nearer and louder until the light goes on.
    const v = s.visit; if (v && v.st === 'coming' && !this.paused) { this.stepT = (this.stepT ?? 0.6) - dt; if (this.stepT <= 0) { this.stepT = 0.62; const k = v.t / v.warn; this.sfx.play('farStep', v.from, 0.4 + 0.6 * k); this.view.shake = Math.max(this.view.shake, 0.08 + 0.18 * k); } }
    if (v && v.hand && v.hand.st === 'wipe') this.sfx.play('spongeRub', { x: v.hand.x, y: v.hand.y });
    // Between two sim steps, everything is drawn part way.
    const k = this.paused ? 1 : this.acc / 0.05, back = []; for (const a of s.ants) if (a.x0 != null && Math.abs(a.x - a.x0) + Math.abs(a.y - a.y0) < 3) { back.push([a, a.x, a.y]); a.x = a.x0 + (a.x - a.x0) * k; a.y = a.y0 + (a.y - a.y0) * k; }
    if (this.mode === 'drawer' && !s.drawer) this.mode = 'wall'; if (s.ending && this.inside) this.look('floor'); const vd = this.paused && !s.ending ? 0 : Math.min(dt || 1e-4, 0.1); if (this.inside) { const h = window.innerHeight; this.nv.update(s, vd, aspect, { top: Math.min(96, h * 0.14), bottom: Math.min(176, h * 0.36), h }, this.ui); this.view.t += vd; this.loads(); } else { this.view.update(s, vd, aspect, this.insets()); if (this.q('.hh-loads').firstChild) this.loads(); } this.pointers(); for (const [a, x, y] of back) { a.x = x; a.y = y; }
    const t = this.view.target; this.sfx.loop('fridge', this.paused ? 0 : this.inside ? (this.mode === 'drawer' ? 0.35 : 0.12) : 0.25 + 0.75 * Math.max(0, 1 - Math.hypot(t.x - 130, t.z - 25) / 80), Math.max(-0.8, Math.min(0.8, (130 - t.x) / 80)));
    this.music.set('nest', s.phase === 'enter' ? 0 : v ? (v.st === 'in' ? 0.55 + 0.4 * v.eye : 0.5) : 0, false, {}); this.music.hush(!!v || s.phase === 'enter', 0.45);
    this.hudT = (this.hudT || 0) - dt; if (this.hudT <= 0 || evs.length) { this.hudT = 0.1; this.hud(); } this.eye();
    this.saveT += dt; if (this.saveT > 8 && !s.over && !s.ending && s.phase !== 'enter') { this.saveT = 0; this.save(); }
  }
  tickOnce() { S.tick(this.s, 0.05); } // for tests
  insets() { const h = window.innerHeight; return { top: Math.min(70, h * 0.12), bottom: Math.min(95, h * 0.2), h }; }
  set(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
  hud() {
    const s = this.s, n = S.counts(s), Q2 = this.q, cp = Q.cap(s); this.el.classList.toggle('quiet', s.phase === 'enter' || !!s.ending || this.ready < 2); Q2('.hh-veil').classList.toggle('on', this.mode === 'floor' && (this.view.dark > 0.5 || s.phase === 'enter'));
    this.set(Q2('[data-c="crumbs"]'), `<b>${s.crumbs}</b><small>/${cp.crumbs}</small> crumbs${s.bad ? `<em>${s.bad} bait</em>` : ''}`); this.set(Q2('[data-c="scrap"]'), this.mode === 'drawer' ? `<b>${s.drawer.lint}</b> lint` : `<b>${s.nest.scrap}</b> paper`); Q2('[data-c="scrap"]').style.display = s.settled ? '' : 'none'; this.set(Q2('[data-c="ants"]'), `<b>${n.all}</b>${s.settled ? `<small>/${cp.ants}</small>` : ''} ants <small>${n.out - 1 > 0 ? n.out - 1 + ' out' : ''}${n.lost ? `, ${n.lost} lost` : ''}</small>`); Q2('[data-c="crumbs"]').style.display = s.settled ? '' : 'none';
    this.set(Q2('[data-c="time"]'), { night: 'Night ' + s.nightN, morning: 'Morning', day: 'Day', evening: 'Evening' }[s.phase] || 'Night 1');
    const g = GOALS[s.goal], done = s.tut.ended ? ['Grow the colony', 'The rest of the house comes next.'] : g; this.set(Q2('.hh-goal'), `${done[0]}${s.goal === 'store' ? ` (${Math.min(12, s.stats.stored)}/12)` : s.goal === 'raise' ? ` (${s.stats.hatched}/4)` : s.goal === 'learn' ? ` (${Object.keys(s.mind.know).length}/3)` : ''}<small>${s.goal === 'lair' && s.nightN >= S.LAIR_NIGHT && s.phase === 'night' && !s.tut.ended ? 'It’s dark. Go now.' : done[1]}</small>`); if (s.goal === 'lair' && s.nightN >= S.LAIR_NIGHT && s.phase === 'night' && !s.tut.ended) this.set(Q2('.hh-goal'), 'Look behind the fridge<small>Something green is glowing at the back.</small>');
    { const r = ready(s).length, L = Q2('.hh-learn'); L.style.display = s.tut.wlearned ? '' : 'none'; L.classList.toggle('go', r > 0); this.set(L.querySelector('b'), r ? String(r) : ''); this.el.classList.toggle('tasters', !!s.tut.bait); }
    Q2('.hh-notice').style.visibility = s.noticeOn ? 'visible' : 'hidden'; Q2('.hh-notice i').style.width = s.notice + '%';
    const a = S.you(s), btn = (k, c, small, label, icon) => { const el = Q2(`[data-h="${k}"]`); el.className = 'hh-btn ' + c; this.set(el.querySelector('small'), small); if (label) this.set(el.querySelector('span'), label); if (icon && el._i !== icon) { el._i = icon; el.querySelector('svg').outerHTML = ICO[icon]; } return el; };
    const carrying = a && a.carry, atHome = a && s.settled && Math.hypot(a.x - HOME.x, a.y - HOME.y) < 4.9, back = atHome && S.buds(s).length, bud = !back && S.canBud(s); if (back || bud) btn('act', back ? '' : S.budLock(s) ? 'off' : 'go', back ? '' : `${C.N.bud} crumbs`, back ? 'Go back in' : 'Young queen', 'queen'); else btn('act', carrying ? '' : S.foodNear(s) && s.settled ? 'go' : 'off', '', carrying ? 'Drop' : 'Pick up', carrying ? 'drop' : 'pick');
    { const d = s.drawer, sq = d && d.squeeze && d.squeeze.st === 'open' && !d.brace; Q2('[data-h="den"]').style.display = d ? '' : 'none'; if (d) btn('den', sq ? 'urge' : s.goal === 'cloth' ? 'go' : '', sq ? '' : d.eggs.length ? d.eggs.length + (d.eggs.length > 1 ? ' eggs' : ' egg') : '', sq ? 'Brace!' : 'The drawer'); }
    const sc = btn('scatter', s.scatter ? 'on' : s.visit && s.scatterCd <= 0 ? 'urge' : s.scatterCd > 0 ? 'off' : '', s.scatter ? 'tap to regroup' : '', s.scatter ? 'Hiding' : 'Scatter'); sc.querySelector('.cd').style.height = s.scatter ? 0 : (s.scatterCd / S.K.scatterCd) * 100 + '%';
    btn('forage', s.forage && s.settled ? 'on' : s.settled ? '' : 'off', s.forage ? 'going out' : 'staying in'); const nd = s.nest.needle || (s.visit && s.visit.busy === 'needle'); btn('wall', nd && !s.nest.move ? 'urge' : s.settled ? (s.goal === 'nook' ? 'go' : '') : 'off', nd ? '' : s.eggs.length ? s.eggs.length + (s.eggs.length > 1 ? ' eggs' : ' egg') : '', nd && !s.nest.move ? 'Move!' : 'The wall');
    if (this.mode === 'drawer') return this.denHud(btn); if (this.mode !== 'wall') return; const who = (k) => s.ants.filter((a) => a.kind === k && a.state !== 'dead').length; for (const k of Object.keys(EGGS)) btn('egg:' + k, S.eggLock(s, k) ? 'off' : k === 'taster' && s.bad && !who(k) ? 'go' : '', `${who(k)} · ${Q.eggCost(s)} cr.`);
    const hs = btn('hush', s.scatter ? 'on' : s.nest.loud ? 'urge' : s.scatterCd > 0 ? 'off' : '', '', s.scatter ? 'Hushed' : 'Hush'); hs.querySelector('.cd').style.height = s.scatter ? 0 : (s.scatterCd / S.K.scatterCd) * 100 + '%'; btn('move', s.nest.move ? 'on' : nd ? 'urge' : '', '', s.nest.move ? 'Go back' : 'Move!'); btn('floor', '', s.visit ? 'someone in' : '');
    for (const k of Q.ORDER) { const el = Q2(`[data-h="room:${k}"]`), R = Q.ROOMS[k], have = s.nest.rooms.filter((q) => q.k === k).length; el.className = 'hh-rc' + (this.ui.card === k ? ' on' : '') + (R.max && have >= R.max ? ' off' : '') + (s.goal === 'nook' && k === 'nook' && !have && this.ui.card !== k ? ' go' : ''); this.set(el.querySelector('small'), `${R.cost} paper${have && !R.max ? ` · ${have}` : ''}`); } if (this.ui.sel) this.roomHud();
  }
  denHud(btn) {
    const s = this.s, d = s.drawer, sq = d.squeeze && d.squeeze.st === 'open'; btn('dfloor', '', s.visit ? 'someone in' : ''); const nd = s.nest.needle && !s.nest.move; btn('dwall', nd ? 'urge' : '', s.eggs.length ? s.eggs.length + (s.eggs.length > 1 ? ' eggs' : ' egg') : '');
    for (const k of Object.keys(EGGS)) btn('degg:' + k, S.denLock(s, k) ? 'off' : '', `${C.N.egg} crumbs`); btn('brace', d.brace ? 'on' : sq ? 'urge' : '', '', d.brace ? 'Holding' : 'Brace!');
    for (const k of C.ORDER) { const el = this.q(`[data-h="cloth:${k}"]`), R = C.ROOMS[k], have = d.rooms.filter((q) => q.k === k).length; el.className = 'hh-rc' + (this.ui.card === k ? ' on' : '') + (R.max && have >= R.max ? ' off' : '') + (((s.goal === 'cloth' && k === 'nursery') || k === 'queen') && !have && this.ui.card !== k ? ' go' : ''); this.set(el.querySelector('small'), `+${R.lint} lint${have && !R.max ? ` · ${have}` : ''}`); }
    if (this.ui.sel) this.roomHud();
  }
  // The eye: shut in the dark, open with someone in the room, wide when they're about to see you.
  eye() {
    const s = this.s, v = s.visit, on = v && v.st === 'in', o = on ? 0.28 + 0.72 * v.eye : 0; if (this._o == null) this._o = 0; this._o += (o - this._o) * 0.2; const h = 21 * this._o, Q = this.q;
    Q('.lid').setAttribute('d', `M6 25 Q42 ${25 - h * 1.9} 78 25 Q42 ${25 + h * 1.9} 6 25Z`); Q('.lid').style.display = Q('.iris').style.display = this._o > 0.08 ? '' : 'none'; Q('.iris').setAttribute('transform', `translate(${on ? Math.sin(this.view.t * 1.3) * 5 * (1 - v.eye) : 0} ${0}) translate(42 25) scale(1 ${Math.min(1, this._o * 1.5)}) translate(-42 -25)`); Q('.lid').setAttribute('fill', on && v.eye > 0.66 ? '#ff9a7a' : on && v.eye > 0.33 ? '#ffe08a' : '#f4ecd8'); Q('.line').setAttribute('d', this._o > 0.08 ? '' : 'M12 25 Q42 36 72 25');
    const a = S.you(s), hid = a && S.visAt(a.x, a.y) === 0; this.set(Q('.who'), on ? `${WHOSE[v.who]} · ${v.chase || v.stomp ? 'after you!' : v.n ? (v.n === 1 ? '1 ant in the open' : v.n + ' ants in the open') : hid ? 'you’re hidden' : 'nobody seen'}` : v ? 'Someone’s coming' : ''); Q('.hh-red').style.opacity = on ? Math.max(0, v.eye - 0.45) * (0.8 + 0.2 * Math.sin(this.view.t * 12)) : 0;
  }
  pointers() {
    const s = this.s, a = S.you(s), W2 = window.innerWidth, H2 = window.innerHeight; const put = (el, p, onEdgeOnly) => {
      if (!p) { el.style.display = 'none'; return; } const q = this.view.project(p.x, p.y, 1); let x = q.x, y = q.y; if (q.behind) { x = -x; y = -y; } const inS = !q.behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.78; if (inS) { if (onEdgeOnly) { el.style.display = 'none'; return; } el.style.display = 'grid'; el.style.transform = `translate(${(x * 0.5 + 0.5) * W2}px,${(0.5 - y * 0.5) * H2 - 34 + Math.sin(this.view.t * 7) * 5}px)`; el.querySelector('i').style.transform = 'rotate(90deg)'; return; }
      const mx = 1 - 74 / W2, my = 1 - (y > 0 ? (W2 < 561 ? 470 : x < 0 ? 400 : 250) : 250) / H2, k = Math.max(Math.abs(x) / mx, Math.abs(y) / my, 1e-3); x /= k; y /= k; const px = (x * 0.5 + 0.5) * W2, py = (0.5 - y * 0.5) * H2; el.style.display = 'grid'; el.style.transform = `translate(${px}px,${py}px)`; el.querySelector('i').style.transform = `rotate(${Math.atan2(-(q.behind ? -q.y : q.y) * H2, (q.behind ? -q.x : q.x) * W2)}rad)`; };
    if (!a || s.phase === 'enter' || this.paused || s.ending || this.inside) { put(this.q('.goal'), null); put(this.q('.feet'), null); return; }
    const lairNow = s.goal === 'lair' && !s.tut.ended && s.nightN >= S.LAIR_NIGHT && s.phase === 'night', near = s.settled && !a.carry && (s.goal === 'food' || (s.goal === 'paper' && !s.trails.some((T) => (s.foods.find((f) => f.id === T.food) || {}).type === 'scrap'))) && s.foods.filter((f) => (f.type === 'scrap') === (s.goal === 'paper')).sort((p, r) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(r.x - a.x, r.y - a.y))[0]; const budding = S.buds(s).length, tgt = budding ? C.SPOT : !s.settled || a.carry ? (s.seal && s.mind.know.door ? BACK : HOME) : lairNow ? LAIR : near || (Math.hypot(a.x - HOME.x, a.y - HOME.y) > 30 ? HOME : null); this.set(this.q('.goal b'), tgt === LAIR ? '?' : tgt === near ? '●' : '⌂'); put(this.q('.goal'), tgt, true);
    const v = s.visit, cover = v && S.visAt(a.x, a.y) > 0 ? S.nearestShade(a.x, a.y) : null, G = this.q('.goal'); G.classList.toggle('cover', !!cover); if (cover) { this.set(this.q('.goal b'), '⌄'); put(G, cover); }
    put(this.q('.feet'), v ? (v.st === 'coming' ? v.from : { x: v.x, y: v.y }) : null, true);
  }
  get scene() { return (this.inside ? this.nv : this.view).scene; } get camera() { return (this.inside ? this.nv : this.view).camera; }
}
export const houseStarted = () => { try { return !!localStorage.getItem(SAVE); } catch (e) { return false; } };
export { CELLAR, HALL };
