import type Phaser from 'phaser';
import type { AvatarAppearance } from '../data/appearanceCatalog';
import type { FurnitureDef } from '../data/furnitureCatalog';
import { drawAvatar, type AvatarPose } from './avatarArt';
import { CanvasGfx, type IsoGfx } from './canvasGraphics';
import { drawFurniture } from './furnitureArt';
import { gridToScreen, type IsoConfig } from './isoProjection';
import { CanvasPainter } from './painter';

/**
 * Draws art once onto canvas textures and reuses the pictures, instead of
 * rebuilding every shape on every frame. The art code itself is unchanged.
 */

/** Glow brightness is rounded to this many steps. */
export const PULSE_STEPS = 6;
export const DANCE_FRAMES = 16;
export const WALK_FRAMES = 8;

/** Styles whose picture depends on the clock, so they are drawn live. */
export const LIVE_STYLES: ReadonlySet<string> = new Set(['lightrig', 'aquarium', 'fountain', 'streetclock']);

/** Everything a drawing did, as text: two identical logs are the same picture. */
export function drawingLog(def: FurnitureDef, cfg: IsoConfig, pulse: number, facing = 0): string {
  const log: string[] = [];
  const rec = new Proxy({} as IsoGfx, { get: (_t, name) => (...args: unknown[]) => void log.push(`${String(name)}${JSON.stringify(args)}`) });
  drawFurniture(rec, def, 0, 0, def.w, def.h, cfg, { pulse, facing });
  return log.join('|');
}

/** Pose reduced to the frames the art can tell apart, with a key for each. */
export function avatarFrame(pose: AvatarPose): { key: string; pose: AvatarPose } {
  const n = pose.dancing ? DANCE_FRAMES : pose.walking ? WALK_FRAMES : 1;
  const i = Math.floor((((pose.phase % 1) + 1) % 1) * n);
  const key = [pose.dancing ? 'd' : pose.walking ? 'w' : 'i', i, pose.arms, pose.sitting ? `s${pose.seatLift ?? ''}` : '', pose.headphones ? 'h' : '', pose.outfit ?? '', pose.shades ? 'g' : ''].join(',');
  return { key, pose: { ...pose, phase: i / n } };
}

export interface Sprite {
  key: string;
  /** Anchor inside the picture, 0-1. */
  originX: number;
  originY: number;
  /** Pixels in the picture per world pixel. */
  res: number;
}

/** Room around a guest's feet: half width, above, below (world pixels). */
const AVATAR_BOX = { half: 34, up: 92, down: 12 };

let serial = 0;

export class SpriteCache {
  private sprites = new Map<string, Sprite>();
  private byOwner = new Map<string, Set<string>>();
  private animated = new Map<string, boolean>();

  constructor(
    private readonly textures: Phaser.Textures.TextureManager,
    private readonly cfg: IsoConfig,
    /** Pixels drawn per world pixel; raised when zoomed in so art stays sharp. */
    readonly res: number,
  ) {}

  private bake(owner: string, id: string, w: number, h: number, ax: number, ay: number, draw: (ctx: CanvasRenderingContext2D) => void, res = this.res): Sprite {
    const full = `${owner}/${id}`;
    const hit = this.sprites.get(full);
    if (hit) return hit;
    const key = `bake${++serial}`;
    const tex = this.textures.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res))!;
    const ctx = tex.getContext();
    ctx.lineJoin = 'round';
    ctx.setTransform(res, 0, 0, res, ax * res, ay * res);
    draw(ctx);
    tex.refresh();
    const sprite = { key, originX: (ax * res) / tex.width, originY: (ay * res) / tex.height, res };
    this.sprites.set(full, sprite);
    let own = this.byOwner.get(owner);
    if (!own) this.byOwner.set(owner, (own = new Set()));
    own.add(full);
    return sprite;
  }

  /** A furniture picture, anchored at the top corner of the item's footprint. */
  furniture(def: FurnitureDef, w: number, h: number, facing: number, pulse: number): Sprite {
    let glows = this.animated.get(def.id);
    if (glows === undefined) this.animated.set(def.id, (glows = drawingLog(def, this.cfg, 0) !== drawingLog(def, this.cfg, 1)));
    const step = glows ? Math.round(pulse * PULSE_STEPS) : PULSE_STEPS;
    const pad = 40;
    const left = gridToScreen(0, h, this.cfg).x - pad;
    const right = gridToScreen(w, 0, this.cfg).x + pad;
    const up = def.art.height + 60;
    const down = gridToScreen(w, h, this.cfg).y + 16;
    return this.bake('furniture', `${def.id}:${facing}:${step}`, right - left, up + down, -left, up, (ctx) =>
      drawFurniture(new CanvasGfx(ctx), def, 0, 0, w, h, this.cfg, { pulse: step / PULSE_STEPS, facing }),
    );
  }

  /** A person in one pose, anchored at the feet. `owner` groups frames so they can be freed together. */
  avatar(owner: string, look: AvatarAppearance, scale: number, pose: AvatarPose): Sprite {
    const f = avatarFrame(pose);
    const { half, up, down } = AVATAR_BOX;
    return this.bake(owner, f.key, half * 2, up + down, half, up, (ctx) => drawAvatar(new CanvasPainter(ctx), look, 0, 0, scale, f.pose));
  }

  /** Any other picture that never changes. */
  still(owner: string, id: string, w: number, h: number, ax: number, ay: number, draw: (g: IsoGfx) => void, res = this.res): Sprite {
    return this.bake(owner, id, w, h, ax, ay, (ctx) => draw(new CanvasGfx(ctx)), res);
  }

  get size(): number {
    return this.sprites.size;
  }

  /** Free every picture of one owner. Images using them must be destroyed or repointed first. */
  release(owner: string): void {
    for (const id of this.byOwner.get(owner) ?? []) {
      this.textures.remove(this.sprites.get(id)!.key);
      this.sprites.delete(id);
    }
    this.byOwner.delete(owner);
  }

  clear(): void {
    for (const o of [...this.byOwner.keys()]) this.release(o);
  }
}
