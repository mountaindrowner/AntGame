// The house (Phase 2, docs/HOUSE.md): its own mode, with its own sim, view, HUD, input and save. main.js hands it the
// frame while it's on; the yard is left exactly as it was. Slice H1: the first night in the kitchen.
import * as S from './sim.js';
import { HouseView } from './view.js';
import { CELLAR, HALL, HOME, LAIR } from './map.js';
import { ICONS } from '../ui/icons.js';
import './house.css';

const SAVE = 'underfoot-house';
const store = (v) => { try { if (v == null) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, v); return true; } catch (e) { return false; } };
const svg = (b) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const ICO = { scatter: ICONS.release, pick: ICONS.pick, drop: ICONS.drop, trail: ICONS.trail, egg: svg('<ellipse cx="12" cy="13" rx="5.5" ry="7.5"/><path d="M9.5 10c.4-1.6 1.2-2.6 2.4-3" opacity=".7"/>') };
const GOALS = {
  cross: ['Lead the queen to the crack in the skirting board', 'Hold to walk. She follows you.'], food: ['Find food and carry a piece home', 'The way you walk becomes the trail. Hidden ground is safest.'],
  store: ['Bring 12 crumbs home', 'Your runners follow your trail.'], raise: ['Hatch 4 runners', 'Lay eggs with crumbs.'], morning: ['Live through breakfast', 'Someone gets up when the night is over.'], lair: ['Tomorrow night, look behind the fridge', 'Something green is glowing at the back.'],
};
const WHOSE = { slippers: 'Slippers', professor: 'The Professor' };
const MUTTER = { slippers: ['“Ugh. Ants.”', '“Not in MY kitchen.”', '“There’s another one!”', '“I only just cleaned this floor.”'], professor: ['“…Fascinating.”', '“Oh! You’re quick, aren’t you?”', '“Hold still, little one.”', '“Now where did YOU come from?”'] };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class House {
  constructor({ app, pipeline, sfx, music, quiet, onExit }) {
    Object.assign(this, { app, pipeline, sfx, music, quietYard: quiet, onExit }); this.acc = 0; this.saveT = 0; this.paused = false; this.shown = {}; this.sayQ = [];
    let j = null; try { j = localStorage.getItem(SAVE); } catch (e) { /* blocked */ }
    try { this.s = j ? S.deserialize(j) : S.create(); } catch (e) { this.s = S.create(); }
    this.fresh = this.s.phase === 'enter';
    this.view = new HouseView(); this.ear0 = sfx.ear; sfx.ear = (x, y) => this.hearAt(x, y);
    this.dom(); document.body.classList.add('house-on'); this.key = (e) => this.onKey(e); this.up = (e) => { if (this.keys) this.keys.delete(e.key.toLowerCase()); }; window.addEventListener('keydown', this.key, true); window.addEventListener('keyup', this.up, true); this.hide = () => { if (document.hidden) { this.save(); } }; document.addEventListener('visibilitychange', this.hide); this.away = () => this.save(); window.addEventListener('pagehide', this.away);
    this.keys = new Set(); this.black(1, this.fresh ? '' : ''); this.ready = 0;
    pipeline.warm(this.view.scene, this.view.camera).catch(() => {}).then(() => { this.ready = 1; if (this.fresh) { this.black(1, '<div><b style="font:400 clamp(20px,5vw,34px) Bungee,Impact,sans-serif;color:#ffd34d">That night…</b><br>One young queen. Twelve workers. And you.<br>The door will not open again.</div>'); setTimeout(() => { this.ready = 2; this.black(0); }, this.app.quick ? 10 : 3200); } else { this.ready = 2; this.black(0); } });
  }
  exit() { this.save(); window.removeEventListener('keydown', this.key, true); window.removeEventListener('keyup', this.up, true); document.removeEventListener('visibilitychange', this.hide); window.removeEventListener('pagehide', this.away); this.sfx.loop('fridge', 0); this.sfx.ear = this.ear0; this.music.hush(false); document.body.classList.remove('house-on'); this.el.remove(); this.view.dispose(); this.onExit(); }
  save() { if (this.s.over) return store(null); return store(S.serialize(this.s)); }
  restart() { store(null); this.s = S.create(); this.shown = {}; this.card(null); this.view.camInit = false; this.view.zoom = 1; this.sayQ = []; this.el.querySelector('.hh-say').classList.remove('on'); }

  dom() {
    const el = (this.el = document.createElement('div')); el.id = 'house';
    const b = (k, icon, label, key) => `<button class="hh-btn" data-h="${k}">${ICO[icon]}<span>${label}</span><small></small><kbd>${key}</kbd><i class="cd"></i></button>`;
    el.innerHTML = `<div class="hh-touch"></div><div class="hh-veil"></div><div class="hh-red"></div><div class="hh-hud"><div class="hh-top"><div class="hh-chips"><span class="hh-chip" data-c="crumbs"></span><span class="hh-chip" data-c="ants"></span><span class="hh-chip" data-c="time"></span></div><div class="hh-goal"></div></div>
      <div class="hh-eye"><svg viewBox="0 0 84 50"><path class="lid" fill="#f4ecd8" stroke="#0a080c" stroke-width="3"/><g class="iris"><circle cx="42" cy="25" r="10" fill="#5a8ab8" stroke="#0a080c" stroke-width="2"/><circle cx="42" cy="25" r="4.6" fill="#0a080c"/></g><path class="line" fill="none" stroke="#f4ecd8" stroke-width="3.5" stroke-linecap="round"/></svg><div class="who"></div><div class="hh-notice"><div class="bar"><i></i></div><span>Notice</span></div></div>
      <button class="hh-menu" data-h="menu" aria-label="Menu">${ICONS.menu}</button><div class="hh-ptr goal"><i></i><b>⌂</b></div><div class="hh-ptr bad feet"><i></i><b>👣</b></div>
      <div class="hh-big"></div><div class="hh-say" role="status"></div><div class="hh-bar">${b('act', 'pick', 'Pick up', 'Space')}${b('scatter', 'scatter', 'Scatter', '1')}${b('forage', 'trail', 'Runners', 'F')}${b('egg', 'egg', 'Lay egg', 'E')}</div></div><div class="hh-black"></div><div class="hh-card"></div>`;
    document.body.appendChild(el); this.q = (c) => el.querySelector(c);
    el.addEventListener('click', (e) => { const t = e.target.closest('[data-h]'); if (t) this.press(t.dataset.h); });
    const touch = this.q('.hh-touch'), pts = new Map(); let pinch = 0;
    const go = (e) => { if (this.paused || this.s.phase === 'enter' || this.s.ending) return; const p = this.view.pick((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2); if (p) S.moveTo(this.s, p.x, p.y); };
    touch.addEventListener('pointerdown', (e) => { try { touch.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } pts.set(e.pointerId, e); if (pts.size === 1) { this.held = e; go(e); } else { this.held = null; S.stop(this.s); const [a, b2] = [...pts.values()]; pinch = Math.hypot(a.clientX - b2.clientX, a.clientY - b2.clientY) / this.view.zoom; } });
    touch.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size > 1) { const [a, b2] = [...pts.values()]; this.setZoom(Math.hypot(a.clientX - b2.clientX, a.clientY - b2.clientY) / pinch); } else if (this.held) this.held = e; });
    const end = (e) => { pts.delete(e.pointerId); if (!this.held) return; const long = performance.now() - this.heldAt > 260; this.held = null; if (long && this.app.phone) S.stop(this.s); }; touch.addEventListener('pointerdown', () => { this.heldAt = performance.now(); }); touch.addEventListener('pointerup', end); touch.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => { this.setZoom(this.view.zoom * (e.deltaY > 0 ? 0.9 : 1.11)); }, { passive: true }); el.addEventListener('contextmenu', (e) => e.preventDefault()); this.go = go;
  }
  setZoom(z) { this.view.zoom = Math.max(0.6, Math.min(2.2, z)); }
  press(k) {
    const s = this.s, F = this.sfx; F.unlock?.();
    if (k === 'menu') return this.menu(); if (k === 'resume') { this.paused = false; return this.card(null); } if (k === 'title') return this.exit(); if (k === 'again') { this.paused = false; return this.restart(); } if (k === 'askagain') return this.card('Start the night over?', '<p>This colony’s house is lost for good.</p>', [['again', 'Start over', 1], ['resume', 'Keep playing']]);
    if (k === 'on') { s.ending = null; s.tut.ended = true; s.nightN = Math.max(2, s.nightN); const a = S.you(s); if (a) { a.x = 126; a.y = 34; } s.crumbPath = []; this.paused = false; return this.card(null); }
    if (this.paused) return;
    if (k === 'act') { if (!S.act(s)) { F.play('nope'); this.say(s.settled ? 'Stand next to some food first.' : 'Get the queen home first.'); } }
    else if (k === 'scatter') { if (!S.scatter(s)) F.play('nope'); }
    else if (k === 'forage') { S.setForage(s, !s.forage); F.play(s.forage ? 'toggleOn' : 'toggleOff'); this.say(s.forage ? 'Runners go out along your trails.' : 'Runners come home and stay in.'); }
    else if (k === 'egg') { const w = S.eggLock(s); if (w) { F.play('nope'); this.say(w); } else S.layEgg(s); }
  }
  onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'F3' || e.key === 'F12') return; e.stopImmediatePropagation(); const k = e.key.toLowerCase();
    if (k === 'escape') { if (!e.repeat && !this.s.over && !this.s.ending) this.press(this.paused ? 'resume' : 'menu'); return; }
    if (this.paused || k === 'tab' || k === 'enter') return; if (k === ' ') e.preventDefault(); if ('wasd'.includes(k) || k.startsWith('arrow')) { this.keys.add(k); e.preventDefault(); return; }
    if (e.repeat) return; const m = { ' ': 'act', 1: 'scatter', q: 'scatter', f: 'forage', e: 'egg' }[k]; if (m) this.press(m);
  }
  steer() { // WASD or the arrows
    const K = this.keys, x = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0), y = (K.has('s') || K.has('arrowdown') ? 1 : 0) - (K.has('w') || K.has('arrowup') ? 1 : 0), a = S.you(this.s);
    if ((x || y) && a && this.s.phase !== 'enter') { S.moveTo(this.s, a.x + x * 2.2, a.y + y * 2.2); this.keyed = true; } else if (this.keyed) { this.keyed = false; S.stop(this.s); }
  }
  hearAt(x, y) { const t = this.view.target, d = Math.hypot(x - t.x, y - t.z); return { gain: Math.max(0, 1 - d / 75) ** 1.4, pan: Math.max(-0.9, Math.min(0.9, (x - t.x) / 40)) }; }

  // ---- words ----
  say(text, cls = '', ms = 3800) { const el = this.q('.hh-say'); el.textContent = text; el.className = 'hh-say on ' + cls; clearTimeout(this.sayT); this.sayT = setTimeout(() => el.classList.remove('on'), ms); }
  once(k, text, cls, ms = 6500) { if (this.s.tut['w' + k]) return false; this.s.tut['w' + k] = true; this.say(text, cls, ms); return true; }
  big(text, sub = '', d = 3, bad) { const el = this.q('.hh-big'); el.className = 'hh-big'; void el.offsetWidth; el.innerHTML = text + (sub ? `<small>${sub}</small>` : ''); el.style.setProperty('--d', d + 's'); el.className = 'hh-big on' + (bad ? ' bad' : ''); }
  black(o, html) { const el = this.q('.hh-black'); el.style.opacity = o; if (html != null) el.innerHTML = html; }
  card(h, body = '', btns = []) { const el = this.q('.hh-card'); el.classList.toggle('on', !!h); if (h) el.innerHTML = `<div><h2>${h}</h2>${body}${btns.map(([k, t, p]) => `<button data-h="${k}"${p ? ' class="go"' : ''}>${t}</button>`).join('')}</div>`; }
  menu() { if (this.s.over || this.s.ending) return; this.paused = true; S.stop(this.s); this.save(); this.card('The house', '<p>An early look: the first night in the kitchen. It saves itself.</p>', [['resume', 'Keep playing', 1], ['askagain', 'Start the night over'], ['title', 'Back to the title']]); }
  tally() { const s = this.s, n = S.counts(s); return `<dl><dt>Ants in the walls</dt><dd>${n.all}</dd><dt>Crumbs brought home</dt><dd>${s.stats.stored}</dd><dt>Times they spotted you</dt><dd>${s.stats.spotted}</dd><dt>Ants lost</dt><dd>${s.stats.stepped + s.stats.swept}</dd></dl>`; }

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
      case 'gaveUp': F.play('mutter', null, s.visit && s.visit.who); this.say('They’ve lost you. Stay still.', 'good', 2500); break;
      case 'sponge': F.play('mutter', null, e.text); this.say(`${WHOSE[e.text]} is wiping your trail away!`, 'bad'); break;
      case 'wiped': if (s.gap) this.once('gap', 'Your trail is wiped. Walk over the red gap to lay it again; lost runners join you when you pass.', '', 8500); break;
      case 'dead': F.play(e.text === 'swept' ? 'splat' : 'antDies', at); V.puff(e.x, e.y, 3, 1, '#7a4a30'); break;
      case 'youDied': F.play('die'); this.big(e.text === 'swept' ? 'Swept away' : 'Stepped on', 'The colony goes on. You are another ant now.', 3.4, true); break;
      case 'youAre': F.play('hatchYou'); break;
      case 'lost': F.play('lost'); this.paused = true; store(null); setTimeout(() => this.card(s.over.why === 'alone' ? 'Nobody is left' : 'The queen is gone', '<p>Without her there is no colony. When you hear footsteps, get her under something and press Scatter.</p>', [['again', 'Try the night again', 1], ['title', 'Back to the title']]), 900); break;
      case 'settled': F.play('buildNest'); F.play('roomDone'); this.big('Home', 'A crack in the skirting board, and the hollow wall behind it.', 4.5); setTimeout(() => this.once('food', 'Go and find food. Stand by it and press Pick up, then carry it home.'), 4300); break;
      case 'pickup': F.play('pickup', at); this.once('carry', 'Now walk home. Your runners will follow exactly the way you go, so keep to the blue ground where you can.', '', 8000); break;
      case 'drop': F.play('drop', at); break;
      case 'trail': F.play('recruit', at, 2); if (!this.once('trail', 'A trail! Your runners will use it until the food is gone.', 'good')) this.say('A new trail.', 'good', 2200); break;
      case 'store': F.play('deliver', at, 'food'); this.bump('crumbs'); break;
      case 'hatch': F.play('hatch', at); this.bump('ants'); break;
      case 'egg': F.play('layEgg', { x: HOME.x, y: HOME.y }); break;
      case 'eaten': this.say('That food is finished.', '', 2200); break;
      case 'fell': F.play('pat', at); V.puff(e.x, e.y, 3, 1); if (!this.once('fell', 'They drop food when they eat. Messy people feed ants.')) break; break;
      case 'scatter': F.play('skitter', at); F.play('whoosh', null, 1); break;
      case 'regroup': F.play('chirp'); break;
      case 'found': F.play('recruit', at, 1); break;
      case 'lostAnt': F.play('bonk', at); break;
      case 'survived': F.play('win'); this.big('You lived through breakfast', 'They know you’re here now.', 4.5); break;
      case 'phase': if (e.text === 'night' && s.nightN > 1) this.big('Night ' + s.nightN, s.goal === 'lair' && !s.tut.ended ? 'The glow behind the fridge is brighter.' : '', 4); else if (e.text === 'morning') this.big('Morning', 'Someone is getting up.', 3.5); else if (e.text === 'evening') this.big('Evening', 'Dinner time.', 3); else if (e.text === 'day') this.say('They’ve gone out. The kitchen is yours until dinner.', 'good', 5000); break;
      case 'notYet': F.play('growl', at); this.say(s.tut.ended ? 'It is watching you. Not yet.' : 'Something large is breathing back there. Not tonight.', 'bad'); break;
      case 'lair': this.endCard(); break;
    }
  }
  endCard() {
    const s = this.s; if (s.tut.ended) { s.ending = null; const a = S.you(s); if (a) { a.x = 126; a.y = 34; } S.stop(s); this.sfx.play('growl'); this.say('It is watching you. Not yet.', 'bad'); return; }
    this.sfx.play('growl'); setTimeout(() => this.sfx.play('roar', null, 0.7), 2300); setTimeout(() => this.big('The Roach Matriarch', 'She has been drinking from the vial.', 3.4, true), 2700);
    setTimeout(() => { if (!s.ending) return; this.paused = true; this.card('End of the first night', `<p>She guards the glow, and your colony needs it to change. That fight is still to come.</p>${this.tally()}`, [['on', 'Keep playing the kitchen', 1], ['title', 'Back to the title']]); }, 6400);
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
    this.view.update(s, this.paused && !s.ending ? 0 : Math.min(dt || 1e-4, 0.1), aspect, this.insets()); this.pointers(); for (const [a, x, y] of back) { a.x = x; a.y = y; }
    const t = this.view.target; this.sfx.loop('fridge', this.paused ? 0 : 0.25 + 0.75 * Math.max(0, 1 - Math.hypot(t.x - 130, t.z - 25) / 80), Math.max(-0.8, Math.min(0.8, (130 - t.x) / 80)));
    this.music.set('nest', s.phase === 'enter' ? 0 : v ? (v.st === 'in' ? 0.55 + 0.4 * v.eye : 0.5) : 0, false, {}); this.music.hush(!!v || s.phase === 'enter', 0.45);
    this.hudT = (this.hudT || 0) - dt; if (this.hudT <= 0 || evs.length) { this.hudT = 0.1; this.hud(); } this.eye();
    this.saveT += dt; if (this.saveT > 8 && !s.over && !s.ending && s.phase !== 'enter') { this.saveT = 0; this.save(); }
  }
  tickOnce() { S.tick(this.s, 0.05); } // for tests
  insets() { const h = window.innerHeight; return { top: Math.min(70, h * 0.12), bottom: Math.min(95, h * 0.2), h }; }
  set(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
  hud() {
    const s = this.s, n = S.counts(s), Q = this.q; this.el.classList.toggle('quiet', s.phase === 'enter' || !!s.ending || this.ready < 2); Q('.hh-veil').classList.toggle('on', this.view.dark > 0.5 || s.phase === 'enter');
    this.set(Q('[data-c="crumbs"]'), `<b>${s.crumbs}</b> crumbs`); this.set(Q('[data-c="ants"]'), `<b>${n.all}</b> ants <small>${n.out - 1 > 0 ? n.out - 1 + ' out' : ''}${n.lost ? `, ${n.lost} lost` : ''}</small>`); Q('[data-c="crumbs"]').style.display = s.settled ? '' : 'none';
    this.set(Q('[data-c="time"]'), { night: 'Night ' + s.nightN, morning: 'Morning', day: 'Day', evening: 'Evening' }[s.phase] || 'Night 1');
    const g = GOALS[s.goal], done = s.tut.ended ? ['Grow the colony', 'The rest of the house comes next.'] : g; this.set(Q('.hh-goal'), `${done[0]}${s.goal === 'store' ? ` (${Math.min(12, s.stats.stored)}/12)` : s.goal === 'raise' ? ` (${s.stats.hatched}/4)` : ''}<small>${s.goal === 'lair' && s.nightN > 1 && s.phase === 'night' && !s.tut.ended ? 'It’s dark. Go now.' : done[1]}</small>`); if (s.goal === 'lair' && s.nightN > 1 && s.phase === 'night' && !s.tut.ended) this.set(Q('.hh-goal'), 'Look behind the fridge<small>Something green is glowing at the back.</small>');
    Q('.hh-notice').style.visibility = s.noticeOn ? 'visible' : 'hidden'; Q('.hh-notice i').style.width = s.notice + '%';
    const a = S.you(s), btn = (k, c, small, label, icon) => { const el = Q(`[data-h="${k}"]`); el.className = 'hh-btn ' + c; this.set(el.querySelector('small'), small); if (label) this.set(el.querySelector('span'), label); if (icon && el._i !== icon) { el._i = icon; el.querySelector('svg').outerHTML = ICO[icon]; } return el; };
    const carrying = a && a.carry; btn('act', carrying ? '' : S.foodNear(s) && s.settled ? 'go' : 'off', '', carrying ? 'Drop' : 'Pick up', carrying ? 'drop' : 'pick');
    const sc = btn('scatter', s.scatter ? 'on' : s.visit && s.scatterCd <= 0 ? 'urge' : s.scatterCd > 0 ? 'off' : '', s.scatter ? 'tap to regroup' : '', s.scatter ? 'Hiding' : 'Scatter'); sc.querySelector('.cd').style.height = s.scatter ? 0 : (s.scatterCd / S.K.scatterCd) * 100 + '%';
    btn('forage', s.forage && s.settled ? 'on' : s.settled ? '' : 'off', s.forage ? 'going out' : 'staying in'); btn('egg', S.eggLock(s) ? 'off' : 'go', s.eggs.length ? `${Math.max(0, Math.ceil(S.K.hatch - s.eggs[0].t))} s${s.eggs.length > 1 ? ` · ${s.eggs.length}` : ''}` : S.K.egg + ' crumbs');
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
      const mx = 1 - 74 / W2, my = 1 - (y > 0 ? (W2 < 561 ? 470 : 250) : 250) / H2, k = Math.max(Math.abs(x) / mx, Math.abs(y) / my, 1e-3); x /= k; y /= k; const px = (x * 0.5 + 0.5) * W2, py = (0.5 - y * 0.5) * H2; el.style.display = 'grid'; el.style.transform = `translate(${px}px,${py}px)`; el.querySelector('i').style.transform = `rotate(${Math.atan2(-(q.behind ? -q.y : q.y) * H2, (q.behind ? -q.x : q.x) * W2)}rad)`; };
    if (!a || s.phase === 'enter' || this.paused || s.ending) { put(this.q('.goal'), null); put(this.q('.feet'), null); return; }
    const lairNow = s.goal === 'lair' && !s.tut.ended && s.nightN > 1 && s.phase === 'night', near = s.settled && !a.carry && s.goal === 'food' && s.foods.slice().sort((p, r) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(r.x - a.x, r.y - a.y))[0]; const tgt = !s.settled || a.carry ? HOME : lairNow ? LAIR : near || (Math.hypot(a.x - HOME.x, a.y - HOME.y) > 30 ? HOME : null); this.set(this.q('.goal b'), tgt === LAIR ? '?' : tgt === near ? '●' : '⌂'); put(this.q('.goal'), tgt, true);
    const v = s.visit, cover = v && S.visAt(a.x, a.y) > 0 ? S.nearestShade(a.x, a.y) : null, G = this.q('.goal'); G.classList.toggle('cover', !!cover); if (cover) { this.set(this.q('.goal b'), '⌄'); put(G, cover); }
    put(this.q('.feet'), v ? (v.st === 'coming' ? v.from : { x: v.x, y: v.y }) : null, true);
  }
  get scene() { return this.view.scene; } get camera() { return this.view.camera; }
}
export const houseStarted = () => { try { return !!localStorage.getItem(SAVE); } catch (e) { return false; } };
export { CELLAR, HALL };
