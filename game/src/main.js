// Underfoot: boot, shared app state, fixed-step simulation and the render loop.
import * as THREE from 'three';
import SIM from './sim/sim.js';
import { PS1Pipeline } from './render/ps1/pipeline.js';
import { useSnapUniforms } from './render/ps1/materials.js';
import { SurfaceView } from './render/views/surfaceView.js';
import { NestView } from './render/views/nestView.js';
import { createUI } from './ui/ui.js';
import { Callout } from './ui/callout.js';
import { TitleMenu, loadOptions } from './ui/title.js';
import { BossIntro } from './ui/bossIntro.js';
import { PerfHud } from './ui/perfHud.js';
import { sfx } from './audio/sfx.js';
import { soundWatch, tapSounds } from './audio/watch.js';
import { music, renderMusicWav } from './audio/music.js';
import { LabelLayer } from './ui/labels.js';
import { attachPointer } from './input/pointer.js';
import { loadGame, saveGame, clearSave, saveMap, loadMap, NEW_GAME_SEED, loadProblem, freezeSaves, unfreezeSaves } from './game/save.js';
import { clearActiveCard, switchTo, newColonyIn, deleteSlot, exportFile, importFile, slotMeta, slotOf, touchActive, takeNewColonyFlag } from './game/slots.js';
import { Cinematic, renderScoreWav } from './intro/cinematic.js';
import { uiScale } from './config.js';
import { detectPhone, phoneGuards } from './device.js';
import { GROUND_TINT } from './render/views/yardScenery.js';
import { House } from './house/index.js'; // Phase 2 (docs/HOUSE.md): its own mode, apart from the yard
import './ui/ui.css';
import './ui/themes.css'; // UI themes, picked under Options → Look
import './ui/phone.css'; // the phone layout: only under html.phone (docs/PHONE.md)

const STEP = 0.05; // the sim's fixed tick (20 Hz)

const canvas = document.getElementById('c');
// The phone layer (docs/PHONE.md): decided once, here. Desktop runs exactly as before.
const PHONE = detectPhone(loadOptions().layout);
document.documentElement.classList.toggle('phone', PHONE);
if (PHONE){ phoneGuards(canvas);
  // Sound back after a call, the lock screen or another app (iOS leaves it suspended or "interrupted").
  const wake = () => { try { if (sfx.ctx && sfx.ctx.state !== 'running') sfx.ctx.resume(); } catch (e) { /* not started yet */ } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); window.addEventListener('pageshow', wake); window.addEventListener('touchend', wake, { passive: true }); }
const pipeline = new PS1Pipeline(canvas, { phone: PHONE });
useSnapUniforms(pipeline.uniforms);
const perf = new PerfHud(pipeline.renderer); // build 80: F3 shows where each frame goes

const s0 = loadGame();
if (takeNewColonyFlag() && !s0.queen.placed) s0.seen.film = true; // build 76: a new colony in a slot skips the film (it's had its showing)
// Build 40: say so when a save couldn't be loaded (it is kept aside, never overwritten).
if (loadProblem) s0.player.msg = loadProblem.recovered ? 'Your last save could not be loaded, so the backup from a minute before it was. (The unreadable one is kept.)' : 'Your saved colony could not be loaded. It has been kept aside, and a new colony started.';
// Everything the UI, input and views share.
const app = {
  s: s0,
  view: s0.phase === 'dig' || s0.player.inNest ? 'nest' : 'surface',
  placing: null,
  menu: null,
  menuCell: null,
  paused: false,
  zoomMul: 1,
  panY: 0,
  panX: 0,
  fps: 0,
  confirmAction: null,
  insets: { top: 0, bottom: 0, h: 1 },
  opts: loadOptions(),
  phone: PHONE,
  reset() {
    clearSave();
    clearActiveCard(); // (bug sweep: the card doesn't show the colony just cleared)
    this.mapFresh = true; // a new colony starts with an empty map
    mapSaved = 0; // and its photo is saved afresh
    this.shownBtns = {}; // and the top buttons appear again as they come to mean something (build 62)
    this.s = SIM.create(NEW_GAME_SEED);
    this.s.seen.film = true; // the film plays once per player, not on every reset
    this.placing = null;
    this.view = 'nest';
    this.panY = 0; this.panX = 0;
    ui.closeMenu();
  },
  // Build 74: the room being placed, as a plan under the cursor (or where a touch put it): its footprint, wall,
  // doorways, the cells to dig, and whether it fits (with why not). Worked out again only when something changes.
  ghostPlan() {
    const p = this.placing; if (!p || p.kind !== 'room') return null;
    const c = this.ghostCell || this.nestHover, s = this.s; if (!c) return null;
    const k = p.key + c + ':' + s.nest.ver + ':' + s.nest.digOrders.length + ':' + s.colony.buildQueue.length + ':' + s.nest.rooms.length;
    if (this._ghostK !== k) { this._ghostK = k; this._ghost = SIM.snapPlan(s, p.key, c[0], c[1]); }
    return this._ghost;
  },
};

