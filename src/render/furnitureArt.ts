import type { IsoGfx } from './canvasGraphics';
import type { FurnitureDef } from '../data/furnitureCatalog';
import { gridToScreen, type IsoConfig } from './isoProjection';
import { shade } from './painter';
import { crescent } from './crescent';
import { gear } from './gear';
import { localFrame } from '../domain/grid';

/**
 * REPLACEMENT ART: furniture drawn procedurally in an isometric style modelled
 * on the reference screenshots (glossy light tiles, tall black tower speakers,
 * orange-and-blue bar, chrome stools...). Not original sprites.
 * Coordinates are relative to the room origin.
 */
export interface DrawOpts {
  alpha?: number;
  tint?: number;
  pulse?: number;
  /** 0-3 quarter turns; decides which edge is the item's back. */
  facing?: number;
}

type G = IsoGfx;
type Pt = { x: number; y: number };

const OUT = 0x101014;

function corners(col: number, row: number, w: number, h: number, cfg: IsoConfig): [Pt, Pt, Pt, Pt] {
  return [gridToScreen(col, row, cfg), gridToScreen(col + w, row, cfg), gridToScreen(col + w, row + h, cfg), gridToScreen(col, row + h, cfg)];
}

const up = (p: Pt, z: number): Pt => ({ x: p.x, y: p.y - z });
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Box with top colour, two shaded side faces and a dark outline. */
export function drawPrism(g: G, col: number, row: number, w: number, h: number, z0: number, height: number, top: number, side: number, cfg: IsoConfig, alpha = 1, outline = true): void {
  const [a, b, c, d] = corners(col, row, w, h, cfg).map((p) => up(p, z0)) as [Pt, Pt, Pt, Pt];
  g.fillStyle(shade(side, 0.78), alpha);
  g.fillPoints([d, c, up(c, height), up(d, height)], true);
  g.fillStyle(side, alpha);
  g.fillPoints([b, c, up(c, height), up(b, height)], true);
  g.fillStyle(top, alpha);
  g.fillPoints([up(a, height), up(b, height), up(c, height), up(d, height)], true);
  if (outline) {
    g.lineStyle(1.2, OUT, 0.7 * alpha);
    g.strokePoints([up(a, height), up(b, height), up(c, height), up(d, height)], true);
    g.strokePoints([up(d, height), d, c, b, up(b, height)], false);
    g.lineBetween(c.x, c.y, c.x, c.y - height);
  }
}

/** Front faces of a box as quads, for painting details onto. */
function faces(col: number, row: number, w: number, h: number, z0: number, height: number, cfg: IsoConfig) {
  const [, b, c, d] = corners(col, row, w, h, cfg).map((p) => up(p, z0));
  return {
    // left-front face runs d -> c, right-front face runs c -> b
    left: (u: number, v: number) => lerp(up(d, v * height), up(c, v * height), u),
    right: (u: number, v: number) => lerp(up(c, v * height), up(b, v * height), u),
  };
}

function drawBooth(g: G, def: FurnitureDef, col: number, row: number, w: number, h: number, cfg: IsoConfig, A: number, pulse: number, z0: number, top: number, side: number): void {
  const H = def.art.height;
  const upZ = (p: Pt, z: number): Pt => ({ x: p.x, y: p.y - z });
  drawPrism(g, col, row, w, h, z0, H, top, side, cfg, A);
  const f = faces(col, row, w, h, z0, H, cfg);
  // neon strip across both front faces
  g.lineStyle(2.5, def.art.glow ?? 0x00e5ff, (0.6 + 0.4 * pulse) * A);
  g.lineBetween(f.left(0, 0.55).x, f.left(0, 0.55).y, f.left(1, 0.55).x, f.left(1, 0.55).y);
  g.lineBetween(f.right(0, 0.55).x, f.right(0, 0.55).y, f.right(1, 0.55).x, f.right(1, 0.55).y);
  // mixer in the middle, turntables either side
  const along = w >= h;
  const at = (t: number) => upZ(gridToScreen(col + (along ? w * t : w / 2), row + (along ? h / 2 : h * t), cfg), z0);
  for (const t of [0.22, 0.78]) {
    const p = at(t);
    g.fillStyle(0xc8ced8, A);
    g.fillEllipse(p.x, p.y - H - 1, 22, 12);
    g.fillStyle(0x111114, A);
    g.fillEllipse(p.x, p.y - H - 2, 17, 9);
    g.fillStyle(def.art.glow ?? 0x00e5ff, (0.5 + 0.5 * pulse) * A);
    g.fillEllipse(p.x, p.y - H - 2, 5, 2.6);
  }
  const m = at(0.5);
  g.fillStyle(0x9aa2b0, A);
  g.fillRect(m.x - 7, m.y - H - 7, 14, 7);
  g.fillStyle(0x1b1d22, A);
  g.fillRect(m.x - 6, m.y - H - 6, 12, 2);
  for (let k = 0; k < 4; k++) {
    g.fillStyle([0xff3d3d, 0x3ddc84, 0xffd23f, 0x00e5ff][k], A);
    g.fillRect(m.x - 5 + k * 3, m.y - H - 3, 1.6, 1.6);
  }
}

