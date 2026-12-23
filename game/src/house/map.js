// The kitchen (Phase 2, docs/HOUSE.md, slice H1): where things stand, in tiles. x runs east, y runs south; the
// back door to the yard is in the south wall, the cabinets along the north. Everything the rules need to know about
// the room is here; what it looks like is render/kitchen.js.
export const W = 176, H = 124;
export const idx = (x, y) => (y | 0) * W + (x | 0);
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

export const HOME = { x: 2.2, y: 40 };       // the crack in the skirting board
export const DOOR = { x: 38, y: 122 };       // the back door: where you come in
export const HALL = { x: 172, y: 55 };       // the hall door (the Slippers)
export const CELLAR = { x: 161, y: 5 };      // the basement door (the Professor)
export const LAIR = { x: 130, y: 7 };        // the back of the fridge: something glows there

const R = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
// Overhead things: under them you're hidden (shade), or hard to see (dim). `back`: how far in from the wall is solid.
export const PIECES = [
  { key: 'cabL', kind: 'cabinet', r: R(8, 0, 62, 26), solid: [R(8, 0, 62, 19)], shade: [R(8, 19, 62, 26)] },
  { key: 'stove', kind: 'stove', r: R(62, 0, 90, 27), solid: [R(62, 0, 90, 5)], shade: [R(62, 5, 90, 27)] },
  { key: 'cabR', kind: 'cabinet', r: R(90, 0, 112, 26), solid: [R(90, 0, 112, 19)], shade: [R(90, 19, 112, 26)] },
  { key: 'fridge', kind: 'fridge', r: R(114, 0, 146, 32), solid: [R(114, 0, 146, 3), R(114, 27, 118, 31), R(142, 27, 146, 31)], shade: [R(114, 3, 146, 32)] },
  { key: 'radiator', kind: 'radiator', r: R(0, 58, 9, 90), solid: [R(0, 58, 2, 90)], shade: [R(2, 58, 9, 90)] },
  { key: 'towel', kind: 'towel', r: R(62, 41, 76, 51), solid: [], shade: [R(62, 41, 76, 51)] },
  { key: 'paper', kind: 'paper', r: R(54, 100, 76, 116), solid: [], shade: [R(54, 100, 76, 116)] },
  { key: 'table', kind: 'table', r: R(84, 58, 130, 90), solid: [R(87, 61, 91, 65), R(123, 61, 127, 65), R(87, 83, 91, 87), R(123, 83, 127, 87)], dim: [R(84, 58, 130, 90)] },
  { key: 'chairW', kind: 'chair', r: R(68, 66, 83, 81), solid: [R(69, 67, 71, 69), R(80, 67, 82, 69), R(69, 78, 71, 80), R(80, 78, 82, 80)], dim: [R(68, 66, 83, 81)] },
  { key: 'chairE', kind: 'chair', r: R(132, 66, 147, 81), solid: [R(133, 67, 135, 69), R(144, 67, 146, 69), R(133, 78, 135, 80), R(144, 78, 146, 80)], dim: [R(132, 66, 147, 81)] },
];
// Things that just stand in the way (circles).
export const BLOCKS = [
  { key: 'bowl', x: 20, y: 108, r: 5.5 }, { key: 'water', x: 33, y: 109, r: 5.5 }, { key: 'bin', x: 162, y: 108, r: 9 },
];

// What's lying about on night one: loads each holds (an ant carries one load, worth a crumb).
export const FOODS = [
  { type: 'cereal', x: 47, y: 64, amt: 16 }, { type: 'kibble', x: 29, y: 97, amt: 8 }, { type: 'sugar', x: 52, y: 29, amt: 8 },
  { type: 'pea', x: 76, y: 15, amt: 6 }, { type: 'toast', x: 100, y: 73, amt: 12 }, { type: 'pasta', x: 122, y: 24, amt: 10 },
  { type: 'toast', x: 113, y: 96, amt: 8 }, { type: 'cereal', x: 140, y: 47, amt: 16 }, { type: 'kibble', x: 12, y: 99, amt: 8 },
  { type: 'scrap', x: 25, y: 51, amt: 16 }, { type: 'scrap', x: 58, y: 99, amt: 90 }, // a dropped receipt, and the edge of the newspaper: paper to build with
];

// solid: can't walk; vis: how well a person sees an ant there (0 hidden, 1 in the open).
export function makeGrid() {
  const solid = new Uint8Array(W * H), vis = new Float32Array(W * H).fill(1);
  const fill = (a, r, v) => { for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) a[y * W + x] = v; };
  // Along the skirting boards you're half as easy to see.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3) vis[y * W + x] = 0.5;
  for (const p of PIECES) { for (const r of p.dim || []) fill(vis, r, 0.35); for (const r of p.shade || []) fill(vis, r, 0); for (const r of p.solid) fill(solid, r, 1); }
  for (const b of BLOCKS) for (let y = Math.floor(b.y - b.r); y <= b.y + b.r; y++) for (let x = Math.floor(b.x - b.r); x <= b.x + b.r; x++) if (inside(x, y) && Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) < b.r) solid[y * W + x] = 1;
  for (let y = Math.floor(HOME.y - 2); y <= HOME.y + 2; y++) for (let x = 0; x < 4; x++) vis[y * W + x] = 0; // the crack itself
  const grid = { solid, vis };
  // Which way to the nearest hiding place, and home, from anywhere.
  const shade = []; for (let i = 0; i < W * H; i++) if (!vis[i] && !solid[i]) shade.push(i);
  grid.toShade = field(grid, shade); grid.toHome = field(grid, [idx(HOME.x, HOME.y)]);
  return grid;
}

// Steps to the nearest source, for every open tile (8 ways, never cutting a solid corner).
export function field(grid, sources) {
  const d = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let a = 0, b = 0;
  for (const i of sources) if (!grid.solid[i] && d[i] < 0) { d[i] = 0; q[b++] = i; }
  while (a < b) {
    const i = q[a++], x = i % W, y = (i / W) | 0;
    for (let k = 0; k < 8; k++) { const nx = x + DX[k], ny = y + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx;
      if (d[j] >= 0 || grid.solid[j] || (k > 3 && (grid.solid[y * W + nx] || grid.solid[ny * W + x]))) continue; d[j] = d[i] + 1; q[b++] = j; }
  }
  return d;
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

export const open = (grid, x, y) => inside(x, y) && !grid.solid[idx(x, y)];
export function clear(grid, x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) || 1; for (let i = 1; i <= n; i++) if (!open(grid, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false; return true; }
// Where to head next, going down a field: as far ahead as there's a clear line.
export function ahead(grid, f, x, y) {
  let cx = x | 0, cy = y | 0, best = null;
  for (let s = 0; s < 8; s++) {
    let v = f[cy * W + cx], nx = cx, ny = cy; if (v < 0) v = 1e9; if (v === 0) break;
    for (let k = 0; k < 8; k++) { const ax = cx + DX[k], ay = cy + DY[k]; if (!open(grid, ax, ay)) continue; if (k > 3 && (grid.solid[cy * W + ax] || grid.solid[ay * W + cx])) continue; const w = f[ay * W + ax]; if (w >= 0 && w < v) { v = w; nx = ax; ny = ay; } }
    if (nx === cx && ny === cy) break;
    cx = nx; cy = ny; if (s === 0 || clear(grid, x, y, cx + 0.5, cy + 0.5)) best = [cx + 0.5, cy + 0.5]; else break;
  }
  return best;
}