const views = { surface: new SurfaceView(), nest: new NestView() };
const ui = createUI(app);
app.callout = new Callout(app, views);
attachPointer(canvas, app, ui, views);
const labels = new LabelLayer(document.getElementById('labels'));

// The opening film plays once for a new colony, and again from Help.
let cine = null;
// The yard map is a photo from straight above, pieced together a region at
// a time: each region is photographed (real scenery, no creatures) the first
// time it is built near you, at MAP_K px a tile. Regions not photographed
// yet show their ground's colour (you won't have seen them anyway).
const MAP_K = 2;
const photoQ = [];
let mapFor = null;
function mapCanvas() {
  const s = app.s, w = s.world;
  if (mapFor !== w) {
    mapFor = w; photoQ.length = 0;
    const c = (app.mapCanvas = document.createElement('canvas'));
    c.width = w.W * MAP_K; c.height = w.H * MAP_K;
    const g = c.getContext('2d');
    g.fillStyle = '#2e4a1c'; g.fillRect(0, 0, c.width, c.height);
    SIM.AREAS.forEach((A, i) => { const b = SIM.areaBounds(i); g.fillStyle = GROUND_TINT[A.ground] || GROUND_TINT.grass; g.fillRect(b.x0 * MAP_K, b.y0 * MAP_K, SIM.AREA * MAP_K, SIM.AREA * MAP_K); });
    app.mapDone = new Set(); app.mapImgs = {};
    // Photos from earlier sessions of this colony: one small JPEG per region (build 65), or, from older
    // saves, one image of the whole map, cut into regions as it loads. Only regions not photographed again
    // already this session.
    const m = loadMap(), n = SIM.AREA * MAP_K;
    const put = (i, img, sx, sy, k) => { if (mapFor !== w || app.mapDone.has(i)) return; const b = SIM.areaBounds(i); g.drawImage(img, sx, sy, n * k, n * k, b.x0 * MAP_K, b.y0 * MAP_K, n, n); app.mapDone.add(i); app.mapImgs[i] = regionJpeg(c, i); };
    if (m && !app.mapFresh && m.regions) for (const [i, url] of Object.entries(m.regions)) { const img = new Image(); img.onload = () => put(+i, img, 0, 0, img.width / n); img.src = url; }
    else if (m && !app.mapFresh && m.img) { const img = new Image(); img.onload = () => { const k = img.width / c.width; for (const i of m.done) { const b = SIM.areaBounds(i); put(i, img, b.x0 * MAP_K * k, b.y0 * MAP_K * k, k); } }; img.src = m.img; }
    app.mapFresh = false;
  }
  return app.mapCanvas;
}
// One region of the map as a small JPEG (a couple of milliseconds; the whole map took far longer).
function regionJpeg(c, i) { const b = SIM.areaBounds(i), n = SIM.AREA * MAP_K, r = document.createElement('canvas'); r.width = r.height = n; r.getContext('2d', { willReadFrequently: true }).drawImage(c, b.x0 * MAP_K, b.y0 * MAP_K, n, n, 0, 0, n, n); return r.toDataURL('image/jpeg', 0.72); }
// Saved with the game, when a new photo has come in since last time: just the regions' JPEGs, already made.
let mapSaved = 0;
function saveMapIfNew() { if (app.mapDone && app.mapDone.size !== mapSaved) { mapSaved = app.mapDone.size; saveMap(app.mapImgs); } }
views.surface.onRegionLoaded = (i) => { mapCanvas(); if (!app.mapDone.has(i) && !photoQ.includes(i)) photoQ.push(i); };

