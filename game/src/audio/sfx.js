// Game sound effects, synthesized with Web Audio (no audio files), as charted
// in docs/SOUND.md. A few building blocks (blip, chirp, puff, thump, grain)
// make every sound; play(name, at) plays one, panned and faded by where it
// happens relative to the camera. Each sound has a cooldown and a cap on
// copies at once, so a busy colony never turns into a din. Loops (rain,
// the mower, the spider's menace, fire ants) are beds whose level is set
// every frame. Browsers allow sound only after a tap, so the context is
// made, or resumed, on the first one.

const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);

class Sfx {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.vol = 0.7;      // everything
    this.fxVol = 1;      // effects (Options: Effects)
    this.musicVol = 0.5; // music (Options: Music)
    this.last = {};    // name → time last played (cooldowns)
    this.voices = {};  // name → copies playing
    this.loops = {};
    this.ear = null;   // (x, y) in px → { gain, pan }, set by the game
    if (typeof window !== 'undefined') {
      const unlock = () => this.unlock();
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
    }
  }

  unlock() {
    if (!AC) return;
    if (!this.ctx) {
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = this.on ? this.vol : 0;
      this.master.connect(c.destination);
      // Two buses: effects, and music (through a filter that muffles it in rain).
      this.fx = c.createGain(); this.fx.gain.value = this.fxVol; this.fx.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = this.musicVol;
      this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 18000;
      this.music.connect(this.musicFilter).connect(this.master);
      if (this.onReady) this.onReady();
      const n = c.sampleRate;
      this.noise = c.createBuffer(1, n, n);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  setOn(on) { this.on = on; if (this.master) this.master.gain.setTargetAtTime(on ? this.vol : 0, this.ctx.currentTime, 0.05); }
  // Volumes from Options: 0 (off) to 1.
  setVolumes(fx, music) {
    this.fxVol = fx; this.musicVol = music;
    if (this.fx) { this.fx.gain.setTargetAtTime(fx, this.ctx.currentTime, 0.05); this.music.gain.setTargetAtTime(music, this.ctx.currentTime, 0.2); }
  }

  // ---------- building blocks ----------
  // Every block takes an output node (out) and a start time (t).
  _env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  blip(out, t, f, d, v = 0.3, type = 'triangle') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f; this._env(g, t, 0.004, d, v);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
  }
  chirp(out, t, f0, f1, d, v = 0.3, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    this._env(g, t, 0.008, d, v); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
  }
  thump(out, t, f0 = 140, f1 = 45, d = 0.25, v = 0.6) { this.chirp(out, t, f0, f1, d, v, 'sine'); }
  // Build 77: a brass-like note: two detuned saws through a low-pass that opens on the attack and closes as it
  // fades (a, its swell; c0 → c1, the filter's sweep).
  brass(out, t, f, d, v = 0.12, a = 0.05, c0 = 2400, c1 = 600) {
    const c = this.ctx, fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = 'lowpass'; fl.Q.value = 1.2; fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(c0, t + a); fl.frequency.exponentialRampToValueAtTime(c1, t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + a + d * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    for (const det of [-7, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + a + d + 0.05); }
    fl.connect(g).connect(out);
  }
  // Filtered noise; f1 sweeps the filter if given.
  puff(out, t, d, f, v = 0.3, type = 'lowpass', f1, a = 0.005) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + d);
    this._env(g, t, a, d, v); s.connect(fl).connect(g).connect(out);
    s.start(t, Math.random() * 0.8); s.stop(t + a + d + 0.05);
  }
  // Many tiny puffs, randomized: digging, crumbling, crackles.
  grain(out, t, n, gap, f, v = 0.15, type = 'bandpass') {
    for (let i = 0; i < n; i++) this.puff(out, t + i * gap * (0.6 + Math.random() * 0.8), 0.02 + Math.random() * 0.03, f * (0.7 + Math.random() * 0.6), v * (0.6 + Math.random() * 0.6), type);
  }

  // ---------- playing ----------
  // A sound's output node: through a panner and a gain for where it is.
  _out(gain, pan) {
    const c = this.ctx, g = c.createGain(); g.gain.value = gain;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(this.fx); g.connect(p); }
    else g.connect(this.fx);
    return g;
  }

  // name: a key of SOUNDS. at: { x, y } in surface px (heard from where it
  // is), or nothing (heard as is). arg: passed to the recipe.
  play(name, at, arg) {
    if (!this.ready || !this.on) return;
    const S = SOUNDS[name]; if (!S) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -9) < (S.cool ?? 0.05)) return;
    if ((this.voices[name] || 0) >= (S.cap ?? 3)) return;
    let gain = 1, pan = 0;
    if (at && this.ear) { ({ gain, pan } = this.ear(at.x, at.y)); if (S.always) gain = Math.max(gain, 0.5); if (gain < 0.02) return; }
    this.last[name] = now;
    this.voices[name] = (this.voices[name] || 0) + 1;
    const len = S.fn(this, this._out(gain * (S.vol ?? 1) * (0.9 + Math.random() * 0.2), pan), now + 0.01, arg) || 0.5;
    setTimeout(() => { this.voices[name]--; }, len * 1000 + 100);
  }

  // A looping bed (rain, the mower…): level 0 stops it.
  loop(name, level, pan = 0) {
    if (!this.ready) return;
    let L = this.loops[name];
    const want = this.on ? level : 0;
    if (!L) {
      if (want < 0.01) return;
      const c = this.ctx, g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
      g.gain.value = 0.0001;
      if (p) { g.connect(p).connect(this.fx); } else g.connect(this.fx);
      L = this.loops[name] = { g, p, stop: LOOPS[name](this, g) };
    }
    L.g.gain.setTargetAtTime(Math.max(0.0001, want), this.ctx.currentTime, 0.25);
    if (L.p) L.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), this.ctx.currentTime, 0.1);
    // (Bug sweep: the timer is armed once. Re-armed every frame, as it was, it never ran out, so a loop once
    // heard kept playing silently, making new sound nodes, all session.)
    if (want < 0.01) {
      if (!L.kill) L.kill = setTimeout(() => { L.kill = null; if (this.loops[name] === L && L.g.gain.value < 0.02) { L.stop(); L.g.disconnect(); delete this.loops[name]; } }, 1500);
    } else if (L.kill) { clearTimeout(L.kill); L.kill = null; }
  }
}

