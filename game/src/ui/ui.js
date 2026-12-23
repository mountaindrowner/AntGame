// HUD, bottom bars, sheets (queen, build catalog, help, explainer cards) and
// the intro. Ported from build 6's app.js; the behaviour is the same, only
// the state now lives on the shared `app` object.
import SIM from '../sim/sim.js';
import { EXPL, HELP_PAGES, INTRO } from './copy.js';
import { sfx } from '../audio/sfx.js';
import { YARD_MAP } from '../sim/yard.js';
import { ICONS } from './icons.js';
import { MapView } from './mapView.js';
import { EvolveView } from './evolveView.js';
import { RES as GRES, UPGRADES, EVO_BY, laterIn, LATER, RANKS, rankOf, PROMOS, FAMILY, QUEEN_TRAITS, GOALS, goalBoard, SETS, TIERS, prizeOf, GUARDIANS } from '../sim/growth.js';

const { T, SHAFT, CASTES, ROOMS, ROOM_KEYS } = SIM;
const $ = (id) => document.getElementById(id);

export function createUI(app) {
  const P = () => app.s.player;
  const el = {
    stats: $('stats'), msg: $('msg'), hungerBar: $('hungerbar'), act: $('act'), release: $('release'), mark: $('mark'),
    recruit: $('recruit'), enter: $('enter'), barS: $('bar'), barN: $('barn'), sheet: $('sheet'), buildNest: $('buildnest'),
    exitNest: $('exitnest'), queen: $('queenbtn'), level: $('levelbtn'), view: $('viewbtn'), menu: $('menubtn'), map: $('mapbtn'), evolve: $('evolvebtn'), jobs: $('jobsbtn'), outpost: $('outpostbtn'), zoom: $('zoom'), help: $('help'), tip: $('tip'),
  };

  // ---------------------------------------------------------- icon buttons
  // Every HUD button is a small icon; its name shows as a tip on hover or a
  // long press (see tips below), and doubles as its aria-label. A badge
  // carries a number when there is one (Lift 3/6, Release 4, Recruit 7).
  // Bottom-bar buttons also wear a short name curved over their tops.
  const ARC = { menu: 'Menu', map: 'Map', evolve: 'Evolve', jobs: 'Jobs', zoom: 'Zoom', help: 'Help', nest: 'Nest', surface: 'Yard', outpost: 'Outpost', raid: 'Raid', hold: 'Hold', split: 'Split', follow: 'Follow', pick: 'Pick up', drop: 'Drop', trail: 'Trail', recruit: 'Recruit', release: 'Release', enter: 'Enter', exit: 'Exit', dig: 'Dig in', queen: 'Queen', build: 'Build', cancel: 'Cancel' };
  // Build 69: every dock button has a hotkey, printed on it as a keycap (an RTS command card's habit).
  const HOTKEY = { act: 'E', mark: 'T', recruit: 'R', release: 'G', holdbtn: 'H', splitbtn: 'V', followbtn: 'F', enter: 'N', outpostbtn: 'O', raidbtn: 'B', queenbtn: 'Q', levelbtn: 'B', exitnest: 'N', buildnest: 'B' };
  // A button's name curved over its top, hugging it: the curve's radius follows the button's size (build 63).
  const arc = (b, text) => { const r = b.closest('#bar2') ? 23.5 : 29.5; return `<svg class="arc" viewBox="0 0 70 70" aria-hidden="true"><path id="arc-${b.id}" d="M${35 - r},35 A${r},${r} 0 0 1 ${35 + r},35" fill="none"/><text><textPath href="#arc-${b.id}" startOffset="50%" text-anchor="middle">${text}</textPath></text></svg>`; };
  function setIcon(b, icon, tip, badge) {
    const name = b.closest('.dock') || b.closest('#bar2') ? (/^Lift/.test(tip) ? 'Lift' : /^Set down/.test(tip) ? 'Set down' : ARC[icon]) : '';
    const key = icon + '|' + (badge ?? '') + '|' + name;
    const hk = HOTKEY[b.id];
    if (b.dataset.key !== key) { b.dataset.key = key; b.innerHTML = ICONS[icon] + (badge != null && badge !== '' ? `<b class="badge">${badge}</b>` : '') + (name ? arc(b, name) : '') + (hk ? `<kbd>${hk}</kbd>` : ''); }
    if (b.dataset.tip !== tip) { b.dataset.tip = tip; b.setAttribute('aria-label', tip); }
  }
  setIcon(el.mark, 'trail', 'Mark trail'); setIcon(el.recruit, 'recruit', 'Recruit (hold for more)'); setIcon(el.release, 'release', 'Release');
  // Build 28: the Raid button (by a rival door, with a crew) and the raid card (while one runs).
  el.raid = document.createElement('button'); el.raid.id = 'raidbtn'; el.raid.className = 'ico hidden'; el.outpost.after(el.raid); setIcon(el.raid, 'raid', 'Raid'); // (build 69: with Enter and Outpost, left of the four)
  // Build 29: crew orders, next to Release.
  const mk = (id, icon, tip) => { const b = document.createElement('button'); b.id = id; b.className = 'ico hidden'; setIcon(b, icon, tip); return b; };
  el.hold = mk('holdbtn', 'hold', 'Hold'); el.split = mk('splitbtn', 'split', 'Split'); el.follow = mk('followbtn', 'follow', 'Follow');
  el.release.closest('#bar').querySelector('.crew').append(el.hold, el.split, el.follow); // (build 69: the crew's own group, right of the four)
  // Build 32: your ant's abilities, bottom left: click, or press 1–4. Aimed ones aim at the mouse.
  el.skills = document.createElement('div'); el.skills.id = 'skills'; el.skills.className = 'hidden';
  el.skills.innerHTML = SIM.ABILITY_KEYS.map((k, i) => `<button data-skill="${k}" class="skill"><span class="ic">${SIM.ABILITIES[k].icon}</span><b class="key">${i + 1}</b><i class="cd"></i><em class="secs"></em></button>`).join('');
  document.body.appendChild(el.skills);
  const cast = (k) => { const s = app.s, m = app.mouseWorld; if (SIM.useAbility(s, k, m ? m.x : null, m ? m.y : null)) sfx.play(k === 'alarm' ? 'raid' : k === 'dead' ? 'bonk' : 'charge'); else { const why = SIM.abilityLock(s, k); if (why) flash(SIM.ABILITIES[k].name + ': ' + why + '.', /: (ready in|outside only|nothing|evolve)/, 2200); } };
  el.skills.addEventListener('click', (e) => { const b = e.target.closest('[data-skill]'); if (b) cast(b.dataset.skill); });
  window.addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /input|textarea/i.test((e.target && e.target.tagName) || '')) return; const i = '1234'.indexOf(e.key); if (i >= 0 && app.view === 'surface' && !app.titleOpen) cast(SIM.ABILITY_KEYS[i]); });
  for (const b of el.skills.querySelectorAll('[data-skill]')) { const A = SIM.ABILITIES[b.dataset.skill]; b.dataset.tip = `${A.name} (key ${SIM.ABILITY_KEYS.indexOf(b.dataset.skill) + 1}): ${A.line} Cooldown ${A.cd} s.`; b.setAttribute('aria-label', b.dataset.tip); }
  el.raidCard = document.createElement('div'); el.raidCard.id = 'raidcard'; el.raidCard.className = 'hidden'; document.body.appendChild(el.raidCard);
  setIcon(el.enter, 'enter', 'Enter nest'); setIcon(el.buildNest, 'dig', 'Build nest'); setIcon(el.queen, 'queen', 'Queen: lay eggs');
  setIcon(el.exitNest, 'exit', 'Exit nest'); setIcon(el.map, 'map', 'Yard map'); setIcon(el.menu, 'menu', 'Main menu: options, sound, new colony (Esc)'); setIcon(el.evolve, 'evolve', 'Goals and evolution'); setIcon(el.jobs, 'jobs', 'Jobs: what each kind of ant does first'); setIcon(el.zoom, 'zoom', 'Zoom'); setIcon(el.help, 'help', 'Help');
  setIcon(el.act, 'pick', 'Pick up');

  // ---------------------------------------------------------- tips
  // Hover (mouse) or press and hold (touch) anything with data-tip to see
  // what it is. A held button shows its tip instead of acting when let go.
  let tipTimer = null, tipHide = null, longPressed = false;
  // ?debug in the address shows test tools (the +200 ants button in Help).
  const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');
  // Rebuild a panel only when its content changes. Progress bars (style="width:N%") move every tick, so
  // they're left out of the comparison and nudged in place: rebuilding the HTML 5 times a second ate taps.
  const WIDTH = /style="width:([\d.e+-]+)%"/g;
  function setHtml(node, h) {
    const key = h.replace(WIDTH, '');
    if (node.dataset.h !== key) { node.dataset.h = key; node.innerHTML = h; return; }
    const bars = node.querySelectorAll('[style^="width:"]'); let i = 0;
    for (const m of h.matchAll(WIDTH)) { const b = bars[i++]; if (b) b.style.width = m[1] + '%'; }
  }
  // Build 69: a tip reads like an RTS's: its name (and hotkey) first, then what it does. The name is the
  // text before its first colon or full stop, when that's short.
  function tipParts(text) {
    const m = /^(.{2,44}?)(?::\s|\.\s)(.+)$/s.exec(text);
    if (!m) return [text, ''];
    return [m[1], m[2].replace(/^./, (ch) => ch.toUpperCase())];
  }
  function showTip(t, sticky) {
    const text = t.dataset.tip; if (!text) return;
    const [name, line] = tipParts(text), hk = HOTKEY[t.id];
    el.tip.textContent = '';
    const b = document.createElement('b'); b.textContent = name; if (hk) { const k = document.createElement('kbd'); k.textContent = hk; b.appendChild(k); } el.tip.appendChild(b);
    if (line) { const sp = document.createElement('span'); sp.textContent = line; el.tip.appendChild(sp); }
    el.tip.classList.remove('hidden');
    sfx.play('tick');
    // Worked out in screen pixels, then set in the tip's own: it's scaled up with the HUD on big screens
    // (zoom), and its left and top are scaled with it (build 68: the bottom bar's tips fell off the screen).
    const z = parseFloat(getComputedStyle(el.tip).zoom) || 1, r = t.getBoundingClientRect(), tb = el.tip.getBoundingClientRect(), w = tb.width, h = tb.height;
    const below = r.top < 90, left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2));
    el.tip.style.left = left / z + 'px';
    el.tip.style.top = Math.max(6, Math.min(window.innerHeight - h - 6, below ? r.bottom + 12 : r.top - h - 22)) / z + 'px';
    el.tip.classList.toggle('below', below);
    el.tip.style.setProperty('--arrow', Math.max(12, Math.min(w - 12, r.left + r.width / 2 - left)) / z + 'px');
    // With a mouse it stays while you hover (build 69: 2.6 s was too quick for a long tip); a touch fades.
    clearTimeout(tipHide); if (!sticky) tipHide = setTimeout(hideTip, 3200);
  }
  function hideTip() { el.tip.classList.add('hidden'); clearTimeout(tipTimer); }
  document.addEventListener('pointerover', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (!t || e.pointerType !== 'mouse') return; clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(t, true), 350); });
  // (Moving onto the button's own icon or label isn't leaving it.)
  document.addEventListener('pointerout', (e) => { if (e.pointerType !== 'mouse' || !e.target.closest) return; const t = e.target.closest('[data-tip]'); if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) hideTip(); });
  document.addEventListener('pointerdown', (e) => {
    longPressed = false;
    const t = e.target.closest && e.target.closest('[data-tip]'); if (!t || e.pointerType === 'mouse') return;
    // Stat chips have no action: a tap shows the tip straight away.
    if (t.classList.contains('chip')) { showTip(t); return; }
    if (t === el.recruit) return; // holding Recruit recruits more
    clearTimeout(tipTimer); tipTimer = setTimeout(() => { longPressed = true; showTip(t); }, 450);
  });
  document.addEventListener('pointerup', () => clearTimeout(tipTimer));
  // A long press was a question, not a tap.
  document.addEventListener('click', (e) => { if (longPressed) { longPressed = false; e.stopPropagation(); e.preventDefault(); } }, true);

  // The buttons a hint is talking about pulse, so the icons are easy to learn.
  const NAMED = [['Build nest', 'buildnest'], ['Enter nest', 'enter'], ['Exit nest', 'exitnest'], ['Pick up', 'act'], ['Mark trail', 'mark'], ['Recruit', 'recruit'], ['Release', 'release'], ['Lift', 'act'], ['Queen', 'queenbtn'], ['the queen', 'queenbtn'], ['Build', 'levelbtn'], ['Nest', 'viewbtn'], ['Map', 'mapbtn'], ['Trail', 'mark'], ['Evolve', 'evolvebtn'], ['Outpost', 'outpostbtn']];
  function pulseFor(text) {
    const on = new Set();
    let t = ' ' + (text || '') + ' ';
    for (const [name, id] of NAMED) { const re = new RegExp('(press|tap|hold|Press|Tap|Hold)[^.]*?\\b' + name + '\\b'); if (re.test(t)) { on.add(id); t = t.split(name).join(''); } }
    for (const b of document.querySelectorAll('.ico')) b.classList.toggle('pulse', on.has(b.id));
  }

  // ---------------------------------------------------------- intro
  const introStep = () => { const i = app.s.seen.intro; return typeof i === 'number' ? i : i === 'done' ? -1 : 0; };
  const introText = () => { const i = introStep(); return i < 0 ? null : INTRO[i].text; };
  function introAdvance() {
    const s = app.s;
    let i = introStep();
    if (i < 0) return;
    i++;
    if (i >= INTRO.length) { s.seen.intro = 'done'; s.seen.dig = s.seen.nest = s.seen.surface = true; } else s.seen.intro = i;
  }
  function tickIntro() { const i = introStep(); if (i < 0) return; const st = INTRO[i]; if (st.done && st.done(app.s)) introAdvance(); }

  // ---------------------------------------------------------- sheets
  // Tips (build 14): a small card under the hint that doesn't stop the game
  // and fades by itself. Each shows once, ever: a tip seen in one colony
  // isn't shown again in the next (Help → Menu → Show tips again).
  const TIPS_KEY = 'underfoot-tips';
  let tipsSeen = {}; try { tipsSeen = JSON.parse(localStorage.getItem(TIPS_KEY)) || {}; } catch (e) { /* none */ }
  const tipCard = document.createElement('div'); tipCard.id = 'tipcard'; tipCard.className = 'hidden'; $('top').appendChild(tipCard);
  tipCard.addEventListener('click', () => { tipCard.classList.add('hidden'); app.tipUntil = 0; });
  const tipBusy = () => (app.tipUntil || 0) > performance.now();
  function showExplainer(key) {
    const s = app.s;
    if (s.seen[key] || !EXPL[key]) return; // (no tip written for it: nothing to show)
    if (tipsSeen[key]) { s.seen[key] = true; return; }
    if (tipBusy()) return; // one at a time; it shows the next time it comes up
    s.seen[key] = tipsSeen[key] = true;
    try { localStorage.setItem(TIPS_KEY, JSON.stringify(tipsSeen)); } catch (e) { /* blocked */ }
    const [t, b] = EXPL[key];
    sfx.play('explainer');
    tipCard.innerHTML = `${t ? `<b>${t}</b>` : ''}<span>${b}</span><em>✕</em>`;
    tipCard.classList.remove('hidden');
    const until = (app.tipUntil = performance.now() + 9000);
    setTimeout(() => { if (app.tipUntil === until) tipCard.classList.add('hidden'); }, 9000);
  }
  function checkExplainers() {
    const s = app.s;
    tickIntro();
    if (introStep() >= 0) { if (s.events.length && !EXPL[s.events[0]]) (app.evShift = (app.evShift || 0) + 1, s.events.shift()); }
    if (introStep() >= 0) {
      while (s.events.length) {
        const e = (app.evShift = (app.evShift || 0) + 1, s.events.shift());
        if (EXPL[e] && !['dig', 'nest', 'surface'].includes(e)) { showExplainer(e); if (tipBusy()) return; }
      }
      // The spider warning can't wait for the intro to finish.
      const a0 = P().ant;
      if (a0 && !P().inNest && s.spider && Math.hypot(a0.x - s.spider.x, a0.y - s.spider.y) < 9 * T) showExplainer('spider');
      return;
    }
    if (s.phase === 'dig') showExplainer('dig');
    else if (P().ant && P().inNest) showExplainer('nest');
    else if (P().ant && !P().inNest) showExplainer('surface');
    if (tipBusy()) return;
    while (s.events.length) { const e = (app.evShift = (app.evShift || 0) + 1, s.events.shift()); if (EXPL[e]) { showExplainer(e); if (tipBusy()) return; } }
    const a = P().ant;
    if (a && !P().inNest) {
      if (s.spider && Math.hypot(a.x - s.spider.x, a.y - s.spider.y) < 9 * T) showExplainer('spider');
      if (s.cat && Math.hypot(a.x - s.cat.x, a.y - s.cat.y) < 9 * T) showExplainer('cat');
      for (const b of s.critters || []) if (b.state !== 'fly' && Math.hypot(a.x - b.x, a.y - b.y) < 9 * T) { showExplainer(b.kind); if (tipBusy()) return; }
    }
    if (!s.seen.grit && s.colony.grit > 0) showExplainer('grit');
    // Build 42: a card at each limit you hit, saying what gets you past it.
    if (!tipBusy() && s.advice && s.advice.length) showAdvice(s.advice.shift());
  }
  function showAdvice(A) {
    sfx.play('explainer');
    tipCard.innerHTML = `<b>${A.title}</b><span>${A.text}</span><em>✕</em>`;
    tipCard.classList.remove('hidden');
    const until = (app.tipUntil = performance.now() + 11000);
    setTimeout(() => { if (app.tipUntil === until) tipCard.classList.add('hidden'); }, 11000);
  }

  // A cost as resource icons (the top bar's), not words: "🌾10 🪨5".
  const RES = GRES;
  const costIcons = (cost) => Object.entries(cost).map(([k, v]) => `<span class="cost">${RES[k] || k}${v}</span>`).join(' ') || 'free';
  const sicon = (name) => (ICONS[name] ? `<span class="si">${ICONS[name]}</span>` : '');

  // ---------------------------------------------------------- Evolve (build 12)
  // Three tabs: each kind of ant's upgrades and its veterans' doctrine; the
  // evolution tree, paid in 🧬; and the ranks, named ants and the fallen.
  const CASTE_ORDER = ['forager', 'builder', 'nurse', 'soldier', 'venom'];
  // Build 46: your daughter colonies, in one chip: their ants, or how far the tunnel has come.
  function daughterChip(s, chip) {
    const ds = s.daughters || []; if (!ds.length) return '';
    const n = ds.reduce((a, d) => a + (d.state === 'ready' ? SIM.daughterCount(s, d) : 0), 0);
    const tip = ds.map((d) => { const R = SIM.DAUGHTERS[d.key]; return d.state === 'ready' ? `${R.short}: ${SIM.daughterCount(s, d)} of ${SIM.DAUGHTER_CAP}` : d.state === 'tunnel' ? `${R.short}: tunnel ${Math.floor((d.tunnel.progress / d.tunnel.need) * 100)}%` : `${R.short}: the queen is flying`; }).join(' · ');
    const digging = ds.find((d) => d.state === 'tunnel');
    return chip('🏕', digging && !n ? ` ${Math.floor((digging.tunnel.progress / digging.tunnel.need) * 100)}%` : n, 'Daughter colonies (tap). ' + tip).replace('<span class="chip', '<span data-colonies="1" class="chip');
  }
  // Build 50: your daughter colonies: each one's ants, her gift, her two rooms, and the tunnels to travel by.
  const COST_ICON = { food: '🌾', water: '💧', protein: '🥩', grit: '🪨', sugar: '🍯', chitin: '🪲', wood: '🪵', genes: '🧬', glow: '🟢' };
  const costText = (cost) => Object.entries(cost).map(([k, v]) => `${v}${COST_ICON[k] || ' ' + k}`).join(' ');
  function daughterSheet(s, c) {
    const P0 = P(), here = P0.inNest && P0.nestKey, ds = [...(s.daughters || [])].sort((a, b) => (b.key === here) - (a.key === here));
    let h = `<div class="row head"><strong>${here ? SIM.DAUGHTERS[here].icon + ' ' + SIM.DAUGHTERS[here].short : 'Daughter colonies'}</strong><button class="x" data-close="1">Close</button></div>`;
    if (here) h += `<div class="note">You’re in her nest. Build her rooms here, paid from your stores. Tap above ground to step out at her door, or travel home by tunnel.</div><div class="btns one"><button data-travel="home">🏠 Travel home by tunnel</button></div>`;
    else if (P0.inNest) h += `<div class="note">From inside your nest you can travel by tunnel to any daughter whose tunnel is through.</div>`;
    else h += `<div class="note">Go inside a nest to travel by tunnel, or walk to a daughter’s door and go in.</div>`;
    if (s.colony.evo.swarmcall) { const sl = SIM.swarmCallLock(s); h += `<div class="btns one"><button data-swarm="1" ${sl ? 'disabled' : ''}>🪽 Call a Swarm day${sl ? `<i>${sl}</i>` : '<i>winged queens rain down: free 🥩 meat</i>'}</button></div>`; } /* build 51 */
    // Build 53: standing orders (how much of each colony's army answers a muster), and the muster itself.
    if (ds.some((d) => d.state === 'ready')) {
      const seg = (key) => `<span class="seg">${SIM.ORDERS.map((o) => `<button data-order="${key}:${o}" class="${SIM.orderOf(s, key) === o ? 'on' : ''}">${o[0].toUpperCase() + o.slice(1)}</button>`).join('')}</span>`;
      h += `<div class="sec">⚑ Standing orders</div><div class="note">Who answers a muster: Ready sends every fighter, Guard half, Gather none (and a daughter on Gather lays only foragers). Call a muster from the map: tap a spot.</div>`;
      h += `<div class="orders"><span>🏠 Your nest</span>${seg('main')}</div>` + ds.filter((d) => d.state === 'ready').map((d) => `<div class="orders"><span>${SIM.DAUGHTERS[d.key].icon} ${SIM.DAUGHTERS[d.key].short}</span>${seg(d.key)}</div>`).join('');
      if (s.muster) h += `<div class="note">⚑ A muster is out: ${s.muster.arrived || 0} of ${s.muster.sent} have arrived.</div><div class="btns one"><button data-unmuster="1">Send the muster home</button></div>`;
    }
    if (!ds.length) h += `<div class="note">None yet. With the Royal chamber evolved, a winged queen comes after the 3rd, 5th, 7th, 9th and 11th guardian beaten.</div>`;
    for (const d of ds) {
      const R = SIM.DAUGHTERS[d.key], ready = d.state === 'ready';
      h += `<div class="sec">${R.icon} ${R.short}</div>`;
      h += `<div class="note">${ready ? `${SIM.daughterCount(s, d)} of ${SIM.dcap(s, d)} ants. ${R.line}` : d.state === 'tunnel' ? `Her tunnel: ${Math.floor((d.tunnel.progress / d.tunnel.need) * 100)}%.` : 'Her queen is flying.'}</div>`;
      if (!ready) continue;
      if (d.key !== here) { const tl = SIM.travelLock(s, d.key); h += `<div class="btns one"><button data-travel="${d.key}" ${tl ? 'disabled' : ''} title="${tl}">🕳 Travel to ${R.short} by tunnel${tl ? `<i>${tl}</i>` : ''}</button></div>`; }
      for (const rk of SIM.DROOMS_OF[d.key]) {
        const Rm = SIM.DROOMS[rk], i = Rm.seat ? 0 : 1, have = (d.rooms || [])[i], lock = SIM.dRoomLock(s, d.key, rk);
        const state = have && have.done ? '✅ built' : have ? `building ${Math.floor(((have.progress || 0) / Rm.work) * 100)}%` : '';
        h += `<div class="dr"><div><b>${Rm.name}</b>${Rm.seat ? ' <i>(her seat)</i>' : ''}<div class="note">${Rm.desc}</div></div>`
          + (state ? `<span class="done">${state}</span>` : `<button data-droom="${d.key}:${rk}" ${lock ? 'disabled' : ''} title="${lock}">${costText(Rm.cost)}${lock ? `<i>${lock}</i>` : ''}</button>`) + '</div>';
      }
    }
    return h;
  }
  // Through the tunnel: a moment of dark, then the other nest (build 50).
  function goTunnel(key) {
    const s = app.s, why = SIM.travelLock(s, key);
    if (why) { flash('Tunnel: ' + why + '.', /^Tunnel:/, 2400); return; }
    closeMenu();
    let tv = document.getElementById('tunnelfx');
    if (!tv) { tv = document.createElement('div'); tv.id = 'tunnelfx'; tv.innerHTML = '<div class="ring"></div><div class="ring r2"></div><div class="ring r3"></div><b></b>'; document.body.appendChild(tv); }
    const R = key ? SIM.DAUGHTERS[key] : null;
    tv.querySelector('b').textContent = R ? `To ${R.name}` : 'Home';
    tv.classList.remove('on'); void tv.offsetWidth; tv.classList.add('on');
    sfx.play('roomPlaced');
    setTimeout(() => { SIM.travel(app.s, key); app.view = 'nest'; app.focus = { x: SIM.SHAFT, y: 9 }; app.panX = 0; app.panY = 0; }, 450);
    setTimeout(() => tv.classList.remove('on'), 1100);
  }
  // Build 43: the sun or the moon, and how long till the light turns.
  function dayChip(s, chip) {
    const night = SIM.isNight(s), u = SIM.untilTurn(s), left = u >= 60 ? Math.round(u / 60) + 'm' : Math.max(10, Math.round(u / 10) * 10) + 's';
    return chip(night ? '🌙' : SIM.daylight(s) < 1 ? '🌅' : '☀️', left, night ? `Night: ${left} till dawn.` : `Day: ${left} till night falls.`);
  }
  // The day clock (build 68; drawn properly in build 69), a half dial hanging from the top centre, as in
  // Warcraft III. The sun crosses its arc from the left horizon to the right by day, the moon by night, so
  // where it is says how much is left; the sky inside follows the light (blue, orange at the turns, deep blue
  // with stars). At dawn and dusk the frame glows and says so for a moment, instead of a banner.
  const clock = document.createElement('div'); clock.id = 'dayclock'; clock.className = 'hidden';
  const STARS = [[30, 10, 1.1], [44, 26, 0.8], [62, 34, 1.2], [80, 18, 0.9], [92, 30, 1], [52, 14, 0.7], [72, 42, 0.8], [36, 36, 0.9]];
  const RAYS = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2, c = Math.cos(a), si = Math.sin(a); return `<line x1="${(c * 10).toFixed(1)}" y1="${(si * 10).toFixed(1)}" x2="${(c * 13.5).toFixed(1)}" y2="${(si * 13.5).toFixed(1)}"/>`; }).join('');
  clock.innerHTML = `<svg class="dial" viewBox="-4 -2 128 66" aria-hidden="true">
    <defs><clipPath id="dc-sky"><path d="M8,0 A52,52 0 0 0 112,0 Z"/></clipPath></defs>
    <path class="rim" d="M2,0 A58,58 0 0 0 118,0 Z"/>
    <path class="sky" d="M8,0 A52,52 0 0 0 112,0 Z"/>
    <g clip-path="url(#dc-sky)">
      <g class="stars">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
      <g class="cloud"><path d="M0,0 a5,5 0 0 1 9,-3 a6,6 0 0 1 11,2 a4,4 0 0 1 1,7 h-20 a4,4 0 0 1 -1,-6 Z"/></g>
      <g class="sun"><g class="rays">${RAYS}</g><circle r="8"/><g class="face"><circle cx="-2.7" cy="-1.6" r="1"/><circle cx="2.7" cy="-1.6" r="1"/><path d="M-3,1.8 Q0,4.6 3,1.8"/></g></g>
      <g class="moon"><path d="M3,-8 A8,8 0 1 0 3,8 A6,6 0 1 1 3,-8 Z"/><path class="lid" d="M-5.2,-1 Q-3.6,0.6 -2,-1"/></g>
    </g>
    <g class="head">
      <path class="ant-ant" d="M51,1 Q44,9 38,10 M69,1 Q76,9 82,10"/>
      <path class="hub" d="M47,0 A13,13 0 0 0 73,0 Z"/>
      <circle class="eye" cx="55.5" cy="5" r="2.6"/><circle class="eye" cx="64.5" cy="5" r="2.6"/>
      <circle class="pupil" cx="55.5" cy="5" r="1.3"/><circle class="pupil" cx="64.5" cy="5" r="1.3"/>
      <path class="jaw" d="M57,11 Q58.5,13.5 60,12 M63,11 Q61.5,13.5 60,12"/>
    </g>
    <path class="tick" d="M60,48 L60,52"/>
  </svg><div class="cap"></div>`;
  document.body.appendChild(clock);
  const DAY_SPAN = 0.671; // the share of the cycle that's day (isNight turns at 0.659 and 0.988)
  const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const NAVY = [26, 32, 70], DUSK = [242, 146, 90], BLUE = [143, 202, 245];
  let clockNight = null, clockCapT = null;
  const onArc = (f, R) => [60 - R * Math.cos(Math.PI * f), R * Math.sin(Math.PI * f)];
  function updateClock(s) {
    const show = s.queen.placed && !app.titleOpen;
    clock.classList.toggle('hidden', !show); if (!show) { clockNight = null; return; }
    const p = SIM.dayPhase(s), d = (p + 0.012) % 1, isDay = d < DAY_SPAN, L = SIM.daylight(s);
    const [sx, sy] = onArc(isDay ? d / DAY_SPAN : 0, 38), [mx, my] = onArc(isDay ? 0 : (d - DAY_SPAN) / (1 - DAY_SPAN), 38);
    const q = (sel) => clock.querySelector(sel);
    q('.sun').setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`); q('.sun').style.opacity = isDay ? 1 : 0;
    q('.moon').setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)})`); q('.moon').style.opacity = isDay ? 0 : 1;
    const c = L < 0.5 ? mixRgb(NAVY, DUSK, L / 0.5) : mixRgb(DUSK, BLUE, (L - 0.5) / 0.5);
    q('.sky').style.fill = `rgb(${c.join(',')})`; q('.stars').style.opacity = Math.max(0, 1 - L * 2.5).toFixed(2);
    // Build 70, some character: the hub is a little ant's head, and its eyes follow the sun or the moon.
    { const [tx, ty] = isDay ? [sx, sy] : [mx, my];
      clock.querySelectorAll('.pupil').forEach((e, i) => { const ex = i ? 64.5 : 55.5, dx = tx - ex, dy = ty - 5, m = Math.hypot(dx, dy) || 1; e.setAttribute('cx', (ex + (dx / m) * 1.2).toFixed(2)); e.setAttribute('cy', (5 + (dy / m) * 1.2).toFixed(2)); });
      q('.cloud').style.opacity = (L * 0.9).toFixed(2); }
    const night = SIM.isNight(s), u = SIM.untilTurn(s), left = u >= 60 ? Math.round(u / 60) + ' min' : Math.max(10, Math.round(u / 10) * 10) + ' s';
    clock.dataset.tip = night ? `Night: dawn in ${left}.` : `Day: night falls in ${left}.`;
    if (clockNight !== null && night !== clockNight) {
      clock.classList.remove('glow', 'g-night', 'g-day'); void clock.offsetWidth; clock.classList.add('glow', night ? 'g-night' : 'g-day');
      q('.cap').textContent = night ? 'Night falls' : 'Dawn: dew on the grass';
      clearTimeout(clockCapT); clockCapT = setTimeout(() => { clock.classList.remove('glow'); q('.cap').textContent = ''; }, 5000);
    }
    clockNight = night;
  }
  // Build 42: the nest's shut ground, a section at a time. `first`: the section tapped, shown on top.
  function groundList(s, c, first, bare) {
    const open = s.nest.open || {}, B = s.nest.breach;
    let h = `${bare ? '' : '<div class="t" style="margin-top:10px">New ground</div>'}<div class="note">Your nest opens a section at a time: pay, and your builders break through the wall. Something is always hidden behind it. Curios found out in the yard open the deeper ones.</div><div class="btns">`;
    const list = SIM.NEST_SECTIONS.slice().sort((a, b) => (b.key === first) - (a.key === first));
    for (const S of list) {
      const name = S.name.replace(/^./, (ch) => ch.toUpperCase()), F = SIM.NEST_FINDS[S.find];
      if (open[S.key]) { h += `<button disabled>${sicon('dig')}<b>${name}</b><i>open · found ${F.name}</i></button>`; continue; }
      if (B && B.key === S.key) { h += `<button disabled>${sicon('dig')}<b>${name}</b><i>breaking through… ${Math.floor((B.progress / S.work) * 100)}%</i><i>builders inside chew at the wall</i></button>`; continue; }
      const lock = SIM.sectionLock(s, S.key), pay = SIM.canPay(c, S.cost);
      h += `<button data-breach="${S.key}" ${lock || !pay ? 'disabled' : ''}>${sicon('dig')}<b>${name} · ${S.x1 - S.x0 + 1}×${S.y1 - S.y0 + 1}</b><i>${costIcons(S.cost)}${S.curios ? ` · ${S.curios} curios found` : ''}</i><i>${lock || ((S.cost.food || 0) > c.cap ? `needs more food cap (${c.cap}): another Food store, or Store II` : pay ? 'ready: break through' : 'short on: ' + SIM.costText(S.cost))}</i></button>`;
    }
    const pz = c.prizes || {};
    h += `</div><div class="note">Under it all, the bedrock: any builder can dig it, a block at a time, very slowly. Three things are down there${Object.keys(pz).length ? ` (${Object.keys(pz).length} found)` : ''}.</div>`;
    return h;
  }
  function growGoals(s, c) {
    const G = SIM.genesFound(s);
    let h = `<div class="t">🧬 Genes found: ${G.total} of about ${G.pool}</div><div class="note">Most genes are found once: the tree is yours in full only when the yard is. ${G.rows.map((r) => `${r.name} ${r.got}/${r.of}`).join(' · ')} · and rival queens, first foods, first kills.</div>`;
    h += `<div class="note">Three goals at a time. Each pays 🧬; finish a whole set for a reward for good.</div>`;
    for (const g of goalBoard(s)) {
      if (!g) continue;
      const n = Math.min(g.of, Math.floor(g.n(s)));
      h += `<div class="goal"><div class="tier">${TIERS[g.tier].name} · ${SETS[g.set].name} · 🧬${TIERS[g.tier].genes}</div><b>${g.text}</b>${g.of > 1 ? ` <span class="note">${n} of ${g.of}</span>` : ''}<div class="bar"><i style="width:${(n / g.of) * 100}%"></i></div></div>`;
    }
    h += `<div class="t" style="margin-top:10px">Sets</div><div class="sets">`;
    for (const k in SETS) {
      const all = GOALS.filter((g) => g.set === k), d = all.filter((g) => c.goals.done[g.key]).length;
      h += `<div class="${c.goals.sets[k] ? 'done' : ''}"><b>${SETS[k].name}</b> ${d}/${all.length}<br>${SETS[k].reward}</div>`;
    }
    h += `</div><div class="t" style="margin-top:10px">Outposts · ${s.outposts.length} of ${SIM.outpostCap(s)}</div>`;
    if (!SIM.has(s, 'waypoints')) h += `<div class="note">Evolve Waypoints (Senses) to raise outposts: cairns far from home your foragers range round. Put one in a region, beat its guardian, and its prize is yours.</div>`;
    else if (!s.outposts.length) h += `<div class="note">Walk out into the yard and press Outpost. You and your crew pile the pebbles.</div>`;
    for (const o of s.outposts) {
      const A = SIM.AREAS[o.region], G = GUARDIANS[A.key], held = c.held[o.region];
      const st = !o.done ? `being raised (${Math.floor((o.work / 30) * 100)}%)` : held ? `held · ${prizeOf(A.key).text}` : G ? `beat ${G[0]} to hold it` : A.key === 'rock' ? 'home ground' : 'holding…';
      h += `<div class="named"><b>${A.name}</b> · ${st}</div>`;
    }
    return h;
  }
  // Build 69 (Mark: "the ants menu is like giant bars… not everything has to be so explicitly written"): one
  // kind of ant at a time, picked from tabs, as a ladder of its five levels, a row each: done ✓, the next with
  // its cost and Evolve, the rest dim. A level with two choices shows them side by side. Then its rank skills.
  const ROLE = { you: 'The ant you play. Bought once; it carries over every time you are reborn.', forager: 'Brings food and water home.', builder: 'Digs, builds rooms, hauls the spoil out.', nurse: 'Tends the eggs and larvae.', soldier: 'Guards the nest and fights.', venom: 'Stings bugs and bosses.' };
  function growAnts(s, c, kinds = CASTE_ORDER) {
    const one = kinds.length === 1, k = one ? kinds[0] : (kinds.includes(app.evoCaste) ? app.evoCaste : kinds[0]);
    let h = '';
    if (!one) h += `<div class="ctabs">` + kinds.map((q) => `<button data-ctab="${q}" class="${q === k ? 'on' : ''}">${sicon(q)}<b>${CASTES[q].name}</b><i>${SIM.casteLevel(s, q)}/${UPGRADES[q].length}</i></button>`).join('') + `</div>`;
    const L = UPGRADES[k], n = SIM.casteLevel(s, k), lock = SIM.upgradeLock(s, k), C = k === 'you' ? { name: 'You' } : CASTES[k];
    h += `<div class="up"><div class="up-h">${sicon(k === 'you' ? 'forager' : k)}<b>${C.name}</b><span>level ${n} of ${L.length}</span></div><div class="body"><div class="role">${ROLE[k] || ''}</div><ol class="ladder">`;
    L.forEach((U, i) => {
      const pk = (c.picks[k] || {})[i + 1], pn = pk && U.picks.find((p) => p[0] === pk), name = U.boost === 'Mastery' ? '★ Mastery' : U.boost;
      if (i < n) { h += `<li class="done"><em>✓</em><span><b>${name}</b>${pn ? ` · ${pn[1]}` : ''}</span></li>`; return; }
      if (i > n || lock) { h += `<li class="${i === n ? 'next locked' : 'later'}"><em>${i + 1}</em><span><b>${name}</b>${U.picks ? ' · a choice of two' : ''}${i === n && lock ? `<small>${lock[0].toUpperCase() + lock.slice(1)}</small>` : ''}</span></li>`; return; }
      const later = laterIn(U.cost), pay = SIM.canPay(c, U.cost), why = later ? `Needs ${LATER[later]}` : pay ? '' : 'Short on materials';
      h += `<li class="next"><em>${i + 1}</em><span><b>${name}</b><small>${costIcons(U.cost)}${why ? ' · ' + why : ''}</small></span>`;
      if (U.picks) h += `<div class="picks">` + U.picks.map(([q, qn, qd]) => `<button data-upc="${k}:${q}" ${pay && !later ? '' : 'disabled'}><b>${qn}</b><i>${qd}</i></button>`).join('') + `</div>`;
      else h += `<button class="buy" data-upc="${k}:" ${pay && !later ? '' : 'disabled'}>Evolve</button>`;
      h += `</li>`;
    });
    h += `</ol>`;
    const P = PROMOS[FAMILY[k]] || [], d = P.length ? SIM.doctrineOf(s, k) : [];
    if (P.length) { h += `<div class="t">Rank skills</div>`; for (const [slot, label] of [[0, 'Veteran (50 xp)'], [1, 'Elite (150 xp)']]) h += `<div class="doc"><span>${label}</span>` + P.map(([pk, pn, pd]) => `<button data-doc="${k}:${slot}:${pk}" class="${d[slot] === pk ? 'on' : ''}" data-tip="${pn}: ${pd}">${pn}</button>`).join('') + `</div>`; }
    h += `</div></div>`;
    return h;
  }
  function growRanks(s, c) {
    const mine = s.ants.filter((a) => !a.team && a.state !== 'dead');
    let h = `<div class="note">Ants get better at their jobs as they work. They hatch pale and darken; Veterans learn a promotion and Elites a second, and get a name. A big kill makes a Legend.</div>`;
    h += `<table class="ranks"><tr><th></th>${RANKS.map((r) => `<th>${r.name}</th>`).join('')}</tr>`;
    for (const k of CASTE_ORDER) {
      const row = RANKS.map(() => 0); for (const a of mine) if (a.caste === k) row[rankOf(a)]++;
      if (row.some((x) => x)) h += `<tr><td>${CASTES[k].name}</td>${row.map((x) => `<td>${x || '·'}</td>`).join('')}</tr>`;
    }
    h += `</table>`;
    const named = mine.filter((a) => a.name).sort((a, b) => (b.xp || 0) - (a.xp || 0));
    h += `<div class="t" style="margin-top:10px">Named ants</div>`;
    h += named.length ? named.map((a) => `<div class="named"><b>${a.name}${a.title ? ' ' + a.title : ''}</b>${a.isPlayer ? ' (you)' : ''} · ${RANKS[rankOf(a)].name} ${CASTES[a.caste].name} · ${Math.floor(a.xp || 0)} xp</div>`).join('') : `<div class="note">None yet. Elites get names.</div>`;
    h += `<div class="t" style="margin-top:10px">The fallen</div>`;
    h += c.fallen.length ? c.fallen.map((f) => `<div class="named">${f.name}${f.title ? ' ' + f.title : ''}${f.you ? ' (you)' : ''} · ${RANKS[f.rank].name} ${CASTES[f.caste].name} · ${({ spider: 'the spider', rival: 'a rival', war: 'in battle', antlion: 'an antlion', mower: 'the mower', foot: 'a foot', bird: 'a robin', toad: 'the toad', acorn: 'an acorn', spray: 'bug spray', fireants: 'fire ants', starved: 'starved', hunger: 'starved', nomeat: 'for want of meat', afield: 'lost far afield', glow: 'burned by the glow' }[f.cause] || f.cause)}</div>`).join('') : `<div class="note">No named ant has died.</div>`;
    return h;
  }
  // Your ant died: come back as one of your named ants, or wait for an egg.
  function rebornChoices() { return app.s.ants.filter((a) => !a.team && a.state !== 'dead' && !a.isPlayer && rankOf(a) >= 3).sort((a, b) => (b.xp || 0) - (a.xp || 0)).slice(0, 4); }
  // Or hatch again as any kind of ant you've unlocked.
  const REBORN_AS = Object.fromEntries(['forager', 'builder', 'nurse', 'medic', 'harvester', 'replete', 'soldier', 'major', 'venom'].map((k) => [k, SIM.YOU_AS[k]])); // build 74: each plays as its kind
  function renderReborn() {
    const s = app.s, list = rebornChoices();
    const why = { spider: 'The spider got you.', rival: 'A rival soldier got you.', war: 'Killed in a fight.', antlion: 'An antlion dragged you under.', mower: 'The mower got you.', foot: 'A foot came down on you.', bird: 'A robin snapped you up.', toad: 'The toad’s tongue got you.', acorn: 'An acorn fell on you.', spray: 'The bug spray got you.', fireants: 'Fire ants stung you to death.', hunger: 'You starved: eat at the nest.' }[P().deathCause] || 'Your ant is gone.';
    let h = `<div class="row head"><strong class="died">You died</strong></div><div class="note">${why}</div>`;
    if (list.length) h += `<div class="note">Come back as one of your named ants, where it stands…</div><div class="btns">` + list.map((a) => `<button data-possess="${a.id}">${sicon(a.caste)}<b>${a.name}${a.title ? ' ' + a.title : ''}</b><i>${RANKS[rankOf(a)].name} ${CASTES[a.caste].name}</i></button>`).join('') + `</div>`;
    h += `<div class="note">${list.length ? '…or hatch' : 'Hatch'} again, as:</div><div class="btns">`;
    for (const k of Object.keys(REBORN_AS)) { const lock = SIM.eggLock(s, k); h += `<button data-rebirth="${k}" ${lock ? 'disabled' : ''}>${sicon(k)}<b>${CASTES[k].name}</b><i>${lock || REBORN_AS[k]}</i></button>`; }
    return h + `</div>`;
  }

  // Jobs (build 17): each kind of ant's duties in order. Tap one to make it
  // that kind's main job; ✕ switches it off.
  function renderJobs() {
    const s = app.s, counts = SIM.dutyCounts(s), D = SIM.DUTIES;
    const show = Object.keys(SIM.JOBS0).filter((k) => counts[k] || k === 'forager' || k === 'builder' || !SIM.eggLock(s, k));
    let h = `<div class="row head"><strong>Jobs</strong><button class="x" data-close="1">Close</button></div>`;
    h += `<div class="note">Each kind of ant does the first job on its list that needs doing, then the next. Tap a job to put it first; ✕ turns it off.</div>`;
    // Build 81: guards posted at the door (Mark: "leave some soldiers at the entrance of the nest").
    const fighters = s.ants.filter((a) => !a.team && !a.isPlayer && !a.dh && a.state !== 'dead' && CASTES[a.caste].fight >= 3).length;
    if (fighters || SIM.roomOf(s, 'barracks')) {
      const want = SIM.doorGuardWanted(s), at = SIM.posted(s), there = at.filter((a) => a.atPost).length;
      const said = !want ? 'none: the door is left to the patrols' : at.length < want ? `${at.length} of ${want}: ${fighters ? 'the rest are out or with you' : 'lay Soldiers to fill the posts'}` : there < want ? `${want} posted, ${want - there} on the way` : `${want} on their round`;
      h += `<div class="jobrow doorguard"><div class="jt">${sicon('soldier')}<b>Guards at the door</b><i>${said}</i></div><div class="dg"><button data-doorguard="-1" ${want <= 0 ? 'disabled' : ''} title="One fewer">−</button><b>${want}</b><button data-doorguard="1" ${want >= SIM.DOOR_GUARD_MAX ? 'disabled' : ''} title="One more">+</button><span>Fighters who walk a slow round of the entrance, day and night, and fight what comes close. They don't join your crew or a muster. Raiders can't reach the queen past them.</span></div></div>`;
    }
    for (const k of show) {
      const o = counts[k] || { n: 0, idle: 0 }, L = SIM.jobsOf(s, k);
      const doing = L.filter(([d]) => o[d]).map(([d]) => `${D[d].icon} ${o[d]}`).concat(o.crew ? [`⭐ ${o.crew} with you`] : []).concat(o.idle ? [`${o.idle} resting`] : []).join(' · ');
      h += `<div class="jobrow"><div class="jt">${sicon(k)}<b>${CASTES[k].name}s</b><i>${o.n ? o.n + ' · ' + (doing || 'resting') : 'none yet'}</i></div><div class="jobs">`;
      let rank = 0;
      for (const [d, on] of L) h += `<span class="job${on ? '' : ' off'}"><button data-jobfirst="${k}:${d}" title="Put ${D[d].name.toLowerCase()} first"><em>${on ? ++rank : '–'}</em>${D[d].icon} ${D[d].name}</button><button class="jx" data-jobtoggle="${k}:${d}" title="${on ? 'Turn off' : 'Turn on'}">${on ? '✕' : '✓'}</button></span>`;
      h += `</div></div>`;
    }
    h += `<div class="note">In the rain nobody goes out to gather. Besides the guards at the door, fighters whose first job is guard patrol near it (half of them at least); the rest hunt or forage.</div>`;
    return h;
  }
  // What each kind of ant is for, under its egg (build 15: "what is a nurse for?").
  const EGG_WHAT = { forager: 'Gathers food and water on its own', builder: 'Digs, builds rooms, hauls dirt out, stops cave-ins', nurse: 'Tends the eggs: they hatch faster', soldier: 'Guards the door, fights raiders; eats protein', venom: 'An 8× sting: kills the spider', gardener: 'Cuts leaves for the fungus garden, which grows them into food', rancher: 'Stays in and herds root aphids: 🍯 without going out', medic: 'Heals the wounded and cures Cordyceps in the Infirmary', harvester: 'Big-headed: carries seed and crumbs in double loads', major: 'Big, slow and tough: 14 health, bites 5', supermajor: 'A living tank: 30 health, bites 10', exploder: 'Bursts when it dies, hurting everything near', replete: 'Hangs in the Honeypot vault, a living jar of food', undertaker: 'Clears out the dead: Cordyceps spreads half as much' };
  function renderSheet() {
    const s = app.s, c = s.colony;
    if (app.menu === 'help' || app.menu === 'info' || app.menu === 'map' || app.menu === 'colony') return;
    let h = '';
    if (app.menu === 'egg') {
      h += `<div class="row head"><strong>Queen · next egg</strong><button class="x" data-close="1">Close</button></div><div class="note">${EXPL.queen[1]}</div><div class="btns">`;
      for (const k of Object.keys(CASTES)) {
        const C = CASTES[k];
        // A kind from a room not yet evolved stays hidden (build 23).
        if (SIM.CASTE_EVO[k] ? !c.evo[SIM.CASTE_EVO[k]] : SIM.CASTE_ROOM[k] && ROOMS[SIM.CASTE_ROOM[k]].evo && !c.evo[ROOMS[SIM.CASTE_ROOM[k]].evo]) continue;
        const lock = SIM.eggLock(s, k);
        const ec = SIM.eggCost(s, k), dis = lock || !SIM.canPay(c, ec) || c.eggQueue.length >= 10;
        h += `<button data-egg="${k}" ${dis ? 'disabled' : ''}>${sicon(k)}<b>${C.name}</b><i>${EGG_WHAT[k] || ''}</i><i>${lock || costIcons(ec) + ' · ⏱' + Math.round(C.hatch * c.hatchMul) + 's'}</i></button>`;
      }
      h += `</div>`;
      const cap = SIM.queenCap(s.queen.level, s), up = SIM.QUEEN_UP[s.queen.level];
      h += `<div class="note">Queen level ${s.queen.level + 1} · holds ${cap} ants (${SIM.antCount(s)} now)${SIM.antCount(s) >= cap ? ' · at the cap, eggs paused' : ''}</div>`;
      const later = up && laterIn(up);
      if (up) h += `<div class="btns one"><button data-up="1" ${SIM.canPay(c, up) ? '' : 'disabled'}>${sicon('queen')}<b>Upgrade queen to level ${s.queen.level + 2}</b><i>${costIcons(up)} ${SIM.queenCap(s.queen.level + 1, s) > cap ? ` · +${SIM.queenCap(s.queen.level + 1, s) - cap} ants` : ` · (a nest holds ${SIM.NEST_CAP} at most)`}${s.queen.level === 0 ? ' · unlocks clay digging' : s.queen.level === 1 ? ' · unlocks the deep' : ''}</i>${later ? `<i>needs ${LATER[later]}: coming in a later build</i>` : ''}</button></div>`;
      // Her traits: one pick, for good, at levels IV, VI and VIII.
      for (const Q of QUEEN_TRAITS) if (s.queen.level >= Q.level && !c.qtraits[Q.level]) {
        h += `<div class="note">Level ${Q.level + 1}: pick a trait, for good.</div><div class="btns">` + Q.picks.map(([k, n, d]) => `<button data-qt="${Q.level}:${k}"><b>${n}</b><i>${d}</i></button>`).join('') + `</div>`;
      }
      const traits = Object.values(c.qtraits).map((k) => QUEEN_TRAITS.flatMap((q) => q.picks).find((p) => p[0] === k)).filter(Boolean);
      if (traits.length) h += `<div class="note">Her traits: ${traits.map((p) => `<b>${p[1]}</b> (${p[2].toLowerCase()})`).join(' · ')}</div>`;
      // Training and the tech tree live under Evolve.
      h += `<div class="note">Foragers range ${SIM.FORAGE[Math.min(4, c.forage || 0)].range} tiles from the nest on their own. Your trails lead them farther.</div>`;
      h += `<div class="btns one"><button data-grow="ants">${sicon('evolve')}<b>Train ants · evolve</b><i>🧬 ${c.genes} · upgrades for each kind of ant, and the evolution tree</i></button></div>`;
      if (c.eggs.length || c.eggQueue.length) {
        h += `<div class="eggs">`;
        for (const e of c.eggs) h += `<span class="egg"><em style="width:${Math.min(100, (e.t / e.need) * 100)}%"></em>${CASTES[e.caste].name}</span>`;
        for (const q of c.eggQueue) h += `<span class="egg q">${CASTES[q].name}</span>`;
        h += `</div><div class="note">${c.eggs.length}/${c.hatchCap} hatching · ${c.eggQueue.length} queued</div>`;
      } else h += `<div class="note">No eggs. The queen waits.</div>`;
    } else if (app.menu === 'raid') {
      h = renderRaid();
    } else if (app.menu === 'reborn') {
      h = renderReborn();
    } else if (app.menu === 'jobs') {
      h = renderJobs();
    } else if (app.menu === 'daughters') {
      h = daughterSheet(s, c);
    } else if (app.menu === 'ground') {
      h += `<div class="row head"><strong>New ground</strong><button class="x" data-close="1">Close</button></div>` + groundList(s, c, app.menuCell, true);
    } else if (app.menu === 'catalog') {
      const builders = s.ants.filter((a) => a.caste === 'builder').length;
      h += `<div class="row head"><strong>Build</strong><button class="x" data-close="1">Close</button></div>`;
      h += `<div class="note">Pick a room, then place it in the nest: green where it fits. A room needs dirt all round and one or two ways in; on dirt, builders dig it out first. ${builders} builder${builders === 1 ? '' : 's'}. Dug cells: ${SIM.dugCount(s)}. Dig orders: ${s.nest.digOrders.length}, fill orders: ${s.nest.fillOrders.length}.</div>`;
      h += `<div class="note">You can build ${SIM.roomCap(s)} of each room (one per queen level); each extra costs half again more. Rooms eat food to run: ½ 🌾 a minute for the first of a kind, 1 for each extra. Now: ${SIM.roomUpkeep(s)} 🌾 a minute.</div><div class="btns">`;
      for (const k of ROOM_KEYS) {
        const R = ROOMS[k];
        const n = SIM.roomCount(s, k), lock = SIM.roomLock(s, k);
        const rc = SIM.roomCost(s, k), fits = true, pay = SIM.canPay(c, rc);
        // A cost above the food cap can never be paid: say what unlocks it.
        const overCap = (rc.food || 0) > c.cap;
        const status = lock ? (n && lock !== 'being built' ? 'built · ' + lock : lock) : overCap ? `needs more food cap (${c.cap})` : !fits ? 'no ' + R.w + '×' + R.h + ' pocket dug yet' : !pay ? 'short on: ' + SIM.costText(rc) : n ? `ready: a ${['', 'second', 'third', 'fourth', 'fifth'][n] || 'another'} one` : 'ready to place';
        h += `<button data-place="${k}" ${lock || !fits || !pay ? 'disabled' : ''}>${sicon(k)}<b>${R.name} · ${R.w}×${R.h}${n ? ` <span class="cnt">${n}/${SIM.roomCap(s)}</span>` : ''}</b><i>${costIcons(rc)} · ${n ? R.more : R.desc}${SIM.BAND_TEXT[k] ? ` · best in ${SIM.BAND_TEXT[k]}` : ''}</i><i>${status}</i></button>`;
      }
      // Room levels (build 23): each new room kind goes up to III, bought here.
      const ups = ROOM_KEYS.filter((k) => ROOMS[k].lv && SIM.roomCount(s, k));
      if (ups.length) {
        h += `</div><div class="t" style="margin-top:10px">Room levels</div><div class="btns">`;
        for (const k of ups) {
          const R = ROOMS[k], n = SIM.roomLevel(s, k), lock = SIM.roomUpLock(s, k), U = R.lv[n - 1];
          if (lock) { h += `<button disabled>${sicon(k)}<b>${R.name} · level ${['', 'I', 'II', 'III'][n]}</b><i>${R.lv.map((u) => u.fx).join(' · ')}</i><i>top level</i></button>`; continue; }
          const pay = SIM.canPay(c, U.cost);
          h += `<button data-roomup="${k}" ${pay ? '' : 'disabled'}>${sicon(k)}<b>${R.name} → level ${['', 'I', 'II', 'III'][n + 1]}</b><i>${costIcons(U.cost)} · ${U.fx}</i><i>${pay ? 'ready' : 'short on: ' + SIM.costText(U.cost)}</i></button>`;
        }
      }
      // Build 74: packed passages, bought once.
      { const lock = SIM.passagesLock(s), pay = SIM.canPay(c, SIM.PASSAGES.cost);
        h += `</div><div class="t" style="margin-top:10px">The nest</div><div class="btns"><button data-passages="1" ${lock || !pay ? 'disabled' : ''}><b>Packed passages</b><i>${costIcons(SIM.PASSAGES.cost)} · Every ant walks the nest 40% faster</i><i>${lock === 'done' ? 'done' : lock || (pay ? 'ready' : 'short on: ' + SIM.costText(SIM.PASSAGES.cost))}</i></button>`; }
      h += `</div>` + groundList(s, c) + `<div class="t" style="margin-top:10px">Tools</div><div class="btns">`;
      h += `<button data-tool="fill"><b>Fill tunnel</b><i>Tap dug cells to have builders pack them back with dirt (from the spoil heap, three times as fast)</i></button>`;
      h += `<button data-tool="remove"><b>Remove room</b><i>Tap a room to tear it out, half the cost back</i></button>`;
      h += `<button data-cleardigs="1" ${s.nest.digOrders.length || s.nest.fillOrders.length || s.colony.buildQueue.length ? '' : 'disabled'}><b>Clear orders</b><i>Cancel pending digs, fills and rooms not yet built (cost back)</i></button>`;
      h += `</div>`;
    }
    setHtml(el.sheet, h);
  }
  // ---------------------------------------------------------- yard map
  // The whole backyard as a plan: all 70 regions, greyed until you've been
  // there. Tap a region for its card: what's there, what it costs you.
  const GROUND = { slab: '#8e8a84', mulch: '#7a4a2e', bark: '#8e764a', mud: '#5a4836', home: '#7a6446', compost: '#40301e', sand: '#c8b48a', lawn: '#46802a', picnic: '#b8323a', soil: '#4a3220', grass: '#55803a', long: '#3e6e2a', gravel: '#8a8272', deck: '#86806f', hedge: '#2e4a22', oak: '#3a5a24', wild: '#5a6230', wet: '#3a3226', leaf: '#a85a2a', mound: '#8a4a2e' };
  function regionHere() {
    const s = app.s, a = P().ant;
    return a && !P().inNest ? SIM.areaOf(s, a.tx, a.ty) : SIM.areaOf(s, s.world.ex, s.world.ey);
  }
  function renderMap() {
    const s = app.s, here = regionHere(), pickI = app.mapPick ?? here;
    const count = new Array(SIM.AREAS.length).fill(0);
    for (const a of s.ants) if (!a.team && (a.state !== 'in' && a.state !== 'away' && a.state !== 'build' && a.state !== 'nest' && a.state !== 'dead')) count[SIM.areaOf(s, a.tx, a.ty)]++;
    let h = `<div class="row head"><strong>The yard</strong><button class="x" data-close="1">Close</button></div><div class="note">✦ Curios found: ${Object.keys(s.colony.curios || {}).length} of ${(s.curios || []).length}. Each region hides one; it glints.</div><div class="yard">`;
    for (const z of YARD_MAP.zones) {
      const [c, r, w, hh] = z.at, pos = `grid-column:${c + 1}/span ${w};grid-row:${r + 1}/span ${hh}`;
      h += `<div class="z${z.house ? ' house' : ''}" style="${pos}" title="${z.name}">${z.name}</div>`;
    }
    // Built regions sit on top of the planned zones they belong to.
    for (let i = 0; i < SIM.AREAS.length; i++) {
      const A = SIM.AREAS[i], [c, r] = A.at, pos = `grid-column:${c + 1};grid-row:${r + 1}`, seen = s.seen['area' + i] || i === SIM.REGION.rock;
      const cur = (s.colony.curios || {})[i];
      const tag = (i === SIM.REGION.patio && s.rival.queenAlive ? '⚔' : s.colony.held[i] ? '★' : s.outposts.some((o) => o.region === i) ? '⛳' : count[i] ? '🐜' + count[i] : '') + (cur ? '✦' : '');
      h += `<button class="z${seen ? '' : ' unseen'}${i === here ? ' here' : ''}${i === pickI ? ' pick' : ''}" style="${pos};background:${GROUND[A.ground]}" data-region="${i}" aria-label="${A.name}">${A.short}${tag ? `<em>${tag}</em>` : ''}</button>`;
    }
    h += `</div>`;
    const A = SIM.AREAS[pickI], seen = s.seen['area' + pickI] || pickI === SIM.REGION.rock;
    const G = GUARDIANS[A.key], P2 = prizeOf(A.key), out = s.outposts.find((o) => o.region === pickI);
    const hold = s.colony.held[pickI] ? 'Held: yours while your outpost stands' : out ? (out.done ? (G ? `Outpost up; beat ${G[0]} to hold it` : 'Outpost up') : 'Outpost being raised') : P2 ? `Raise an outpost here${G ? ` and beat ${G[0]}` : ''} to hold it` : 'Home';
    h += `<div class="card"><strong>${A.name}</strong>${pickI === here ? ' · you are here' : ''}${seen ? '' : ' · not explored yet'}<div>${A.blurb}</div><dl><dt>Danger</dt><dd>${A.challenge}</dd><dt>Find</dt><dd>${A.resource}</dd><dt>Prize</dt><dd>${A.reward}${P2 ? ` · held: ${P2.text.replace(/^./, (ch) => ch.toLowerCase())}` : ''}</dd><dt>Hold</dt><dd>${hold}</dd>${count[pickI] ? `<dt>Your ants</dt><dd>${count[pickI]} out here now</dd>` : ''}<dt>Curio</dt><dd>${(s.colony.curios || {})[pickI] ? `✦ found: ${SIM.CURIOS[(s.colony.curios || {})[pickI]].name}` : seen ? 'something glints here: find it' : 'unknown'}</dd></dl></div>`;
    h += `<div class="note">${SIM.AREAS.length} regions. Grey ones you haven't explored yet.</div>`;
    el.sheet.dataset.h = ''; el.sheet.innerHTML = h;
  }
  function openMap() { app.menu = 'map'; app.mapPick = null; el.sheet.classList.remove('hidden'); renderMap(); app.paused = true; }
  // The plan of the whole backyard (all its regions, built or not), from the map's "Whole yard".

  // Sheets redraw only when their content changes (build 14): the browser rewrites HTML
  // (disabled="", entities), so comparing innerHTML redrew them every tick and could eat a tap.
  // Build 28: what your scouts see at a rival door, and the three prizes.
  function renderRaid() {
    const s = app.s, r = SIM.raidTarget(s);
    let h = `<div class="row head"><strong>Raid</strong><button class="x" data-close="1">Close</button></div>`;
    if (!r) return h + `<div class="note">${s.myRaid ? 'A raid is already on.' : 'Walk your crew to a rival nest\'s door.'}</div>`;
    const sc = SIM.raidScout(s, r), odds = sc.attack + sc.crew - (sc.guards * 2.2);
    const feel = sc.crew < SIM.RAID.minCrew ? 'You need a crew' : odds > 12 ? 'Your crew is far stronger' : odds > 3 ? 'Your crew has the edge' : odds > -4 ? 'An even fight' : 'They outnumber you';
    h += `<div class="note"><b>The ${sc.name}</b> · 🐜 ${sc.total} (${sc.guards} guard${sc.guards === 1 ? '' : 's'}) · 🌾 ${sc.store} in store · 🥚 ${sc.brood} brood · 👑 queen ${sc.qhp} of ${sc.qmax}</div>`;
    h += `<div class="note"><b>Your crew</b> · ${sc.crew} ant${sc.crew === 1 ? '' : 's'} (${sc.fighters} fighter${sc.fighters === 1 ? '' : 's'}), Attack +${sc.attack} in all. <b>${feel}.</b></div>`;
    h += `<div class="note">Break the door first: ${SIM.RAID.door} of yours at it and none of theirs, for ${SIM.RAID.hold} seconds. Then your crew storms in and fights it out with dice, round by round. Pull out whenever you like. They will strike back.</div>`;
    const P3 = [['store', 'Their store', `Carry off food, up to half of their ${sc.store}`], ['brood', 'Their brood', `Steal pupae: they hatch as your ${s.colony.evo.warcamp ? 'soldiers (War camp)' : 'workers'}`], ['queen', 'Their queen', 'Go for the kill. Hardest; the colony falls and its region can be held']];
    h += `<div class="btns">` + P3.map(([k, n, d]) => { const lock = SIM.raidLock(s, k); return `<button data-raid="${k}" ${lock ? 'disabled' : ''}>${sicon('raid')}<b>${n}</b><i>${lock || d}</i></button>`; }).join('') + `</div>`;
    return h;
  }
  // Build 71 (Mark: "let's give the UI much more presentation, because you can't see… more animation, more
  // excitement, more tension"): the raid stage. At the door, your ants against theirs and a door that cracks
  // as you hold it. Inside, both sides as rows of tokens, each clash's pairs lunging at each other with how
  // their dice went, who falls, the prize filling, a ring counting to the next clash, and a drum each clash.
  const KW = { crit: 'CRIT!', hard: 'HIT!', hit: 'hit', miss: 'miss', lock: 'locked' };
  const token = (a, side) => { const dead = !a || a.state === 'dead', ic = a && ICONS[a.caste] ? ICONS[a.caste] : ICONS.forager;
    return `<i class="tk ${side}${dead ? ' dead' : ''}${a && a.loot ? ' loot' : ''}">${ic}${a && a.loot ? `<em>${a.lootKind === 'brood' ? '🥚' : '🌾'}</em>` : ''}</i>`; };
  const DOOR = '<svg class="door" viewBox="0 0 60 66" aria-hidden="true"><path class="frame" d="M4,66 V26 A26,26 0 0 1 56,26 V66 Z"/><path class="planks" d="M10,66 V27 A20,20 0 0 1 50,27 V66 Z"/><path class="seams" d="M23,64 V12 M37,64 V12"/><path class="crack" d="M30,10 L26,22 L33,30 L27,42 L34,52 L29,64 M33,30 L42,34 M27,42 L18,46"/></svg>';
  let raidPhase = null, raidClash = -1;
  function renderRaidCard() {
    const s = app.s, M = s.myRaid, R = s.report, C = el.raidCard;
    let h = '';
    if (M) {
      const RV = SIM.RIVALS[M.team - 1], name = RV.name, byId = (id) => s.ants.find((a) => a.id === id);
      if (raidPhase === 'breach' && M.phase === 'inside') { shout('⚔', 'Breach!', `${M.raiders.length} raiders storm the ${name.toLowerCase()}’ nest.`, 'warn'); sfx.play('raid'); }
      raidPhase = M.phase;
      if (M.phase === 'breach') {
        const need = M.need || SIM.RAID.door, ours = M.ours || 0, theirs = M.theirs || 0, k = Math.min(1, M.hold / SIM.RAID.hold);
        h = `<div class="rs-head"><span class="rs-title">⚔ Raid · the ${name}’ door</span></div>
          <div class="rs-door"><div class="tks ours">${Array.from({ length: need }, (_, i) => `<i class="tk ours${i < ours ? '' : ' empty'}">${ICONS.soldier}</i>`).join('')}</div>
          <div class="dw${ours >= need && !theirs ? ' hold' : ''}" style="--crack:${k.toFixed(2)}">${DOOR}<div class="bar"><i style="width:${(k * 100).toFixed(0)}%"></i></div></div>
          <div class="tks theirs">${Array.from({ length: Math.min(8, theirs) }, () => `<i class="tk theirs">${ICONS.soldier}</i>`).join('')}${theirs ? '' : '<span class="clear">none in the way</span>'}</div></div>
          <div class="rs-note">${theirs ? `<b>Clear their defenders</b> from the door.` : ours < need ? `Bring <b>${need - ours} more</b> of your crew to the door.` : `<b>Holding the door…</b> it's breaking.`}</div>
          <button data-pull="1">Call off</button>`;
      } else {
        const r = s.rivals[M.team - 1], X = M.clash;
        if (X && X.n !== raidClash) { raidClash = X.n; sfx.play('drum'); }
        const raiders = M.raiders.map(byId), defs = (M.defIds || []).map(byId), alive = raiders.filter((a) => a && a.state === 'away').length;
        const prize = M.prize === 'store' ? ['🌾', `${Math.round(M.loot.food)} of ${M.cap} food`, M.cap ? M.loot.food / M.cap : 0] : M.prize === 'brood' ? ['🥚', `${M.loot.brood} pupa${M.loot.brood === 1 ? '' : 'e'} taken (${M.broodLeft} left)`, M.loot.brood / Math.max(1, M.loot.brood + M.broodLeft)] : ['👑', `queen ${Math.max(0, Math.ceil(r.qhp))} of ${RV.qhp}`, Math.max(0, r.qhp / RV.qhp)];
        const rows = X ? X.pairs.slice(0, 5).map(([ai, oi, k1, k2, ad, od]) => { const a = byId(ai), o = byId(oi);
          return `<div class="pair"><span class="sd ours${ad ? ' fell' : ''}">${token(a, 'ours')}<b class="r ${k1}">${KW[k1] || ''}</b></span><span class="x">⚔</span><span class="sd theirs${od ? ' fell' : ''}"><b class="r ${k2 || 'none'}">${k2 ? KW[k2] : od ? 'falls' : ''}</b>${token(o, 'theirs')}</span></div>`; }).join('') : '';
        const runners = X && X.free.length ? `<div class="run">→ ${X.free.length} raider${X.free.length === 1 ? '' : 's'} ${M.prize === 'queen' ? 'go for the queen' : M.prize === 'brood' ? 'grab the brood' : 'raid the store'}${X.took ? ` (+${Math.round(X.took)})` : X.qhits ? ` (${X.qhits} bite${X.qhits === 1 ? '' : 's'})` : ''}</div>` : '';
        h = `<div class="rs-head"><span class="rs-title">⚔ Inside the ${name}’ nest</span><span class="rs-clash">Clash ${M.round}<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><circle class="t" cx="10" cy="10" r="8" style="animation-duration:${SIM.RAID.round}s"/></svg></span></div>
          <div class="rs-sides"><div class="sd ours"><b>${alive}</b><span>raiders</span></div><div class="vs">VS</div><div class="sd theirs"><b>${M.guards ?? '?'}</b><span>guards</span></div></div>
          <div class="rs-rows">${raiders.slice(0, 14).map((a) => token(a && a.state === 'away' ? a : null, 'ours')).join('')}<span class="gap"></span>${defs.slice(0, 14).map((a) => token(a, 'theirs')).join('')}</div>
          <div class="rs-pairs" data-n="${X ? X.n : 0}">${rows}${runners}</div>
          <div class="rs-prize"><span>${prize[0]} ${prize[1]}</span><div class="bar${M.prize === 'queen' ? ' q' : ''}"><i style="width:${(Math.max(0, Math.min(1, prize[2])) * 100).toFixed(0)}%"></i></div></div>
          <div class="rs-log">${M.log.slice(-1).join('')}</div>
          <button data-pull="1">Retreat · keep what you've taken</button>`;
      }
    } else {
      raidPhase = null; raidClash = -1;
      if (R && R.kind === 'myraid' && s.t - R.t < 9) {
        const got = R.food ? `🌾 ${R.food} food` : R.brood ? `🥚 ${R.brood} pupa${R.brood === 1 ? '' : 'e'}` : R.how === 'won' ? '👑 their queen' : 'nothing';
        h = `<div class="rs-end ${R.how}"><div class="big">${R.how === 'won' ? '🏆 The nest is yours' : R.how === 'lost' ? '☠ The raid failed' : R.how === 'broken' || R.how === 'called off' ? '✋ Raid called off' : '⚔ Raid over'}</div><div class="sub">the ${R.name}</div>
          <div class="stats"><span>Brought out <b>${got}</b></span><span>Lost <b>${R.lost}</b></span><span>Killed <b>${R.killed}</b></span>${R.crits ? `<span>Crits <b>${R.crits}</b></span>` : ''}<span>Their numbers <b>${R.before} → ${R.after}</b></span></div>${R.how !== 'won' ? '<div class="warn">They will strike back.</div>' : ''}</div>`;
      }
    }
    C.classList.toggle('hidden', !h); C.classList.toggle('stage', !!M);
    setHtml(C, h);
  }
  // Build 39: the yard is yours. The camera rises over it; the 13 crests light one by one; your colony's
  // record; then the back door of the house swings open (Phase 2, the house, comes later).
  function showPhase1(s) {
    let el2 = document.getElementById('phase1'); if (!el2) { el2 = document.createElement('div'); el2.id = 'phase1'; document.body.appendChild(el2); }
    const c = s.colony, hrs = Math.floor(s.t / 3600), mins = Math.floor((s.t % 3600) / 60);
    const guardians = ['spider', 'hornworm', 'beetle', 'antlion', 'robin', 'toad', 'mantis', 'widow', 'centipede'].reduce((n, k) => n + ((c.kills[k] || 0) ? 1 : 0), 0);
    const rec = [['Time', hrs ? `${hrs} h ${mins} min` : `${mins} min`], ['Ants raised', c.hatched || 0], ['Ants now', SIM.antCount(s)], ['Duels won', c.duelsWon || 0], ['Crits', c.crits || 0], ['Raids led', c.raidsLed || 0], ['Queens killed', c.kills.queens || 0], ['Guardians beaten', guardians], ['Legends', (c.fallen || []).filter((f) => f.rank >= 4).length + s.ants.filter((a) => !a.team && a.legend).length], ['Regions held', Object.keys(c.held || {}).length]];
    el2.innerHTML = `<div class="p1"><h1>The yard is yours</h1><div class="sub">Every zone taken, every guardian fallen.</div>
      <div class="crests">${SIM.ZONES.map((z) => `<div><b>★</b>${z.name}</div>`).join('')}</div>
      <div class="rec">${rec.map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('')}</div>
      <div class="door">But out at the yard's edges, something is still waking, and under the fire ants' old mound the ground is warm. The house will wait for a colony that can face them.</div>
      <button data-p1="1">Keep playing the yard</button></div>`;
    el2.classList.remove('hidden'); app.paused = true; sfx.play('cheer');
    const prevZoom = app.zoomMul; app.zoomTarget = null; app.zoomMul = 0.5; // the camera rises over the yard
    el2.querySelectorAll('.crests div').forEach((d, i) => setTimeout(() => { d.classList.add('on'); sfx.play('twinkle'); }, 500 + i * 260));
    el2.querySelector('[data-p1]').addEventListener('click', () => { el2.classList.add('hidden'); app.paused = false; app.zoomMul = prevZoom; });
  }
  // Build 58: the Takeover. Old Blind is dead; the colony turns from the yard to the house.
  function showPhase2(s) {
    let el2 = document.getElementById('phase1'); if (!el2) { el2 = document.createElement('div'); el2.id = 'phase1'; document.body.appendChild(el2); }
    const c = s.colony, hrs = Math.floor(s.t / 3600), mins = Math.floor((s.t % 3600) / 60), wildN = ['duke', 'crow', 'hollow', 'hornets', 'blind'].filter((k) => (c.kills[k] || 0)).length;
    const nAll = SIM.antCount(s) + (s.daughters || []).reduce((n, d) => n + (d.state === 'ready' ? SIM.daughterCount(s, d) : 0), 0);
    const rec = [['Time', hrs ? `${hrs} h ${mins} min` : `${mins} min`], ['Nests', 1 + (s.daughters || []).filter((d) => d.state === 'ready').length], ['Ants in the supercolony', nAll], ['Ants raised', c.hatched || 0], ['Zones taken', SIM.zonesTaken(s)], ['Wild bosses', wildN], ['Glowrock found', c.glowTotal || 0], ['Legends', (c.fallen || []).filter((f) => f.title).length]];
    el2.innerHTML = `<div class="p1"><h1>The Takeover</h1><div class="sub">The yard is yours, to the very edges. The glow runs in your colony now.</div>
      <div class="rec">${rec.map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('')}</div>
      <div class="door">Behind you, the back door of the house swings open. Warm light, a crumb-strewn floor, a world a thousand times bigger. Your scouts are already at the threshold.<br><i>Phase 2, the house, is the next chapter.</i></div>
      <button data-p1="1">Keep playing the yard</button></div>`;
    el2.classList.remove('hidden'); app.paused = true; sfx.play('cheer');
    const prevZoom = app.zoomMul; app.zoomTarget = null; app.zoomMul = 0.4;
    el2.querySelector('[data-p1]').addEventListener('click', () => { el2.classList.add('hidden'); app.paused = false; app.zoomMul = prevZoom; });
  }
  function openMenu(m, cell) { app.menu = m; app.menuCell = cell || null; el.sheet.dataset.h = ''; el.sheet.classList.remove('hidden'); renderSheet(); }
  function closeMenu() { app.menu = null; app.menuCell = null; el.sheet.classList.add('hidden'); app.paused = false; }
  function openHelp(tab) {
    app.menu = 'help'; app.helpTab = tab ?? app.helpTab ?? 0; el.sheet.classList.remove('hidden'); app.paused = true;
    el.sheet.dataset.h = '';
    el.sheet.innerHTML = `<div class="row head"><strong>Help</strong><button class="x" data-close="1">Close</button></div><div class="tabs">${HELP_PAGES.map(([n], i) => `<button data-helptab="${i}" class="${i === app.helpTab ? 'on' : ''}">${n}</button>`).join('')}</div>${DEBUG ? HELP_PAGES[app.helpTab][1] : HELP_PAGES[app.helpTab][1].replace(/<div class="h btnrow"><button data-stress[^]*?<\/div>/, '')}`;
  }
  // The full numbers behind the stat chips.
  function renderColony() {
    const s = app.s, c = s.colony, st = SIM.stats(s);
    const h = `<div class="row head"><strong>Colony</strong><button class="x" data-close="1">Close</button></div>`
      + `<div class="h">${[`Food ${Math.floor(c.store)} of ${c.cap}`, `water ${Math.floor(c.water)} of ${c.waterCap}`, SIM.resSeen(s, 'protein') && `protein ${Math.floor(c.protein)}`, SIM.resSeen(s, 'grit') && `stone ${Math.floor(c.grit)}`].filter(Boolean).join(' · ')}</div>`
      + `<div class="h">${app.statsLine || ''}</div>`
      + `<div class="h">Ants by kind: ${Object.entries(st.byCaste).map(([k, n]) => `${CASTES[k].name} ${n}`).join(' · ') || 'none yet'}</div>`;
    setHtml(el.sheet, h);
  }
  function openColony() { el.sheet.dataset.h = ''; app.menu = 'colony'; el.sheet.classList.remove('hidden'); renderColony(); }

  // ---------------------------------------------------------- HUD
  // Build 68: a word in the middle of the screen that fades by itself (hunger, the mower, the time of day):
  // for things that matter now, without a notice to read or close. kind: warn, hard, calm.
  const shoutEl = document.createElement('div'); shoutEl.id = 'shout'; shoutEl.className = 'hidden'; document.body.appendChild(shoutEl);
  // Build 69: only "act now" moments (the mower, the queen attacked, a war party, hunger); one at a time,
  // queued, and the same one not again within 20 seconds.
  let shoutTimer = null, shoutBusyUntil = 0; const shoutQ = [], shoutLast = {};
  function shout(icon, title, line, kind = 'warn') {
    const now = performance.now();
    if (now - (shoutLast[title] || -1e9) < 20000) return; shoutLast[title] = now;
    if (now < shoutBusyUntil) { if (shoutQ.length < 3) shoutQ.push([icon, title, line, kind]); return; }
    shoutBusyUntil = now + 2900;
    shoutEl.innerHTML = `<b><span class="si">${icon}</span>${title}</b>${line ? `<span>${line}</span>` : ''}`;
    shoutEl.className = 's-' + kind; void shoutEl.offsetWidth; shoutEl.classList.add('on');
    sfx.play('whoosh', null, true);
    clearTimeout(shoutTimer); shoutTimer = setTimeout(() => { shoutEl.classList.remove('on'); const n = shoutQ.shift(); if (n) setTimeout(() => { shoutBusyUntil = 0; shoutLast[n[1]] = 0; shout(...n); }, 350); }, 2600);
  }
  // Build 69: the feed, news at the side: up to three small notices under your health, newest on top, each
  // with an icon and a coloured edge (red danger, green good news, gold news), fading after five seconds
  // (danger eight). A repeat refreshes its notice instead of stacking. (One line used to carry everything.)
  const feed = document.createElement('div'); feed.id = 'feed'; $('msg').before(feed);
  const FEED_ICON = { danger: '⚠', good: '★', news: '✦', report: '⚔', '': '•' };
  const WAR = /^Raid! \d|march on your nest|strike back/;
  function pushFeed(text) {
    if (WAR.test(text)) { shout('⚔', 'War party!', text.replace(/^Raid! /, '').replace(/ ?(Your|Soldiers).*$/, '') + ' Press D to defend.', 'hard'); }
    for (const n of feed.children) if (n.dataset.text === text) { feed.prepend(n); n.classList.remove('out'); clearTimeout(n.t); n.t = setTimeout(() => fadeFeed(n), n.dataset.kind === 'danger' ? 8000 : 5000); return; }
    const kind = noticeKind(text), n = document.createElement('div');
    n.className = 'note'; n.dataset.kind = kind; n.dataset.text = text;
    n.innerHTML = `<i>${FEED_ICON[kind] || '•'}</i><span></span>`; n.querySelector('span').textContent = text;
    feed.prepend(n); while (feed.children.length > 3) feed.lastChild.remove();
    n.t = setTimeout(() => fadeFeed(n), kind === 'danger' ? 8000 : 5000);
    pulseFor(text);
  }
  function fadeFeed(n) { n.classList.add('out'); setTimeout(() => n.remove(), 400); }
  app.events = (list) => { for (const e of list) if (e === 'queenhit') shout('👑', 'Queen under attack!', 'Raiders are in the nest. Press D to call ants home.', 'hard'); };
  app.shout = shout;
  function flash(text, test, ms) {
    P().msg = text;
    setTimeout(() => { if (test.test(P().msg)) P().msg = ''; }, ms);
  }
  const DANGER = /raid|spider|starv|killed|died|attack|cave|rain|thunder|mower|robin|toad|acorn|spray|fire ants|shadow|lost|idle|hungry|too heavy|knocked|pinch|eating your/i;
  const GOOD = /^\+|down!|finished|raised|you hold|goal|genes|elite|legend|lifted|hauls in|raid over|unlocked|all done|flies off|worn out/i;
  const NEWS = /^(the |an? )?[A-Z][a-z]+( [A-Za-z]+)?\. |landed|is back/;
  function noticeKind(t) { if (!t) return ''; if (GOOD.test(t) && !/lost your hold|knocked/i.test(t)) return /raid over/i.test(t) ? 'report' : 'good'; if (DANGER.test(t)) return 'danger'; if (NEWS.test(t)) return 'news'; return ''; }
  function hint() {
    const s = app.s, c = s.colony, a = P().ant, q = s.queen;
    // (Build 69: news and warnings, P.msg, go to the feed; this line is for how-to and where you are.)
    if (app.placing && app.view === 'nest') {
      if (app.placing.kind === 'room') { const R = ROOMS[app.placing.key]; return `Placing ${R.name} (${R.w}×${R.h}). Green fits; click to place. Right-click or Esc to stop.`; }
      if (app.placing.kind === 'fill') return 'Fill: tap tunnel cells to pack them back. Cancel to stop.';
      return 'Remove: tap a room to tear it out. Cancel to stop.';
    }
    if (s.lost) return 'The queen is dead. The colony is lost. Choose New colony on the main menu to found another.';
    if (s.won) return 'The rival queen is dead. Keep growing, or choose New colony on the main menu for a fresh yard.';
    if (app.areaBanner && app.areaBanner.until > performance.now()) return app.areaBanner.text;
    if (s.phase === 'dig') return q.energy > 0 ? `You are the queen. Tap the dirt next to her to dig (${q.energy} digs left). Two down, then Build nest.` : 'Out of energy. Tap Build nest.';
    if (!a) return 'Waiting for the next hatchling.';
    // Build 68: the how-to lines are for the first quarter hour only (Mark: "Why do I need to know that? I know
    // that."); warnings (water, hunger, food) stay.
    const learning = s.t < 900;
    if (P().inNest) return app.view !== 'nest' ? 'Your ant is inside. Tap Nest view.' : learning ? 'Tap the top cell to go outside. Tap the queen for eggs; Build adds rooms.' : '';
    if (a.carry) return 'Carry it to the dark hole. Your trail lays itself.';
    if (s.t < 180 && c.store < 8) return 'Tap a crumb or seed to walk there, then Pick up. Hold to keep walking.';
    if (c.water < 3) return 'Water is low. Fetch dew or puddle water.';
    if (P().hunger < 35) return 'You are hungry. Go home, or stand by a forager carrying food.';
    // Build 41: a low store says so (it used to say "lay an egg" at 4 food with 26 mouths to feed).
    if (c.store < c.cap * 0.1 && s.ants.filter((x) => !x.team).length > 8) return 'Food is low. Lead a crew to a treat, or walk a Trail out to far food.';
    if (learning && !c.eggQueue.length && !c.eggs.length && c.store >= Math.max(4, c.cap * 0.15)) return 'Food in store. Tap Nest, tap the queen, lay an egg.';
    if (s.ants.filter((x) => x.caste === 'builder').length === 0 && c.store >= 10) return 'Lay a Builder egg. Builders dig rooms.';
    if (SIM.eggLock(s, 'soldier') && c.protein < 5 && s.cat) return 'Soldiers need protein. Hunt the caterpillar with a crew.';
    if (SIM.eggLock(s, 'soldier') && c.protein >= 5) return 'You have protein. Build a Barracks (6×3) beside a tunnel.';
    return '';
  }
  // Build 19: the event under way, as a chip in the top bar.
  function eventChip(s, chip) {
    const ev = s.event; if (!ev) return '';
    const E = SIM.EVENTS[ev.key];
    if (ev.key === 'cordyceps') return chip('🍄', `${ev.data.infected || 0}${ev.data.stalkN ? ` · 🌱${ev.data.stalkN}` : ''}`, `Outbreak: ${ev.data.infected || 0} infected ant${ev.data.infected === 1 ? '' : 's'}${ev.data.stalkN ? `, ${ev.data.stalkN} stalk${ev.data.stalkN === 1 ? '' : 's'} growing` : ''}. Kill zombies and stalks; nurses cure the newly infected inside.`, true);
    const left = Math.max(0, Math.ceil(ev.end - ev.t));
    return chip(E.icon, `${left}s`, `${E.name}: ${E.line}`, E.kind === 'lethal');
  }
  // Build 19: the boss bar (the boss in a fight nearest you, or a war party's
  // champion), and the banner that announces bosses and events.
  const BOSS_STATUS = {
    hornworm: (b) => (b.roll ? 'ROLLING!' : b.atk && b.atk.kind === 'ring' ? 'Rearing to thrash: get out of the ring!' : b.atk && b.atk.kind === 'lane' ? 'About to roll: get out of the lane!' : b.atk ? 'Spitting goo: move!' : b.phase === 2 ? 'Frenzied' : 'Stripping the plants'),
    beetle: (b) => (b.dazeT > 0 ? '★ DAZED: BITE NOW! ★' : b.charge ? 'CHARGING!' : b.atk ? 'Pawing the ground: get out of the lane!' : b.phase === 2 ? 'Enraged: it charges twice' : 'Armoured: bites barely scratch it'),
    antlion: (b) => (b.move ? 'Tunnelling to another pit…' : !b.under ? '★ SURFACED: BITE NOW! ★' : b.atk && b.atk.kind === 'grab' ? 'The sand swirls: step off it!' : b.atk ? 'Flinging sand!' : b.lureT > 0 ? 'Your crew is drawing her up…' : 'Under the sand: bring 8 ants to the pit’s edge'),
    centipede: (b) => (b.atk && b.atk.kind === 'ring' ? '★ COILED, JOINTS OPEN: BITE, THEN JUMP CLEAR! ★' : b.rush ? 'RUSHING!' : b.atk ? 'About to rush: get out of the lane!' : `${b.segs ?? 6} segment${(b.segs ?? 6) === 1 ? '' : 's'} left${b.phase === 2 ? ': frantic' : ''}`),
    widow: (b) => (b.grounded ? '★ ON THE FLOOR: SWARM HER! ★' : b.atk && b.atk.what === 'drop' ? 'Dropping on a thread…' : b.atk ? 'Fangs bared: get out of the red dot!' : `Up in her web: bite through the anchors (${b.web ? b.web.anchors.filter((a) => a.hp > 0).length : 4} left)`),
    mantis: (b) => (b.eat ? '★ EATING, CLAWS BUSY: BITE IT NOW! ★' : b.hidden ? 'Hidden in the hedge…' : b.atk ? 'Swaying: get out of the lane in front of it!' : b.hop ? 'Fluttering after you!' : b.phase === 2 ? 'It strikes twice now' : 'Watching, still as a stick'),
    toad: (b) => (b.held ? '★ AN ANT IS IN ITS MOUTH: BITE IT, NOW! ★' : b.leap ? 'LEAPING!' : b.atk && b.atk.kind === 'lane' ? 'Tongue: get out of the thin lane!' : b.atk ? 'About to leap: get out of the ring!' : b.puffT > 0 ? 'Puffed up: bites do half' : b.phase === 2 ? 'Furious: two tongues at a time' : 'Bite it from behind: it only looks ahead'),
    hollow: (b) => (b.mode === 'idle' ? 'Silent in the hedge: only a muster of four colonies dares it' : (b.guards || 0) >= 6 ? `Shielded by ${b.guards} infected: cut them down first!` : b.atk ? 'Spores gathering: get out of the ring!' : '★ THE HEART IS OPEN: STRIKE IT! ★'), // build 56
    crow: (b) => (b.carry ? '★ HE HAS AN ANT: GET THE BOTTLE CAP UNDER HIM! ★' : b.air && b.mode === 'fight' ? (b.atk ? 'Diving to snatch: move off the ring!' : `Circling out of reach: carry the bottle cap under him${b.loot ? ` (he has ${b.loot} of your glowrock)` : ''}`) : b.mode === 'idle' ? 'Strutting by his roost: only a muster of three colonies brings him to fight' : b.pinned ? '★ PINNED: HE CAN’T FLY! ★' : `★ DOWN: SWARM HIM! ★ ${Math.max(0, Math.ceil(b.groundT || 0))}s`), // build 55
    blind: (b) => (b.mode === 'idle' ? 'Something huge sleeps under the Sinkhole: only the Supercolony, mustered five colonies strong, can wake it' : b.under ? (b.atk ? 'The ground heaves: get out of the ring!' : 'Under the earth: watch the ridge of dirt') : b.atk ? 'Claws raised: get out of the lane!' : `★ IT’S UP: BITE IT! ★ ${Math.max(0, Math.ceil(b.upT || 0))}s`), // build 58
    hornets: (b) => (b.mode === 'idle' ? 'Quiet in her paper nest: only a muster of four colonies at the Oak’s foot wakes her' : b.dive ? 'A hornet dives: the ant it picked is about to be knocked off!' : b.phase === 2 ? 'Raging: her swarm sweeps the bark. Hold the top a dozen strong!' : P().climb ? (P().ant && P().ant.climb >= SIM.CROWN - 40 ? '★ AT HER NEST: BITE! ★' : 'Climbing…') : 'Climb the trunk: only ants at her nest can bite her'), // build 57
    duke: (b) => (b.belly ? `★ ${b.belly.ids.length} ANT${b.belly.ids.length === 1 ? '' : 'S'} IN HIS GULLET: BITE HIM HARD, NOW! ★` : b.under ? 'Dived: watch where the water stirs!' : b.pinned ? '★ PINNED: HE CAN’T DIVE! ★' : b.atk && b.atk.kind === 'grab' ? 'About to gulp: get out of the ring!' : b.atk ? 'Tongue: get out of the lane!' : b.mode === 'idle' ? 'Lazing in the ditch: only a muster of three colonies rouses him' : b.phase === 2 ? 'Furious: gulps faster, dives more' : 'Thirty ants on him pin him'), // build 54
    robin: (b) => (b.pinned ? '★ PINNED BY THE FEET: BITE NOW! ★' : b.swoop ? 'SWOOPING!' : b.air ? (b.atk ? 'Diving: get out of the lane!' : 'Circling overhead, out of reach') : b.atk && b.atk.what === 'peck' ? 'Pecking at the red dot: move!' : b.atk ? 'Wings up: get out of the ring!' : b.phase === 2 ? 'It will take off again: pin it!' : 'Hopping after your ants'),
  };
  let bannerSeen = 0, introSeen = 0, downSeen = 0, bannerTimer = null;
  const bossbar = $('bossbar'), banner = $('banner');
  banner.addEventListener('click', () => banner.classList.add('hidden'));
  function showBanner(kind, icon, title, line, sub) {
    banner.className = 'b-' + kind; banner.innerHTML = `<div class="bi">${icon}</div><div class="bt">${title}</div>${sub ? `<div class="bsub">${sub}</div>` : ''}<div class="bl">${line}</div>`;
    void banner.offsetWidth; banner.classList.add('on');
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => banner.classList.add('hidden'), kind === 'boss' ? 8000 : 6500);
  }
  function bossUi(s) {
    const B = s.bosses || {}, pa = P().ant, fx = pa && !P().inNest ? pa.x : (s.world.ex + 0.5) * T, fy = pa && !P().inNest ? pa.y : (s.world.ey + 0.5) * T;
    // (Build 78: a boss's name and how to beat it land in its introduction, ui/bossIntro.js, when the fight's near; approaching it, a line in the feed.)
    if (s.bossIntro && s.bossIntro.t !== introSeen) introSeen = s.bossIntro.t;
    // Build 39: a zone taken; and once all 13 are, the end of Phase 1.
    if (s.zoneTaken && s.zoneTaken.t !== app.zoneSeen) { app.zoneSeen = s.zoneTaken.t; const Z = SIM.ZONES.find((z) => z.key === s.zoneTaken.key); if (Z) showBanner('win', '★', `Zone taken: ${Z.name}`, `${s.zoneTaken.n} of ${SIM.ZONES.length} zones. Open the map to see what’s left.`); }
    if (s.phase1 && !s.seen.phase1Shown) { s.seen.phase1Shown = true; showPhase1(s); }
    if (s.phase2 && !s.seen.phase2Shown) { s.seen.phase2Shown = true; showPhase2(s); } // build 58
    if (s.takeoverReady && !s.seen.takeoverSaid) { s.seen.takeoverSaid = true; showBanner('gift', '🟢', 'The glow is yours', 'Old Blind is dead, and the seam it guarded is open to you. One evolution is left: the Takeover (Evolve, Great evolutions). The house is waiting.', 'The yard, to its very edges'); }
    if (s.bossDown && s.bossDown.t !== downSeen) { downSeen = s.bossDown.t; const D = SIM.BOSSES[s.bossDown.key], Tr = SIM.TROPHY[D.trophy]; showBanner('win', '🏆', `${D.name} ${D.flees ? "flies off for good" : "is dead"}!`, `${Tr.name}: ${Tr.fx}. +4 🧬 and its chitin.`, 'Victory'); }
    if (s.banner && s.banner.t !== bannerSeen) { bannerSeen = s.banner.t; showBanner(s.banner.kind, s.banner.icon, s.banner.title, s.banner.line); }
    let pick = null, pd = 34 * T;
    for (const k in B) { const b = B[k]; if (b.dead || b.mode !== 'fight') continue; const d = Math.hypot(b.x - fx, b.y - fy); if (d < pd) { pd = d; pick = b; } }
    const champ = s.event && s.event.key === 'warparty' ? s.ants.find((a) => a.champion && a.state !== 'dead') : null;
    if (!pick && champ && Math.hypot(champ.x - fx, champ.y - fy) < 40 * T) {
      bossbar.classList.remove('hidden', 'p2'); bossbar.querySelector('.bn').innerHTML = `<b>${champ.name}</b><i>Champion of the pavement ants</i>`;
      bossbar.querySelector('.bf').style.width = Math.max(0, (champ.hp / (champ.maxHp || 45)) * 100) + '%'; bossbar.querySelector('.bp').style.display = 'none';
      bossbar.querySelector('.bs').textContent = 'Kill the champion and the war party breaks'; return;
    }
    if (!pick) { bossbar.classList.add('hidden'); return; }
    const D = SIM.BOSSES[pick.key], st = (BOSS_STATUS[pick.key] || (() => ''))(pick);
    bossbar.classList.remove('hidden'); bossbar.classList.toggle('p2', pick.phase === 2); bossbar.classList.toggle('open', /NOW/.test(st));
    bossbar.querySelector('.bn').innerHTML = `<b>${D.name}</b><i>${D.title}</i>`;
    bossbar.querySelector('.bf').style.width = Math.max(0, (pick.hp / pick.maxHp) * 100) + '%';
    const bp = bossbar.querySelector('.bp'); bp.style.display = ''; bp.style.left = D.phase2 * 100 + '%';
    bossbar.querySelector('.bs').textContent = st;
  }
  function update() {
    const s = app.s, c = s.colony;
    bossUi(s);
    const st = SIM.stats(s);
    const cap = SIM.queenCap(s.queen.level, s), nAnts = SIM.antCount(s);
    // One compact row of chips; each says what it is when touched or hovered.
    const chip = (icon, val, tip, warn) => `<span class="chip${warn ? ' warn' : ''}" data-tip="${tip}">${icon}${val}</span>`, seen = (k) => SIM.resSeen(s, k);
    const statsHtml = chip('🌾', `${Math.floor(c.store)}<i>/${c.cap}</i>`, `Food ${Math.floor(c.store)} of ${c.cap}`, c.store < 3)
      + chip('💧', `${Math.floor(c.water)}<i>/${c.waterCap}</i>`, `Water ${Math.floor(c.water)} of ${c.waterCap}. Each egg costs 1`, c.water < 2)
      // Build 62: a material shows once the colony has come across it, or needs it (SIM.resSeen).
      + (seen('protein') ? chip('🥩', Math.floor(c.protein), 'Protein: for soldiers and the queen', c.pstarve > 0) : '')
      + (seen('grit') ? chip('🪨', Math.floor(c.grit), 'Stone: for rooms and the queen') : '')
      + (seen('sugar') ? chip('🍯', Math.floor(c.sugar), 'Sugar: from honeydew and sweet treats. For the queen’s later levels, nurses and evolutions') : '')
      + (seen('chitin') ? chip('🪲', Math.floor(c.chitin), 'Chitin: from dead bugs, beetle shells and boss kills. For tough bodies and fighters') : '')
      + (seen('wood') ? chip('🪵', Math.floor(c.wood || 0), 'Wood: twigs and bark. For the queen’s last level and rooms’ level III') : '')
      + (seen('glow') ? chip('🟢', c.glow || 0, 'Glowrock: rare and warm, from the bedrock, the last guardians and the Quarry. The great evolutions need it') : '')
      + (SIM.roomCount(s, 'fungus') ? chip('🍃', Math.floor(c.fungus || 0), 'Leaf in the fungus garden: it grows into food') : '')
      + chip('🐜', `${nAnts}<i>/${cap}</i>`, `Ants ${nAnts} (${st.out} out). The queen holds ${cap}`)
      + daughterChip(s, chip)
      + (s.muster ? chip('⚑', `${s.muster.arrived || 0}/${s.muster.sent}`, 'A muster is out (tap the 🏕 chip to send it home)') : '')
      + (s.wild && s.wild.stirred ? chip('🌑', '', 'The yard’s edges are wild: scent fades fast there, hazards strike harder, green seams burn') : '')
      + (c.genesTotal ? chip('🧬', c.genes, 'Genes: tap to evolve').replace('<span class="chip', '<span data-genes="1" class="chip') : '')
      + (s.queen.placed && s.queen.hp < 99.5 ? chip('👑', Math.ceil(s.queen.hp), 'Your queen’s health', true) : '')
      + (s.rival.queenAlive && s.rival.qhp < 999 ? chip('⚔', Math.ceil(s.rival.qhp / 10) + '%', 'The rival queen’s health') : '')
      + dayChip(s, chip)
      + (s.rain.on ? chip('🌧', '', 'Raining: trails wash out') : '')
      + (s.repairs.length ? chip('⚠', s.repairs.length, 'Cave-ins to repair', true) : '')
      + eventChip(s, chip)
      + `<button class="more" data-tip="Colony details" aria-label="Colony details">⋯</button>`;
    if (el.stats.dataset.html !== statsHtml) { el.stats.dataset.html = statsHtml; el.stats.innerHTML = statsHtml; }
    updateClock(s); updateDefend(s); updateBattle(s);
    { const m = P().msg || ''; if (m && m !== app.feedLast) pushFeed(m); app.feedLast = m; }
    // Build 68: the mower, as a word in the middle of the screen when it starts (it was a notice at the side).
    if (P().mowerAt && P().mowerAt !== app.mowerSeen) { app.mowerSeen = P().mowerAt; if (P().ant && !P().inNest) shout('⚠', 'Mower!', 'It sweeps the Lawn in a few seconds. Get off the grass.', 'hard'); }
    app.statsLine = `🐜 ${nAnts}/${cap} (${st.out} out) · rival ${st.rival} · +${st.income.toFixed(0)} −${st.upkeep.toFixed(0)} food/min · ${app.fps} fps`;
    const a0 = P().ant;
    const it = introText();
    const istep = introStep() >= 0 ? INTRO[introStep()] : null;
    if (it) { const want = istep.btn ? `${it} <button class="next" id="intronext">${istep.btn}</button>` : istep.skip ? `${it} <button class="next skip" id="introskip">Skip tips</button>` : it; if (el.msg.innerHTML !== want) el.msg.innerHTML = want; }
    else el.msg.textContent = hint();
    // Colour by kind (build 15): red for danger, green for good news, gold for something new.
    el.msg.dataset.kind = it ? 'tip' : noticeKind(el.msg.textContent);
    pulseFor(el.msg.textContent);
    // Crossing into another part of the yard: name it (and describe it the first time).
    if (a0 && !P().inNest) { const ai = SIM.areaOf(s, a0.tx, a0.ty); if (ai !== app.lastArea) { if (app.lastArea != null) { const A = SIM.AREAS[ai]; const first = !s.seen['area' + ai]; s.seen['area' + ai] = true; app.areaBanner = { text: first ? `${A.name}. ${A.blurb}` : A.name, until: performance.now() + (first ? 6000 : 2500) }; } app.lastArea = ai; } }
    el.hungerBar.style.width = Math.max(0, P().hunger) + '%';
    // Health (build 14): a red bar, a red rim when you're hit, a slow pulse when low,
    // and a dark one when you die.
    const pa = P().ant, hpMax = pa ? Math.max(SIM.youHp(s), SIM.maxHp(s, pa)) : 1, hp = pa ? Math.max(0, pa.hp) / hpMax : 0;
    $('hpbar').style.width = hp * 100 + '%'; $('hplag').style.width = hp * 100 + '%'; // (the lag follows late: CSS)
    // Build 69: the values beside the bars.
    { const hv = pa ? `${Math.ceil(Math.max(0, pa.hp))} / ${Math.round(hpMax)}` : '–', uv = pa ? `${Math.round(Math.max(0, P().hunger))}%` : '–';
      if ($('hpv').textContent !== hv) $('hpv').textContent = hv; if ($('huv').textContent !== uv) $('huv').textContent = uv; }
    const low = pa && hp < 0.4, hurt = $('hurt');
    $('hpbar').closest('.vital').classList.toggle('low', !!low);
    el.hungerBar.closest('.vital').classList.toggle('low', !!pa && P().hunger < 30);
    // Build 27: your duel's dice, by your health bar, for a second and a half after each swing.
    let dEl = $('duel'); if (!dEl) { dEl = document.createElement('div'); dEl.id = 'duel'; $('vitals').after(dEl); }
    const D = P().duel, live = D && s.t - D.t < 1.5;
    dEl.classList.toggle('on', !!live);
    if (live) { const sg = (m) => (m >= 0 ? '+' : '−') + Math.abs(m), W = { crit: 'CRIT!', hard: 'hard hit!', hit: 'hit', lock: 'locked!', miss: D.you ? 'miss' : 'blocked' }[D.kind];
      const txt = D.you ? `🎲 You ${D.ra}${sg(D.ma)} vs ${D.foe} ${D.rd}${sg(D.md)}: ${W}` : `🎲 ${D.foe} ${D.ra}${sg(D.ma)} vs you ${D.rd}${sg(D.md)}: ${W}`;
      if (dEl.textContent !== txt) dEl.textContent = txt; dEl.dataset.kind = (D.you ? 'y-' : 't-') + D.kind; }
    if (P().hit && P().hit !== app.lastHit) { app.lastHit = P().hit; hurt.classList.add('on'); setTimeout(() => hurt.classList.remove('on'), 160); sfx.play('bonk'); }
    if (P().died && P().died !== app.lastDied) { app.lastDied = P().died; hurt.classList.add('dead'); setTimeout(() => hurt.classList.remove('dead'), 1600); }
    hurt.classList.toggle('low', !!low);
    // Build 68: warnings you can't miss (Mark: "too often you die without knowing"). Low health: a heartbeat,
    // in time with the red edge, faster near the end. Hungry: your stomach growls and the hunger bar shakes,
    // and a word in the middle of the screen the first time it gets low, and again when it's nearly empty.
    { const now = performance.now(), alive = pa && pa.state !== 'dead' && !app.titleOpen, hu = P().hunger;
      // Build 69: the heartbeat (and the strong red edge) only while you're in danger: hurt in the last eight
      // seconds, or starving. Healing at home is quiet, with a faint edge.
      const danger = alive && low && (s.t - (P().hit || -99) < 8 || P().starving);
      hurt.classList.toggle('crit', !!danger && hp < 0.2); hurt.classList.toggle('calm', !!low && !danger);
      if (danger && now > (app.beatAt || 0)) { app.beatAt = now + (hp < 0.2 ? 700 : 1100); sfx.play('heartbeat'); }
      const hungry = alive && hu < 30;
      if (hungry && now > (app.growlAt || 0)) { app.growlAt = now + (hu < 12 ? 4000 : 8000); sfx.play('growl'); const v = el.hungerBar.closest('.vital'); v.classList.remove('growl'); void v.offsetWidth; v.classList.add('growl'); }
      const stage = !alive ? app.hungerStage || 0 : hu < 12 ? 2 : hu < 30 ? 1 : 0;
      if (stage > (app.hungerStage || 0)) shout(stage === 2 ? '🍖' : '🍖', stage === 2 ? 'Starving!' : 'Hungry', 'Eat at the nest or a finished outpost, or stand beside a forager carrying food.', stage === 2 ? 'hard' : 'warn');
      app.hungerStage = stage; }
    el.hungerBar.style.backgroundColor = P().hunger < 35 ? '#e4524a' : ''; // (build 70: the colour only, so the gloss stays; '' is the theme's)
    const lbl = SIM.actionLabel(s) || 'Pick up';
    const lift = /^Lift (\d+\/\d+)/.exec(lbl);
    setIcon(el.act, /^(Drop|Set down)/.test(lbl) ? 'drop' : 'pick', lbl, lift ? lift[1] : '');
    el.act.disabled = !SIM.actionLabel(s); el.act.classList.toggle('hidden', el.act.disabled); // build 62: buttons show only when they'd work
    setIcon(el.release, 'release', st.followers ? `Release ${st.followers}` : 'Release', st.followers || '');
    // Recruit shows your crew against the cap (build 15), when it isn't being held.
    if (!app.recruiting) { const capN = SIM.crewCap(s); setIcon(el.recruit, 'recruit', `Recruit (hold for more): crew ${st.followers} of ${capN}. They follow you up to 16 tiles away. Point at an enemy to send them at it.`, st.followers ? `${st.followers}/${capN}` : ''); }
    el.release.disabled = !st.followers; el.release.classList.toggle('hidden', !st.followers);
    el.mark.classList.toggle('on', !!P().mark);
    // Outpost: once Waypoints is evolved, while you're out in the yard.
    const showOut = SIM.has(s, 'waypoints') && P().ant && !P().inNest;
    el.outpost.classList.toggle('hidden', !showOut);
    { const n = SIM.crewSize(s), held = SIM.heldCount(s), outside = P().ant && !P().inNest;
      el.hold.classList.toggle('hidden', !(outside && n > 0)); el.split.classList.toggle('hidden', !(outside && n >= 2)); el.follow.classList.toggle('hidden', !(outside && held > 0));
      if (outside && n > 0) setIcon(el.hold, 'hold', `Hold: your crew of ${n} stands guard here, ${SIM.HOLD_R} tiles round. Right-click the ground to send them there instead.`);
      if (outside && n >= 2) setIcon(el.split, 'split', `Split: ${Math.ceil(n / 2)} hold here, ${Math.floor(n / 2)} stay with you`);
      if (outside && held > 0) setIcon(el.follow, 'follow', `Follow: call your ${held} holding ant${held === 1 ? '' : 's'} back to you`, held); }
    const rt = SIM.raidTarget(s); el.raid.classList.toggle('hidden', !rt || SIM.crewSize(s) < SIM.RAID.minCrew);
    if (rt) { const n = SIM.crewSize(s); setIcon(el.raid, 'raid', n >= SIM.RAID.minCrew ? `Raid the ${SIM.RIVALS[rt.team - 1].name} with your crew of ${n}` : `Raid: recruit a crew first (${n} of ${SIM.RAID.minCrew})`); el.raid.classList.toggle('dim', n < SIM.RAID.minCrew); }
    renderRaidCard();
    { const outside = P().ant && !P().inNest && app.view === 'surface', learnedAny = SIM.ABILITY_KEYS.some((k) => !SIM.ABILITIES[k].evo || s.colony.evo[SIM.ABILITIES[k].evo]); el.skills.classList.toggle('hidden', !outside || !learnedAny); // build 62: an ability shows once learned
      if (outside) for (const b of el.skills.querySelectorAll('[data-skill]')) { const k = b.dataset.skill, A = SIM.ABILITIES[k], left = Math.max(0, ((P().cds || {})[k] || 0) - s.t);
        const learned = !A.evo || s.colony.evo[A.evo], L = SIM.abil(s, k); b.classList.toggle('locked', !learned); b.classList.toggle('hidden', !learned); b.classList.toggle('lv2', L.level === 2); const ic = b.querySelector('.ic'), want = learned ? A.icon : '🔒'; if (ic.textContent !== want) ic.textContent = want; b.dataset.tip = learned ? `${A.name}${L.level === 2 ? ' II' : ''} (key ${SIM.ABILITY_KEYS.indexOf(k) + 1}): ${A.line}${L.level === 2 ? ' Level II: ' + EVO_BY[SIM.ABILITY_II[k].evo].fx.replace(/^\S+ [^:]+: /, '') + '.' : ` (Level II: evolve ${EVO_BY[SIM.ABILITY_II[k].evo].name}.)`} Cooldown ${L.cd} s.` : `${A.name}: evolve ${EVO_BY[A.evo].name} to learn it. ${A.line}`;
        const pct = left > 0 ? Math.round((left / L.cd) * 100) : 0; const cd = b.querySelector('.cd'); if (cd.dataset.p !== String(pct)) { cd.dataset.p = String(pct); cd.style.height = pct + '%'; }
        const secs = left > 0 ? String(Math.ceil(left)) : ''; const se = b.querySelector('.secs'); if (se.textContent !== secs) se.textContent = secs; b.classList.toggle('ready', !left && learned); } }
    if (showOut) { const why = SIM.outpostLock(s); setIcon(el.outpost, 'outpost', 'Raise an outpost here (10 stone)'); el.outpost.classList.toggle('hidden', !!why); }
    const a = P().ant;
    const nearHome = a && !P().inNest && Math.hypot(a.tx - s.world.ex, a.ty - s.world.ey) < 4;
    const nearD = a && !P().inNest && (s.daughters || []).find((d) => d.state === 'ready' && Math.hypot(a.tx - d.ex, a.ty - d.ey) < 4); /* build 50 */
    const climbOk = a && !P().inNest && !P().climb && !SIM.climbLock(s), climbing = !!P().climb; /* build 57: the Oak */
    el.enter.classList.toggle('hidden', !nearHome && !nearD && !climbOk && !climbing);
    const enterMode = climbing ? 'down' : climbOk && !nearHome && !nearD ? 'climb' : 'enter';
    if (el.enter.dataset.mode !== enterMode) { el.enter.dataset.mode = enterMode; setIcon(el.enter, enterMode === 'down' ? 'climbdown' : enterMode === 'climb' ? 'climb' : 'enter', enterMode === 'down' ? 'Climb down' : enterMode === 'climb' ? 'Climb the Oak' : 'Enter nest'); }
    app.nearDaughter = nearD && !nearHome ? nearD.key : null;
    el.barS.classList.toggle('hidden', app.view !== 'surface');
    el.barN.classList.toggle('hidden', app.view !== 'nest');
    el.buildNest.classList.toggle('hidden', s.phase !== 'dig');
    el.buildNest.disabled = s.queen.y < 2; if (s.phase === 'dig') el.buildNest.classList.toggle('hidden', el.buildNest.disabled);
    el.queen.classList.toggle('hidden', s.phase === 'dig');
    el.level.classList.toggle('hidden', s.phase === 'dig');
    el.exitNest.classList.toggle('hidden', !(a && P().inNest));
    // Build 62: the top buttons appear as they come to mean something, and stay once they have.
    { const on = app.shownBtns || (app.shownBtns = {}), mine = s.ants.some((o) => !o.team && !o.isPlayer && o.state !== 'dead');
      if (s.queen.placed) on.view = on.map = true;
      if (c.genesTotal > 0) on.evolve = true;
      if (mine) on.jobs = true;
      el.view.classList.toggle('hidden', !on.view); el.map.classList.toggle('hidden', !on.map); el.evolve.classList.toggle('hidden', !on.evolve); el.jobs.classList.toggle('hidden', !on.jobs); }
    setIcon(el.level, app.placing ? 'cancel' : 'build', app.placing ? 'Cancel' : 'Build rooms');
    el.level.classList.toggle('on', !!app.placing);
    if (nAnts >= cap && s.queen.placed) showExplainer('cap');
    if (s.seen.nest && !s.seen.soil && SIM.dugCount(s) > 12) showExplainer('soil');
    setIcon(el.view, app.view === 'nest' ? 'surface' : 'nest', app.view === 'nest' ? 'Surface' : 'Nest');
    // A chime for each Gene earned and each new Elite.
    if (app.lastGenes != null && c.genesTotal > app.lastGenes) sfx.play('genes');
    app.lastGenes = c.genesTotal;
    const named = c.named; if (app.lastNamed != null && named > app.lastNamed) sfx.play('rankUp'); app.lastNamed = named;
    // Your ant died and you have named ants: offer them as your next body.
    if (P().ant) app.rebirthAsked = false;
    else if (P().pending && P().died && !app.rebirthAsked && !app.menu && s.queen.placed) { app.rebirthAsked = true; openMenu('reborn'); app.paused = true; }
    evo.update();
    if (app.menu === 'colony') renderColony();
    if (app.menu) renderSheet();
  }

  // ---------------------------------------------------------- wiring
  $('help').addEventListener('click', () => openHelp());
  // The map button opens the photo map; its "Whole yard" button opens the plan.
  const mapView = new MapView(app, () => openMap());
  el.map.addEventListener('click', () => { if (mapView.isOpen) mapView.close(); else { closeMenu(); mapView.open(); } });
  el.stats.addEventListener('click', (e) => { if (e.target.closest('.more')) { if (app.menu === 'colony') closeMenu(); else openColony(); } if (e.target.closest('[data-genes]')) openEvo('bodies'); if (e.target.closest('[data-colonies]')) { if (app.menu === 'daughters') closeMenu(); else openMenu('daughters'); } });
  el.msg.addEventListener('click', (e) => { if (e.target && e.target.id === 'intronext') introAdvance(); if (e.target && e.target.id === 'introskip') { const s = app.s; s.seen.intro = 'done'; s.seen.dig = s.seen.nest = s.seen.surface = true; } });
  el.sheet.addEventListener('click', (e) => {
    const s = app.s;
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.close) { closeMenu(); return; }
    if (b.dataset.title) { closeMenu(); app.openTitle(); return; }
    if (b.dataset.stress && DEBUG) { closeMenu(); SIM.stress(s, 200); flash('+200 foragers spawned for a frame-rate test.', /^\+200/, 4000); return; }
    if (b.dataset.reset) { confirmSheet('Start over? This clears the saved colony.', 'Start over', () => app.reset()); return; }
    if (b.dataset.region) { app.mapPick = +b.dataset.region; renderMap(); return; }
    if (b.dataset.raid) { if (SIM.startRaid(s, b.dataset.raid)) { closeMenu(); sfx.play('raid'); } else flash('Raid: ' + SIM.raidLock(s, b.dataset.raid) + '.', /^Raid:/, 2600); return; }
    if (b.dataset.swarm) { if (SIM.callSwarm(s)) { closeMenu(); sfx.play('evolve'); } else renderSheet(); return; }
    if (b.dataset.order) { const [k, o] = b.dataset.order.split(':'); SIM.setOrder(s, k, o); renderSheet(); return; }
    if (b.dataset.unmuster) { SIM.endMuster(s); renderSheet(); return; }
    if (b.dataset.travel) { goTunnel(b.dataset.travel === 'home' ? null : b.dataset.travel); return; }
    if (b.dataset.droom) { const [dk, rk] = b.dataset.droom.split(':'); if (SIM.buildDRoom(s, dk, rk)) sfx.play('roomPlaced'); else flash(SIM.DROOMS[rk].name + ': ' + SIM.dRoomLock(s, dk, rk) + '.', /:/, 2600); renderSheet(); return; }
    if (b.dataset.egg) { SIM.queueEgg(s, b.dataset.egg); renderSheet(); return; }
    if (b.dataset.roomup) { SIM.upgradeRoom(s, b.dataset.roomup); renderSheet(); return; }
    if (b.dataset.passages) { SIM.buyPassages(s); renderSheet(); return; }
    if (b.dataset.up) { SIM.upgradeQueen(s); renderSheet(); return; }
    if (b.dataset.forage) { SIM.upgradeForage(s); renderSheet(); return; }
    if (b.dataset.grow) { openEvo(b.dataset.grow); return; }
    if (b.dataset.helptab) { openHelp(+b.dataset.helptab); return; }
    if (b.dataset.retips) { tipsSeen = {}; try { localStorage.removeItem(TIPS_KEY); } catch (e) { /* blocked */ } for (const k in EXPL) delete s.seen[k]; flash('Tips will show again.', /^Tips will/, 2500); return; }
    if (b.dataset.upc) { const [k, pk] = b.dataset.upc.split(':'); if (SIM.upgradeCaste(s, k, pk || undefined)) sfx.play('evolve'); renderSheet(); return; }
    if (b.dataset.doc) { const [k, slot, pk] = b.dataset.doc.split(':'); SIM.setDoctrine(s, k, +slot, pk); renderSheet(); return; }
    if (b.dataset.qt) { const [lv, k] = b.dataset.qt.split(':'); SIM.pickQueenTrait(s, +lv, k); renderSheet(); return; }
    if (b.dataset.possess) { SIM.possess(s, +b.dataset.possess); closeMenu(); return; }
    if (b.dataset.wait) { app.rebirthAsked = true; closeMenu(); return; }
    if (b.dataset.rebirth) { P().rebirth = b.dataset.rebirth; const q = s.colony.eggQueue, i = q.indexOf('forager'); if (i >= 0 && !s.colony.eggs.length) q[i] = b.dataset.rebirth; app.rebirthAsked = true; closeMenu(); return; }
    if (b.dataset.jobfirst) { const [k, d] = b.dataset.jobfirst.split(':'); SIM.setJobFirst(s, k, d); renderSheet(); return; }
    if (b.dataset.doorguard) { SIM.setDoorGuard(s, SIM.doorGuardWanted(s) + Number(b.dataset.doorguard)); renderSheet(); return; }
    if (b.dataset.jobtoggle) { const [k, d] = b.dataset.jobtoggle.split(':'); SIM.toggleJob(s, k, d); renderSheet(); return; }
    if (b.dataset.cleardigs) { const n = SIM.cancelBuilds(s); s.nest.digOrders = s.nest.digOrders.filter((o) => o.plan); s.nest.fillOrders.length = 0; /* build 79: a growing room's digs stay (they're all that's left flagged) */ if (n) flash(`${n} room${n === 1 ? '' : 's'} cancelled, cost refunded (half if building had begun).`, /cancelled/, 3000); renderSheet(); return; }
    if (b.dataset.breach) { if (SIM.startBreach(s, b.dataset.breach)) { sfx.play('evolve'); closeMenu(); app.view = 'nest'; } else renderSheet(); return; }
    if (b.dataset.place) { app.placing = { kind: 'room', key: b.dataset.place }; closeMenu(); app.view = 'nest'; return; }
    if (b.dataset.tool) { app.placing = { kind: b.dataset.tool }; closeMenu(); app.view = 'nest'; return; }
    if (b.dataset.confirm) { const fn = app.confirmAction; app.confirmAction = null; closeMenu(); if (b.dataset.confirm === 'yes' && fn) fn(); }
  });
  el.view.addEventListener('click', () => { app.view = app.view === 'nest' ? 'surface' : 'nest'; closeMenu(); });
  el.act.addEventListener('click', () => SIM.doAction(app.s));
  el.release.addEventListener('click', () => SIM.release(app.s));
  el.hold.addEventListener('click', () => { const a = P().ant; if (a) SIM.crewHold(app.s, a.x, a.y); });
  el.split.addEventListener('click', () => { const a = P().ant; if (a) SIM.crewHold(app.s, a.x, a.y, true); });
  el.follow.addEventListener('click', () => SIM.crewFollow(app.s));
  el.raid.addEventListener('click', () => { if (app.menu === 'raid') closeMenu(); else openMenu('raid'); });
  el.raidCard.addEventListener('click', (e) => { if (e.target.closest('[data-pull]')) SIM.pullOut(app.s); });
  el.outpost.addEventListener('click', () => { const why = SIM.outpostLock(app.s); if (why) flash('Outpost: ' + why + '.', /^Outpost:/, 2600); else if (SIM.placeOutpost(app.s)) sfx.play('roomPlaced'); });
  el.mark.addEventListener('click', () => { P().mark = !P().mark; if (P().mark) app.s.seen.marked = true; });
  el.enter.addEventListener('click', () => {
    const s = app.s, a = P().ant;
    if (!a) return;
    if (el.enter.dataset.mode === 'down') { SIM.climbDown(s); return; } // build 57
    if (el.enter.dataset.mode === 'climb') { if (SIM.climb(s)) sfx.play('pickup'); return; }
    P().enterReq = true;
    const d = app.nearDaughter && (s.daughters || []).find((q) => q.key === app.nearDaughter); /* build 50: her door */
    P().enterKey = d ? d.key : null;
    P().tx = ((d ? d.ex : s.world.ex) + 0.5) * T;
    P().ty = ((d ? d.ey : s.world.ey) + 0.5) * T;
    P().holding = false;
  });
  el.buildNest.addEventListener('click', () => { if (SIM.buildNest(app.s)) closeMenu(); });
  el.queen.addEventListener('click', () => openMenu(P().inNest && P().nestKey ? 'daughters' : 'egg'));
  // The Evolution window (build 14), opened by Evolve and the 🧬 chip.
  const evo = new EvolveView(app, {
    goals: () => growGoals(app.s, app.s.colony),
    you: () => growAnts(app.s, app.s.colony, ['you']),
    ants: () => growAnts(app.s, app.s.colony),
    ranks: () => growRanks(app.s, app.s.colony),
  });
  const openEvo = (page) => { closeMenu(); if (mapView.isOpen) mapView.close(); evo.open(page); };
  el.evolve.addEventListener('click', () => (evo.isOpen ? evo.close() : openEvo()));
  el.jobs.addEventListener('click', () => (app.menu === 'jobs' ? closeMenu() : openMenu('jobs')));
  el.level.addEventListener('click', () => { if (app.placing) app.placing = null; else openMenu(P().inNest && P().nestKey ? 'daughters' : 'catalog'); });
  el.exitNest.addEventListener('click', () => { P().ntx = SHAFT; P().nty = 0; P().exiting = true; });

  let recN = 0, recTimer = null;
  el.recruit.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!P().ant || P().inNest) return;
    recN = 1; app.recruiting = true;
    setIcon(el.recruit, 'recruit', 'Recruit 1', 1);
    recTimer = setInterval(() => { if (recN < SIM.crewCap(app.s)) { recN++; setIcon(el.recruit, 'recruit', 'Recruit ' + recN, recN); } }, 140);
  });
  const recEnd = () => {
    if (!recTimer) return;
    clearInterval(recTimer);
    recTimer = null;
    const got = SIM.recruit(app.s, recN); app.recruiting = false;
    setIcon(el.recruit, 'recruit', 'Recruit (hold for more)');
    if (got < recN) flash(got ? `${got} ants answered. Recruit near the nest or near other ants.` : 'No ants in range. Walk back toward the nest and try again.', /answered|in range/, 3000);
  };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => el.recruit.addEventListener(t, recEnd));
  // Build 69: the dock's hotkeys. A key presses its button when the button is showing and usable; holding R
  // recruits like holding the button. The dock in use is the yard's or the nest's.
  const keyBtn = (k) => { const dock = P().inNest ? $('barn') : $('bar'); if (!dock || dock.classList.contains('hidden')) return null;
    for (const b of dock.querySelectorAll('button.ico')) if (HOTKEY[b.id] === k && !b.disabled && !b.classList.contains('hidden') && b.offsetParent) return b; return null; };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || app.titleOpen || evo.isOpen || mapView.isOpen || /input|textarea/i.test((e.target && e.target.tagName) || '')) return;
    const k = e.key.length === 1 ? e.key.toUpperCase() : '', b = k && keyBtn(k); if (!b) return;
    e.preventDefault(); if (e.repeat) return;
    if (b === el.recruit) { el.recruit.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return; }
    b.classList.add('keyed'); setTimeout(() => b.classList.remove('keyed'), 140); b.click();
  });
  window.addEventListener('keyup', (e) => { if (e.key.toUpperCase() === 'R') recEnd(); });
  // Build 71: Defend (Mark: "a defend button… you have to kind of spam it… a little bit of cooldown"). It
  // shows above the dock while your nest is under attack; each press (or D) calls the next ants home to the
  // door, then it needs a moment (the ring fills) before it rings again.
  const defBtn = document.createElement('button'); defBtn.id = 'defendbtn'; defBtn.className = 'hidden';
  defBtn.innerHTML = '<svg class="cd" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/></svg><span class="sh">🛡</span><b>Defend</b><kbd>D</kbd>';
  defBtn.dataset.tip = 'Defend: call the nearest ants home to fight at the door. Press again for more, every few seconds.';
  document.body.appendChild(defBtn);
  const ringDefend = () => {
    const n = SIM.callDefend(app.s); if (!n) return;
    sfx.play('raid'); defBtn.classList.remove('rang'); void defBtn.offsetWidth; defBtn.classList.add('rang');
    app.s.player.msg = `🛡 ${n} ant${n === 1 ? '' : 's'} answer${n === 1 ? 's' : ''} the call and run for home.`;
  };
  defBtn.addEventListener('click', ringDefend);
  window.addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || app.titleOpen || evo.isOpen || e.key.toUpperCase() !== 'D' || /input|textarea/i.test((e.target && e.target.tagName) || '')) return; if (!defBtn.classList.contains('hidden')) { e.preventDefault(); ringDefend(); } });
  // Build 71: a battle tally under the clock while a fight of four or more is near you: who's left on each
  // side, as two bars. (main.js also eases the camera in a little; app.battle is the signal.)
  const tally = document.createElement('div'); tally.id = 'tally'; tally.className = 'hidden'; tally.innerHTML = '<b class="m"></b><div class="bars"><i class="m"></i><i class="t"></i></div><b class="t"></b>'; document.body.appendChild(tally);
  function updateBattle(s) {
    const me = P().ant, now = performance.now();
    let mine = 0, theirs = 0, duels = 0;
    if (me && !P().inNest && app.view === 'surface' && !app.titleOpen) for (const a of s.ants) {
      if (a.state === 'dead' || a.state === 'in' || a.state === 'away' || a.state === 'build' || a.state === 'nest' || Math.hypot(a.x - me.x, a.y - me.y) > 12 * SIM.T) continue;
      if (a.foeId) duels++; if (a.team) theirs++; else if (a.foeId || a.state === 'fight' || a.follow || a.isPlayer) mine++;
    }
    if (duels >= 4 && theirs) { app.battle = { mine, theirs }; app.battleAt = now; }
    const on = app.battle && now - (app.battleAt || 0) < 3000; tally.classList.toggle('hidden', !on); if (!on) { app.battle = null; return; }
    const B = app.battle, tot = Math.max(1, B.mine + B.theirs);
    tally.querySelector('b.m').textContent = B.mine; tally.querySelector('b.t').textContent = B.theirs;
    tally.querySelector('i.m').style.width = (100 * B.mine / tot).toFixed(0) + '%'; tally.querySelector('i.t').style.width = (100 * B.theirs / tot).toFixed(0) + '%';
  }
  function updateDefend(s) {
    const show = !app.titleOpen && SIM.underAttack(s); defBtn.classList.toggle('hidden', !show); if (!show) return;
    const left = SIM.defendLeft(s), k = left / SIM.DEFEND.cd; defBtn.classList.toggle('cool', left > 0);
    defBtn.querySelector('.cd circle').style.strokeDashoffset = (94.25 * k).toFixed(1);
  }
  $('zoom').addEventListener('click', () => { const z = app.zoomTarget ?? app.zoomMul; app.zoomTarget = z >= 1.5 ? 0.7 : z >= 0.9 ? 1.6 : 1; app.zoomTouchedAt = performance.now(); }); // (build 68: out to 0.7, inside the new limit; 69: eased)

  // In-page confirmation (browser confirm() is blocked in some hosts).
  function confirmSheet(text, yes, fn) {
    app.confirmAction = fn;
    app.menu = 'info';
    el.sheet.classList.remove('hidden');
    el.sheet.dataset.h = '';
    el.sheet.innerHTML = `<div class="row head"><strong>${text}</strong></div><div class="btns"><button data-confirm="no">Keep playing</button><button data-confirm="yes" class="primary">${yes}</button></div>`;
    app.paused = true;
  }

  // The main menu (build 15): a button, and Escape. Escape also closes whatever is open.
  el.menu.addEventListener('click', () => { closeMenu(); if (evo.isOpen) evo.close(); app.openTitle(); });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.body.classList.contains('cine-on')) return;
    if (evo.isOpen) evo.close(); else if (mapView.isOpen) mapView.close(); else if (app.menu) closeMenu(); else if (app.placing) { app.placing = null; app.ghostCell = null; } else if (!app.titleOpen) app.openTitle();
    else if (!e.target.closest?.('input')) { const back = document.querySelector('#title [data-t="back"], #title [data-t="colonies"]'); if (back) back.click(); } // (bug sweep: Escape is Back on the title's pages)
  });
  // A small "Saved ✓" when the game autosaves.
  function saved() { const e = $('saved'); e.classList.add('on'); clearTimeout(saved.t); saved.t = setTimeout(() => e.classList.remove('on'), 1400); }
  return { saved, update, checkExplainers, closeMenu, openMenu, openHelp, flash, confirmSheet, introStep, introText, evo, mapView };
}