// Only a region still built near you is photographed (one that's been thrown
// away again is queued afresh when it's next built).
const built = (i) => { const R = views.surface.scenery && views.surface.scenery.regions[i]; return !!(R && R.near); };

// Render part of the yard (tiles) from straight above into a canvas px wide.
// Rain, creatures, scent and the PS1 vertex snapping are switched off for it,
// and the fog pushed out of reach (switching it off would make every
// material compile again). The targets and the copy pass are kept.
const shot = { px: 0, ph: 0 };
// Linear to sRGB into an 8-bit target we can read back.
function copyPass() {
  if (!shot.quad) {
    shot.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = clamp(texture2D(t, vUv).rgb, 0.0, 1.0); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)), 1.0); }',
    }));
    shot.qs = new THREE.Scene(); shot.qs.add(shot.quad);
    shot.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  return shot;
}
function photo(x0, y0, tw, th, px, done) {
  const sv = views.surface, T = SIM.T, ph = Math.round((px * th) / tw), r = pipeline.renderer;
  if (shot.px !== px || shot.ph !== ph) {
    if (shot.rtA) { shot.rtA.dispose(); shot.rtB.dispose(); }
    Object.assign(shot, { px, ph, rtA: new THREE.WebGLRenderTarget(px, ph, { type: THREE.HalfFloatType, depthBuffer: true }), rtB: new THREE.WebGLRenderTarget(px, ph), buf: new Uint8Array(px * ph * 4) });
    copyPass().quad.material.uniforms.t.value = shot.rtA.texture;
  }
  const cx = (x0 + tw / 2) * T, cz = (y0 + th / 2) * T;
  const cam = new THREE.OrthographicCamera((-tw * T) / 2, (tw * T) / 2, (th * T) / 2, (-th * T) / 2, 1, 8000);
  cam.position.set(cx, 4000, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz);
  const fog = sv.scene.fog, near = fog.near, far = fog.far, rain = sv.rain.visible, dyn = sv.dyn.visible, scent = sv.scent && sv.scent.visible, snap = pipeline.uniforms.uSnap.value.clone();
  fog.near = 1e8; fog.far = 1e9; sv.rain.visible = false; sv.dyn.visible = false; if (sv.scent) sv.scent.visible = false; pipeline.uniforms.uSnap.value.set(1e5, 1e5);
  r.setRenderTarget(shot.rtA); r.render(sv.scene, cam);
  r.setRenderTarget(shot.rtB); r.render(shot.qs, shot.qcam);
  r.setRenderTarget(null);
  fog.near = near; fog.far = far; sv.rain.visible = rain; sv.dyn.visible = dyn; if (sv.scent) sv.scent.visible = scent; pipeline.uniforms.uSnap.value.copy(snap);
  const toCanvas = () => {
    // GL rows run bottom-up.
    // (Memory-backed, build 65: encoding it as a JPEG then takes a fraction of a millisecond, not ~20 ms.)
    const c = document.createElement('canvas'); c.width = px; c.height = ph;
    const g = c.getContext('2d', { willReadFrequently: true }), img = g.createImageData(px, ph), buf = shot.buf;
    for (let y = 0; y < ph; y++) img.data.set(buf.subarray((ph - 1 - y) * px * 4, (ph - y) * px * 4), y * px * 4);
    g.putImageData(img, 0, 0);
    return c;
  };
  // Read back without stalling the frame when we can wait for it; one at a time.
  if (done) { shot.busy = true; r.readRenderTargetPixelsAsync(shot.rtB, 0, 0, px, ph, shot.buf).then(() => { shot.busy = false; done(toCanvas()); }, () => { shot.busy = false; }); return null; }
  r.readRenderTargetPixels(shot.rtB, 0, 0, px, ph, shot.buf);
  return toCanvas();
}
// Photograph region i into the map: now (sync), or read back in the
// background and pasted in when it arrives.
app.photoRegion = (i, sync = true) => {
  const b = SIM.areaBounds(i), c = mapCanvas(), w = app.s.world;
  const paste = (img) => { if (mapFor !== w) return; c.getContext('2d').drawImage(img, b.x0 * MAP_K, b.y0 * MAP_K); app.mapDone.add(i); app.mapImgs[i] = img.toDataURL('image/jpeg', 0.72); };
  const img = photo(b.x0, b.y0, SIM.AREA, SIM.AREA, SIM.AREA * MAP_K, sync ? null : paste);
  if (img) paste(img);
};
// The map as it stands, with any waiting photos taken first.
app.snapshotMap = () => {
  const c = mapCanvas();
  while (photoQ.length) { const i = photoQ.shift(); if (built(i)) app.photoRegion(i); }
  return c;
};

