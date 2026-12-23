/* global UNDERFOOT */
// End-to-end check of the house (Phase 2, slice H1): enters it from the title and plays the night with real mouse,
// touch and keys, on a desktop window and a phone. Fails on any page error or a step that doesn't happen.
//   node scripts/e2e-house.mjs            (part of npm run test:e2e; DIST=<dir> uses a build you already have)
import { build, preview } from 'vite';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.SHOTS || path.resolve('e2e-shots'); fs.mkdirSync(SHOTS, { recursive: true });
const outDir = process.env.DIST || 'dist-e2e-house'; if (!process.env.DIST) await build({ logLevel: 'warn', build: { outDir } });
const server = await preview({ build: { outDir }, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn' }), url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];

async function play(name, opts, layout) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), touch = !!opts.hasTouch, step = (m) => console.log(`${name.padEnd(8)}| ${m}`);
  page.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(`${name} console: ${m.text()}`); });
  await page.addInitScript((l) => { try { if (!localStorage.getItem('underfoot-options')) localStorage.setItem('underfoot-options', JSON.stringify({ layout: l, graphics: 'fast' })); } catch (e) { /* blocked */ } }, layout);
  const need = (ok, what) => { if (!ok) throw new Error(`${name}: ${what}`); step(what); };
  const S = (fn, arg) => page.evaluate(fn, arg), wait = (fn, ms = 20000) => page.waitForFunction(fn, null, { timeout: ms });
  const tap = (sel) => (touch ? page.tap(sel) : page.click(sel));
  await page.goto(url); await wait(() => window.UNDERFOOT && window.UNDERFOOT.app); await page.waitForSelector('#cine .skip'); await page.waitForTimeout(800); await tap('#cine .skip'); await page.waitForSelector('#title [data-t="house"], #title button:has-text("The house")');
  const yard = await S(() => JSON.stringify([UNDERFOOT.app.s.t, UNDERFOOT.app.s.ants.length]));
  await S(() => { UNDERFOOT.app.quick = true; }); await tap('#title button:has-text("The house")'); await wait(() => window.UNDERFOOT.house && window.UNDERFOOT.house.ready === 2, 60000);
  need(await S(() => !document.querySelector('#title') || getComputedStyle(document.querySelector('#title')).display === 'none'), 'the title and the yard’s HUD step aside');
  // Rules run at speed here; everything the player does goes through the page.
  const adv = (sec) => S((n) => { const h = UNDERFOOT.house; for (let i = 0; i < n * 20; i++) h.tickOnce(); }, sec), you = () => S(() => { const s = UNDERFOOT.house.s, a = s.ants.find((q) => q.id === s.you); return a && { x: a.x, y: a.y, carry: a.carry, state: a.state }; });
  await adv(7); await wait(() => UNDERFOOT.house.s.phase === 'cross' && !document.querySelector('#house').classList.contains('quiet'));
  const a0 = await you(), W = opts.viewport.width, H = opts.viewport.height;
  if (touch) { const c = await ctx.newCDPSession(page); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: W * 0.5, y: H * 0.3 }] }); await page.waitForTimeout(1500); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await page.mouse.move(W * 0.5, H * 0.3); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); }
  const a1 = await you(); need(a1.y < a0.y - 1.5, 'holding walks your ant up the screen');
  if (!touch) { await S(() => { UNDERFOOT.house.s.tx = null; }); await page.keyboard.down('d'); await page.waitForTimeout(900); await page.keyboard.up('d'); await page.waitForTimeout(150); const a2 = await you(); need(a2.x > a1.x + 1, 'D walks right'); await page.waitForTimeout(500); const a3 = await you(); need(Math.hypot(a3.x - a2.x, a3.y - a2.y) < 1.2, 'letting go stops'); }
  await S(() => { const s = UNDERFOOT.house.s; s.tut.first = true; s.visit = null; s.light = false; s.tx = 2.2; s.ty = 40; }); await adv(26); await wait(() => UNDERFOOT.house.s.settled); need(true, 'the queen reaches the crack');
  // Food: walk to the nearest cereal, pick up, carry home.
  await S(() => { const s = UNDERFOOT.house.s, f = s.foods.find((q) => q.type === 'cereal'), a = s.ants.find((q) => q.id === s.you); s.plan = []; s.visit = null; a.x = f.x + 1; a.y = f.y; s.tx = null; }); await page.waitForTimeout(400);
  need(await S(() => document.querySelector('[data-h="act"]').classList.contains('go')), 'Pick up lights up beside food'); if (touch) await tap('[data-h="act"]'); else await page.keyboard.press(' '); await page.waitForTimeout(250); need((await you()).carry, 'Pick up'); 
  await S(() => { const s = UNDERFOOT.house.s; s.tx = 2.2; s.ty = 40; }); await adv(12); await page.waitForTimeout(300); need(await S(() => UNDERFOOT.house.s.trails.length === 1), 'the walk home is a trail'); await adv(35); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, `house-${name}-trail.png`) });
  need(await S(() => UNDERFOOT.house.s.crumbs >= 4), 'runners bring crumbs'); 
  // Inside the wall: pick a room, place it with the pointer, watch it go up, lay an egg, take a plan down.
  await S(() => { const s = UNDERFOOT.house.s; s.nest.scrap = 12; s.visit = null; s.plan = []; }); await tap('[data-h="wall"]'); await page.waitForTimeout(700); need(await S(() => UNDERFOOT.house.mode === 'wall' && !!document.querySelector('.hh-cards').offsetHeight), 'The wall opens');
  const cell = (x, y) => S(([cx, cy]) => { const p = UNDERFOOT.house.wall.project(cx, cy); return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight]; }, [x, y]);
  const click = async (x, y, lift) => { const [px, py] = await cell(x, y + (lift && touch ? 2.2 : 0)); if (touch) await page.touchscreen.tap(px, py); else { await page.mouse.move(px, py); await page.waitForTimeout(60); await page.mouse.click(px, py); } await page.waitForTimeout(250); };
  await tap('[data-h="room:nook"]'); await click(4.5, 9, true); need(await S(() => !UNDERFOOT.house.s.nest.rooms.length && UNDERFOOT.house.ui.card === 'nook'), 'a room won’t hang from nothing'); await click(2.5, 6, true); need(await S(() => { const r = UNDERFOOT.house.s.nest.rooms[0]; return r && r.k === 'nook' && r.x === 1 && r.y === 5; }), 'the nook is placed where you point'); await adv(45); await page.waitForTimeout(300); need(await S(() => UNDERFOOT.house.s.nest.rooms[0].done), 'Chewers build it'); await page.screenshot({ path: path.join(SHOTS, `house-${name}-wall.png`) });
  await S(() => { UNDERFOOT.house.s.crumbs = 12; }); await page.waitForTimeout(200); await tap('[data-h="egg:minder"]'); await page.waitForTimeout(200); need(await S(() => UNDERFOOT.house.s.eggs.some((e) => e.kind === 'minder')), 'Lay a Minder’s egg');
  await tap('[data-h="room:roost"]'); await click(6, 6, true); await click(6, 6); need(await S(() => UNDERFOOT.house.ui.sel > 0 && !!document.querySelector('[data-h="pull"]')), 'tapping a room shows it'); await tap('[data-h="pull"]'); await page.waitForTimeout(150); need(await S(() => UNDERFOOT.house.s.nest.rooms.length === 1), 'Take it down');
  await tap('[data-h="move"]'); await page.waitForTimeout(200); need(await S(() => UNDERFOOT.house.s.nest.move), 'Move!'); await tap('[data-h="move"]'); await tap('[data-h="floor"]'); await page.waitForTimeout(300); need(await S(() => UNDERFOOT.house.mode === 'floor'), 'back to the kitchen');

  await tap('[data-h="forage"]'); need(await S(() => UNDERFOOT.house.s.forage === false), 'Runners stay in'); await tap('[data-h="forage"]');
  // Footsteps, Scatter, light.
  await S(() => { const s = UNDERFOOT.house.s; s.tut.visit = true; s.phase = 'morning'; s.phaseT = 0; s.plan = [{ at: 0, who: 'slippers', route: 'breakfast' }]; }); await wait(() => UNDERFOOT.house.s.visit); await page.waitForTimeout(300); if (touch) await tap('[data-h="scatter"]'); else await page.keyboard.press('1'); await page.waitForTimeout(150); need(await S(() => !!UNDERFOOT.house.s.scatter), 'Scatter on footsteps'); await adv(9); await page.waitForTimeout(400); need(await S(() => UNDERFOOT.house.s.light), 'the light comes on'); await page.screenshot({ path: path.join(SHOTS, `house-${name}-light.png`) });
  // Pause: nothing moves; and Resume. Then leave, come back, and it is the same night.
  await tap('[data-h="menu"]'); const t0 = await S(() => UNDERFOOT.house.s.t); await page.waitForTimeout(600); need((await S(() => UNDERFOOT.house.s.t)) === t0, 'the menu pauses'); await tap('[data-h="resume"]'); await page.waitForTimeout(400); need((await S(() => UNDERFOOT.house.s.t)) > t0, 'Keep playing goes on');
  const before = await S(() => { const s = UNDERFOOT.house.s; return [s.crumbs, s.ants.length]; }); await tap('[data-h="menu"]'); await tap('[data-h="title"]'); await page.waitForSelector('#title button:has-text("The house")'); need(await S(() => !UNDERFOOT.house && !document.querySelector('#house') && !document.body.classList.contains('house-on')), 'Back to the title'); need((await S(() => JSON.stringify([UNDERFOOT.app.s.t, UNDERFOOT.app.s.ants.length]))) === yard, 'the yard did not move'); 
  await page.reload(); await wait(() => window.UNDERFOOT && window.UNDERFOOT.app); await page.waitForTimeout(800); if (await page.$('#cine .skip')) await tap('#cine .skip'); await page.waitForSelector('#title button:has-text("The house")'); await S(() => { UNDERFOOT.app.quick = true; }); await tap('#title button:has-text("The house")'); await wait(() => UNDERFOOT.house && UNDERFOOT.house.ready === 2, 60000); const after = await S(() => { const s = UNDERFOOT.house.s; return [s.crumbs, s.ants.length, s.settled]; }); need(after[2] && Math.abs(after[0] - before[0]) <= 3 && Math.abs(after[1] - before[1]) <= 2, 'the house is there after a reload');
  // The end of the slice, and going on from it.
  await S(() => { const h = UNDERFOOT.house, s = h.s, a = s.ants.find((q) => q.id === s.you); s.visit = null; s.light = false; s.scatter = null; s.phase = 'night'; s.phaseT = 5; s.nightN = 2; s.plan = []; s.goal = 'lair'; a.x = 130; a.y = 14; s.tx = null; }); await page.waitForSelector('#house .hh-card.on [data-h="on"]', { timeout: 15000 }); await page.screenshot({ path: path.join(SHOTS, `house-${name}-end.png`) }); need(true, 'she wakes, and the slice ends'); await tap('[data-h="title"]'); await page.waitForSelector('#title button:has-text("The house")'); await S(() => { UNDERFOOT.app.quick = true; }); await tap('#title button:has-text("The house")'); await wait(() => UNDERFOOT.house && UNDERFOOT.house.ready === 2, 60000); await page.waitForTimeout(500); const t1 = await S(() => UNDERFOOT.house.s.t); await page.waitForTimeout(900); need(await S((t) => UNDERFOOT.house.s.t > t || !!document.querySelector('#house .hh-card.on'), t1), 'leaving from the end card and coming back still plays');
  // The queen's death.
  await S(() => { const s = UNDERFOOT.house.s; if (s.ending) s.ending = null; s.over = { why: 'queen' }; s.ev.push({ k: 'lost' }); UNDERFOOT.house.paused = false; }); await page.waitForSelector('#house .hh-card.on [data-h="again"]', { timeout: 8000 }); await tap('[data-h="again"]'); await page.waitForTimeout(400); need(await S(() => { const s = UNDERFOOT.house.s; return !s.over && s.ants.length === 14; }), 'Try the night again starts fresh');
  // The yard still plays afterwards.
  await adv(7); await page.waitForTimeout(300); await tap('[data-h="menu"]'); await tap('[data-h="title"]'); await page.waitForSelector('#title [data-t="play"], #title button:has-text("Play")'); await tap('#title button:has-text("Play")'); await page.waitForTimeout(1200); need(await S(() => { const a = UNDERFOOT.app; return !a.paused && !document.body.classList.contains('house-on'); }), 'the yard plays on afterwards'); await ctx.close();
}
let bad = 0;
await Promise.all([play('desktop', { viewport: { width: 1280, height: 720 } }, 'desktop'), play('phone', { ...devices['iPhone 15'], defaultBrowserType: undefined, viewport: { width: 402, height: 780 } }, 'phone')].map((p) => p.catch((e) => { bad++; console.error('FAIL', e.message); })));
await browser.close(); server.httpServer.close(); if (!process.env.DIST) fs.rmSync(outDir, { recursive: true, force: true });
if (errors.length) console.error(errors.join('\n')); console.log(bad || errors.length ? 'HOUSE E2E FAILED' : 'HOUSE E2E OK'); process.exit(bad || errors.length ? 1 : 0);
