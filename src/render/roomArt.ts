import { STARTER_LOCATION, getLocation } from '../data/locations';
import { entranceCell, reservedCells } from '../domain/grid';
import type { IsoGfx } from './canvasGraphics';
import { gear } from './gear';
import { crescent } from './crescent';
import { drawTileDiamond } from './furnitureArt';
import { gridToScreen, type IsoConfig } from './isoProjection';
import { shade } from './painter';

export const WALL_H = 96;
/** Tiles of street drawn around the club. */
const STREET = 8;

/** The picture's box in world pixels: size, and where grid (0,0) sits inside it. */
export function roomBounds(room: { cols: number; rows: number }, cfg: IsoConfig): { w: number; h: number; ax: number; ay: number } {
  const left = gridToScreen(-STREET, room.rows + STREET, cfg).x;
  const right = gridToScreen(room.cols + STREET, -STREET, cfg).x;
  const top = Math.min(gridToScreen(-STREET, -STREET, cfg).y, -WALL_H - 60);
  const bottom = gridToScreen(room.cols + STREET, room.rows + STREET, cfg).y;
  return { w: right - left + 8, h: bottom - top + 8, ax: 4 - left, ay: 4 - top };
}

/**
 * Floor, walls, door and the street outside, in the location's own style.
 * Style follows the reference screenshots (pale wall cap, dark street tiles
 * outside); original drawing. Drawn once per room size and location.
 */