// Build 67: the nest, built and its shaders compiled while something else is on screen (the film's black
// pre-roll, or the title), so the first frame inside it doesn't stall. A first run starts in the nest.
let nestWarm = 0;
function warmNest() {
  if (nestWarm < 0) return;
  if (++nestWarm === 5) views.nest.update(app, clock, pipeline.aspect);
  else if (nestWarm === 6) {
    nestWarm = -1;
    pipeline.warm(views.nest.scene, views.nest.camera).catch(() => {});
    pipeline.warm(copyPass().qs, shot.qcam).catch(() => {}); // the map photos' copy pass
  }
}

app.playFilm = () => {
  if (cine) return;
  ui.closeMenu();
  title.close();
  cine = new Cinematic(pipeline, views.surface, app, () => { cine = null; app.s.seen.film = true; last = performance.now(); music.hush(false); title.open(); });
  cine.start();
};

// The house (Phase 2, slice H1): the yard is saved and holds still while you're in there.
let house = null;
app.playHouse = () => {
  if (house || cine) return;
  saveGame(app.s); ui.closeMenu(); title.close(); app.paused = true; labels.set([]);
  house = new House({ app, pipeline, sfx, music, quiet: () => hear.quiet(), onExit: () => { house = null; app.paused = false; last = performance.now(); title.open(); } });
};
// The title screen and main menu (ui/title.js), over the live yard.
let swapping = false;
async function swapColony(swap) {
  if (swapping) return; swapping = true;
  if (!saveGame(app.s)) { swapping = false; ui.flash('Couldn\u2019t switch colonies: this browser\u2019s storage is full or blocked, so this colony couldn\u2019t be saved first.', /^Couldn/, 6000); return; } // (bug sweep)
  touchActive(app.s); saveMapIfNew(); freezeSaves();
  let ok = false; try { ok = await swap(); } catch (e) { ok = false; ui.flash('Couldn\u2019t switch colonies: this browser\u2019s storage is full or blocked. Your colony is still saved here.', /^Couldn/, 6000); }
  if (ok) { location.reload(); return; } // (stays frozen and swapping until the page goes)
  unfreezeSaves(); swapping = false;
}
// Build 78: bosses' and champions' introductions (ui/bossIntro.js).
const bossIntro = new BossIntro(app, { shake: (k) => { views.surface.shake = Math.max(views.surface.shake, k); } });
const title = new TitleMenu(app, {
  help: () => ui.openHelp(),
  film: () => app.playFilm(),
  house: () => app.playHouse(),
  applyOptions,
  // Build 76: colonies. A switch saves the one you're in, swaps them over and reloads; nothing is saved after.
  // Build 79 (QA): once a swap is under way nothing else starts one (a second click could save the old colony
  // over the new), and if the browser's storage fails, saving resumes and you're told.
  switchTo: (id) => swapColony(() => switchTo(id)),
  newColony: (id) => swapColony(() => newColonyIn(id)),
  deleteSlot: (id) => deleteSlot(id),
  exportFile: () => { saveGame(app.s); exportFile(app.s, slotOf(slotMeta(), slotMeta().active).name); },
  importFile: async (file, id) => { if (swapping) return; const active = slotMeta().active === id; if (active) { swapping = true; freezeSaves(); } try { await importFile(file, id); } catch (e) { if (active) { unfreezeSaves(); swapping = false; } throw e; } if (active) location.reload(); },
});
app.openTitle = () => title.open();
// Graphics: Auto starts sharp and may step down; Sharp and Fast are fixed.
function applyOptions() {
  // The UI theme (Options → Look): none is the classic look.
  if (app.opts.skin && app.opts.skin !== 'classic') document.documentElement.dataset.skin = app.opts.skin; else delete document.documentElement.dataset.skin;
  pipeline.setQuality(app.opts.graphics === 'fast' ? 2 : 0);
  sfx.setOn(app.opts.sound !== false);
  const V = { off: 0, quiet: 0.45, loud: 1 };
  sfx.setVolumes(V[app.opts.fx] ?? 1, V[app.opts.music] ?? 0.45);
}
// Game sounds (audio/): what changed each frame, and button taps.
const hear = soundWatch(app, views);
tapSounds();