export function drawFurniture(g: G, def: FurnitureDef, col: number, row: number, w: number, h: number, cfg: IsoConfig, opts: DrawOpts = {}): void {
  const A = opts.alpha ?? 1;
  const top = opts.tint ?? def.art.top;
  const side = opts.tint ? shade(opts.tint, 0.6) : def.art.side;
  const H = def.art.height;
  const centre = gridToScreen(col + w / 2, row + h / 2, cfg);
  const pulse = opts.pulse ?? 0.5;
  const facing = opts.facing ?? 0;
  const lf = localFrame(col, row, w, h, facing);

  switch (def.art.style) {
    case 'tile': {
      drawPrism(g, col, row, w, h, 0, H, shade(top, 0.75), side, cfg, A);
      // glossy light square: nested diamonds brightening to a white-hot centre
      const steps: [number, number][] = [[0.06, 0.95], [0.16, 1.15], [0.28, 1.4], [0.38, 1.8]];
      for (const [inset, k] of steps) {
        const pts = corners(col + inset, row + inset, w - 2 * inset, h - 2 * inset, cfg).map((p) => up(p, H));
        g.fillStyle(shade(top, k), (0.55 + 0.45 * pulse) * A);
        g.fillPoints(pts, true);
      }
      g.fillStyle(def.art.glow ?? 0xffffff, (0.2 + 0.6 * pulse) * A);
      g.fillEllipse(centre.x, centre.y - H, 14, 7);
      g.lineStyle(1, shade(top, 0.5), 0.8 * A);
      g.strokePoints(corners(col, row, w, h, cfg).map((p) => up(p, H)), true);
      break;
    }
    case 'speaker': {
      const i = 0.14;
      drawPrism(g, col + i, row + i, w - 2 * i, h - 2 * i, 0, H, shade(top, 1.25), top, cfg, A);
      const f = faces(col + i, row + i, w - 2 * i, h - 2 * i, 0, H, cfg);
      const light = top > 0x808080;
      // woofers on the front: the left-front face at facing 0, the right-front
      // face at facing 1; turned away (2, 3) only the back panel shows
      const front = facing === 0 ? f.left : facing === 1 ? f.right : null;
      for (const [v, r] of front ? ([[0.28, 7], [0.62, 5.5]] as const) : []) {
        const p = front!(0.5, v);
        g.fillStyle(light ? 0xc8ced8 : 0x3a3d45, A);
        g.fillEllipse(p.x, p.y, r * 2.1, r * 2.4);
        g.fillStyle(light ? 0x8890a0 : 0x0c0c10, A);
        g.fillEllipse(p.x, p.y, r * 1.3, r * 1.5);
        g.fillStyle(0x6a6f7c, A);
        g.fillEllipse(p.x, p.y, r * 0.5, r * 0.6);
      }
      if (front) {
        const tw = front(0.5, 0.86);
        g.fillStyle(0x6a6f7c, A);
        g.fillEllipse(tw.x, tw.y, 5, 5);
      }
      // grille dots on the side face
      const sideFace = facing === 1 ? f.left : f.right;
      g.fillStyle(light ? 0xa0a8b6 : 0x2a2c33, A);
      for (let v = 0.15; v < 0.95; v += 0.12) for (let u = 0.2; u < 0.9; u += 0.2) {
        const p = sideFace(u, v);
        g.fillRect(p.x - 0.6, p.y - 0.6, 1.2, 1.2);
      }
      break;
    }
    case 'djbooth': {
      drawBooth(g, def, col, row, w, h, cfg, A, pulse, 0, top, side);
      break;
    }
    case 'podium': {
      // raised stage with a glowing lip, booth on top (S10 podium booths)
      drawPrism(g, col - 0.08, row - 0.08, w + 0.16, h + 0.16, 0, 12, 0x3a3d47, 0x1d1f26, cfg, A);
      const lip = corners(col - 0.08, row - 0.08, w + 0.16, h + 0.16, cfg).map((p) => up(p, 12));
      g.lineStyle(2, def.art.glow ?? 0x7df9ff, (0.5 + 0.5 * pulse) * A);
      g.strokePoints(lip, true);
      drawBooth(g, def, col, row, w, h, cfg, A, pulse, 12, top, side);
      break;
    }
    case 'bar': {
      // orange-wood front, blue (or chrome) top, bottles along the back edge
      drawPrism(g, col, row, w, h, 0, H, top, side, cfg, A);
      const f = faces(col, row, w, h, 0, H, cfg);
      g.lineStyle(1, shade(side, 0.7), 0.7 * A);
      for (const u of [0.25, 0.5, 0.75]) {
        g.lineBetween(f.left(u, 0.05).x, f.left(u, 0.05).y, f.left(u, 0.9).x, f.left(u, 0.9).y);
        g.lineBetween(f.right(u, 0.05).x, f.right(u, 0.05).y, f.right(u, 0.9).x, f.right(u, 0.9).y);
      }
      const colors = [0x3ddc84, 0xffd23f, 0xd23a3a, 0x7df9ff, 0xb04cff, 0xf2f2f2, 0x8a5a2b];
      const n = Math.max(w, h) * 5;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const q = lf.pt(lf.L * t, 0.25);
        const p = gridToScreen(q.c, q.r, cfg);
        g.fillStyle(OUT, A);
        g.fillRect(p.x - 2.6, p.y - H - 15, 5.2, 13);
        g.fillStyle(colors[i % colors.length], A);
        g.fillRect(p.x - 2, p.y - H - 14, 4, 11);
        g.fillRect(p.x - 1, p.y - H - 18, 2, 5);
        g.fillStyle(0xffffff, 0.5 * A);
        g.fillRect(p.x - 1.4, p.y - H - 12, 1, 6);
      }
      if (def.art.glow) {
        g.lineStyle(2, def.art.glow, (0.5 + 0.4 * pulse) * A);
        g.lineBetween(f.left(0, 0.08).x, f.left(0, 0.08).y, f.left(1, 0.08).x, f.left(1, 0.08).y);
        g.lineBetween(f.right(0, 0.08).x, f.right(0, 0.08).y, f.right(1, 0.08).x, f.right(1, 0.08).y);
      }
      break;
    }
    case 'stool': {
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 22, 10);
      g.fillStyle(0xb8c0cc, A);
      g.fillEllipse(centre.x, centre.y - 1, 16, 7);
      g.fillRect(centre.x - 1.6, centre.y - H, 3.2, H);
      g.lineStyle(1.2, OUT, 0.8 * A);
      g.strokeEllipse(centre.x, centre.y - H, 20, 10);
      g.fillStyle(side, A);
      g.fillEllipse(centre.x, centre.y - H + 1.5, 20, 10);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - H - 1, 19, 9);
      g.fillStyle(0xffffff, 0.35 * A);
      g.fillEllipse(centre.x - 3, centre.y - H - 2.5, 7, 3);
      break;
    }
    case 'sofa':
    case 'sectional':
    case 'booth': {
      const seatH = H * 0.55;
      const { L, D, box, pt } = lf;
      const back = box(0.05, 0.05, L - 0.1, 0.28);
      const armA = box(0.05, 0.33, 0.24, D - 0.38);
      const armB = box(L - 0.29, 0.33, 0.24, D - 0.38);
      const towardViewer = facing === 2 || facing === 3;
      // a backrest facing the viewer is drawn after the seat; one at the back, before it
      if (!towardViewer) drawPrism(g, back[0], back[1], back[2], back[3], seatH * 0.6, H * 0.85 + seatH * 0.4, shade(top, 1.12), side, cfg, A);
      drawPrism(g, col + 0.05, row + 0.05, w - 0.1, h - 0.1, 0, seatH, top, side, cfg, A);
      if (towardViewer) drawPrism(g, back[0], back[1], back[2], back[3], 0, H * 0.85 + seatH, shade(top, 1.12), side, cfg, A);
      drawPrism(g, armA[0], armA[1], armA[2], armA[3], seatH, H * 0.35, shade(top, 1.05), side, cfg, A);
      if (def.art.style === 'booth') drawPrism(g, armB[0], armB[1], armB[2], armB[3], seatH, H * 0.35, shade(top, 1.05), side, cfg, A);
      // cushion seams
      g.lineStyle(1, shade(top, 0.6), 0.6 * A);
      for (let k = 1; k < L; k++) {
        const a0 = pt(k, 0.33);
        const a1 = pt(k, D);
        const p = gridToScreen(a0.c, a0.r, cfg);
        const q = gridToScreen(a1.c, a1.r, cfg);
        g.lineBetween(p.x, p.y - seatH, q.x, q.y - seatH);
      }
      break;
    }
    case 'lounge': {
      // low chrome-framed lounge chair with sloped back
      g.lineStyle(2, 0xc8ced8, A);
      const legL = lf.pt(0.2, 0.8);
      const legR = lf.pt(0.8, 0.8);
      const l = gridToScreen(legL.c, legL.r, cfg);
      const r = gridToScreen(legR.c, legR.r, cfg);
      g.lineBetween(l.x, l.y, l.x + 2, l.y - 9);
      g.lineBetween(r.x, r.y, r.x - 2, r.y - 9);
      const seat = lf.box(0.12, 0.3, 0.76, 0.6);
      const back = lf.box(0.12, 0.1, 0.76, 0.22);
      const towardViewer = facing === 2 || facing === 3;
      if (!towardViewer) drawPrism(g, back[0], back[1], back[2], back[3], 9, 16, shade(top, 1.3), side, cfg, A);
      drawPrism(g, seat[0], seat[1], seat[2], seat[3], 7, 4, top, side, cfg, A);
      if (towardViewer) drawPrism(g, back[0], back[1], back[2], back[3], 9, 16, shade(top, 1.3), side, cfg, A);
      break;
    }
    case 'eggchair': {
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 26, 11);
      g.fillStyle(0x8a8f99, A);
      g.fillRect(centre.x - 1.5, centre.y - 10, 3, 10);
      g.fillEllipse(centre.x, centre.y - 1, 14, 6);
      g.lineStyle(1.4, OUT, 0.8 * A);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - 26, 30, 36);
      g.strokeEllipse(centre.x, centre.y - 26, 30, 36);
      g.lineStyle(1, side, 0.7 * A);
      for (let k = -12; k <= 12; k += 4) g.lineBetween(centre.x + k, centre.y - 42, centre.x + k * 0.7, centre.y - 10);
      if (facing === 0 || facing === 1) {
        // the opening (orange cushion) faces the viewer's left or right
        g.fillStyle(0xff6b3d, A);
        g.fillEllipse(centre.x + (facing === 0 ? -3 : 5), centre.y - 22, 20, 22);
      }
      g.fillStyle(0xffffff, 0.25 * A);
      g.fillEllipse(centre.x - 4, centre.y - 34, 8, 5);
      break;
    }
    case 'plant': {
      drawPrism(g, col + 0.27, row + 0.27, 0.46, 0.46, 0, 13, 0xf2f2f2, 0xc8ccd4, cfg, A);
      g.fillStyle(def.art.side, A);
      for (const [dx, dy, r] of [[0, -31, 11], [-10, -25, 9], [10, -25, 9], [-6, -38, 8], [7, -38, 8], [0, -44, 6]] as const) g.fillCircle(centre.x + dx, centre.y + dy, r);
      g.fillStyle(def.art.top, A);
      for (const [dx, dy, r] of [[-2, -33, 7], [-10, -27, 5], [8, -27, 5], [-5, -40, 5], [5, -40, 5]] as const) g.fillCircle(centre.x + dx, centre.y + dy, r);
      break;
    }
    case 'tank': {
      // steel drink keg with a purple level window (matches the HUD drink tube)
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 30, 13);
      g.fillStyle(side, A);
      g.fillRect(centre.x - 12, centre.y - H, 24, H);
      g.fillEllipse(centre.x, centre.y, 24, 10);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - H, 24, 10);
      g.lineStyle(1.2, OUT, 0.7 * A);
      g.strokeEllipse(centre.x, centre.y - H, 24, 10);
      g.lineBetween(centre.x - 12, centre.y - H, centre.x - 12, centre.y);
      g.lineBetween(centre.x + 12, centre.y - H, centre.x + 12, centre.y);
      g.fillStyle(shade(side, 0.8), A);
      g.fillRect(centre.x - 12, centre.y - H * 0.7, 24, 2);
      g.fillRect(centre.x - 12, centre.y - H * 0.3, 24, 2);
      g.fillStyle(def.art.glow ?? 0xb04cff, (0.7 + 0.3 * pulse) * A);
      g.fillRect(centre.x - 3, centre.y - H * 0.65, 6, H * 0.4);
      g.fillStyle(0xffffff, 0.35 * A);
      g.fillRect(centre.x - 9, centre.y - H + 4, 3, H - 8);
      break;
    }
    case 'pillar': {
      drawPrism(g, col + 0.3, row + 0.3, 0.4, 0.4, 0, H, top, side, cfg, A);
      g.fillStyle(def.art.glow ?? top, (0.15 + 0.35 * pulse) * A);
      g.fillCircle(centre.x, centre.y - H - 4, 10 + pulse * 6);
      g.fillStyle(0xffffff, 0.6 * A);
      g.fillCircle(centre.x, centre.y - H - 4, 3);
      break;
    }
    case 'checker': {
      // four-square checkerboard light tile
      drawPrism(g, col, row, w, h, 0, H, shade(top, 0.8), side, cfg, A);
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          const q = corners(col + i * w * 0.5, row + j * h * 0.5, w * 0.5, h * 0.5, cfg).map((pp) => up(pp, H));
          g.fillStyle((i + j) % 2 ? (def.art.glow ?? 0x1b1b22) : top, ((i + j) % 2 ? 0.95 : 0.7 + 0.3 * pulse) * A);
          g.fillPoints(q, true);
        }
      g.lineStyle(1, shade(side, 0.8), 0.8 * A);
      g.strokePoints(corners(col, row, w, h, cfg).map((pp) => up(pp, H)), true);
      break;
    }
    case 'roundsofa':
    case 'curvedbooth': {
      // round couch around a small table (S8 red ring sofa, S9 white lounges);
      // the open side faces the item's front
      const c = gridToScreen(col + w / 2, row + h / 2, cfg);
      const rx = (cfg.tileW / 2) * Math.min(w, h) * 0.95;
      const ry = rx / 2;
      const seatH = H * 0.5;
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(c.x, c.y + 2, rx * 2.1, ry * 2.1);
      // back: the arc away from the open (front) side
      const front = [Math.PI * 0.75, Math.PI * 0.25, -Math.PI * 0.25, -Math.PI * 0.75][facing] ?? Math.PI * 0.75;
      const span = def.art.style === 'curvedbooth' ? Math.PI * 1.45 : Math.PI * 1.2;
      const arcPts = (r: number, z: number): Pt[] => {
        const pts: Pt[] = [];
        for (let k = 0; k <= 24; k++) {
          const a = front + Math.PI - span / 2 + (span * k) / 24;
          pts.push({ x: c.x + Math.cos(a) * rx * r, y: c.y + Math.sin(a) * ry * r - z });
        }
        return pts;
      };
      // seat ring
      g.fillStyle(side, A);
      g.fillEllipse(c.x, c.y - 2, rx * 2, ry * 2);
      g.fillStyle(top, A);
      g.fillEllipse(c.x, c.y - seatH, rx * 2, ry * 2);
      g.fillStyle(shade(top, 0.82), A);
      g.fillEllipse(c.x, c.y - seatH, rx * 1.2, ry * 1.2);
      // backrest band
      const outer = arcPts(1, seatH + H * 0.75);
      const inner = arcPts(0.78, seatH + H * 0.75).reverse();
      const base = arcPts(1, seatH);
      g.fillStyle(side, A);
      g.fillPoints([...base, ...arcPts(1, seatH + H * 0.75).reverse()], true);
      g.fillStyle(shade(top, 1.1), A);
      g.fillPoints([...outer, ...inner], true);
      g.lineStyle(1.2, OUT, 0.6 * A);
      g.strokePoints(outer, false);
      // little round table in the middle
      g.fillStyle(0xa0a8b6, A);
      g.fillRect(c.x - 1.5, c.y - seatH - 10, 3, 10);
      g.fillStyle(def.art.style === 'curvedbooth' ? 0x1b1d22 : 0xf2f2f2, A);
      g.fillEllipse(c.x, c.y - seatH - 11, 20, 9);
      if (def.art.glow) {
        g.lineStyle(1.5, def.art.glow, (0.4 + 0.5 * pulse) * A);
        g.strokeEllipse(c.x, c.y - 2, rx * 2, ry * 2);
      }
      break;
    }
    case 'lightrig': {
      // two chrome poles, a crossbar and coloured spot cans throwing beams down
      const a0 = lf.pt(0.15, 0.5);
      const a1 = lf.pt(lf.L - 0.15, 0.5);
      const p0 = gridToScreen(a0.c, a0.r, cfg);
      const p1 = gridToScreen(a1.c, a1.r, cfg);
      const beams = [0xff3df2, 0x00e5ff, 0xffd23f];
      beams.forEach((col2, i) => {
        const t2 = (i + 1) / (beams.length + 1);
        const hx = p0.x + (p1.x - p0.x) * t2;
        const hy = p0.y + (p1.y - p0.y) * t2 - H + 6;
        const swing = Math.sin(Date.now() / 700 + i * 2) * 10;
        g.fillStyle(col2, (0.12 + 0.12 * pulse) * A);
        g.fillTriangle(hx, hy, hx - 14 + swing, hy + H - 2, hx + 14 + swing, hy + H - 2);
      });
      g.lineStyle(3, top, A);
      g.lineBetween(p0.x, p0.y, p0.x, p0.y - H);
      g.lineBetween(p1.x, p1.y, p1.x, p1.y - H);
      g.lineStyle(4, side, A);
      g.lineBetween(p0.x, p0.y - H, p1.x, p1.y - H);
      beams.forEach((col2, i) => {
        const t2 = (i + 1) / (beams.length + 1);
        const hx = p0.x + (p1.x - p0.x) * t2;
        const hy = p0.y + (p1.y - p0.y) * t2 - H + 6;
        g.fillStyle(0x1b1d22, A);
        g.fillRect(hx - 4, hy - 6, 8, 7);
        g.fillStyle(col2, (0.7 + 0.3 * pulse) * A);
        g.fillCircle(hx, hy + 1, 2.5);
      });
      for (const p of [p0, p1]) {
        g.fillStyle(side, A);
        g.fillEllipse(p.x, p.y, 12, 5);
      }
      break;
    }
    case 'glasspanel': {
      // frosted glass partition with an etched swirl (S9 glass walls)
      const [bc, br, bw, bh] = lf.box(0.04, 0.42, lf.L - 0.08, 0.16);
      drawPrism(g, bc, br, bw, bh, 0, 4, side, shade(side, 0.8), cfg, A);
      drawPrism(g, bc, br, bw, bh, 4, H - 4, shade(top, 1.2), top, cfg, 0.45 * A, false);
      const f = faces(bc, br, bw, bh, 4, H - 4, cfg);
      const face = facing % 2 === 0 ? f.left : f.right;
      g.lineStyle(2, 0xffffff, 0.55 * A);
      const swirl: Pt[] = [];
      for (let k = 0; k <= 20; k++) {
        const t2 = k / 20;
        swirl.push(face(0.2 + 0.6 * t2, 0.25 + 0.5 * (0.5 + 0.4 * Math.sin(t2 * Math.PI * 2))));
      }
      g.strokePoints(swirl, false);
      g.fillStyle(def.art.glow ?? 0xff3df2, (0.25 + 0.35 * pulse) * A);
      const gl = face(0.5, 0.9);
      g.fillCircle(gl.x, gl.y, 3);
      g.lineStyle(1.4, side, A);
      g.strokePoints([face(0, 0), face(1, 0), face(1, 1), face(0, 1)], true);
      break;
    }
    case 'tubelamp': {
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 22, 9);
      g.fillStyle(side, A);
      g.fillEllipse(centre.x, centre.y - 2, 16, 7);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - 4, 14, 6);
      const glow = def.art.glow ?? 0xb04cff;
      g.fillStyle(glow, (0.15 + 0.2 * pulse) * A);
      g.fillCircle(centre.x, centre.y - H * 0.55, 14 + 4 * pulse);
      g.fillStyle(glow, (0.75 + 0.25 * pulse) * A);
      g.fillRect(centre.x - 3, centre.y - H, 6, H - 4);
      g.fillStyle(0xffffff, 0.6 * A);
      g.fillRect(centre.x - 1, centre.y - H + 2, 1.5, H - 8);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - H, 9, 4);
      break;
    }
    case 'table': {
      // round chrome cocktail table
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 24, 10);
      g.fillStyle(side, A);
      g.fillEllipse(centre.x, centre.y - 1, 14, 6);
      g.fillRect(centre.x - 1.5, centre.y - H, 3, H);
      g.fillStyle(shade(top, 0.8), A);
      g.fillEllipse(centre.x, centre.y - H + 1, 28, 12);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - H, 28, 12);
      g.lineStyle(1, OUT, 0.5 * A);
      g.strokeEllipse(centre.x, centre.y - H, 28, 12);
      g.fillStyle(0xffffff, 0.6 * A);
      g.fillEllipse(centre.x - 6, centre.y - H - 1, 8, 3);
      // a cocktail on top
      g.fillStyle(0xff3df2, 0.9 * A);
      g.fillTriangle(centre.x + 3, centre.y - H - 9, centre.x + 9, centre.y - H - 9, centre.x + 6, centre.y - H - 4);
      g.lineStyle(1, 0xffffff, A);
      g.lineBetween(centre.x + 6, centre.y - H - 4, centre.x + 6, centre.y - H - 1);
      break;
    }
    case 'djstatue':
    case 'showgirl': {
      // celebrity statues on a marble plinth (S9 "NEW" statues)
      drawPrism(g, col + 0.2, row + 0.2, 0.6, 0.6, 0, 14, 0x2a2c33, 0x15161b, cfg, A);
      const b = up(centre, 14);
      const metal = top;
      const dark = shade(metal, 0.6);
      if (def.art.style === 'showgirl') {
        // big feather fan behind
        for (let k = 0; k < 9; k++) {
          const a = Math.PI * (1.08 + (0.84 * k) / 8);
          const len = 30 + (k % 2) * 4;
          g.fillStyle(k % 2 ? def.art.glow ?? 0xe0202e : shade(def.art.glow ?? 0xe0202e, 1.3), A);
          g.fillEllipse(b.x + Math.cos(a) * len * 0.6, b.y - 28 + Math.sin(a) * len * 0.6, 10, 22);
        }
      }
      g.fillStyle(dark, A);
      g.fillRect(b.x - 5, b.y - 16, 4, 16);
      g.fillRect(b.x + 1, b.y - 16, 4, 16);
      g.fillStyle(metal, A);
      g.fillPoints([{ x: b.x - 7, y: b.y - 15 }, { x: b.x + 7, y: b.y - 15 }, { x: b.x + 6, y: b.y - 32 }, { x: b.x - 6, y: b.y - 32 }], true);
      g.lineStyle(3, metal, A);
      g.lineBetween(b.x + 5, b.y - 30, b.x + 13, b.y - 44); // raised arm
      g.lineBetween(b.x - 5, b.y - 30, b.x - 8, b.y - 19);
      g.fillCircle(b.x, b.y - 38, 6.5);
      if (def.art.style === 'djstatue') {
        g.lineStyle(2.5, 0x1b1d22, A);
        g.strokeEllipse(b.x, b.y - 40, 15, 12);
        g.fillStyle(def.art.glow ?? 0x7df9ff, (0.6 + 0.4 * pulse) * A);
        g.fillCircle(b.x - 7, b.y - 38, 3);
        g.fillCircle(b.x + 7, b.y - 38, 3);
      } else {
        g.fillStyle(def.art.glow ?? 0xe0202e, A);
        g.fillEllipse(b.x, b.y - 46, 8, 7);
      }
      g.fillStyle(0xffffff, 0.5 * A);
      g.fillRect(b.x - 4, b.y - 30, 1.5, 12);
      break;
    }
    case 'awning': {
      // shop awning: two posts and a red-and-white striped canopy sloping toward the street
      const { L, D, box, pt } = lf;
      const S = (u: number, v: number, z: number) => {
        const q = pt(u, v);
        const p = gridToScreen(q.c, q.r, cfg);
        return { x: p.x, y: p.y - z };
      };
      for (const u of [0.06, L - 0.2]) {
        const b = box(u, 0.1, 0.14, 0.14);
        drawPrism(g, b[0], b[1], b[2], b[3], 0, H - 6, 0xd8dde6, 0x7a8494, cfg, A);
      }
      const n = Math.max(4, Math.round(L * 3));
      for (let k = 0; k < n; k++) {
        const u0 = 0.04 + ((L - 0.08) * k) / n;
        const u1 = 0.04 + ((L - 0.08) * (k + 1)) / n;
        g.fillStyle(k % 2 ? 0xf6f2ea : top, A);
        g.fillPoints([S(u0, 0.05, H), S(u1, 0.05, H), S(u1, D - 0.05, H - 12), S(u0, D - 0.05, H - 12)], true);
      }
      g.lineStyle(1, 0x3a0a10, 0.8 * A);
      g.strokePoints([S(0.04, 0.05, H), S(L - 0.04, 0.05, H), S(L - 0.04, D - 0.05, H - 12), S(0.04, D - 0.05, H - 12)], true);
      // scalloped valance
      for (let k = 0; k < n; k++) {
        const u = 0.04 + ((L - 0.08) * (k + 0.5)) / n;
        const c0 = S(u, D - 0.05, H - 12);
        g.fillStyle(k % 2 ? 0xf6f2ea : top, A);
        g.fillCircle(c0.x, c0.y + 1, 3.5);
      }
      break;
    }
    case 'marquee': {
      // theatre marquee: a dark board on two legs, ringed with chasing bulbs
      const { L, box, pt } = lf;
      const S = (u: number, z: number) => {
        const q = pt(u, 0.5);
        const p = gridToScreen(q.c, q.r, cfg);
        return { x: p.x, y: p.y - z };
      };
      for (const u of [0.18, L - 0.32]) {
        const b = box(u, 0.4, 0.14, 0.14);
        drawPrism(g, b[0], b[1], b[2], b[3], 0, 16, 0x3a3d47, 0x15161b, cfg, A);
      }
      const z0 = 14;
      const u0 = 0.08;
      const u1 = L - 0.08;
      g.fillStyle(side, A);
      g.fillPoints([S(u0, z0), S(u1, z0), S(u1, H), S(u0, H)], true);
      g.fillStyle(0x1b0a10, A);
      g.fillPoints([S(u0 + 0.1, z0 + 5), S(u1 - 0.1, z0 + 5), S(u1 - 0.1, H - 5), S(u0 + 0.1, H - 5)], true);
      g.fillStyle(top, 0.9 * A);
      g.fillPoints([S(u0 + 0.22, z0 + 12), S(u1 - 0.22, z0 + 12), S(u1 - 0.22, z0 + 19), S(u0 + 0.22, z0 + 19)], true);
      g.fillStyle(0xff4d6d, 0.85 * A);
      g.fillPoints([S(u0 + 0.3, z0 + 22), S(u1 - 0.3, z0 + 22), S(u1 - 0.3, z0 + 26), S(u0 + 0.3, z0 + 26)], true);
      g.lineStyle(1.2, 0x000000, 0.7 * A);
      g.strokePoints([S(u0, z0), S(u1, z0), S(u1, H), S(u0, H)], true);
      const bulbs = 10;
      for (let k = 0; k <= bulbs; k++) {
        const u = u0 + ((u1 - u0) * k) / bulbs;
        for (const z of [z0 + 1.5, H - 1.5]) {
          const p = S(u, z);
          g.fillStyle(def.art.glow ?? 0xffd166, ((k % 2 === Math.round(pulse * 2) % 2 ? 1 : 0.35)) * A);
          g.fillCircle(p.x, p.y, 1.7);
        }
      }
      break;
    }
    case 'streetclock': {
      // cast-iron street clock on a post
      drawPrism(g, col + 0.3, row + 0.3, 0.4, 0.4, 0, 8, 0x2a2c33, 0x15161b, cfg, A);
      drawPrism(g, col + 0.43, row + 0.43, 0.14, 0.14, 8, H - 8 - 26, side, shade(side, 0.6), cfg, A);
      const cy = centre.y - H + 14;
      g.fillStyle(side, A);
      g.fillCircle(centre.x, cy, 15);
      g.fillStyle(top, A);
      g.fillCircle(centre.x, cy, 12);
      g.lineStyle(1, 0x15161b, 0.8 * A);
      g.strokeCircle(centre.x, cy, 12);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        g.fillStyle(0x15161b, A);
        g.fillRect(centre.x + Math.sin(a) * 9.5 - 0.7, cy - Math.cos(a) * 9.5 - 0.7, 1.4, 1.4);
      }
      const t = new Date();
      const ha = (((t.getHours() % 12) + t.getMinutes() / 60) / 12) * Math.PI * 2;
      const ma = (t.getMinutes() / 60) * Math.PI * 2;
      g.lineStyle(2, 0x15161b, A);
      g.lineBetween(centre.x, cy, centre.x + Math.sin(ha) * 6, cy - Math.cos(ha) * 6);
      g.lineStyle(1.2, 0x15161b, A);
      g.lineBetween(centre.x, cy, centre.x + Math.sin(ma) * 9, cy - Math.cos(ma) * 9);
      g.fillStyle(side, A);
      g.fillTriangle(centre.x - 9, cy - 14, centre.x + 9, cy - 14, centre.x, cy - 24);
      break;
    }
    case 'barrel': {
      // oak whiskey barrel with iron hoops
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 28, 12);
      g.fillStyle(side, A);
      g.fillRect(centre.x - 11, centre.y - H, 22, H);
      g.fillEllipse(centre.x, centre.y, 22, 9);
      g.fillStyle(shade(side, 1.15), A);
      g.fillRect(centre.x - 4, centre.y - H, 8, H);
      g.lineStyle(2, 0x2a2c33, A);
      for (const z of [5, H - 5]) {
        g.lineBetween(centre.x - 11, centre.y - z, centre.x + 11, centre.y - z);
      }
      g.lineStyle(1, 0x2b180a, 0.6 * A);
      for (const dx of [-7, 7]) g.lineBetween(centre.x + dx, centre.y - H, centre.x + dx, centre.y - 2);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - H, 22, 9);
      g.lineStyle(1, 0x2b180a, 0.8 * A);
      g.strokeEllipse(centre.x, centre.y - H, 22, 9);
      g.fillStyle(0x2b180a, A);
      g.fillCircle(centre.x, centre.y - H, 1.5);
      break;
    }
    case 'jukebox': {
      // retro jukebox: rounded cabinet, glowing arch and a row of selector lights
      drawPrism(g, col + 0.2, row + 0.25, 0.6, 0.5, 0, H - 12, top, side, cfg, A);
      g.fillStyle(side, A);
      g.fillEllipse(centre.x, centre.y - H + 12, 24, 14);
      g.fillStyle(top, A);
      g.fillEllipse(centre.x, centre.y - H + 13, 21, 12);
      const glow = def.art.glow ?? 0xffd166;
      g.fillStyle(glow, (0.55 + 0.4 * pulse) * A);
      g.fillEllipse(centre.x, centre.y - H + 14, 14, 8);
      g.lineStyle(1.5, 0x15161b, 0.8 * A);
      g.strokeEllipse(centre.x, centre.y - H + 13, 21, 12);
      for (let k = 0; k < 4; k++) {
        g.fillStyle(k % 2 === Math.round(pulse) % 2 ? 0xff4d6d : 0x3ddc84, 0.9 * A);
        g.fillCircle(centre.x - 7.5 + k * 5, centre.y - 16, 1.6);
      }
      g.fillStyle(0xfff3c4, 0.8 * A);
      g.fillRect(centre.x - 7, centre.y - 24, 14, 3);
      break;
    }
    case 'neonguitar': {
      // neon guitar on a stand: glowing outline of a body, neck and headstock
      drawPrism(g, col + 0.3, row + 0.3, 0.4, 0.4, 0, 6, side, shade(side, 0.6), cfg, A);
      g.lineStyle(2, 0x7a7b92, A);
      g.lineBetween(centre.x, centre.y - 4, centre.x, centre.y - 26);
      const glow = def.art.glow ?? 0xff9a3c;
      const cx = centre.x;
      const by = centre.y - 40;
      g.fillStyle(glow, (0.12 + 0.12 * pulse) * A);
      g.fillCircle(cx, centre.y - 52, 32);
      g.lineStyle(3, top, A);
      g.strokeEllipse(cx, by, 24, 18);
      g.strokeEllipse(cx, by - 16, 17, 14);
      g.lineBetween(cx, by - 22, cx, by - 46);
      g.lineBetween(cx - 3, by - 46, cx + 3, by - 46);
      g.lineBetween(cx - 3, by - 52, cx + 3, by - 52);
      g.lineStyle(1.5, 0xffe9b0, (0.6 + 0.4 * pulse) * A);
      g.strokeEllipse(cx, by, 24, 18);
      g.strokeEllipse(cx, by - 16, 17, 14);
      g.fillStyle(0xffe9b0, A);
      g.fillCircle(cx, by - 2, 2);
      break;
    }
    case 'stage': {
      // low wooden stage with footlights and a mic stand
      drawPrism(g, col, row, w, h, 0, H, top, side, cfg, A);
      const a = gridToScreen(col, row + h, cfg);
      const b = gridToScreen(col + w, row + h, cfg);
      const c2 = gridToScreen(col + w, row, cfg);
      for (let k = 0; k < 8; k++) {
        const t2 = (k + 0.5) / 8;
        const p = { x: a.x + (b.x - a.x) * t2, y: a.y + (b.y - a.y) * t2 - H + 1 };
        g.fillStyle(def.art.glow ?? 0xffd166, ((k % 2 === Math.round(pulse * 2) % 2 ? 1 : 0.45)) * A);
        g.fillCircle(p.x, p.y, 1.6);
      }
      for (let k = 0; k < 8; k++) {
        const t2 = (k + 0.5) / 8;
        const p = { x: b.x + (c2.x - b.x) * t2, y: b.y + (c2.y - b.y) * t2 - H + 1 };
        g.fillStyle(def.art.glow ?? 0xffd166, ((k % 2 === Math.round(pulse * 2) % 2 ? 0.45 : 1)) * A);
        g.fillCircle(p.x, p.y, 1.6);
      }
      g.lineStyle(1.5, 0x15161b, A);
      g.lineBetween(centre.x, centre.y - H, centre.x, centre.y - H - 26);
      g.fillStyle(0x2a2c33, A);
      g.fillCircle(centre.x, centre.y - H - 27, 2.4);
      break;
    }
    case 'column': {
      // fluted marble column with a snapped top and a fallen piece at its foot
      drawPrism(g, col + 0.2, row + 0.2, 0.6, 0.6, 0, 7, top, side, cfg, A);
      const { x, y } = centre;
      g.fillStyle(top, A);
      g.fillPoints([{ x: x - 10, y: y - 7 }, { x: x + 10, y: y - 7 }, { x: x + 9, y: y - H + 9 }, { x: x + 3, y: y - H + 2 }, { x: x - 2, y: y - H + 7 }, { x: x - 9, y: y - H }], true);
      g.fillStyle(side, 0.7 * A);
      g.fillPoints([{ x: x + 4, y: y - 7 }, { x: x + 10, y: y - 7 }, { x: x + 9, y: y - H + 9 }, { x: x + 4, y: y - H + 3 }], true);
      g.lineStyle(1, shade(side, 0.8), 0.7 * A);
      for (const dx of [-6, -2, 2, 6]) g.lineBetween(x + dx, y - 8, x + dx * 0.95, y - H + 10);
      g.lineStyle(1.2, OUT, 0.7 * A);
      g.strokePoints([{ x: x - 10, y: y - 7 }, { x: x - 9, y: y - H }, { x: x - 2, y: y - H + 7 }, { x: x + 3, y: y - H + 2 }, { x: x + 9, y: y - H + 9 }, { x: x + 10, y: y - 7 }], false);
      // ivy
      g.fillStyle(0x3f8a5a, A);
      for (let k = 0; k < 7; k++) g.fillEllipse(x - 8 + Math.sin(k * 1.4) * 4 + k * 1.4, y - 12 - k * 5, 5, 3.6);
      g.fillStyle(shade(side, 1.15), A);
      g.fillEllipse(x + 15, y + 2, 11, 7);
      break;
    }
    case 'brazier': {
      // iron tripod bowl with a violet flame
      const { x, y } = centre;
      const glow = def.art.glow ?? top;
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(x, y, 26, 11);
      g.lineStyle(2.6, side, A);
      for (const dx of [-9, 0, 9]) g.lineBetween(x + dx, y + (dx ? -1 : 3), x + dx * 0.3, y - 22);
      g.fillStyle(glow, (0.1 + 0.14 * pulse) * A);
      g.fillCircle(x, y - 36, 24);
      const lean = (pulse - 0.5) * 5;
      const flame = (wd: number, ht: number, c: number) => {
        g.fillStyle(c, A);
        g.fillPoints([{ x: x - wd, y: y - 27 }, { x: x - wd * 0.8, y: y - 27 - ht * 0.45 }, { x: x - wd * 0.2 + lean * 0.4, y: y - 27 - ht * 0.6 }, { x: x + lean, y: y - 27 - ht }, { x: x + wd * 0.9, y: y - 27 - ht * 0.4 }, { x: x + wd, y: y - 27 }], true);
      };
      flame(9, 21 + pulse * 5, glow);
      flame(5.5, 13 + pulse * 4, shade(glow, 1.4));
      flame(2.6, 7 + pulse * 2, 0xffffff);
      g.fillStyle(side, A);
      g.fillPoints([{ x: x - 13, y: y - 28 }, { x: x + 13, y: y - 28 }, { x: x + 7, y: y - 18 }, { x: x - 7, y: y - 18 }], true);
      g.lineStyle(1.6, shade(side, 2), A);
      g.lineBetween(x - 13, y - 28, x + 13, y - 28);
      break;
    }
    case 'gargoyle': {
      // stone gargoyle crouched on a plinth, eyes glowing with the beat
      drawPrism(g, col + 0.2, row + 0.2, 0.6, 0.6, 0, 16, shade(top, 1.15), side, cfg, A);
      const { x } = centre;
      const y = centre.y - 16;
      g.lineStyle(1.2, OUT, 0.8 * A);
      for (const d of [-1, 1]) {
        const wing = [{ x: x + d * 4, y: y - 14 }, { x: x + d * 13, y: y - 36 }, { x: x + d * 20, y: y - 24 }, { x: x + d * 17, y: y - 19 }, { x: x + d * 18, y: y - 11 }, { x: x + d * 12, y: y - 12 }, { x: x + d * 8, y: y - 5 }];
        g.fillStyle(shade(side, d < 0 ? 1.15 : 0.95), A);
        g.fillPoints(wing, true);
        g.strokePoints(wing, true);
      }
      g.fillStyle(top, A);
      g.fillEllipse(x, y - 9, 19, 19);
      g.fillStyle(shade(top, 0.85), A);
      g.fillEllipse(x - 7, y - 2, 9, 7);
      g.fillEllipse(x + 7, y - 2, 9, 7);
      for (const d of [-1, 1]) {
        g.fillStyle(side, A);
        g.fillTriangle(x + d * 3, y - 28, x + d * 8, y - 26, x + d * 9, y - 36);
      }
      g.fillStyle(top, A);
      g.fillEllipse(x, y - 23, 17, 14);
      g.lineStyle(1, OUT, 0.6 * A);
      g.strokeEllipse(x, y - 23, 17, 14);
      g.fillStyle(def.art.glow ?? 0xff4d6d, (0.55 + 0.45 * pulse) * A);
      g.fillEllipse(x - 3.6, y - 24, 4, 2.8);
      g.fillEllipse(x + 3.6, y - 24, 4, 2.8);
      g.fillStyle(0xf4f0ff, A);
      g.fillTriangle(x - 4, y - 19, x - 2, y - 19, x - 3, y - 15.5);
      g.fillTriangle(x + 2, y - 19, x + 4, y - 19, x + 3, y - 15.5);
      break;
    }
    case 'moonarch': {
      // free-standing marble arch with a glowing crescent hung inside
      const { L, box, pt } = lf;
      const S = (u: number, z: number) => {
        const q = pt(u, 0.5);
        const p = gridToScreen(q.c, q.r, cfg);
        return { x: p.x, y: p.y - z };
      };
      const glow = def.art.glow ?? 0xb85cff;
      const mid = L / 2;
      const spring = H - 30;
      const ring = (r: number, z: number, from = 0) => {
        const pts: Pt[] = [];
        for (let k = from; k <= 12 - from; k++) {
          const a = (k / 12) * Math.PI;
          pts.push(S(mid + Math.cos(a) * r, spring + Math.sin(a) * z));
        }
        return pts;
      };
      g.fillStyle(glow, (0.14 + 0.16 * pulse) * A);
      g.fillPoints([S(mid + 0.62, 0), ...ring(0.62, 20), S(mid - 0.62, 0)], true);
      for (const u of [0.08, L - 0.38]) {
        const b = box(u, 0.32, 0.3, 0.36);
        drawPrism(g, b[0], b[1], b[2], b[3], 0, spring, top, side, cfg, A);
      }
      const band = [...ring(0.92, 30), ...ring(0.62, 20).reverse()];
      g.fillStyle(top, A);
      g.fillPoints(band, true);
      g.lineStyle(1.2, OUT, 0.7 * A);
      g.strokePoints(band, true);
      g.lineStyle(2, glow, (0.6 + 0.4 * pulse) * A);
      g.strokePoints(ring(0.62, 20), false);
      const m = S(mid, spring - 4);
      g.lineStyle(1, 0xcfc8dc, 0.8 * A);
      g.lineBetween(m.x, m.y - 9, S(mid, spring + 20).x, S(mid, spring + 20).y);
      g.fillStyle(0xfff3c4, (0.14 + 0.16 * pulse) * A);
      g.fillCircle(m.x, m.y, 15);
      g.fillStyle(0xfff3c4, A);
      g.fillPoints(crescent(m.x, m.y, 9), true);
      break;
    }
    case 'gearwall': {
      // open iron frame full of meshed gears that rock with the beat
      const { L, box, pt } = lf;
      const S = (u: number, z: number): Pt => {
        const q = pt(u, 0.5);
        const p = gridToScreen(q.c, q.r, cfg);
        return { x: p.x, y: p.y - z };
      };
      const unit = Math.abs(S(1, 0).x - S(0, 0).x);
      const wheel = (u: number, z: number, r: number, teeth: number, colour: number, phase: number) => {
        const shape = gear(teeth, phase).map((p) => S(u + (p.x * r) / unit, z + p.y * r));
        const hub = (k: number) => Array.from({ length: 20 }, (_, i) => S(u + (Math.cos((i / 20) * Math.PI * 2) * r * k) / unit, z + Math.sin((i / 20) * Math.PI * 2) * r * k));
        g.fillStyle(colour, A);
        g.fillPoints(shape, true);
        g.lineStyle(1.2, OUT, 0.85 * A);
        g.strokePoints(shape, true);
        g.fillStyle(shade(colour, 0.55), A);
        g.fillPoints(hub(0.55), true);
        g.fillStyle(0xf0d490, A);
        g.fillPoints(hub(0.2), true);
      };
      g.fillStyle(0x1c130c, 0.7 * A);
      g.fillPoints([S(0.14, 5), S(L - 0.14, 5), S(L - 0.14, H - 5), S(0.14, H - 5)], true);
      const t = pulse * 0.45;
      wheel(0.68, 34, 22, 14, top, t);
      wheel(1.4, 48, 14, 10, 0xb87333, 0.4 - t * 1.4);
      wheel(1.42, 18, 10, 8, shade(top, 0.8), t * 1.75);
      for (const u of [0.04, L - 0.2]) {
        const b = box(u, 0.38, 0.16, 0.24);
        drawPrism(g, b[0], b[1], b[2], b[3], 0, H, shade(side, 1.5), side, cfg, A);
      }
      for (const z of [4, H - 3]) {
        const a = S(0.1, z);
        const b = S(L - 0.1, z);
        g.lineStyle(6, OUT, A);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(3.8, shade(side, 1.4), A);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      break;
    }
    case 'gaslamp': {
      // cast-iron street lamp with a green gas flame in a glass lantern
      const { x, y } = centre;
      const glow = def.art.glow ?? 0x9affaa;
      drawPrism(g, col + 0.32, row + 0.32, 0.36, 0.36, 0, 7, shade(side, 1.6), side, cfg, A);
      g.lineStyle(6, OUT, A);
      g.lineBetween(x, y - 7, x, y - H + 24);
      g.lineStyle(3.8, shade(side, 1.5), A);
      g.lineBetween(x, y - 7, x, y - H + 24);
      g.lineStyle(2, top, A);
      g.lineBetween(x - 8, y - H + 28, x + 8, y - H + 28);
      g.fillStyle(top, A);
      g.fillEllipse(x, y - 22, 8, 4);
      const cy = y - H + 14;
      g.fillStyle(glow, (0.1 + 0.12 * pulse) * A);
      g.fillCircle(x, cy, 25);
      g.fillCircle(x, cy, 16);
      const glass = [{ x: x - 5, y: cy + 10 }, { x: x + 5, y: cy + 10 }, { x: x + 9, y: cy - 6 }, { x: x - 9, y: cy - 6 }];
      g.fillStyle(glow, (0.3 + 0.2 * pulse) * A);
      g.fillPoints(glass, true);
      const ht = 8 + pulse * 4;
      g.fillStyle(0xe8ffe8, A);
      g.fillPoints([{ x: x - 2.6, y: cy + 6 }, { x: x + 2.6, y: cy + 6 }, { x: x + 1.8, y: cy + 6 - ht * 0.5 }, { x, y: cy + 6 - ht }, { x: x - 1.8, y: cy + 6 - ht * 0.5 }], true);
      g.lineStyle(1.6, side, A);
      g.strokePoints(glass, true);
      g.fillStyle(top, A);
      g.fillPoints([{ x: x - 11, y: cy - 6 }, { x: x + 11, y: cy - 6 }, { x: x + 4, y: cy - 13 }, { x: x - 4, y: cy - 13 }], true);
      g.lineStyle(1.2, OUT, 0.8 * A);
      g.strokePoints([{ x: x - 11, y: cy - 6 }, { x: x + 11, y: cy - 6 }, { x: x + 4, y: cy - 13 }, { x: x - 4, y: cy - 13 }], true);
      g.fillStyle(top, A);
      g.fillCircle(x, cy - 14.5, 2.2);
      break;
    }
    case 'steamvent': {
      // copper boiler vent puffing with the beat
      const { x, y } = centre;
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(x, y + 1, 36, 17);
      const body = [{ x: x - 14, y: y - 1 }, { x: x + 14, y: y - 1 }, { x: x + 14, y: y - 18 }, { x: x - 14, y: y - 18 }];
      g.fillStyle(side, A);
      g.fillPoints(body, true);
      g.fillEllipse(x, y - 1, 28, 13);
      g.fillStyle(top, A);
      g.fillPoints([{ x: x - 10, y: y + 2 }, { x: x + 1, y: y + 5 }, { x: x + 1, y: y - 16 }, { x: x - 10, y: y - 16 }], true);
      g.fillStyle(0xf0d490, A);
      for (const dx of [-11, -5, 2, 9]) g.fillCircle(x + dx, y - 1 + (Math.abs(dx) < 6 ? 3 : 1), 1.3);
      g.fillStyle(shade(top, 1.2), A);
      g.fillEllipse(x, y - 18, 28, 13);
      g.lineStyle(1.2, OUT, 0.8 * A);
      g.strokeEllipse(x, y - 18, 28, 13);
      g.fillStyle(0x1c130c, A);
      g.fillEllipse(x, y - 18, 19, 8.5);
      g.lineStyle(1.4, shade(side, 1.3), A);
      for (const dx of [-5, 0, 5]) g.lineBetween(x + dx, y - 21, x + dx, y - 15);
      for (let k = 0; k < 4; k++) {
        const rise = k * 9 + pulse * 7;
        g.fillStyle(0xeef2ea, (0.42 - k * 0.085) * A);
        g.fillEllipse(x + Math.sin(k * 1.9 + pulse) * 5, y - 22 - rise, 13 + k * 5 + pulse * 3, 9 + k * 3);
      }
      break;
    }
    case 'pipeorgan': {
      // walnut console with ranks of brass pipes, their mouths lit green
      const { L, box, pt } = lf;
      const glow = def.art.glow ?? 0x9affaa;
      const b = box(0.06, 0.2, L - 0.12, 0.6);
      const rank = [0.55, 0.72, 0.9, 1, 0.9, 0.72, 0.55];
      const pipes = rank.map((k, i) => {
        const q = pt(0.24 + ((L - 0.48) * i) / (rank.length - 1), 0.5);
        const p = gridToScreen(q.c, q.r, cfg);
        return { x: p.x, y: p.y - 24, h: (H - 26) * k, i };
      });
      drawPrism(g, b[0], b[1], b[2], b[3], 0, 26, shade(side, 1.5), side, cfg, A);
      for (const p of pipes.sort((m, n) => m.y - n.y)) {
        g.fillStyle(OUT, A);
        g.fillRect(p.x - 4.4, p.y - p.h - 0.8, 8.8, p.h + 1.6);
        g.fillStyle(top, A);
        g.fillRect(p.x - 3.4, p.y - p.h, 6.8, p.h);
        g.fillStyle(0xfff3c4, 0.75 * A);
        g.fillRect(p.x - 2.4, p.y - p.h + 1, 1.6, p.h - 2);
        g.fillStyle(shade(top, 0.65), A);
        g.fillRect(p.x + 1.6, p.y - p.h, 1.8, p.h);
        g.fillStyle(0x2a1a10, A);
        g.fillEllipse(p.x, p.y - p.h, 7.4, 3.4);
        const lit = p.i % 2 ? pulse : 1 - pulse;
        g.fillStyle(glow, (0.3 + 0.7 * lit) * A);
        g.fillTriangle(p.x - 2.6, p.y - 8, p.x + 2.6, p.y - 8, p.x, p.y - 14);
      }
      // brass studs along both visible sides of the console
      const f = faces(b[0], b[1], b[2], b[3], 0, 26, cfg);
      g.fillStyle(top, A);
      for (const side2 of [f.left, f.right]) for (const u of [0.15, 0.5, 0.85]) {
        const p = side2(u, 0.5);
        g.fillCircle(p.x, p.y, 2);
      }
      break;
    }
    case 'linetile': {
      // black glass tile with two glowing rings of light and corner nodes
      const glow = def.art.glow ?? 0x19d7ff;
      drawPrism(g, col, row, w, h, 0, H, top, side, cfg, A);
      const inset = (m: number) => corners(col + m, row + m, w - m * 2, h - m * 2, cfg).map((p) => up(p, H));
      g.fillStyle(glow, (0.06 + 0.3 * pulse) * A);
      g.fillPoints(inset(0.08), true);
      g.lineStyle(5, glow, (0.1 + 0.2 * pulse) * A);
      g.strokePoints(inset(0.12), true);
      g.lineStyle(1.8, glow, (0.65 + 0.35 * pulse) * A);
      g.strokePoints(inset(0.12), true);
      g.lineStyle(1.4, 0x7df9ff, (0.35 + 0.65 * pulse) * A);
      g.strokePoints(inset(0.32), true);
      g.fillStyle(0xeaffff, A);
      for (const p of inset(0.12)) g.fillCircle(p.x, p.y, 1.5);
      break;
    }
    case 'lightarch': {
      // free-standing arch of light between two dark emitters
      const { L, box, pt } = lf;
      const glow = def.art.glow ?? 0x19d7ff;
      const S = (u: number, z: number): Pt => {
        const q = pt(u, 0.5);
        const p = gridToScreen(q.c, q.r, cfg);
        return { x: p.x, y: p.y - z };
      };
      const curve = (r: number, z: number) => Array.from({ length: 21 }, (_, k) => {
        const a = (k / 20) * Math.PI;
        return S(L / 2 + Math.cos(a) * r, 10 + Math.sin(a) * z);
      });
      for (const u of [0.06, L - 0.42]) {
        const b = box(u, 0.32, 0.36, 0.36);
        drawPrism(g, b[0], b[1], b[2], b[3], 0, 10, top, side, cfg, A);
      }
      const outer = L / 2 - 0.24;
      g.fillStyle(glow, (0.05 + 0.1 * pulse) * A);
      g.fillPoints(curve(outer, H - 12), true);
      for (const [width, colour, alpha] of [[14, glow, 0.1 + 0.12 * pulse], [7, glow, 0.35 + 0.25 * pulse], [3, 0xeaffff, 0.95]] as const) {
        g.lineStyle(width, colour, alpha * A);
        g.strokePoints(curve(outer, H - 12), false);
      }
      g.lineStyle(1.5, glow, (0.4 + 0.5 * pulse) * A);
      g.strokePoints(curve(outer - 0.2, H - 24), false);
      break;
    }
    case 'glowcube': {
      // see-through cube of light with a bright core
      const glow = def.art.glow ?? 0x19d7ff;
      const base = corners(col + 0.16, row + 0.16, 0.68, 0.68, cfg);
      const lo = base.map((p) => up(p, 4));
      const hi = base.map((p) => up(p, H));
      g.fillStyle(glow, (0.1 + 0.16 * pulse) * A);
      g.fillEllipse(centre.x, centre.y, 58, 28);
      g.fillStyle(side, 0.75 * A);
      g.fillPoints([lo[3], lo[2], lo[1], hi[1], hi[0], hi[3]], true);
      g.lineStyle(1, glow, 0.5 * A);
      for (const k of [1, 3]) g.lineBetween(lo[0].x, lo[0].y, lo[k].x, lo[k].y);
      g.lineBetween(lo[0].x, lo[0].y, hi[0].x, hi[0].y);
      const y = centre.y - (H + 4) / 2;
      g.fillStyle(glow, (0.2 + 0.25 * pulse) * A);
      g.fillCircle(centre.x, y, 11 + pulse * 2);
      g.fillStyle(0xeaffff, (0.7 + 0.3 * pulse) * A);
      g.fillCircle(centre.x, y, 4.5 + pulse);
      g.fillStyle(glow, (0.16 + 0.16 * pulse) * A);
      g.fillPoints([lo[3], lo[2], hi[2], hi[3]], true);
      g.fillStyle(glow, (0.26 + 0.16 * pulse) * A);
      g.fillPoints([lo[2], lo[1], hi[1], hi[2]], true);
      g.fillStyle(top, (0.4 + 0.15 * pulse) * A);
      g.fillPoints(hi, true);
      g.lineStyle(2, 0x7df9ff, A);
      g.strokePoints(hi, true);
      for (const k of [1, 2, 3]) g.lineBetween(lo[k].x, lo[k].y, hi[k].x, hi[k].y);
      g.strokePoints([lo[3], lo[2], lo[1]], false);
      break;
    }
    case 'datatower': {
      // stepped black tower outlined in light, windows blinking with the beat
      const glow = def.art.glow ?? 0x19d7ff;
      const step = (m: number, z0: number, z1: number, seed: number) => {
        const s = 1 - m * 2;
        drawPrism(g, col + m, row + m, s, s, z0, z1 - z0, top, side, cfg, A, false);
        const b = corners(col + m, row + m, s, s, cfg);
        const lo = b.map((p) => up(p, z0));
        const hi = b.map((p) => up(p, z1));
        for (let v = 0; v < Math.floor((z1 - z0 - 5) / 7); v++) {
          for (let k = 0; k < 4; k++) {
            const [from, to] = k < 2 ? [lo[3], lo[2]] : [lo[2], lo[1]];
            const p = lerp(from, to, k % 2 ? 0.7 : 0.3);
            const on = (v * 3 + k * 2 + seed) % 3;
            g.fillStyle(on === 0 ? 0xeaffff : glow, (on === 1 ? 0.25 + 0.65 * pulse : 0.9 - 0.5 * pulse) * A);
            g.fillRect(p.x - 1.8, p.y - 8 - v * 7, 3.6, 3);
          }
        }
        for (const [width, alpha] of [[4, 0.12 + 0.12 * pulse], [1.4, 0.95]] as const) {
          g.lineStyle(width, glow, alpha * A);
          g.strokePoints(hi, true);
          for (const k of [1, 2, 3]) g.lineBetween(lo[k].x, lo[k].y, hi[k].x, hi[k].y);
          g.strokePoints([lo[3], lo[2], lo[1]], false);
        }
      };
      step(0.14, 0, H * 0.5, 0);
      step(0.26, H * 0.5, H * 0.8, 1);
      const tip = up(centre, H * 0.8);
      g.lineStyle(1.8, glow, A);
      g.lineBetween(tip.x, tip.y, tip.x, centre.y - H);
      g.fillStyle(0xff3df2, (0.25 + 0.3 * pulse) * A);
      g.fillCircle(tip.x, centre.y - H, 6);
      g.fillStyle(0xffd6fb, A);
      g.fillCircle(tip.x, centre.y - H, 2.2);
      break;
    }
    case 'diamondtile': {
      // white light tile with an orange diamond inlay (S10 patterned floors)
      drawPrism(g, col, row, w, h, 0, H, shade(top, 0.85), side, cfg, A);
      const T = corners(col, row, w, h, cfg).map((p) => up(p, H));
      g.fillStyle(top, A);
      g.fillPoints(corners(col + 0.04, row + 0.04, w - 0.08, h - 0.08, cfg).map((p) => up(p, H)), true);
      const mid = (p: Pt, q: Pt) => lerp(p, q, 0.5);
      const glow = def.art.glow ?? 0xff9a2e;
      g.fillStyle(glow, (0.55 + 0.45 * pulse) * A);
      g.fillPoints([mid(T[0], T[1]), mid(T[1], T[2]), mid(T[2], T[3]), mid(T[3], T[0])], true);
      g.fillStyle(shade(glow, 1.5), (0.4 + 0.5 * pulse) * A);
      g.fillPoints(corners(col + 0.38, row + 0.38, w - 0.76, h - 0.76, cfg).map((p) => up(p, H)), true);
      g.lineStyle(1, shade(side, 0.8), 0.8 * A);
      g.strokePoints(T, true);
      break;
    }
    case 'rope': {
      // two chrome stanchions with a sagging red velvet rope
      const along = w >= h;
      const at = (t: number) => gridToScreen(col + (along ? w * t : w / 2), row + (along ? h / 2 : h * t), cfg);
      const posts = [at(0.2), at(0.8)];
      g.lineStyle(3, def.art.glow ?? 0xc0102a, A);
      const p0 = up(posts[0], H - 4);
      const p1 = up(posts[1], H - 4);
      const sag = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 + 9 };
      const curve: Pt[] = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        curve.push({ x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * sag.x + t * t * p1.x, y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * sag.y + t * t * p1.y });
      }
      g.strokePoints(curve, false);
      for (const p of posts) {
        g.fillStyle(0x000000, 0.25 * A);
        g.fillEllipse(p.x, p.y, 16, 7);
        g.fillStyle(side, A);
        g.fillEllipse(p.x, p.y - 1, 13, 6);
        g.fillStyle(top, A);
        g.fillRect(p.x - 2, p.y - H, 4, H);
        g.fillStyle(0xffffff, 0.7 * A);
        g.fillRect(p.x - 1, p.y - H, 1, H);
        g.fillStyle(0xffd23f, A);
        g.fillCircle(p.x, p.y - H - 2, 3.5);
      }
      break;
    }
    case 'statue': {
      // gold dancer on a marble plinth, arms raised
      drawPrism(g, col + 0.22, row + 0.22, 0.56, 0.56, 0, 12, 0xf2f2f2, 0xc8ccd4, cfg, A);
      const b = up(centre, 12);
      const sway = (pulse - 0.5) * 2;
      g.fillStyle(side, A);
      g.fillPoints([{ x: b.x - 5, y: b.y }, { x: b.x - 1, y: b.y - 16 }, { x: b.x + 1, y: b.y - 16 }, { x: b.x + 6, y: b.y }], true);
      g.fillStyle(top, A);
      g.fillPoints([{ x: b.x - 5, y: b.y - 15 }, { x: b.x + 5, y: b.y - 15 }, { x: b.x + 4, y: b.y - 28 }, { x: b.x - 4, y: b.y - 28 }], true);
      g.lineStyle(3, top, A);
      g.lineBetween(b.x - 4, b.y - 27, b.x - 9 + sway, b.y - 38);
      g.lineBetween(b.x + 4, b.y - 27, b.x + 8 + sway, b.y - 36);
      g.fillCircle(b.x, b.y - 33, 5);
      g.fillStyle(0xffffff, 0.55 * A);
      g.fillRect(b.x - 3, b.y - 26, 1.5, 9);
      g.fillCircle(b.x - 2, b.y - 35, 1.5);
      break;
    }
    case 'gogo': {
      // glass tube on a lit base with a dancer inside (S10)
      // sized up after comparing with S10, where the tubes stand about two guests tall
      const k = H / 60;
      const r = 13 * k;
      const base = 8 * k;
      const tubeH = H - base - 6 * k;
      g.fillStyle(0x000000, 0.3 * A);
      g.fillEllipse(centre.x, centre.y, 36 * k, 16 * k);
      g.fillStyle(side, A);
      g.fillRect(centre.x - r - 3, centre.y - base, (r + 3) * 2, base);
      g.fillEllipse(centre.x, centre.y, (r + 3) * 2, 12 * k);
      g.fillStyle(def.art.glow ?? 0x00e5ff, (0.5 + 0.5 * pulse) * A);
      g.fillEllipse(centre.x, centre.y - base, (r + 3) * 2, 12 * k);
      const fb = { x: centre.x, y: centre.y - base };
      const sw = (pulse - 0.5) * 4 * k;
      const d = (v: number) => v * k;
      g.lineStyle(d(2.6), 0x8a5a3c, A);
      g.lineBetween(fb.x - d(2), fb.y - d(2), fb.x - d(3) - sw, fb.y - d(14));
      g.lineBetween(fb.x + d(2), fb.y - d(2), fb.x + d(3) - sw, fb.y - d(14));
      g.fillStyle(0xffffff, A);
      g.fillRect(fb.x - d(4) - sw, fb.y - d(3), d(4), d(2.5));
      g.fillRect(fb.x - sw, fb.y - d(3), d(4), d(2.5));
      g.fillStyle(0xff3df2, A);
      g.fillRect(fb.x - d(5) + sw * 0.5, fb.y - d(26), d(10), d(13));
      g.lineStyle(d(2.2), 0x8a5a3c, A);
      g.lineBetween(fb.x - d(4) + sw * 0.5, fb.y - d(24), fb.x - d(9) + sw, fb.y - d(34));
      g.lineBetween(fb.x + d(4) + sw * 0.5, fb.y - d(24), fb.x + d(9) + sw, fb.y - d(33));
      g.fillStyle(0x8a5a3c, A);
      g.fillCircle(fb.x + sw * 0.5, fb.y - d(31), d(5));
      g.fillStyle(0x1b1b1b, A);
      g.fillEllipse(fb.x + sw * 0.5, fb.y - d(34.5), d(11), d(6));
      g.fillRect(fb.x + sw * 0.5 - d(5.5), fb.y - d(34.5), d(3), d(9));
      g.fillStyle(top, 0.22 * A);
      g.fillRect(centre.x - r, centre.y - base - tubeH, r * 2, tubeH);
      g.fillStyle(0xffffff, 0.45 * A);
      g.fillRect(centre.x - r + 3, centre.y - base - tubeH + 4, 2.5, tubeH - 8);
      g.fillRect(centre.x + r - 6, centre.y - base - tubeH + 6, 1.5, tubeH - 14);
      g.lineStyle(1.2, shade(top, 0.7), 0.9 * A);
      g.lineBetween(centre.x - r, centre.y - base, centre.x - r, centre.y - base - tubeH);
      g.lineBetween(centre.x + r, centre.y - base, centre.x + r, centre.y - base - tubeH);
      g.fillStyle(side, A);
      g.fillEllipse(centre.x, centre.y - base - tubeH, (r + 2) * 2, 10);
      g.fillStyle(def.art.glow ?? 0x00e5ff, (0.4 + 0.6 * pulse) * A);
      g.fillEllipse(centre.x, centre.y - base - tubeH + 1, r * 2 - 4, 5);
      break;
    }
    case 'aquarium': {
      // tall glass tank with swimming fish (S10 aquarium wall)
      const [bc, br, bw, bh] = lf.box(0.1, 0.3, lf.L - 0.2, lf.D - 0.6);
      drawPrism(g, bc, br, bw, bh, 0, 8, side, shade(side, 0.8), cfg, A);
      const f = faces(bc, br, bw, bh, 8, H - 12, cfg);
      // the long glass side is the left face at even facings, the right face at odd ones
      const long: 'left' | 'right' = facing % 2 === 0 ? 'left' : 'right';
      const short: 'left' | 'right' = long === 'left' ? 'right' : 'left';
      const faceOf = (u0: number, u1: number, v0: number, v1: number, which: 'left' | 'right') => [f[which](u0, v0), f[which](u1, v0), f[which](u1, v1), f[which](u0, v1)];
      const face = (u0: number, u1: number, v0: number, v1: number, which: 'left' | 'right') => faceOf(u0, u1, v0, v1, which === 'left' ? long : short);
      g.fillStyle(top, 0.85 * A);
      g.fillPoints(face(0, 1, 0, 1, 'left'), true);
      g.fillStyle(shade(top, 0.8), 0.85 * A);
      g.fillPoints(face(0, 1, 0, 1, 'right'), true);
      const t = Date.now() / 1000;
      const fish: [number, number, number][] = [[0.15, 0.7, 0xff8a00], [0.55, 0.45, 0xffd23f], [0.3, 0.25, 0xff3df2], [0.75, 0.62, 0x7df9ff]];
      fish.forEach(([u, v, c], i) => {
        const uu = (u + ((t * (0.05 + i * 0.015)) % 1)) % 1;
        const p = f[long](0.08 + uu * 0.84, v);
        g.fillStyle(c, A);
        g.fillEllipse(p.x, p.y, 7, 4);
        g.fillTriangle(p.x - 3.5, p.y, p.x - 7, p.y - 2.5, p.x - 7, p.y + 2.5);
      });
      g.fillStyle(0x2fa84f, 0.9 * A);
      for (const u of [0.1, 0.42, 0.85]) {
        const p = f[long](u, 0);
        g.fillTriangle(p.x - 3, p.y, p.x + 3, p.y, p.x, p.y - 14);
      }
      g.fillStyle(0xffffff, 0.3 * A);
      g.fillPoints(face(0.05, 0.12, 0.1, 0.9, 'left'), true);
      g.fillStyle(def.art.glow ?? 0x7df9ff, (0.25 + 0.3 * pulse) * A);
      g.fillPoints(face(0, 1, 0.9, 1, 'left'), true);
      g.lineStyle(2, side, A);
      g.strokePoints(face(0, 1, 0, 1, 'left'), true);
      g.strokePoints(face(0, 1, 0, 1, 'right'), true);
      break;
    }
    case 'fountain': {
      // stone pool, rippling water, floating rose petals, centre spout (S10)
      drawPrism(g, col + 0.05, row + 0.05, w - 0.1, h - 0.1, 0, H, side, shade(side, 0.75), cfg, A);
      const water = corners(col + 0.2, row + 0.2, w - 0.4, h - 0.4, cfg).map((p) => up(p, H));
      g.fillStyle(top, A);
      g.fillPoints(water, true);
      const t = Date.now() / 1000;
      g.lineStyle(1, 0xffffff, 0.5 * A);
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.6 + k / 3) % 1;
        g.strokeEllipse(centre.x, centre.y - H, 14 + ph * 40, (14 + ph * 40) / 2);
      }
      g.fillStyle(def.art.glow ?? 0xe0102a, A);
      for (const [u, v] of [[0.3, 0.35], [0.65, 0.3], [0.4, 0.7], [0.72, 0.62], [0.25, 0.55], [0.55, 0.8]] as const) {
        const p = up(gridToScreen(col + w * u, row + h * v, cfg), H);
        g.fillEllipse(p.x + Math.sin(t + u * 9) * 1.5, p.y, 5, 3);
      }
      g.fillStyle(0xf2f2f2, A);
      g.fillRect(centre.x - 3, centre.y - H - 14, 6, 14);
      g.fillStyle(0xbff6ff, (0.6 + 0.4 * pulse) * A);
      g.fillEllipse(centre.x, centre.y - H - 18, 10 + pulse * 4, 6);
      break;
    }
    case 'buddha': {
      // seated, round, gold, on a red cushion (S10)
      g.fillStyle(0x000000, 0.25 * A);
      g.fillEllipse(centre.x, centre.y, 40, 17);
      g.fillStyle(0xc0102a, A);
      g.fillEllipse(centre.x, centre.y - 4, 38, 15);
      g.fillStyle(0x8a0a1d, A);
      g.fillRect(centre.x - 19, centre.y - 4, 38, 4);
      const b = { x: centre.x, y: centre.y - 8 };
      g.fillStyle(side, A);
      g.fillEllipse(b.x, b.y - 3, 34, 14);
      g.fillStyle(top, A);
      g.fillEllipse(b.x, b.y - 15, 28, 26);
      g.fillStyle(shade(top, 1.15), A);
      g.fillEllipse(b.x, b.y - 12, 14, 12);
      g.fillStyle(top, A);
      g.fillCircle(b.x, b.y - 33, 9);
      g.fillStyle(side, A);
      g.fillCircle(b.x - 9, b.y - 31, 3);
      g.fillCircle(b.x + 9, b.y - 31, 3);
      g.lineStyle(1.4, side, A);
      g.lineBetween(b.x - 4, b.y - 34, b.x - 1.5, b.y - 34);
      g.lineBetween(b.x + 1.5, b.y - 34, b.x + 4, b.y - 34);
      g.strokeEllipse(b.x, b.y - 29, 5, 2);
      g.fillStyle(0xffffff, 0.5 * A);
      g.fillCircle(b.x - 4, b.y - 37, 2);
      g.fillEllipse(b.x - 7, b.y - 20, 4, 8);
      break;
    }
  }
}

/** A flat diamond outline/fill for one or more tiles. */
export function drawTileDiamond(g: G, col: number, row: number, w: number, h: number, cfg: IsoConfig, fill: number | null, fillAlpha: number, line: number | null, lineAlpha = 1): void {
  const pts = corners(col, row, w, h, cfg);
  if (fill !== null) {
    g.fillStyle(fill, fillAlpha);
    g.fillPoints(pts, true);
  }
  if (line !== null) {
    g.lineStyle(2, line, lineAlpha);
    g.strokePoints(pts, true);
  }
}