export function drawRoom(g: IsoGfx, room: { cols: number; rows: number }, location: string, cfg: IsoConfig): void {
  const { cols, rows } = room;
  const theme = (getLocation(location) ?? getLocation(STARTER_LOCATION)!).theme;

  // Street outside the club: a pale kerb ring, asphalt with yellow lane dashes, lamps
  const pad = STREET;
  for (let c = -pad; c < cols + pad; c++) {
    for (let r = -pad; r < rows + pad; r++) {
      if (c >= 0 && r >= 0 && c < cols && r < rows) continue;
      // ring distance from the room (1 = the kerb right against the walls)
      const d = Math.max(c < 0 ? -c : c >= cols ? c - cols + 1 : 0, r < 0 ? -r : r >= rows ? r - rows + 1 : 0);
      const odd = (c + r) % 2 === 0;
      if (d === 1) drawTileDiamond(g, c, r, 1, 1, cfg, odd ? theme.kerb[0] : theme.kerb[1], 1, 0x5a5b6a, 0.7);
      else drawTileDiamond(g, c, r, 1, 1, cfg, odd ? theme.asphalt[0] : theme.asphalt[1], 1, 0x262733, 0.5);
      const sideC = c < 0 || c >= cols;
      const sideR = r < 0 || r >= rows;
      if (d === 4 && sideC !== sideR && (sideC ? r : c) % 2 === 0) {
        // yellow lane dash along the road, parallel to the room edge (straight stretches only)
        const alongRow = sideC;
        const a0 = alongRow ? gridToScreen(c + 0.5, r + 0.2, cfg) : gridToScreen(c + 0.2, r + 0.5, cfg);
        const a1 = alongRow ? gridToScreen(c + 0.5, r + 0.8, cfg) : gridToScreen(c + 0.8, r + 0.5, cfg);
        g.lineStyle(3, theme.lane, 0.8);
        g.lineBetween(a0.x, a0.y, a1.x, a1.y);
      }
    }
  }
  // Street lamps on the front kerbs (the back kerbs are hidden behind the walls)
  const lampGlow = theme.lamp ?? theme.gridLine ?? 0xffd98a;
  const lamps: [number, number][] = [[3, rows + 0.5], [cols - 3, rows + 0.5], [cols + 0.5, 3], [cols + 0.5, rows - 3]];
  for (const [lc, lr] of lamps) {
    const lp = gridToScreen(lc, lr, cfg);
    g.fillStyle(lampGlow, 0.22);
    g.fillCircle(lp.x, lp.y - 44, 26);
    g.fillStyle(lampGlow, 0.18);
    g.fillEllipse(lp.x, lp.y, 70, 30);
    g.lineStyle(4, 0x7a7b92, 1);
    g.lineBetween(lp.x, lp.y, lp.x, lp.y - 40);
    g.fillStyle(0xffe9b0, 1);
    g.fillCircle(lp.x, lp.y - 44, 4);
  }

  // Room floor: charcoal tiles under a soft spotlight
  const mid = { c: cols / 2, r: rows / 2 };
  const maxD = Math.hypot(cols, rows) / 2;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const d = Math.hypot(c + 0.5 - mid.c, r + 0.5 - mid.r) / maxD;
      const k = 1.55 - d * 0.75;
      const alt = theme.floorPattern === 'planks' ? (r % 2 === 1) : (c + r) % 2 === 1;
      const base = theme.floorAlt !== undefined && alt ? theme.floorAlt : theme.floor;
      drawTileDiamond(g, c, r, 1, 1, cfg, shade(base, k), 1, shade(0x2c2d33, k), 0.9);
      if (theme.floorPattern === 'cobbles') {
        // nine worn stones to a tile, each a slightly different grey-brown
        for (let i = 0; i < 9; i++) {
          const p = gridToScreen(c + ((i % 3) + 0.5) / 3, r + (Math.floor(i / 3) + 0.5) / 3, cfg);
          const tone = 1.12 + ((c * 7 + r * 13 + i * 5) % 6) * 0.09;
          g.fillStyle(shade(base, k * tone), 1);
          g.fillEllipse(p.x, p.y, cfg.tileW * 0.29, cfg.tileH * 0.29);
          g.fillStyle(0xfff0d0, 0.07);
          g.fillEllipse(p.x - 1.5, p.y - 1, cfg.tileW * 0.15, cfg.tileH * 0.12);
        }
      }
    }
  }

  // Glowing grid (Neon Grid City): a soft wide line under a thin bright one
  if (theme.gridLine !== undefined) {
    for (const [width, alpha] of [[4, 0.14], [1.2, 0.8]] as const) {
      g.lineStyle(width, theme.gridLine, alpha);
      for (let c = 0; c <= cols; c++) {
        const a = gridToScreen(c, 0, cfg);
        const b = gridToScreen(c, rows, cfg);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      for (let r = 0; r <= rows; r++) {
        const a = gridToScreen(0, r, cfg);
        const b = gridToScreen(cols, r, cfg);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }

  // Back walls: deep purple panels with lit bottle alcoves, under a pale cap
  const o = gridToScreen(0, 0, cfg);
  const right = gridToScreen(cols, 0, cfg);
  const left = gridToScreen(0, rows, cfg);
  const wallTop = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - WALL_H });
  g.fillStyle(theme.wallRight, 1);
  g.fillPoints([o, right, wallTop(right), wallTop(o)], true);
  g.fillStyle(theme.wallLeft, 1);
  g.fillPoints([o, left, wallTop(left), wallTop(o)], true);
  // soft vertical panel seams
  for (let c = 1; c < cols; c += 1) {
    const p = gridToScreen(c, 0, cfg);
    g.lineStyle(1, 0x2a1626, 0.6);
    g.lineBetween(p.x, p.y, p.x, p.y - WALL_H);
  }
  for (let r = 1; r < rows; r += 1) {
    const p = gridToScreen(0, r, cfg);
    g.lineStyle(1, 0x211a38, 0.6);
    g.lineBetween(p.x, p.y, p.x, p.y - WALL_H);
  }
  // Striped wallpaper (Main Street): alternating vertical bands, no alcoves
  if (theme.wallStripe !== undefined) {
    const band = (at: (u: number) => { x: number; y: number }, n: number, colour: number) => {
      for (let i = 0; i < n; i += 2) {
        const a = at(i + 0.25);
        const b = at(Math.min(n, i + 1.25));
        g.fillStyle(colour, 1);
        g.fillPoints([a, b, { x: b.x, y: b.y - WALL_H }, { x: a.x, y: a.y - WALL_H }], true);
      }
    };
    band((u) => gridToScreen(u, 0, cfg), cols, theme.wallStripe);
    band((u) => gridToScreen(0, u, cfg), rows, shade(theme.wallStripe, 0.85));
    // a lit rail with warm bulbs along the top of both walls
    for (let c = 0; c < cols * 2; c++) {
      const p = gridToScreen(c / 2 + 0.25, 0, cfg);
      g.fillStyle(0xffe7a3, 0.95);
      g.fillCircle(p.x, p.y - WALL_H + 10, 1.8);
    }
    for (let r = 0; r < rows * 2; r++) {
      const p = gridToScreen(0, r / 2 + 0.25, cfg);
      g.fillStyle(0xffe7a3, 0.95);
      g.fillCircle(p.x, p.y - WALL_H + 10, 1.8);
    }
  }
  // Wood panelling (Nashville): narrow boards, gold records and a warm string-light rail
  if (theme.wallBoards !== undefined) {
    const boards = (at: (u: number) => { x: number; y: number }, n: number, colour: number) => {
      for (let i = 0; i < n * 2; i += 2) {
        const a = at(i / 2 + 0.25);
        const b = at(i / 2 + 0.5);
        g.fillStyle(colour, 1);
        g.fillPoints([a, b, { x: b.x, y: b.y - WALL_H }, { x: a.x, y: a.y - WALL_H }], true);
      }
    };
    boards((u) => gridToScreen(u, 0, cfg), cols, theme.wallBoards);
    boards((u) => gridToScreen(0, u, cfg), rows, shade(theme.wallBoards, 0.85));
    const record = (p: { x: number; y: number }) => {
      g.fillStyle(0x2a1a10, 1);
      g.fillEllipse(p.x, p.y, 13, 15);
      g.fillStyle(0xffc93c, 1);
      g.fillEllipse(p.x, p.y, 11, 13);
      g.fillStyle(0x2a1a10, 1);
      g.fillEllipse(p.x, p.y, 4, 5);
    };
    for (let c = 2; c < cols; c += 3) {
      if (c === entranceCell(room).col) continue;
      const p = gridToScreen(c + 0.5, 0, cfg);
      record({ x: p.x, y: p.y - WALL_H * 0.55 });
    }
    for (let r = 2; r < rows; r += 3) {
      const p = gridToScreen(0, r + 0.5, cfg);
      record({ x: p.x, y: p.y - WALL_H * 0.55 });
    }
    for (let c = 0; c < cols * 2; c++) {
      const p = gridToScreen(c / 2 + 0.25, 0, cfg);
      g.fillStyle(0xffd98a, 0.95);
      g.fillCircle(p.x, p.y - WALL_H + 10 + Math.sin(c * 0.9) * 2, 1.8);
    }
    for (let r = 0; r < rows * 2; r++) {
      const p = gridToScreen(0, r / 2 + 0.25, cfg);
      g.fillStyle(0xffd98a, 0.95);
      g.fillCircle(p.x, p.y - WALL_H + 10 + Math.sin(r * 0.9) * 2, 1.8);
    }
  }
  // bottle alcoves: lit niches with two shelves of bottles, three tiles apart
  const doorCol = entranceCell(room).col;
  const alcove = (at: (u: number) => { x: number; y: number }, u0: number, u1: number, seed: number) => {
    const lo = 16;
    const hi = WALL_H - 18;
    const P = (u: number, z: number) => {
      const q = at(u);
      return { x: q.x, y: q.y - z };
    };
    g.fillStyle(0xffcf8a, 0.95);
    g.fillPoints([P(u0, lo), P(u1, lo), P(u1, hi), P(u0, hi)], true);
    g.fillStyle(0xa45a2a, 0.55);
    g.fillPoints([P(u0, lo), P(u1, lo), P(u1, lo + (hi - lo) * 0.45), P(u0, lo + (hi - lo) * 0.45)], true);
    g.lineStyle(1.5, 0x160f22, 0.9);
    g.strokePoints([P(u0, lo), P(u1, lo), P(u1, hi), P(u0, hi)], true);
    for (const z0 of [lo + 3, lo + (hi - lo) * 0.5 + 3]) {
      g.lineStyle(2, 0x160f22, 0.8);
      const a = P(u0, z0);
      const b = P(u1, z0);
      g.lineBetween(a.x, a.y, b.x, b.y);
      const n = Math.floor((u1 - u0) * 5);
      for (let i = 0; i < n; i++) {
        const u = u0 + 0.16 + (i * (u1 - u0 - 0.3)) / Math.max(1, n - 1);
        const base = P(u, z0);
        const tint = [0x2b6e3c, 0x9b3a1c, 0x3a5fa8, 0xd8a02a, 0x8a2f6a][(seed + i * 3) % 5];
        g.fillStyle(tint, 0.95);
        g.fillRect(base.x - 1.6, base.y - 11, 3.2, 11);
        g.fillRect(base.x - 0.8, base.y - 15, 1.6, 4);
      }
    }
  };
  if (theme.wallStripe === undefined && theme.wallBoards === undefined && theme.wallArches === undefined && theme.wallCircuit === undefined && theme.wallCopper === undefined) {
    for (let c = 1; c + 3 <= cols; c += 3) {
      if (c <= doorCol + 1 && c + 2 >= doorCol) continue;
      alcove((u) => gridToScreen(u, 0, cfg), c + 0.15, c + 2.85, c);
    }
    for (let r = 1; r + 3 <= rows; r += 3) alcove((u) => gridToScreen(0, u, cfg), r + 0.15, r + 2.85, r + 7);
  }
  if (theme.wallCopper !== undefined) drawCopperWalls(g, room, theme.wallCopper, cfg);
  if (theme.wallCircuit !== undefined) drawCircuitWalls(g, room, theme.wallCircuit, cfg);
  if (theme.wallArches !== undefined) drawRuins(g, room, theme.wallArches, cfg);
  // skirting shadow
  g.fillStyle(0x000000, 0.25);
  g.fillPoints([o, right, { x: right.x, y: right.y - 6 }, { x: o.x, y: o.y - 6 }], true);
  g.fillPoints([o, left, { x: left.x, y: left.y - 6 }, { x: o.x, y: o.y - 6 }], true);
  // pale wall cap
  const capT = 7;
  const capPts = (a: { x: number; y: number }, b: { x: number; y: number }, dx: number, dy: number) => [
    wallTop(a),
    wallTop(b),
    { x: b.x + dx, y: b.y - WALL_H + dy },
    { x: a.x + dx, y: a.y - WALL_H + dy },
  ];
  g.fillStyle(0xe4e6ea, 1);
  g.fillPoints(capPts(o, right, -capT, -capT / 2), true);
  g.fillStyle(0xd0d2d8, 1);
  g.fillPoints(capPts(o, left, capT, -capT / 2), true);
  g.lineStyle(1.5, 0x101014, 0.9);
  g.strokePoints([wallTop(left), wallTop(o), wallTop(right)], false);
  g.strokePoints([left, o, right], false);
  g.lineBetween(right.x, right.y, right.x, right.y - WALL_H);
  g.lineBetween(left.x, left.y, left.x, left.y - WALL_H);

  // Door in the back wall at the entrance column
  const e = entranceCell(room);
  const d0 = gridToScreen(e.col + 0.12, 0, cfg);
  const d1 = gridToScreen(e.col + 0.88, 0, cfg);
  const doorH = 58;
  g.fillStyle(0x3a3c44, 1);
  g.fillPoints([d0, d1, { x: d1.x, y: d1.y - doorH - 4 }, { x: d0.x, y: d0.y - doorH - 4 }], true);
  g.fillStyle(0x15161b, 1);
  const i0 = gridToScreen(e.col + 0.2, 0, cfg);
  const i1 = gridToScreen(e.col + 0.8, 0, cfg);
  g.fillPoints([i0, i1, { x: i1.x, y: i1.y - doorH }, { x: i0.x, y: i0.y - doorH }], true);
  g.fillStyle(0x3ddc84, 0.9);
  g.fillCircle((d0.x + d1.x) / 2, (d0.y + d1.y) / 2 - doorH - 10, 3);
  // entrance mat
  for (const c of reservedCells(room)) drawTileDiamond(g, c.col, c.row, 1, 1, cfg, 0x8a1020, 0.85, 0xc9a227, 0.7);
}

