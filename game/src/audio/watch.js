// What makes the game's sounds: each frame, compare the sim with how it was
// last frame and play what changed (a pickup, an egg, a stomp…), plus the
// sim's new events (rain, a raid…). The sim itself knows nothing of sound.
import SIM from '../sim/sim.js';
import { sfx } from './sfx.js';
import { music } from './music.js';

const { T, DROP } = SIM;

export function soundWatch(app, views) {
  // Heard from where it happens: panned and faded by distance from the
  // camera; surface sounds are quieter from inside the nest.
  sfx.ear = (x, y) => {
    const c = views.surface.target, dx = (x - c.x) / T, d = Math.hypot(dx, (y - c.z) / T);
    let gain = Math.max(0, Math.min(1, 1 - (d - 20) / 50));
    if (app.view === 'nest') gain *= 0.35;
    return { gain, pan: Math.max(-0.8, Math.min(0.8, dx / 30)) };
  };
  let p = null;
  const seenStrike = new WeakMap();
  const seenBug = new WeakMap(); // build 16: each small creature's last state
  let duelsNear = 0, battleK = 0, battleHold = 0; // build 77: the battle music's intensity
  let spiderMode = null, sparks = 0, splashes = 0, corpseT = 0, wasBattle = false, spStomp = null;
  const seenBoss = {}; let introT = 0, bannerT = 0, downT = 0; // build 19

  function hear(s, events) {
    const P = s.player, a = P.ant, c = s.colony, w = s.world;
    const now = {
      world: w, ant: a, carry: a ? a.carry : 0, kind: a ? a.kind : null, inNest: P.inNest, mark: !!P.mark, big: !!P.big,
      followers: s.ants.reduce((n, o) => n + (o.follow ? 1 : 0), 0),
      energy: s.queen.energy, placed: s.queen.placed, level: s.queen.level, queue: c.buildQueue.length, rooms: s.nest.rooms.length,
      eggs: c.eggQueue.length + c.eggs.length, hatching: c.eggs.length, ours: s.ants.reduce((n, o) => n + (!o.team && o.state !== 'dead' ? 1 : 0), 0),
      spiderKills: c.kills.spider || 0, catKills: c.kills.caterpillar || 0, spiderBites: c.deaths.spider || 0,
      won: !!s.won, lost: !!s.lost, msg: P.msg,
      menu: app.menu, digs: s.nest.digOrders.length, fills: s.nest.fillOrders.length, repairs: s.repairs.length, dug: s.nest.ver,
      full: SIM.antCount(s) >= SIM.queenCap(s.queen.level, s), store: c.store >= c.cap - 0.5, rain: s.rain.on,
      rivalWar: s.rival.deaths.war || 0, oursWar: c.deaths.rival || 0, antlion: c.deaths.antlion || 0,
      ax: a ? a.x : 0, ay: a ? a.y : 0, bugDead: s.bugDead,
    };
    if (p && p.world === w) {
      const at = a ? { x: a.x, y: a.y } : null;
      // Your ant.
      if (p.ant && !a) sfx.play('die');
      else if (!p.ant && a) sfx.play('hatchYou');
      if (a && p.ant === a) {
        if (!p.carry && now.carry) sfx.play('pickup', P.inNest ? null : at);
        else if (p.carry && !now.carry) { if (P.inNest || Math.hypot(a.x / T - w.ex - 0.5, a.y / T - w.ey - 0.5) < 2.5) sfx.play('deliver', null, p.kind); else sfx.play('drop', at); }
        if (p.inNest !== now.inNest) sfx.play(now.inNest ? 'enter' : 'exit');
      }
      if (now.mark !== p.mark) sfx.play(now.mark ? 'toggleOn' : 'toggleOff');
      if (now.followers > p.followers) sfx.play('recruit', null, now.followers);
      else if (p.followers && !now.followers && a) sfx.play('release');
      if (now.big && !p.big) sfx.play('lift');
      // The colony and the nest.
      if (!now.placed && now.energy < p.energy) sfx.play('queenDig');
      if (now.placed && !p.placed) sfx.play('buildNest');
      if (now.queue > p.queue) sfx.play('roomPlaced');
      else if (now.queue < p.queue && now.rooms >= p.rooms) sfx.play('roomDone');
      if (now.eggs > p.eggs) sfx.play('layEgg');
      if (now.hatching < p.hatching && now.ours > p.ours) sfx.play('hatch');
      if (now.level > p.level) sfx.play('queenUp');
      if (now.spiderKills > p.spiderKills) sfx.play('spiderDie');
      if (now.catKills > p.catKills) sfx.play('catDie');
      if (now.spiderBites > p.spiderBites && s.spider) sfx.play('spiderBite', { x: s.spider.x, y: s.spider.y });
      if (now.won && !p.won) sfx.play('win');
      if (now.lost && !p.lost) sfx.play('lost');
      // Priority 2 and 3 (build 11.6).
      if (now.menu !== p.menu) sfx.play(now.menu ? 'sheetOpen' : 'sheetClose');
      if (a && p.ant === a && !P.inNest && Math.hypot(now.ax - p.ax, now.ay - p.ay) > 0.3) { stepAcc += Math.hypot(now.ax - p.ax, now.ay - p.ay); if (stepAcc > 9) { stepAcc = 0; sfx.play('step'); } }
      if (a && p.ant === a && !p.carry && now.carry && now.kind === 'water') sfx.play('drip');
      if (now.msg !== p.msg && /^Too heavy/.test(now.msg || '')) sfx.play('groan');
      if (now.rivalWar > p.rivalWar || now.oursWar > p.oursWar) sfx.play('bite', at);
      if (now.digs > p.digs) sfx.play('digTick');
      else if (now.digs < p.digs) sfx.play('crumble');
      if (now.fills < p.fills) sfx.play('pat');
      if (now.rooms < p.rooms) sfx.play('crumbleBig');
      if (now.repairs < p.repairs) sfx.play('scrape');
      if (now.full && !p.full) sfx.play('full');
      if (now.store && !p.store) sfx.play('ding');
      if (now.antlion > p.antlion) sfx.play('snap');
      if (p.rain && !now.rain) sfx.play('drips');
      if (now.rain && Math.random() < 0.0015) sfx.play('thunder', null, Math.random() * 0.6);
    }
    // The sim's events this frame.
    for (const e of events) {
      if (e === 'cavein') sfx.play('cavein');
      else if (e === 'starving' || e === 'soldierfood') sfx.play('starving');
      else if (e === 'treat') sfx.play('treat');
      else if (e === 'raid') sfx.play('raid');
      else if (e === 'attack') sfx.play('charge');
      else if (e === 'attackdone') sfx.play('felled');
      else if (e === 'queenhit') sfx.play('queenHit');
      else if (e === 'dew') sfx.play('twinkle');
      else if (e === 'bighaul') sfx.play('cheer');
      else if (e === 'rainsoon') sfx.play('thunder', null, 0.85);
      else if (e === 'rain') setTimeout(() => sfx.play('thunder', null, 0.2), 600);
      else if (e === 'pitfound') sfx.play('crumble'); // build 75: sand trickling into a hidden pit
      // Build 77 (docs/SOUND-POLISH.md): how things end, and milestones, as stingers over the music; and the
      // events that had no sound of their own.
      else if (e === 'report') { const R = s.report || {}; if (R.kind === 'myraid') music.sting(R.how === 'won' ? 'victory' : 'defeat'); else if (R.kind === 'raid') music.sting(R.took > 0 && R.lost > R.killed ? 'defeat' : 'victory'); }
      else if (e === 'bossdown') setTimeout(() => music.sting('victory'), 900);
      else if (e === 'bossphase') sfx.play('roar', null, 0.6);
      else if (e === 'outpost' || e === 'held' || e === 'zone' || e === 'great' || e === 'takeoverready' || e === 'phase1' || e === 'phase2') music.sting('discovery');
      else if (e === 'breakthrough') { sfx.play('breakRumble'); setTimeout(() => music.sting('discovery'), 700); }
      else if (e === 'glow') sfx.play('shimmer');
      else if (e === 'outpostlost') music.sting('defeat');
      else if (e === 'goal' || e === 'daughter') music.sting('milestone');
      else if (e === 'veteran') sfx.play('promote');
      else if (e === 'night') music.sting('night');
      else if (e === 'dawn') music.sting('dawn');
      else if (e === 'wood' || e === 'sugar' || e === 'chitin') sfx.play('chime');
      else if (e === 'flight') sfx.play('flutter');
      else if (e === 'erupt' || e === 'sinkhole') sfx.play('quake');
    }
    // Visitors: a warning when one arrives, then its hit, pecks and exit.
    for (const st of s.strikes || []) {
      const pos = { x: st.x * T, y: st.y * T }, D = DROP[st.kind], was = seenStrike.get(st);
      if (!was) {
        if (st.kind === 'foot') sfx.play('footWarn', pos, D.warn);
        else if (st.kind === 'acorn') sfx.play('acornWarn', pos, D.warn);
        else if (st.kind === 'spray') sfx.play('sprayHiss', pos, D.warn + D.hold);
        else if (st.kind === 'bird') sfx.play('birdIn', pos);
        else if (st.kind === 'toad') sfx.play('croak', pos);
      } else {
        if (was.phase === 'warn' && st.phase === 'hold') sfx.play(st.kind === 'acorn' ? 'acornHit' : st.kind === 'foot' ? 'stomp' : 'tap', pos);
        if (st.peckAt != null && st.peckAt !== was.peckAt) sfx.play(st.kind === 'toad' ? 'tongue' : 'peck', pos);
        if (st.phase === 'leave' && was.phase !== 'leave') sfx.play(st.kind === 'toad' ? 'croak' : 'birdOut', pos);
      }
      seenStrike.set(st, { phase: st.phase, peckAt: st.peckAt });
    }
    // Build 16: the small creatures, the spider's lunge and its meal, bites
    // landing, raindrops knocking ants over.
    for (const b of s.critters || []) {
      const was = seenBug.get(b), pos = { x: b.x, y: b.y };
      if (was) {
        if (b.pinchAt !== was.pinchAt) sfx.play('pinch', pos);
        if (b.chirpAt !== was.chirpAt) sfx.play('chirp', pos);
        if (b.state !== was.state) {
          if (b.state === 'hop') sfx.play('hop', pos);
          else if (b.state === 'fly') sfx.play('buzz', pos);
          else if (b.state === 'curl') sfx.play('curl', pos);
        }
      } else if (b.state === 'land') sfx.play('buzz', pos);
      seenBug.set(b, { state: b.state, pinchAt: b.pinchAt, chirpAt: b.chirpAt });
    }
    if (s.bugDead && s.bugDead !== p?.bugDead) sfx.play('bugDie', s.bugDead);
    const sp = s.spider;
    if (sp && sp.mode !== spiderMode) { if (sp.mode === 'lunge') sfx.play('spiderLunge', sp); else if (sp.mode === 'eat') sfx.play('spiderEat', sp); }
    spiderMode = sp ? sp.mode : null;
    const hits = s.hits || [];
    if (sparks > s.t) sparks = 0; if (splashes > s.t) splashes = 0; // a new game
    // Build 72: a duel's bite sounds as its dice went; other bites keep their tick.
    const SW = { miss: 'swMiss', hit: 'swHit', hard: 'swHard', crit: 'swCrit', lock: 'swLock' };
    for (const h of hits) if (h.t > sparks) { sparks = h.t; if (h.w && SW[h.w]) sfx.play(SW[h.w], { x: h.x, y: h.y }); else if (!h.k) sfx.play('hitTick', { x: h.x, y: h.y }); }
    // Build 73: the spider's stomp lands with a stamp.
    if (s.spider && s.spider.stompAt != null && s.spider.stompAt !== spStomp && s.t - s.spider.stompAt > 0.33) { spStomp = s.spider.stompAt; sfx.play('spiderStamp', { x: s.spider.x, y: s.spider.y }); }
    if (corpseT > s.t) corpseT = 0;
    for (const b of s.corpses || []) if (b.t > corpseT) { corpseT = b.t; sfx.play('antDies', { x: b.x, y: b.y }); }
    // A battle's din, by how many duels are near the camera; a war drum when one starts near you.
    { const tg = views.surface.target; let duels = 0; duelsNear = 0; if (app.view === 'surface') for (const o of s.ants) if (o.foeId && o.state !== 'dead' && Math.abs(o.x - tg.x) < 30 * T && Math.abs(o.y - tg.z) < 30 * T) duels++;
      sfx.loop('battle', duels >= 2 ? Math.min(1, duels / 14) * 0.8 : 0); duelsNear = duels;
      if (app.battle && !wasBattle) sfx.play('warDrum'); wasBattle = !!app.battle; }
    for (const sp2 of s.splashes || []) if (sp2.t > splashes) { splashes = sp2.t; sfx.play('plip', sp2); }
    // Build 19: bosses (their intro, roar, every telegraph and blow) and events.
    if (s.bossIntro && s.bossIntro.t !== introT) { introT = s.bossIntro.t; sfx.play('bossIntro'); }
    if (s.bossDown && s.bossDown.t !== downT) { downT = s.bossDown.t; sfx.play('bossDie'); }
    if (s.banner && s.banner.t !== bannerT) { bannerT = s.banner.t; const k = s.banner.kind; if (s.banner.key === 'warparty') sfx.play('raid'); else sfx.play(k === 'gift' ? 'eventGift' : k === 'hard' ? 'eventHard' : 'eventDark'); }
    for (const k in s.bosses || {}) {
      const b = s.bosses[k], was = seenBoss[k] || {}, pos = { x: b.x, y: b.y }, low = k === 'hornworm' ? 0.7 : k === 'beetle' ? 1 : 0.85;
      if (b.mode === 'fight' && was.mode === 'idle') sfx.play('roar', pos, low);
      if (b.atk && b.atk !== was.atk) sfx.play('warn', pos, b.atk.at);
      if (b.charge && !was.charge) sfx.play('beetleCharge', pos);
      if (b.dazeT > 0 && !(was.dazeT > 0)) sfx.play('dazed', pos);
      const d = b.atkDone; if (d && d !== was.atkDone) { const at = d.x != null ? { x: d.x, y: d.y } : pos; if (d.kind === 'spit') sfx.play('splat', at); else if (d.kind === 'grab') sfx.play('sandSnap', at); else if (d.kind === 'toss') sfx.play('sandHiss', at); else if (d.kind === 'surface') sfx.play('roar', pos, low); else sfx.play('slam', at); }
      seenBoss[k] = { mode: b.mode, atk: b.atk, charge: b.charge, dazeT: b.dazeT, atkDone: b.atkDone };
    }
    for (const e of events) { if (e === 'spores') sfx.play('spores', s.bursts && s.bursts.length ? s.bursts[s.bursts.length - 1] : null); else if (e === 'eventover') sfx.play('eventOver'); else if (e === 'curio') sfx.play('curio'); }
    // Beds: rain, the mower, the spider's menace, fire ants underfoot.
    const ear = (x, y) => sfx.ear(x, y);
    sfx.loop('rain', SIM.rainK(s) * (app.view === 'nest' ? 0.25 : 0.55)); // build 75: swells as it builds
    const mw = s.mower;
    if (mw && mw.state === 'cut') { const e = ear((w.lawn.x0 + w.lawn.w / 2) * T, mw.y * T); sfx.loop('mower', e.gain * 0.9, e.pan); } else sfx.loop('mower', 0);
    if (s.spider) { const e = ear(s.spider.x, s.spider.y); sfx.loop('spider', e.gain * e.gain * 0.8, e.pan); } else sfx.loop('spider', 0);
    const stung = a && !P.inNest && w.stings.some((z) => Math.hypot(a.x / T - z.x, a.y / T - z.y) < z.r);
    sfx.loop('fireants', stung ? 0.5 : 0);
    // Ambience: the yard or the nest, and the region's own flavour.
    const outside = app.view !== 'nest';
    const night = SIM.isNight(s); // build 43: birdsong fades at night, crickets everywhere
    sfx.loop('yard', outside ? (night ? 0.25 : 0.8) : 0);
    sfx.loop('nest', outside ? 0 : 0.7);
    const ground = SIM.AREAS[SIM.areaOf(s, Math.floor(views.surface.target.x / T), Math.floor(views.surface.target.z / T))]?.ground;
    sfx.loop('crickets', outside && (night || /lawn|long|grass|wild/.test(ground || '')) ? (night ? 0.85 : 0.6) : 0);
    sfx.loop('wet', outside && /wet|mud/.test(ground || '') ? 0.7 : 0);
    // Builders at work, heard while you watch the nest.
    const chipping = !outside && s.ants.some((o) => o.caste === 'builder' && o.atWork && o.task && o.task[0] !== 'h');
    sfx.loop('chipping', chipping ? 0.6 : 0);
    sfx.loop('trail', a && !P.inNest && P.mark && P.tx != null ? 0.6 : 0);
    if (s.cat) { const e = ear(s.cat.x, s.cat.y); sfx.loop('munch', e.gain * e.gain * 0.45, e.pan); } else sfx.loop('munch', 0);
    p = now;
  }
  let stepAcc = 0;
  // How tense things are, for the music: 0 calm, 1 danger.
  hear.mood = (s) => {
    const a = s.player.ant, c = views.surface.target;
    let d = 0;
    if (s.spider) d = Math.max(d, Math.max(0, 1 - Math.hypot(s.spider.x - c.x, s.spider.y - c.z) / (25 * T)));
    if (s.queen.placed && s.queen.hp < 60) d = 1; // (build 77: raids and boss fights are the battle and boss songs now, below)
    if ((s.strikes || []).some((st) => Math.hypot(st.x * T - c.x, st.y * T - c.z) < 20 * T)) d = Math.max(d, 0.6);
    // A boss fight on screen, or a lethal event under way (build 19).
    if (s.event && SIM.EVENTS[s.event.key].kind === 'lethal') d = Math.max(d, 0.75);
    return a || s.queen.placed ? d : 0;
  };
  // Build 77 (Mark: "it slowly transitions to a battle song"): what the music should play. battle, 0 to 1: duels
  // near the camera, a raid you lead (full inside their nest), raiders on their way to yours; it rises in a couple of
  // seconds, holds six after the fighting stops and fades over eight. boss: a boss fighting on screen. night: dark.
  hear.score = (s, dt) => {
    const c = views.surface.target; let raw = Math.min(1, duelsNear / 10);
    if (s.myRaid) raw = Math.max(raw, s.myRaid.phase === 'inside' ? 1 : 0.7);
    if (s.ants.some((o) => o.team && o.state === 'raid')) raw = Math.max(raw, 0.75);
    if (app.battle) raw = Math.max(raw, 0.5);
    if (raw >= battleK - 0.02) { battleK += (raw - battleK) * Math.min(1, dt / 1.2); if (raw > 0.05) battleHold = 6; }
    else if (battleHold > 0) battleHold -= dt;
    else battleK = Math.max(raw, battleK - dt / 8);
    let boss = false; for (const k in s.bosses || {}) { const b = s.bosses[k]; if (!b.dead && b.mode === 'fight' && Math.hypot(b.x - c.x, b.y - c.z) < 35 * T) boss = true; }
    return { battle: s.player.ant || s.queen.placed ? battleK : 0, boss, night: 1 - SIM.daylight(s) };
  };
  // Behind the title screen: the beds fall silent.
  hear.quiet = () => { for (const k of ['rain', 'mower', 'spider', 'fireants', 'yard', 'nest', 'crickets', 'wet', 'chipping', 'trail', 'munch', 'battle']) sfx.loop(k, 0); }; // (bug sweep: the battle din too)
  return hear;
}

// Button taps, for every button in the page (HUD, sheets, menus, the map).
export function tapSounds() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (b && b.id !== 'mark' && b.id !== 'recruit' && b.id !== 'release' && b.id !== 'act') sfx.play('tap');
  }, true);
  // A greyed-out button you can't press yet: a dull bonk.
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (b && b.disabled) sfx.play('bonk');
  }, true);
}