// ---------- the sounds (docs/SOUND.md, priority 1) ----------
// fn(sfx, out, t, arg) schedules the sound and returns its length (s).
// cool: seconds between plays; cap: copies at once; always: a warning heard
// from anywhere.
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note → Hz
const SOUNDS = {
  // Buttons and menus.
  tap: { cool: 0.04, vol: 0.5, fn: (s, o, t) => { s.blip(o, t, 900, 0.03, 0.25); s.puff(o, t, 0.01, 6000, 0.1, 'highpass'); return 0.06; } },
  toggleOn: { fn: (s, o, t) => { s.blip(o, t, N(76), 0.05, 0.22); s.blip(o, t + 0.05, N(83), 0.06, 0.22); return 0.15; } },
  toggleOff: { fn: (s, o, t) => { s.blip(o, t, N(83), 0.05, 0.22); s.blip(o, t + 0.05, N(76), 0.06, 0.22); return 0.15; } },
  bonk: { cool: 0.15, fn: (s, o, t) => { s.chirp(o, t, 180, 140, 0.09, 0.35); return 0.12; } },
  explainer: { cool: 0.5, fn: (s, o, t) => { for (const [k, n] of [[0, 72], [0.09, 79]]) { s.blip(o, t + k, N(n), 0.18, 0.25, 'sine'); s.blip(o, t + k, N(n + 12), 0.1, 0.06, 'sine'); } return 0.35; } },
  // Your ant.
  pickup: { fn: (s, o, t) => { s.blip(o, t, 600, 0.04, 0.3); s.blip(o, t + 0.03, 900, 0.05, 0.3); return 0.1; } },
  drop: { fn: (s, o, t) => { s.puff(o, t, 0.06, 500, 0.3); s.blip(o, t, 300, 0.06, 0.25, 'sine'); return 0.1; } },
  // arg: 'food' | 'water' | 'protein' | 'grit'
  deliver: { cool: 0.12, fn: (s, o, t, k) => {
    const base = { water: 84, protein: 64, grit: 67 }[k] ?? 76, type = k === 'water' ? 'sine' : 'triangle';
    s.blip(o, t, N(base), 0.09, 0.28, type); s.blip(o, t + 0.08, N(base + 7), 0.16, 0.28, type); return 0.3;
  } },
  recruit: { cool: 0.03, cap: 4, fn: (s, o, t, n = 1) => { s.blip(o, t, N(67 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, (n - 1) % 10)]), 0.06, 0.22, 'sine'); return 0.1; } },
  release: { fn: (s, o, t) => { for (let i = 0; i < 4; i++) s.blip(o, t + i * 0.05, N(84 - i * 3), 0.05, 0.2, 'sine'); return 0.3; } },
  lift: { fn: (s, o, t) => { s.thump(o, t, 120, 60, 0.15, 0.5); s.chirp(o, t + 0.06, 300, 700, 0.18, 0.25, 'triangle'); return 0.3; } },
  enter: { fn: (s, o, t) => { s.puff(o, t, 0.35, 1800, 0.35, 'lowpass', 300, 0.05); return 0.45; } },
  exit: { fn: (s, o, t) => { s.puff(o, t, 0.35, 300, 0.35, 'lowpass', 1800, 0.05); return 0.45; } },
  die: { cool: 1, fn: (s, o, t) => { s.chirp(o, t, 600, 150, 0.7, 0.3, 'triangle'); s.thump(o, t + 0.6, 120, 50, 0.3, 0.5); return 1; } },
  hatchYou: { cool: 1, fn: (s, o, t) => { s.chirp(o, t, 300, 1200, 0.06, 0.4); s.blip(o, t + 0.1, N(79), 0.12, 0.25, 'sine'); s.blip(o, t + 0.2, N(84), 0.2, 0.25, 'sine'); return 0.45; } },
  // The colony and the nest.
  queenDig: { cool: 0.12, fn: (s, o, t) => { s.grain(o, t, 6, 0.025, 600, 0.3, 'lowpass'); return 0.25; } },
  buildNest: { cool: 1, fn: (s, o, t) => { s.grain(o, t, 16, 0.03, 500, 0.3, 'lowpass'); s.thump(o, t + 0.5, 110, 45, 0.35, 0.6); return 0.9; } },
  roomPlaced: { fn: (s, o, t) => { for (const k of [0, 0.12]) { s.blip(o, t + k, 340, 0.05, 0.4, 'square'); s.puff(o, t + k, 0.03, 900, 0.2); } return 0.25; } },
  roomDone: { cool: 0.5, fn: (s, o, t) => { s.puff(o, t, 0.4, 900, 0.2, 'lowpass', 300, 0.05); [72, 76, 79].forEach((n, i) => s.blip(o, t + 0.15 + i * 0.09, N(n), 0.15, 0.25)); return 0.6; } },
  layEgg: { cool: 0.15, fn: (s, o, t) => { s.chirp(o, t, 900, 500, 0.06, 0.25); return 0.1; } },
  hatch: { cool: 0.25, vol: 0.6, fn: (s, o, t) => { s.chirp(o, t, 300, 1200, 0.05, 0.3); return 0.08; } },
  queenUp: { cool: 1, fn: (s, o, t) => { [67, 72, 76, 79].forEach((n, i) => s.blip(o, t + i * 0.1, N(n), i === 3 ? 0.4 : 0.12, 0.18, 'square')); return 0.8; } },
  cavein: { cool: 1, fn: (s, o, t) => { s.puff(o, t, 0.7, 400, 0.5, 'lowpass', 120, 0.3); s.thump(o, t + 0.6, 90, 35, 0.4, 0.7); s.grain(o, t + 0.65, 10, 0.04, 500, 0.2, 'lowpass'); return 1.3; } },
  // Build 68: your ant in trouble. A heartbeat while your health is low, and your stomach growling while you're hungry.
  // Build 72: every bite heard by its dice, RTS-style: random pitch and tone so a crowd is a din, not a
  // machine gun; heard from where it lands; capped per kind.
  swMiss: { cool: 0.025, cap: 4, vol: 0.55, fn: (s, o, t) => { const r = 0.85 + Math.random() * 0.3; s.puff(o, t, 0.012, 3800 * r, 0.22, 'highpass'); s.blip(o, t, 1500 * r, 0.014, 0.07, 'square'); return 0.04; } },
  swHit: { cool: 0.03, cap: 5, vol: 0.7, fn: (s, o, t) => { const r = 0.8 + Math.random() * 0.4; s.thump(o, t, 230 * r, 90, 0.08, 0.32); s.puff(o, t, 0.045, 1500 * r, 0.3, 'bandpass'); s.blip(o, t, 900 * r, 0.012, 0.06, 'square'); return 0.1; } },
  swHard: { cool: 0.04, cap: 4, vol: 0.8, fn: (s, o, t) => { const r = 0.85 + Math.random() * 0.3; s.thump(o, t, 170 * r, 55, 0.13, 0.5); s.puff(o, t, 0.08, 1000 * r, 0.42, 'bandpass'); s.grain(o, t + 0.02, 3, 0.012, 2400 * r, 0.12, 'bandpass'); return 0.15; } },
  swCrit: { cool: 0.07, cap: 3, vol: 0.85, fn: (s, o, t) => { const r = 0.9 + Math.random() * 0.2; s.puff(o, t, 0.02, 5200, 0.5, 'highpass'); s.thump(o, t, 150 * r, 45, 0.18, 0.62); s.blip(o, t + 0.01, N(86) * r, 0.28, 0.09, 'triangle'); s.blip(o, t + 0.01, N(93) * r, 0.18, 0.05, 'sine'); return 0.3; } },
  swLock: { cool: 0.09, cap: 2, vol: 0.6, fn: (s, o, t) => { const r = 0.85 + Math.random() * 0.3; s.grain(o, t, 7, 0.022, 2600 * r, 0.13, 'bandpass'); s.thump(o, t, 120, 80, 0.12, 0.18); return 0.2; } },
  antDies: { cool: 0.06, cap: 3, vol: 0.75, fn: (s, o, t) => { const r = 0.85 + Math.random() * 0.3; s.thump(o, t, 190 * r, 50, 0.15, 0.45); s.puff(o, t, 0.06, 1200 * r, 0.3, 'bandpass'); s.chirp(o, t + 0.03, 1700 * r, 650, 0.16, 0.07, 'triangle'); return 0.25; } },
  warDrum: { cool: 6, always: true, fn: (s, o, t) => { for (const [k, v] of [[0, 0.7], [0.22, 0.5], [0.44, 0.8]]) { s.thump(o, t + k, 105, 48, 0.2, v); s.puff(o, t + k, 0.06, 700, 0.25); } return 0.8; } },
  drum: { cool: 0.3, fn: (s, o, t) => { s.thump(o, t, 120, 55, 0.14, 0.55); s.puff(o, t, 0.05, 900, 0.18); return 0.2; } }, // build 71: a raid's clash
  heartbeat: { cool: 0.4, fn: (s, o, t) => { s.thump(o, t, 95, 42, 0.13, 0.55); s.thump(o, t + 0.19, 85, 40, 0.15, 0.42); return 0.4; } },
  growl: { cool: 3, fn: (s, o, t) => { s.puff(o, t, 0.9, 170, 0.32, 'lowpass', 80, 0.15); s.chirp(o, t + 0.05, 72, 52, 0.6, 0.16, 'triangle'); s.chirp(o, t + 0.5, 88, 58, 0.45, 0.13, 'triangle'); return 1; } },
  starving: { cool: 6, fn: (s, o, t) => { for (const f of [N(50), N(51)]) s.chirp(o, t, f, f, 2, 0.12, 'triangle'); return 2; } },
  treat: { cool: 1, fn: (s, o, t) => { s.thump(o, t, 200, 80, 0.15, 0.4); s.blip(o, t + 0.12, N(84), 0.1, 0.22); s.blip(o, t + 0.2, N(88), 0.18, 0.22); return 0.45; } },
  // Danger and big moments.
  spiderBite: { cool: 0.3, fn: (s, o, t) => { s.puff(o, t, 0.08, 1500, 0.4, 'bandpass'); s.thump(o, t, 160, 70, 0.12, 0.4); return 0.2; } },
  spiderDie: { cool: 2, always: true, fn: (s, o, t) => { s.puff(o, t, 0.3, 700, 0.5, 'lowpass', 150); [67, 72, 76, 79, 84].forEach((n, i) => s.blip(o, t + 0.3 + i * 0.09, N(n), i === 4 ? 0.5 : 0.1, 0.2, 'square')); return 1.2; } },
  catDie: { cool: 1, fn: (s, o, t) => { s.chirp(o, t, 800, 200, 0.4, 0.3, 'triangle'); return 0.5; } },
  raid: { cool: 4, always: true, fn: (s, o, t) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) s.thump(o, t + r * 0.6 + i * 0.13, 110, 55, 0.12, 0.6); return 2; } },
  // Build 26: the crew charges (a rising war cry of clicks), and what they attacked falls.
  charge: { cool: 0.6, fn: (s, o, t) => { for (let i = 0; i < 5; i++) s.thump(o, t + i * 0.06, 140 + i * 30, 70, 0.06, 0.35); s.chirp(o, t + 0.25, 500, 1100, 0.12, 0.18, 'square'); return 0.45; } },
  felled: { cool: 0.6, fn: (s, o, t) => { s.thump(o, t, 120, 50, 0.2, 0.45); s.blip(o, t + 0.15, N(79), 0.14, 0.18, 'square'); return 0.4; } },
  queenHit: { cool: 3, fn: (s, o, t) => { for (let i = 0; i < 6; i++) s.blip(o, t + i * 0.18, i % 2 ? N(76) : N(83), 0.16, 0.18, 'square'); return 1.2; } },
  win: { cool: 5, fn: (s, o, t) => { [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, i) => s.blip(o, t + i * 0.12, N(n), i === 7 ? 0.8 : 0.12, 0.22, 'square')); s.thump(o, t + 0.84, 120, 50, 0.5, 0.6); return 1.8; } },
  lost: { cool: 5, fn: (s, o, t) => { [69, 67, 65, 64, 60, 57].forEach((n, i) => s.blip(o, t + i * 0.35, N(n), 0.4, 0.2, 'sine')); return 2.4; } },
  // Visitors (sim strikes).
  footWarn: { cool: 1, always: true, fn: (s, o, t, d = 2) => { s.puff(o, t, d, 120, 0.4, 'lowpass', 900, d * 0.9); return d + 0.1; } },
  // Build 73: the foot lands heavier: a crack, a deep boom and a long rumble.
  stomp: { cool: 0.4, always: true, fn: (s, o, t) => { s.puff(o, t, 0.04, 2400, 0.35, 'lowpass'); s.thump(o, t, 110, 30, 0.5, 1); s.thump(o, t + 0.01, 62, 22, 0.9, 0.9); s.puff(o, t, 0.3, 700, 0.6, 'lowpass', 150); s.puff(o, t + 0.15, 1.3, 260, 0.4, 'lowpass', 60, 0.4); return 1.5; } },
  spiderStamp: { cool: 0.6, fn: (s, o, t) => { s.thump(o, t, 135, 42, 0.22, 0.7); s.puff(o, t, 0.12, 800, 0.4, 'lowpass', 200); return 0.3; } }, // build 73: the spider's stomp
  acornWarn: { cool: 1, always: true, fn: (s, o, t, d = 1.6) => { s.chirp(o, t, 1600, 400, d, 0.15, 'sine'); return d; } },
  acornHit: { cool: 0.4, fn: (s, o, t) => { s.blip(o, t, 260, 0.08, 0.5, 'square'); s.thump(o, t, 200, 80, 0.15, 0.5); return 0.2; } },
  sprayHiss: { cool: 1, always: true, fn: (s, o, t, d = 4) => { s.puff(o, t, d, 4000, 0.25, 'bandpass', 3000, 0.6); return d + 0.6; } },
  birdIn: { cool: 1, always: true, fn: (s, o, t) => { for (let i = 0; i < 10; i++) s.puff(o, t + i * 0.07, 0.05, 500, 0.3); s.chirp(o, t + 0.8, 3200, 4200, 0.08, 0.2); s.chirp(o, t + 0.92, 4200, 3000, 0.1, 0.2); return 1.1; } },
  peck: { cool: 0.2, fn: (s, o, t) => { s.puff(o, t, 0.02, 3500, 0.5, 'highpass'); s.blip(o, t, 1800, 0.02, 0.2, 'square'); return 0.05; } },
  birdOut: { cool: 1, fn: (s, o, t) => { for (let i = 0; i < 8; i++) s.puff(o, t + i * 0.06, 0.05, 600, 0.25); return 0.6; } },
  croak: { cool: 0.8, always: true, fn: (s, o, t) => { const c = s.ctx, x = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
    x.type = 'square'; x.frequency.value = 120; lfo.frequency.value = 28; lg.gain.value = 30; lfo.connect(lg).connect(x.frequency);
    f.type = 'lowpass'; f.frequency.value = 700; s._env(g, t, 0.02, 0.35, 0.35); x.connect(f).connect(g).connect(o);
    x.start(t); lfo.start(t); x.stop(t + 0.45); lfo.stop(t + 0.45); return 0.5; } },
  tongue: { cool: 0.3, fn: (s, o, t) => { s.chirp(o, t, 400, 1400, 0.07, 0.25, 'triangle'); s.puff(o, t + 0.07, 0.05, 1200, 0.4, 'bandpass'); return 0.15; } },
  // ---------- priority 2 and 3 (build 11.6) ----------
  // Footsteps: a soft, low pad of a step (build 12.1: was a crisp 6 kHz tick).
  step: { cool: 0.18, cap: 2, vol: 0.3, fn: (s, o, t) => { s.grain(o, t, 2, 0.035, 520, 0.12, 'lowpass'); s.thump(o, t, 150, 95, 0.06, 0.08); return 0.12; } },
  sheetOpen: { cool: 0.2, vol: 0.6, fn: (s, o, t) => { s.puff(o, t, 0.12, 800, 0.18, 'bandpass', 2200, 0.02); return 0.15; } },
  sheetClose: { cool: 0.2, vol: 0.6, fn: (s, o, t) => { s.puff(o, t, 0.12, 2200, 0.18, 'bandpass', 800, 0.02); return 0.15; } },
  tick: { cool: 0.08, vol: 0.4, fn: (s, o, t) => { s.puff(o, t, 0.008, 6000, 0.25, 'highpass'); return 0.03; } },
  whoosh: { cool: 0.15, vol: 0.5, fn: (s, o, t, up) => { s.puff(o, t, 0.18, up ? 500 : 1500, 0.2, 'lowpass', up ? 1500 : 500, 0.03); return 0.22; } },
  evolve: { cool: 0.3, fn: (s, o, t) => { [64, 71, 76, 83].forEach((n, i) => { s.blip(o, t + i * 0.07, N(n), i === 3 ? 0.4 : 0.1, 0.2, 'sine'); s.blip(o, t + i * 0.07, N(n + 12), 0.06, 0.05, 'sine'); }); return 0.6; } },
  genes: { cool: 0.6, vol: 0.7, fn: (s, o, t) => { [88, 91, 95].forEach((n, i) => s.blip(o, t + i * 0.05, N(n), 0.08, 0.12, 'sine')); return 0.25; } },
  rankUp: { cool: 1, fn: (s, o, t) => { [72, 76, 79, 84].forEach((n, i) => s.blip(o, t + i * 0.08, N(n), 0.1, 0.16, 'triangle')); return 0.4; } },
  stinger: { cool: 3, fn: (s, o, t) => { s.thump(o, t, 160, 50, 0.3, 0.6); [69, 72, 76, 81].forEach((n, i) => s.blip(o, t + 0.05 + i * 0.07, N(n), i === 3 ? 0.6 : 0.1, 0.18, 'square')); return 1; } },
  groan: { cool: 0.5, fn: (s, o, t) => { const c = s.ctx, x = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    x.type = 'triangle'; x.frequency.setValueAtTime(220, t); x.frequency.linearRampToValueAtTime(160, t + 0.3); lfo.frequency.value = 9; lg.gain.value = 8; lfo.connect(lg).connect(x.frequency);
    s._env(g, t, 0.02, 0.3, 0.3); x.connect(g).connect(o); x.start(t); lfo.start(t); x.stop(t + 0.4); lfo.stop(t + 0.4); return 0.4; } },
  rumble: { cool: 20, vol: 0.7, fn: (s, o, t) => { const c = s.ctx, x = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    x.type = 'sine'; x.frequency.value = 70; lfo.frequency.value = 14; lg.gain.value = 20; lfo.connect(lg).connect(x.frequency);
    s._env(g, t, 0.05, 0.4, 0.4); x.connect(g).connect(o); x.start(t); lfo.start(t); x.stop(t + 0.5); lfo.stop(t + 0.5); return 0.5; } },
  bite: { cool: 0.12, cap: 3, fn: (s, o, t) => { s.puff(o, t, 0.015, 5000, 0.3, 'highpass'); s.blip(o, t, 1200, 0.02, 0.15, 'square'); return 0.05; } },
  digTick: { cool: 0.05, vol: 0.5, fn: (s, o, t) => { s.blip(o, t, 2000, 0.015, 0.2, 'square'); return 0.03; } },
  crumble: { cool: 0.1, fn: (s, o, t) => { s.grain(o, t, 5, 0.018, 700, 0.25, 'lowpass'); return 0.12; } },
  pat: { cool: 0.15, fn: (s, o, t) => { s.puff(o, t, 0.05, 400, 0.3); s.puff(o, t + 0.1, 0.05, 400, 0.3); return 0.18; } },
  crumbleBig: { cool: 0.5, fn: (s, o, t) => { for (let i = 0; i < 18; i++) s.puff(o, t + i * 0.04, 0.04, 900 - i * 30, 0.22); return 0.8; } },
  full: { cool: 30, fn: (s, o, t) => { s.blip(o, t, N(79), 0.15, 0.2, 'sine'); s.blip(o, t + 0.14, N(74), 0.3, 0.2, 'sine'); return 0.5; } },
  scrape: { cool: 0.4, fn: (s, o, t) => { s.puff(o, t, 0.25, 1600, 0.2, 'bandpass', 900, 0.05); return 0.3; } },
  ding: { cool: 20, fn: (s, o, t) => { s.blip(o, t, N(88), 1.2, 0.18, 'sine'); s.blip(o, t, N(100), 0.6, 0.05, 'sine'); return 1.3; } },
  twinkle: { cool: 2, fn: (s, o, t) => { [84, 88, 91, 96].forEach((n, i) => s.blip(o, t + i * 0.09, N(n), 0.4, 0.1, 'sine')); return 0.8; } },
  drip: { cool: 0.1, fn: (s, o, t) => { s.chirp(o, t, 1400, 2000, 0.04, 0.25); return 0.06; } },
  cheer: { cool: 3, fn: (s, o, t) => { for (let i = 0; i < 16; i++) s.blip(o, t + i * 0.035 + Math.random() * 0.03, N(84 + Math.floor(Math.random() * 12)), 0.05, 0.08 * (1 - Math.abs(i - 8) / 10), 'sine'); return 0.8; } },
  // Thunder: a crack (softer the farther off), then a long low roll in waves.
  thunder: { cool: 6, vol: 0.9, fn: (s, o, t, far = 0) => {
    if (far < 0.7) s.puff(o, t, 0.35, 900, 0.35 * (1 - far), 'lowpass', 300, 0.1);
    for (let i = 0; i < 4; i++) s.puff(o, t + 0.15 + i * (0.7 + Math.random() * 0.5), 1.6 + Math.random(), 110 + Math.random() * 60, (0.5 - i * 0.08) * (1 - far * 0.5), 'lowpass', 45, 0.5);
    return 4.5; } },
  drips: { cool: 3, fn: (s, o, t) => { for (let i = 0; i < 8; i++) s.puff(o, t + i * (0.2 + i * 0.08), 0.03, 1500 + Math.random() * 800, 0.18, 'bandpass'); return 4; } },
  snap: { cool: 0.3, fn: (s, o, t) => { s.puff(o, t, 0.4, 2000, 0.15, 'bandpass', 600, 0.1); s.puff(o, t + 0.4, 0.05, 1200, 0.4, 'bandpass'); s.thump(o, t + 0.4, 150, 60, 0.12, 0.4); return 0.6; } },
  // Build 20: a curio found.
  curio: { cool: 1, always: true, fn: (s, o, t) => { [79, 84, 88, 91, 96].forEach((n, i) => s.blip(o, t + i * 0.06, N(n), 0.3, 0.12, 'sine')); s.blip(o, t + 0.35, N(103), 0.6, 0.06, 'sine'); return 1; } },
  // Build 19: bosses and events.
  bossIntro: { cool: 3, always: true, fn: (s, o, t) => { s.thump(o, t, 90, 30, 0.9, 0.9); for (const [k, n] of [[0, 45], [0, 52], [0.45, 44], [0.45, 51], [0.9, 41], [0.9, 48]]) s.chirp(o, t + k, N(n), N(n) * 0.98, 0.7, 0.16, 'sawtooth'); s.puff(o, t + 0.9, 1.2, 300, 0.25, 'lowpass', 90, 0.1); return 2.2; } },
  roar: { cool: 2, fn: (s, o, t, low = 1) => { const c = s.ctx, x = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(); x.type = 'sawtooth'; x.frequency.setValueAtTime(110 * low, t); x.frequency.exponentialRampToValueAtTime(55 * low, t + 0.9); lfo.frequency.value = 23; lg.gain.value = 30 * low; lfo.connect(lg).connect(x.frequency); s._env(g, t, 0.05, 0.9, 0.22); x.connect(g).connect(o); x.start(t); lfo.start(t); x.stop(t + 1.1); lfo.stop(t + 1.1); s.puff(o, t, 0.8, 600, 0.3, 'lowpass', 150, 0.05); return 1.1; } },
  warn: { cool: 0.4, fn: (s, o, t, d = 1) => { s.chirp(o, t, 300, 900, d, 0.1, 'triangle'); s.puff(o, t, d, 800, 0.12, 'bandpass', 2400, d * 0.8); return d; } },
  slam: { cool: 0.25, always: true, fn: (s, o, t) => { s.thump(o, t, 120, 28, 0.6, 1); s.puff(o, t, 0.5, 900, 0.5, 'lowpass', 120, 0.01); return 0.6; } },
  beetleCharge: { cool: 0.6, fn: (s, o, t) => { for (let i = 0; i < 10; i++) s.thump(o, t + i * 0.07, 90, 50, 0.08, 0.35); s.puff(o, t, 0.8, 400, 0.3, 'lowpass', 200, 0.05); return 0.8; } },
  dazed: { cool: 1.5, fn: (s, o, t) => { for (let i = 0; i < 6; i++) s.blip(o, t + i * 0.12, N(i % 2 ? 91 : 96), 0.08, 0.08, 'sine'); return 0.8; } },
  splat: { cool: 0.3, fn: (s, o, t) => { s.puff(o, t, 0.25, 700, 0.4, 'lowpass', 200, 0.01); s.chirp(o, t, 300, 120, 0.2, 0.2, 'sine'); return 0.3; } },
  sandSnap: { cool: 0.3, fn: (s, o, t) => { s.puff(o, t, 0.35, 2500, 0.3, 'bandpass', 600, 0.05); s.blip(o, t + 0.3, 1800, 0.03, 0.3, 'square'); s.blip(o, t + 0.34, 1400, 0.03, 0.3, 'square'); return 0.45; } },
  sandHiss: { cool: 0.4, fn: (s, o, t) => { s.puff(o, t, 0.5, 3000, 0.25, 'bandpass', 1200, 0.05); return 0.5; } },
  // Build 77 (docs/SOUND-POLISH.md): events that had no sound of their own.
  breakRumble: { cool: 2, fn: (s, o, t) => { s.puff(o, t, 1.1, 180, 0.5, 'lowpass', 90, 0.15); s.thump(o, t + 0.1, 70, 32, 0.9, 0.5); s.grain(o, t + 0.3, 12, 0.05, 500, 0.12, 'lowpass'); return 1.3; } },
  shimmer: { cool: 1, fn: (s, o, t) => { for (let i = 0; i < 7; i++) { const f = N(88 + (i % 3) * 3 + (i > 3 ? 12 : 0)); s.blip(o, t + i * 0.05, f, 0.5, 0.03, 'sine'); s.blip(o, t + i * 0.05, f * 1.5, 0.3, 0.012, 'sine'); } s.puff(o, t, 0.8, 9500, 0.04, 'highpass'); return 0.9; } },
  chime: { cool: 0.5, fn: (s, o, t) => { s.blip(o, t, N(84), 0.5, 0.07, 'sine'); s.blip(o, t, N(91), 0.3, 0.025, 'sine'); s.blip(o, t + 0.09, N(88), 0.6, 0.06, 'sine'); return 0.7; } },
  promote: { cool: 0.5, fn: (s, o, t) => { s.brass(o, t, N(69), 0.12, 0.07, 0.01, 3200, 1200); s.brass(o, t + 0.13, N(76), 0.3, 0.07, 0.01, 3400, 1000); return 0.5; } },
  flutter: { cool: 1, fn: (s, o, t) => { for (let i = 0; i < 14; i++) s.puff(o, t + i * 0.045, 0.03, 1400 + i * 120, 0.12, 'bandpass'); s.chirp(o, t + 0.2, N(72), N(84), 0.5, 0.05, 'sine'); return 0.8; } },
  quake: { cool: 2, always: true, fn: (s, o, t) => { s.puff(o, t, 1.6, 140, 0.6, 'lowpass', 60, 0.3); s.thump(o, t + 0.5, 90, 28, 0.8, 0.7); s.puff(o, t + 0.5, 0.25, 3000, 0.35, 'bandpass', 900); s.grain(o, t + 0.6, 18, 0.05, 600, 0.15, 'lowpass'); return 2; } },
  nope: { cool: 0.25, vol: 0.6, fn: (s, o, t) => { s.thump(o, t, 160, 90, 0.1, 0.35); s.puff(o, t, 0.06, 600, 0.12, 'lowpass'); return 0.15; } },
  ghostOk: { cool: 0.08, vol: 0.5, fn: (s, o, t) => { s.blip(o, t, N(81), 0.05, 0.1, 'sine'); return 0.08; } },
  bossDie: { cool: 3, always: true, fn: (s, o, t) => { s.thump(o, t, 140, 30, 0.8, 0.9); [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => s.blip(o, t + 0.5 + i * 0.1, N(n), i === 6 ? 0.9 : 0.14, 0.2, 'square')); return 1.8; } },
  eventGift: { cool: 3, always: true, fn: (s, o, t) => { [72, 76, 79, 84, 88].forEach((n, i) => s.blip(o, t + i * 0.08, N(n), 0.25, 0.14, 'triangle')); return 0.8; } },
  eventHard: { cool: 3, always: true, fn: (s, o, t) => { s.chirp(o, t, N(62), N(60), 1.2, 0.12, 'triangle'); s.chirp(o, t + 0.1, N(66), N(64), 1.2, 0.1, 'triangle'); s.puff(o, t, 1.4, 1800, 0.08, 'bandpass', 2600, 0.6); return 1.5; } },
  eventDark: { cool: 3, always: true, fn: (s, o, t) => { for (const [k, n] of [[0, 50], [0.5, 49], [1.0, 53], [1.5, 47]]) s.chirp(o, t + k, N(n), N(n) * 1.01, 0.9, 0.12, 'sine'); s.puff(o, t, 2.4, 200, 0.18, 'lowpass', 80, 0.8); return 2.6; } },
  spores: { cool: 0.6, fn: (s, o, t) => { s.puff(o, t, 0.6, 1200, 0.35, 'bandpass', 3000, 0.02); s.thump(o, t, 200, 90, 0.12, 0.3); return 0.6; } },
  eventOver: { cool: 3, fn: (s, o, t) => { [67, 72, 76].forEach((n, i) => s.blip(o, t + i * 0.12, N(n), 0.3, 0.12, 'sine')); return 0.6; } },
  // Build 16: the small creatures, fights you can hear, rain on the ground.
  pinch: { cool: 0.2, fn: (s, o, t) => { s.blip(o, t, 2600, 0.012, 0.28, 'square'); s.blip(o, t + 0.05, 2200, 0.014, 0.3, 'square'); s.puff(o, t + 0.05, 0.03, 3000, 0.2, 'highpass'); return 0.1; } },
  chirp: { cool: 0.6, vol: 0.5, fn: (s, o, t) => { for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) s.blip(o, t + i * 0.16 + k * 0.022, 4400, 0.016, 0.07, 'sine'); return 0.5; } },
  hop: { cool: 0.2, fn: (s, o, t) => { s.puff(o, t, 0.05, 900, 0.18); s.chirp(o, t, 500, 1300, 0.08, 0.06, 'triangle'); s.puff(o, t + 0.5, 0.04, 600, 0.15); return 0.6; } },
  buzz: { cool: 0.8, fn: (s, o, t) => { const c = s.ctx, x = c.createOscillator(), g = c.createGain(); x.type = 'sawtooth'; x.frequency.setValueAtTime(170, t); x.frequency.linearRampToValueAtTime(210, t + 0.9); s._env(g, t, 0.15, 0.8, 0.05); x.connect(g).connect(o); x.start(t); x.stop(t + 1.1); return 1.1; } },
  curl: { cool: 0.6, fn: (s, o, t) => { s.grain(o, t, 7, 0.03, 1100, 0.14, 'bandpass'); s.thump(o, t + 0.2, 220, 120, 0.08, 0.2); return 0.35; } },
  bugDie: { cool: 0.5, fn: (s, o, t) => { s.puff(o, t, 0.12, 1400, 0.25, 'bandpass', 500); s.chirp(o, t, 900, 300, 0.25, 0.14, 'triangle'); return 0.3; } },
  hitTick: { cool: 0.09, cap: 3, vol: 0.5, fn: (s, o, t) => { s.puff(o, t, 0.012, 4200, 0.18, 'highpass'); s.blip(o, t, 1500 + Math.random() * 500, 0.015, 0.08, 'square'); return 0.04; } },
  plip: { cool: 0.12, cap: 3, vol: 0.6, fn: (s, o, t) => { s.chirp(o, t, 900, 1700, 0.035, 0.16); s.puff(o, t, 0.05, 1200, 0.1); return 0.08; } },
  spiderLunge: { cool: 1, fn: (s, o, t) => { s.puff(o, t, 0.25, 2500, 0.3, 'bandpass', 1200, 0.03); s.thump(o, t + 0.05, 130, 60, 0.12, 0.35); return 0.3; } },
  // The house (docs/HOUSE.md, src/house/): people heard from the floor.
  houseStep: { cool: 0.12, cap: 3, always: true, fn: (s, o, t, k = 1) => { s.thump(o, t, 72, 30, 0.34, 0.95 * k); s.puff(o, t, 0.12, 420, 0.4 * k, 'lowpass', 120); s.puff(o, t + 0.05, 0.05, 1800, 0.06 * k, 'bandpass'); return 0.45; } },
  farStep: { cool: 0.2, always: true, fn: (s, o, t, k = 0.5) => { s.thump(o, t, 58, 32, 0.26, 0.75 * k); s.puff(o, t + 0.01, 0.1, 200, 0.4 * k, 'lowpass', 90); return 0.35; } },
  lightClick: { cool: 0.4, always: true, fn: (s, o, t) => { s.puff(o, t, 0.02, 3200, 0.6, 'bandpass'); s.thump(o, t, 240, 120, 0.05, 0.4); for (const k of [0.09, 0.2, 0.36]) s.blip(o, t + k, 118, 0.05, 0.1, 'sawtooth'); return 0.5; } },
  mutter: { cool: 1.2, always: true, fn: (s, o, t, who) => { const f = who === 'professor' ? 105 : 190, n = 5 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) { const p = f * (0.9 + Math.random() * 0.35); s.chirp(o, t + i * 0.13, p, p * (0.86 + Math.random() * 0.2), 0.11, 0.2, 'triangle'); s.puff(o, t + i * 0.13, 0.09, f * 4 * (0.7 + Math.random() * 0.8), 0.1, 'bandpass'); } return n * 0.13 + 0.2; } },
  spongeRub: { cool: 0.13, cap: 3, fn: (s, o, t) => { s.puff(o, t, 0.13, 900, 0.3, 'bandpass', 1700, 0.03); s.chirp(o, t + 0.02, 900, 1300, 0.06, 0.03); return 0.16; } },
  skitter: { cool: 0.5, fn: (s, o, t) => { for (let i = 0; i < 16; i++) s.puff(o, t + i * 0.022 + Math.random() * 0.02, 0.012, 3500 + Math.random() * 2500, 0.16, 'highpass'); return 0.5; } },
  spiderEat: { cool: 1.5, fn: (s, o, t) => { for (let i = 0; i < 5; i++) s.grain(o, t + i * 0.45, 3, 0.02, 900, 0.16, 'lowpass'); return 2.4; } },
};