/**
 * Twilight Acropolis walls: a ruined marble colonnade open to the night sky,
 * with violet-lit arches, torches on the columns and a crescent moon.
 */
function drawRuins(g: IsoGfx, room: { cols: number; rows: number }, glow: number, cfg: IsoConfig): void {
  const door = entranceCell(room).col;
  const marble = 0xcfc8dc;
  const wall = (at: (u: number) => { x: number; y: number }, n: number, k: number, skip: (u: number) => boolean, moonAt: number) => {
    const P = (u: number, z: number) => {
      const q = at(u);
      return { x: q.x, y: q.y - z };
    };
    // stars above the arches
    for (let i = 0; i < n * 3; i++) {
      const p = P(((i * 7.31) % n) + 0.1, WALL_H - 5 - ((i * 13) % 14));
      g.fillStyle(0xffffff, 0.35 + ((i * 3) % 5) * 0.12);
      g.fillCircle(p.x, p.y, 0.6 + (i % 3) * 0.35);
    }
    for (let u = 0; u + 2 <= n; u += 2) {
      if (!skip(u)) {
        // the opening: straight sides, round head, lit from behind
        const arch = (inset: number, base: number) => {
          const pts = [P(u + 0.42 + inset, base), P(u + 1.58 - inset, base)];
          for (let a = 0; a <= 10; a++) {
            const t = (a / 10) * Math.PI;
            pts.push(P(u + 1 + Math.cos(t) * (0.58 - inset), 52 + Math.sin(t) * (24 - inset * 40)));
          }
          return pts;
        };
        g.fillStyle(shade(marble, 0.62 * k), 1);
        g.fillPoints(arch(-0.12, 0), true);
        g.fillStyle(0x150d2c, 1);
        g.fillPoints(arch(0, 6), true);
        g.fillStyle(glow, 0.3 * k);
        g.fillPoints(arch(0, 6), true);
        g.fillStyle(glow, 0.32 * k);
        g.fillPoints([P(u + 0.42, 6), P(u + 1.58, 6), P(u + 1.58, 26), P(u + 0.42, 26)], true);
        g.lineStyle(1.6, glow, 0.95);
        g.strokePoints(arch(0, 6), true);
        if (u === moonAt) {
          const m = P(u + 1, 52);
          g.fillStyle(0xfff3c4, 0.2);
          g.fillCircle(m.x, m.y, 15);
          g.fillStyle(0xfff3c4, 1);
          g.fillPoints(crescent(m.x, m.y, 9), true);
        } else {
          // broken hills of the old city
          g.fillStyle(0x0c0719, 0.9);
          g.fillPoints([P(u + 0.42, 6), P(u + 1.58, 6), P(u + 1.58, 17), P(u + 1.2, 25), P(u + 0.95, 15), P(u + 0.7, 21), P(u + 0.42, 13)], true);
        }
      }
    }
    for (let u = 0; u <= n; u += 2) {
      const c = Math.min(n - 0.18, Math.max(0.18, u));
      if (skip(u - 1) || skip(u)) if (Math.abs(u - door - 0.5) < 0.9) continue;
      // every third column has lost its top
      const broken = (u / 2) % 3 === 2;
      const top = broken ? 58 : WALL_H - 12;
      const half = 0.15;
      g.fillStyle(shade(marble, 0.92 * k), 1);
      g.fillPoints([P(c - half, 6), P(c + half, 6), P(c + half, top - (broken ? 7 : 0)), P(c, top), P(c - half, top - (broken ? 3 : 0))], true);
      g.fillStyle(shade(marble, 0.7 * k), 1);
      g.fillPoints([P(c + half * 0.35, 6), P(c + half, 6), P(c + half, top - 7), P(c + half * 0.35, top - 5)], true);
      g.lineStyle(0.8, shade(marble, 0.55 * k), 0.9);
      for (const f of [-0.5, 0]) g.lineBetween(P(c + half * f, 8).x, P(c + half * f, 8).y, P(c + half * f, top - 7).x, P(c + half * f, top - 7).y);
      g.fillStyle(shade(marble, 1.05 * k), 1);
      g.fillPoints([P(c - 0.18, 0), P(c + 0.18, 0), P(c + 0.18, 7), P(c - 0.18, 7)], true);
      if (!broken) g.fillPoints([P(c - 0.18, top - 4), P(c + 0.18, top - 4), P(c + 0.18, top + 4), P(c - 0.18, top + 4)], true);
      // torch
      const t = P(c, 46);
      g.fillStyle(0xff9a3c, 0.22);
      g.fillCircle(t.x, t.y - 5, 13);
      g.lineStyle(2.4, 0x2a1a10, 1);
      g.lineBetween(t.x, t.y + 7, t.x, t.y);
      g.fillStyle(0xff7a1a, 1);
      g.fillPoints([{ x: t.x - 3.4, y: t.y }, { x: t.x + 3.4, y: t.y }, { x: t.x + 2, y: t.y - 6 }, { x: t.x, y: t.y - 11 }, { x: t.x - 2.4, y: t.y - 5 }], true);
      g.fillStyle(0xffe08a, 1);
      g.fillEllipse(t.x, t.y - 2.5, 3, 5);
    }
  };
  wall((u) => gridToScreen(u, 0, cfg), room.cols, 1, (u) => u <= door && u + 2 > door, -1);
  wall((u) => gridToScreen(0, u, cfg), room.rows, 0.88, () => false, 4);
}