let cssW = 0, cssH = 0;
// How much of the screen the HUD covers, so cameras can centre in the rest.
const hudTop = document.getElementById('top');
const bars = [document.getElementById('bar'), document.getElementById('barn')];
function measureHud() {
  const top = hudTop.getBoundingClientRect().bottom;
  const bar = bars.find((b) => !b.classList.contains('hidden') && (!app.phone || b.getClientRects().length > 0)); // (bug sweep: on phones, not one a sheet hides; the desktop keeps its framing, title included)
  const bottom = bar ? cssH - bar.getBoundingClientRect().top : 0;
  app.insets = { top: Math.min(top, cssH * 0.4), bottom: Math.min(bottom, cssH * 0.3), h: cssH };
}
function resize() {
  cssW = window.innerWidth;
  cssH = window.innerHeight;
  // Big screens get a bigger HUD (ui.css reads --ui).
  document.documentElement.style.setProperty('--ui', uiScale(cssW, cssH).toFixed(3));
  pipeline.resize(cssW, cssH);
}
window.addEventListener('resize', resize);
resize();

// The sim steps at 20 Hz but the screen draws at 60 or more. Each creature
// remembers where it was before the last step, and is drawn that fraction of
// the way to where it is now, so motion is smooth at any frame rate. A jump
// of more than two tiles (into or out of the nest) is drawn as a jump.
function snapshot(s) {
  for (const a of s.ants) { a.x0 = a.x; a.y0 = a.y; a.nx0 = a.nx; a.ny0 = a.ny; }
  for (const c of [s.spider, s.cat, ...(s.critters || [])]) if (c) { c.x0 = c.x; c.y0 = c.y; }
}
function blend(s, k) {
  const saved = [];
  const mix = (o, kx, ky, kx0, ky0, far) => {
    const x0 = o[kx0], y0 = o[ky0];
    if (x0 == null || Math.abs(o[kx] - x0) + Math.abs(o[ky] - y0) > far) return;
    saved.push([o, kx, ky, o[kx], o[ky]]);
    o[kx] = x0 + (o[kx] - x0) * k; o[ky] = y0 + (o[ky] - y0) * k;
  };
  if (k < 1) {
    for (const a of s.ants) { mix(a, 'x', 'y', 'x0', 'y0', 2 * SIM.T); mix(a, 'nx', 'ny', 'nx0', 'ny0', 2); }
    for (const c of [s.spider, s.cat, ...(s.critters || [])]) if (c) mix(c, 'x', 'y', 'x0', 'y0', 2 * SIM.T);
  }
  return () => { for (const [o, kx, ky, x, y] of saved) { o[kx] = x; o[ky] = y; } };
}

let slow = 0, fast = 0, raisedAt = -1e9, noRaise = false; // auto quality (build 65: it can step back up)
const nameV = new THREE.Vector3();
let last = performance.now(), acc = 0, hudT = 0, saveT = 0, frames = 0, fpsT = 0, clock = 0;
// Build 67: a start without the film (on the title) builds the yard round home a slice a frame behind a
// hidden canvas, compiles it in the background, then fades it in (boot: 1 building, 2 compiling, 0 done).
// It used to build it all in the first frame, which froze with the title showing for seconds.
let boot = 0, bootN = 0;
function startBoot() { boot = 1; app.softLoad = true; document.body.classList.add('booting'); }
function stepBoot() {
  if (boot !== 1 || ++bootN < 5 || views.surface.loading() > 0) return;
  boot = 2; app.softLoad = false;
  const done = () => { boot = 0; document.body.classList.remove('booting'); };
  pipeline.warm(views.surface.scene, views.surface.camera).then(done, done);
}
let wasInNest = app.s.player.inNest;