// Looping beds: start(sfx, out) → stop().
const LOOPS = {
  // Build 72: a battle's din, under everything while duels are near the camera: a scratchy bed of chitin and
  // a rattle of little clicks and scrapes, louder the bigger the fight (watch.js sets the level).
  battle: (s, o) => {
    const c = s.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    n.buffer = s.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.4; g.gain.value = 0.06;
    lfo.frequency.value = 7; lg.gain.value = 0.04; lfo.connect(lg).connect(g.gain);
    n.connect(f).connect(g).connect(o); n.start(); lfo.start();
    const clicks = setInterval(() => { if (!s.ready) return; const t = c.currentTime + Math.random() * 0.1; if (Math.random() < 0.7) s.puff(o, t, 0.01, 2500 + Math.random() * 3000, 0.12, 'highpass'); if (Math.random() < 0.35) s.thump(o, t, 160 + Math.random() * 120, 70, 0.05, 0.12); }, 70);
    return () => { clearInterval(clicks); n.stop(); lfo.stop(); };
  },
  rain: (s, o) => {
    const c = s.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    // A soft patter (build 14: was a bright 2.5 kHz hiss with a drip every 90 ms).
    n.buffer = s.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.5; g.gain.value = 0.12;
    n.connect(f).connect(g).connect(o); n.start();
    const drip = setInterval(() => { if (s.ready && Math.random() < 0.6) s.puff(o, c.currentTime + Math.random() * 0.2, 0.04, 700 + Math.random() * 700, 0.1, 'bandpass'); }, 180);
    return () => { clearInterval(drip); n.stop(); };
  },
  mower: (s, o) => {
    const c = s.ctx, a = c.createOscillator(), b = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    a.type = 'sawtooth'; a.frequency.value = 48; b.type = 'sawtooth'; b.frequency.value = 50.5; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.18;
    a.connect(f); b.connect(f); f.connect(g).connect(o); a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  },
  spider: (s, o) => {
    const c = s.ctx, a = c.createOscillator(), b = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    a.type = 'triangle'; a.frequency.value = 70; b.type = 'sine'; b.frequency.value = 1240; lfo.frequency.value = 5; lg.gain.value = 0.02;
    const bg = c.createGain(); bg.gain.value = 0.02; lfo.connect(lg).connect(bg.gain);
    g.gain.value = 0.25; a.connect(g); b.connect(bg).connect(g); g.connect(o); a.start(); b.start(); lfo.start();
    // And its many feet, lightly.
    const steps = setInterval(() => { if (s.ready) s.grain(o, c.currentTime, 8, 0.03, 3500, 0.06, 'bandpass'); }, 600);
    return () => { clearInterval(steps); a.stop(); b.stop(); lfo.stop(); };
  },
  fireants: (s, o) => {
    const c = s.ctx, tick = setInterval(() => { if (s.ready) s.grain(o, c.currentTime, 3, 0.02, 5000, 0.25, 'highpass'); }, 70);
    return () => clearInterval(tick);
  },
  // Ambience (build 11.6): the yard's breeze and birdsong; the nest's earthy hum.
  yard: (s, o) => {
    const c = s.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    n.buffer = s.noise; n.loop = true; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0.08; lfo.frequency.value = 0.13; lg.gain.value = 0.05; lfo.connect(lg).connect(g.gain);
    n.connect(f).connect(g).connect(o); n.start(); lfo.start();
    const bird = setInterval(() => { if (s.ready && Math.random() < 0.5) { const t = c.currentTime + Math.random(), f0 = 2600 + Math.random() * 1600; s.chirp(o, t, f0, f0 * 1.25, 0.07, 0.05); s.chirp(o, t + 0.1, f0 * 1.2, f0 * 0.9, 0.08, 0.05); } }, 4000);
    return () => { clearInterval(bird); n.stop(); lfo.stop(); };
  },
  nest: (s, o) => {
    const c = s.ctx, a = c.createOscillator(), b = c.createOscillator(), g = c.createGain();
    a.type = 'sine'; a.frequency.value = 58; b.type = 'sine'; b.frequency.value = 87.5; g.gain.value = 0.1; a.connect(g); b.connect(g); g.connect(o); a.start(); b.start();
    const scratch = setInterval(() => { if (s.ready && Math.random() < 0.4) s.grain(o, c.currentTime + Math.random(), 4, 0.03, 1800, 0.06, 'bandpass'); }, 2500);
    return () => { clearInterval(scratch); a.stop(); b.stop(); };
  },
  // The house at night: the fridge's hum, and the kitchen clock.
  fridge: (s, o) => {
    const c = s.ctx, a = c.createOscillator(), b = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); a.type = 'sawtooth'; a.frequency.value = 50; b.type = 'sine'; b.frequency.value = 100.6; f.type = 'lowpass'; f.frequency.value = 210; g.gain.value = 0.13; a.connect(f); b.connect(f); f.connect(g).connect(o); a.start(); b.start();
    let n = 0; const tick = setInterval(() => { if (s.ready) s.puff(o, c.currentTime + 0.02, 0.012, n++ % 2 ? 2300 : 2900, 0.1, 'bandpass'); }, 1000);
    return () => { clearInterval(tick); a.stop(); b.stop(); };
  },
  // Region flavour: crickets in the grass, drips in the wet ground.
  crickets: (s, o) => {
    const c = s.ctx, tick = setInterval(() => { if (!s.ready) return; const t = c.currentTime; for (let i = 0; i < 3; i++) s.blip(o, t + i * 0.045, 4300 + Math.random() * 200, 0.025, 0.05, 'sine'); }, 650);
    return () => clearInterval(tick);
  },
  wet: (s, o) => {
    const c = s.ctx, tick = setInterval(() => { if (s.ready && Math.random() < 0.6) s.chirp(o, c.currentTime + Math.random() * 0.4, 900 + Math.random() * 700, 1600 + Math.random() * 600, 0.05, 0.1); }, 700);
    return () => clearInterval(tick);
  },
  // Builders chipping away, while you watch the nest.
  chipping: (s, o) => {
    const c = s.ctx, tick = setInterval(() => { if (s.ready) s.grain(o, c.currentTime, 2, 0.05, 900, 0.15, 'lowpass'); }, 260);
    return () => clearInterval(tick);
  },
  trail: (s, o) => {
    const c = s.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = s.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 2; g.gain.value = 0.05;
    n.connect(f).connect(g).connect(o); n.start(); return () => n.stop();
  },
  // A caterpillar chewing leaves (build 15: was a dull thud every 330 ms that
  // nobody could place): crisp little crunches in uneven pairs, with pauses.
  munch: (s, o) => {
    const c = s.ctx, tick = setInterval(() => { if (!s.ready || Math.random() < 0.35) return; const t = c.currentTime + Math.random() * 0.1; s.grain(o, t, 3, 0.012, 2400, 0.07, 'bandpass'); if (Math.random() < 0.6) s.grain(o, t + 0.13, 3, 0.012, 2000, 0.06, 'bandpass'); }, 420);
    return () => clearInterval(tick);
  },
};

export const sfx = new Sfx();