/** Outline heights of the light towers, in wall pixels; repeats along the wall. */
const SKYLINE = [44, 62, 34, 70, 50, 28, 58, 40];

/**
 * Neon Grid City walls: the inside of a computer. A skyline of towers drawn in
 * light, a horizon line, and circuit traces with glowing nodes running above.
 */
function drawCircuitWalls(g: IsoGfx, room: { cols: number; rows: number }, light: number, cfg: IsoConfig): void {
  const door = entranceCell(room).col;
  const bright = 0x7df9ff;
  const wall = (at: (u: number) => { x: number; y: number }, n: number, k: number, isDoor: (u: number) => boolean, shift: number) => {
    const P = (u: number, z: number) => {
      const q = at(u);
      return { x: q.x, y: q.y - z };
    };
    const line = (u0: number, z0: number, u1: number, z1: number) => {
      const a = P(u0, z0);
      const b = P(u1, z1);
      g.lineBetween(a.x, a.y, b.x, b.y);
    };
    const glowLine = (u0: number, z0: number, u1: number, z1: number, colour = light) => {
      g.lineStyle(4.5, colour, 0.18 * k);
      line(u0, z0, u1, z1);
      g.lineStyle(1.3, colour, 0.95 * k);
      line(u0, z0, u1, z1);
    };
    for (let u = 0; u < n; u++) {
      if (isDoor(u)) continue;
      const i = (u + shift) % SKYLINE.length;
      const top = SKYLINE[i];
      const a = u + 0.14;
      const b = u + 0.86 - (i % 3) * 0.1;
      const shape = [P(a, 9), P(b, 9), P(b, top), P(a, top)];
      g.fillStyle(0x041017, 1);
      g.fillPoints(shape, true);
      g.fillStyle(light, (i % 2 ? 0.26 : 0.12) * k);
      g.fillPoints(shape, true);
      g.lineStyle(4, light, 0.16 * k);
      g.strokePoints(shape, true);
      g.lineStyle(1.3, light, 0.95 * k);
      g.strokePoints(shape, true);
      // lit windows, a few dark
      const mid = (a + b) / 2;
      for (let z = 15; z < top - 6; z += 7) {
        for (const w of [a + (mid - a) * 0.5, mid + (b - mid) * 0.5]) {
          if ((z * 3 + u * 5 + Math.round(w * 10)) % 4 === 0) continue;
          g.fillStyle(bright, 0.75 * k);
          g.fillPoints([P(w - 0.08, z), P(w + 0.08, z), P(w + 0.08, z + 3), P(w - 0.08, z + 3)], true);
        }
      }
      if (i % 3 === 0) glowLine(mid, top, mid, top + 7);
    }
    // horizon and top light line, broken at the door
    glowLine(0, WALL_H - 7, n, WALL_H - 7);
    for (let u = 0; u < n; u++) if (!isDoor(u)) glowLine(u, 7, u + 1, 7);
    // circuit traces: run level, step down, and end in a node
    for (let u = 0; u + 2 <= n; u += 2) {
      const z = WALL_H - 13;
      const end = u + 1.55;
      glowLine(u + 0.1, z, u + 1, z, bright);
      glowLine(u + 1, z, u + 1.25, z - 5, bright);
      glowLine(u + 1.25, z - 5, end, z - 5, bright);
      for (const [nu, nz] of [[u + 0.1, z], [end, z - 5]] as const) {
        const p = P(nu, nz);
        g.fillStyle(light, 0.3 * k);
        g.fillCircle(p.x, p.y, 4.5);
        g.fillStyle(0xeaffff, k);
        g.fillCircle(p.x, p.y, 1.8);
      }
    }
  };
  wall((u) => gridToScreen(u, 0, cfg), room.cols, 1, (u) => u === door || u === door + 1, 0);
  wall((u) => gridToScreen(0, u, cfg), room.rows, 0.85, () => false, 3);
}