// Build 50: a daughter's nest as the nest view sees it: the game state with her nest, queen and eggs in place
// of the main ones (everything else reads through). One per daughter, kept while the save is the same.
const dviews = new Map();
function daughterApp(app, s, key) {
  const d = (s.daughters || []).find((q) => q.key === key); if (!d) return app;
  let v = dviews.get(key);
  if (!v || v.s !== s || v.d !== d) {
    const f = Object.create(s), col = Object.create(s.colony);
    Object.defineProperty(f, 'nest', { get: () => SIM.daughterNest(d) });
    f.dhKey = key; f.phase = 'daughter'; f.repairs = []; f.colony = col;
    f.queen = { placed: true, level: 1, hp: 100, x: 20, y: 8, get room() { return SIM.daughterNest(d).rooms[0]; } };
    const slots = () => SIM.daughterNest(d).rooms.slice(2);
    Object.defineProperty(col, 'buildQueue', { get: () => (d.rooms || []).map((r, i) => (r && !r.done ? { ...slots()[i], room: r.key, progress: r.progress || 0 } : null)).filter(Boolean) });
    Object.defineProperty(col, 'eggs', { get: () => (SIM.daughterCount(s, d) < SIM.dcap(s, d) ? [{ caste: 'forager', t: Math.max(0, Math.min(30, d.eggT)), need: 30 }] : []) });
    const a2 = Object.create(app); a2.s = f; a2.placing = null;
    v = { s, d, app: a2 }; dviews.set(key, v);
  }
  return v.app;
}