/**
 * Gaslight District walls: riveted copper plates with brass pipes along the
 * top, meshed gears and pressure gauges, and a tower clock on the left wall.
 */
function drawCopperWalls(g: IsoGfx, room: { cols: number; rows: number }, brass: number, cfg: IsoConfig): void {
  const door = entranceCell(room).col;
  const ink = 0x160f22;
  const wall = (at: (u: number) => { x: number; y: number }, n: number, plate: number, k: number, isDoor: (u: number) => boolean, clockAt: number) => {
    const P = (u: number, z: number) => {
      const q = at(u);
      return { x: q.x, y: q.y - z };
    };
    const unit = Math.abs(at(1).x - at(0).x);
    const disc = (u: number, z: number, r: number, pts = gear(28).map((p) => ({ x: p.x / Math.hypot(p.x, p.y), y: p.y / Math.hypot(p.x, p.y) }))) => pts.map((p) => P(u + (p.x * r) / unit, z + p.y * r));
    // plates, two rows of them, each with a rivet in every corner
    for (let u = 0; u < n; u++) {
      for (let row = 0; row < 2; row++) {
        const z0 = 3 + row * 39;
        const quad = [P(u + 0.03, z0), P(u + 0.97, z0), P(u + 0.97, z0 + 37), P(u + 0.03, z0 + 37)];
        g.fillStyle(shade(plate, 0.92 + ((u * 5 + row * 3) % 4) * 0.07), 1);
        g.fillPoints(quad, true);
        g.lineStyle(1.2, 0x3a2412, 0.85);
        g.strokePoints(quad, true);
        g.fillStyle(shade(0xd8b46a, k), 1);
        for (const [du, dz] of [[0.12, 5], [0.88, 5], [0.12, 32], [0.88, 32]] as const) {
          const p = P(u + du, z0 + dz);
          g.fillCircle(p.x, p.y, 1.3);
        }
      }
    }
    const pipe = (u0: number, z0: number, u1: number, z1: number, width: number) => {
      const a = P(u0, z0);
      const b = P(u1, z1);
      g.lineStyle(width + 2.4, ink, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(width, shade(brass, k), 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(width * 0.3, shade(0xffe6ae, k), 0.8);
      g.lineBetween(a.x, a.y - width * 0.22, b.x, b.y - width * 0.22);
    };
    const wheel = (u: number, z: number, r: number, teeth: number, colour: number, phase: number) => {
      const shape = disc(u, z, r, gear(teeth, phase));
      g.fillStyle(shade(colour, k), 1);
      g.fillPoints(shape, true);
      g.lineStyle(1.3, ink, 0.9);
      g.strokePoints(shape, true);
      g.fillStyle(shade(colour, k * 0.62), 1);
      g.fillPoints(disc(u, z, r * 0.55), true);
      g.fillStyle(shade(0xf0d490, k), 1);
      g.fillPoints(disc(u, z, r * 0.2), true);
    };
    const gauge = (u: number, z: number, turn: number) => {
      g.fillStyle(ink, 1);
      g.fillPoints(disc(u, z, 10.5), true);
      g.fillStyle(shade(brass, k * 1.1), 1);
      g.fillPoints(disc(u, z, 9.5), true);
      g.fillStyle(shade(0xf4ead0, k), 1);
      g.fillPoints(disc(u, z, 7), true);
      const c = P(u, z);
      const tip = P(u + (Math.cos(turn) * 5.5) / unit, z + Math.sin(turn) * 5.5);
      g.lineStyle(1.6, 0xb0201c, 1);
      g.lineBetween(c.x, c.y, tip.x, tip.y);
    };
    // drop pipes, fittings first so the main pipe sits on top
    for (let u = 2; u < n; u += 4) if (!isDoor(u) && !isDoor(u - 1)) pipe(u, 4, u, WALL_H - 9, 4);
    pipe(0, WALL_H - 9, n, WALL_H - 9, 6);
    for (let u = 1; u < n; u += 2) {
      g.fillStyle(ink, 1);
      g.fillPoints([P(u - 0.1, WALL_H - 14.5), P(u + 0.1, WALL_H - 14.5), P(u + 0.1, WALL_H - 3.5), P(u - 0.1, WALL_H - 3.5)], true);
      g.fillStyle(shade(brass, k * 1.2), 1);
      g.fillPoints([P(u - 0.07, WALL_H - 13.5), P(u + 0.07, WALL_H - 13.5), P(u + 0.07, WALL_H - 4.5), P(u - 0.07, WALL_H - 4.5)], true);
    }
    for (let u = 0; u + 4 <= n; u += 4) {
      const inClock = clockAt >= 0 && Math.abs(u + 1 - clockAt) < 2;
      if (!inClock && !isDoor(u) && !isDoor(u + 1)) {
        wheel(u + 0.75, 40, 17, 12, brass, 0);
        wheel(u + 1.38, 60, 10.5, 8, 0xa8642e, 0.35);
      }
      if (!isDoor(u + 2) && !isDoor(u + 3) && !(clockAt >= 0 && Math.abs(u + 3 - clockAt) < 1.4)) gauge(u + 3, 52, 0.8 + (u % 3) * 0.7);
    }
    if (clockAt >= 0) {
      wheel(clockAt, 46, 33, 24, brass, 0);
      g.fillStyle(ink, 1);
      g.fillPoints(disc(clockAt, 46, 26), true);
      g.fillStyle(shade(0xf2e4b4, k), 1);
      g.fillPoints(disc(clockAt, 46, 24), true);
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2;
        const p = P(clockAt + (Math.cos(a) * 20) / unit, 46 + Math.sin(a) * 20);
        g.fillStyle(ink, 1);
        g.fillCircle(p.x, p.y, h % 3 === 0 ? 1.8 : 1);
      }
      const c = P(clockAt, 46);
      for (const [a, len, w] of [[Math.PI * 0.72, 11, 2.6], [Math.PI * 0.5, 17, 1.8]] as const) {
        const p = P(clockAt + (Math.cos(a) * len) / unit, 46 + Math.sin(a) * len);
        g.lineStyle(w, ink, 1);
        g.lineBetween(c.x, c.y, p.x, p.y);
      }
      g.fillStyle(brass, 1);
      g.fillCircle(c.x, c.y, 2.4);
    }
  };
  wall((u) => gridToScreen(u, 0, cfg), room.cols, 0x7a5230, 1, (u) => u === door || u === door + 1, -1);
  wall((u) => gridToScreen(0, u, cfg), room.rows, 0x65432a, 0.86, () => false, 5);
}