let drawnAt = -1e9;
function frame(now) {
  // Phones' Battery saver (docs/PHONE.md): draw at most 30 times a second (a frame is skipped, not slowed: dt spans it).
  if (app.phone && app.opts.battery && now - drawnAt < 1000 / 30 - 3) { requestAnimationFrame(frame); return; }
  drawnAt = now;
  perf.begin(now);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  const s = app.s;
  if (cine) {
    hear.quiet(); music.hush(true, 0); // (bug sweep: the game's beds and music stay out from under the film's own score)
    // While recording (filmStep), the recorder draws every frame itself.
    if (!cine.manual) {
      if (!cine.ready) warmNest();
      clock += dt;
      views.surface.update(app, clock, pipeline.aspect);
      cine.update(dt);
      if (cine) cine.render();
    }
    labels.set([]);
    requestAnimationFrame(frame);
    return;
  }
  if (house) { house.frame(dt, pipeline.aspect); if (house) pipeline.render(house.scene, house.camera); perf.end(app, pipeline); requestAnimationFrame(frame); return; }
  // Build 69: smooth zoom. The wheel and the Zoom button set a target; the camera eases to it (about a fifth
  // of a second). A pinch sets the zoom directly.
  if (app.zoomTarget != null) { app.zoomMul += (app.zoomTarget - app.zoomMul) * Math.min(1, dt * 14); if (Math.abs(app.zoomTarget - app.zoomMul) < 0.002) { app.zoomMul = app.zoomTarget; app.zoomTarget = null; } }
  // Build 71: in a big fight near you, the camera eases in a little (15%), and back out after; not if you've
  // zoomed by hand in the last few seconds.
  { const want = app.battle && performance.now() - (app.zoomTouchedAt || -1e9) > 4000 ? 1.15 : 1; app.battleZoom = (app.battleZoom || 1) + (want - (app.battleZoom || 1)) * Math.min(1, dt * 1.5); }
  bossIntro.check(s); bossIntro.update(dt);
  let newEvents = [];
  if (app.evFor !== s) { app.evFor = s; app.evShift = 0; app.evMark = s.events.length; }
  if (!app.paused) {
    acc += dt;
    while (acc >= STEP) { snapshot(s); SIM.tick(s, STEP); acc -= STEP; perf.tick(); }
    // New sim events since last heard (before the HUD's explainers take them). Build 79: counted from where the
    // last frame left off (the explainers take events off the front), so ones a button raised between frames
    // (Retreat, a great evolution) are heard too.
    newEvents = s.events.slice(Math.max(0, app.evMark - app.evShift)); app.evMark = app.evShift + s.events.length;
    clock += dt;
  } else { acc = 0; if (app.intro) clock += dt; } // (build 78: in an introduction the sim holds still but the scene still moves)
  if (s.player.inNest !== wasInNest) {
    wasInNest = s.player.inNest;
    app.view = wasInNest ? 'nest' : 'surface';
    app.panY = 0; app.panX = 0;
  }

  // Behind the title screen: a slow drift over the yard round home.
  if (app.titleOpen) {
    warmNest();
    const w = s.world, k = performance.now() / 1000;
    app.surfaceFocus = { x: (w.ex + 0.5 + Math.sin(k * 0.05) * 60) * SIM.T, y: (w.ey + 0.5 + Math.sin(k * 0.037) * 40) * SIM.T };
  }
  const view = app.view === 'nest' && !app.titleOpen ? views.nest : views.surface;
  // Build 50: inside a daughter's nest the nest view draws hers: her chambers, her queen, her ants.
  const dkey = view === views.nest && s.player.inNest && s.player.nestKey, vapp = dkey ? daughterApp(app, s, dkey) : app;
  // Draw creatures part way between the last two sim steps, then put them back.
  perf.lap('sim');
  const restore = blend(s, app.paused ? 1 : acc / STEP);
  view.update(vapp, clock, pipeline.aspect);
  perf.lap('update');
  if (boot) stepBoot();
  if (!boot) pipeline.render(view.scene, view.camera); // (drawing while it loads would only compile shaders the slow way)
  perf.lap('draw');
  restore();
  if (!app.titleOpen) { hear(s, newEvents); if (newEvents.length && app.events) app.events(newEvents); }
  else hear.quiet();
  // The music follows the game: the title, the yard or the nest, tension, rain.
  music.set(app.titleOpen ? 'title' : app.view === 'nest' ? 'nest' : 'yard', app.titleOpen ? 0 : hear.mood(s), s.rain.on && !app.titleOpen, app.titleOpen ? {} : hear.score(s, dt)); // build 77: the songs
  // One map photo a frame, for regions just built.
  if (photoQ.length && view === views.surface && !shot.busy) { const i = photoQ.shift(); if (built(i)) app.photoRegion(i, false); }
  if (app.view === 'nest') {
    labels.set(views.nest.labels.map((l) => {
      const p = views.nest.project(l.x, l.y, l.z, cssW, cssH);
      return { text: l.text, x: l.kind === 'band' ? Math.max(8, p.x) : p.x, y: p.y, kind: l.kind };
    }));
  } else if (app.view === 'surface' && !app.titleOpen) {
    // Names over your Elites and Legends (build 15), the twelve nearest the view's middle.
    const cam = views.surface.camera, tg = views.surface.target, out = [];
    const named = s.ants.filter((a) => !a.team && a.name && a.state !== 'dead' && a.state !== 'in' && a.state !== 'away' && a.state !== 'build' && a.state !== 'nest')
      .sort((a, b) => Math.hypot(a.x - tg.x, a.y - tg.z) - Math.hypot(b.x - tg.x, b.y - tg.z)).slice(0, 12);
    for (const a of named) {
      nameV.set(a.x, 9, a.y).project(cam);
      if (nameV.z > 1 || Math.abs(nameV.x) > 1.05 || Math.abs(nameV.y) > 1.05) continue;
      out.push({ text: a.legend || a.title ? `★ ${a.name}` : a.name, x: (nameV.x * 0.5 + 0.5) * cssW, y: (-nameV.y * 0.5 + 0.5) * cssH, kind: a.legend || a.title ? 'legend' : 'name' });
    }
    // Build 73: the hovered ant's label: who it is and its health.
    { const a = app.hoverAnt; if (a && a.state !== 'dead') { nameV.set(a.x, 14, a.y).project(cam);
      if (nameV.z <= 1 && Math.abs(nameV.x) <= 1.05 && Math.abs(nameV.y) <= 1.05) { const C = SIM.CASTES[a.caste] || SIM.CASTES.forager, R = a.team ? SIM.RIVALS[a.team - 1] : null, mx = a.team ? C.hp : SIM.maxHp(s, a);
        const who = a.isPlayer ? 'You' : a.name ? `${a.name}${a.title ? ' ' + a.title : ''} · ${C.name}` : R ? `${R.name.replace(/s$/, '')} ${C.name.toLowerCase()}` : C.name;
        out.push({ text: `${who} · ${Math.max(0, Math.ceil(a.hp))}/${Math.round(mx)}`, x: (nameV.x * 0.5 + 0.5) * cssW, y: (-nameV.y * 0.5 + 0.5) * cssH, kind: a.team ? 'hover-r' : 'hover' }); } } }
    // Build 71: a "!" over each ant answering the Defend call, for two seconds.
    for (const a of s.ants) { if (!(s.t - (a.defendMark ?? -9) < 2) || a.state === 'dead') continue; nameV.set(a.x, 10, a.y).project(cam);
      if (nameV.z > 1 || Math.abs(nameV.x) > 1.05 || Math.abs(nameV.y) > 1.05) continue; out.push({ text: '!', x: (nameV.x * 0.5 + 0.5) * cssW, y: (-nameV.y * 0.5 + 0.5) * cssH, kind: 'alert' }); }
    // Build 27: duel numbers and crits, rising and fading over a second.
    for (const q of s.pops || []) {
      const age = s.t - q.t; if (age < 0 || age > 1.1) continue;
      nameV.set(q.x, 6, q.y).project(cam);
      if (nameV.z > 1 || Math.abs(nameV.x) > 1.05 || Math.abs(nameV.y) > 1.05) continue;
      out.push({ text: q.text, x: (nameV.x * 0.5 + 0.5) * cssW, y: (-nameV.y * 0.5 + 0.5) * cssH - age * 26, kind: 'pop-' + q.k, o: Math.min(1, (1.1 - age) * 2.5) });
    }
    labels.set(out);
  } else labels.set([]);

  frames++;
  fpsT += dt;
  if (fpsT >= 1) {
    app.fps = frames; frames = 0; fpsT = 0;
    // Three slow seconds in a row: drop a quality step. Build 65: ten smooth ones (55+) step back up, so one
    // busy moment doesn't leave the whole session blurrier; a step that proves too slow again within 30 s
    // after being raised stays down for good, so it never flickers. Skipped while paused.
    const auto = !app.paused && app.opts.graphics === 'auto', cap = app.phone && app.opts.battery ? 30 : 60; // (bug sweep: measured against Battery saver's 30, not 60)
    slow = auto && app.fps < cap * 0.66 ? slow + 1 : 0;
    fast = auto && app.fps >= cap * 0.92 ? fast + 1 : 0;
    if (slow >= 3) { slow = 0; if (pipeline.setQuality(pipeline.quality + 1) && clock - raisedAt < 30) noRaise = true; }
    if (fast >= 10 && pipeline.quality > 0 && !noRaise) { fast = 0; pipeline.setQuality(pipeline.quality - 1); raisedAt = clock; }
  }
  hudT += dt;
  if (hudT > 0.2) { hudT = 0; ui.checkExplainers(); ui.update(); measureHud(); }
  saveT += dt;
  if (saveT > 10) { saveT = 0; const ok = saveGame(app.s); saveMapIfNew(); if (ok) touchActive(app.s); if (ok && !app.titleOpen && app.s.queen.placed) ui.saved(); }
  perf.end(app, pipeline);
  requestAnimationFrame(frame);
}

window.addEventListener('pagehide', () => { saveGame(app.s); saveMapIfNew(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveGame(app.s); saveMapIfNew(); } }); // (phones often never send pagehide)
ui.update();
measureHud();
applyOptions();
// A first run opens with the film (then the menu); later runs on the menu.
if (app.s.phase === 'dig' && !app.s.seen.film) app.playFilm();
else { title.open(); startBoot(); }
requestAnimationFrame(frame);

// For automated tests and debugging in the console.
// filmStep(dt) advances the opening film by exactly dt and draws it, for recording.
const filmStep = (dt) => { if (!cine) return false; clock += dt; views.surface.update(app, clock, pipeline.aspect); cine.step(dt); if (cine) cine.render(); return !!cine; };
// settled(): nothing left loading (regions, map photos): for scripts/desktop-guard.mjs, which needs a still picture.
const settled = () => !(views.surface.scenery && views.surface.scenery.busy) && !photoQ.length && !shot.busy;
window.UNDERFOOT = { app, SIM, views, pipeline, ui, sfx, renderScoreWav, renderMusicWav, filmStep, bossIntro, perf, settled, get house() { return house; } };
