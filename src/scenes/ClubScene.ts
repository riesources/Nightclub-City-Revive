import Phaser from 'phaser';
import { getFurnitureDef } from '../data/furnitureCatalog';
import { getParty } from '../data/parties';
import { tuning } from '../data/tuning';
import { isPlaying } from '../domain/dj';
import { partyActive } from '../domain/party';
import type { Game, GameEvent } from '../domain/game';
import { moodOf, type Guest } from '../domain/guests/guest';
import { backSpot, blockedCells, checkPlacement, footprintSize, furnitureAt, nextFacing } from '../domain/grid';
import type { ClubState } from '../domain/types';
import type { IsoGfx } from '../render/canvasGraphics';
import { drawFurniture, drawTileDiamond } from '../render/furnitureArt';
import { DEFAULT_ISO, depthFor, gridToScreen, screenToGrid, type IsoConfig } from '../render/isoProjection';
import { pickFurniture } from '../render/picking';
import { WALL_H, drawRoom, roomBounds } from '../render/roomArt';
import { LIVE_STYLES, SpriteCache, type Sprite } from '../render/spriteCache';
import type { Interaction } from '../ui/interaction';
import { staffAppearance } from '../ui/staffLook';

/** Pixel height of a seat's top, where a sitting guest's hips go. */
function seatLiftFor(def: { art: { style: string; height: number } }): number {
  switch (def.art.style) {
    case 'stool':
      return def.art.height + 2;
    case 'lounge':
      return 12;
    case 'eggchair':
      return 14;
    default:
      return Math.round(def.art.height * 0.55) + 3;
  }
}

const DEPTH_FLOOR = -1_000_000;
const DEPTH_FLAT = -500_000;
const DEPTH_UI = 1_000_000;

export interface SceneCallbacks {
  onSelectGuest(id: string): void;
  onSelectFurniture(id: string): void;
  onClickEmpty(): void;
  onPlaced(): void;
}

export class ClubScene extends Phaser.Scene {
  private cfg: IsoConfig = DEFAULT_ISO;
  private sprites!: SpriteCache;
  private maxTexture = 4096;
  private lastZoom = 0;
  private zoomedAt = 0;
  private floor!: Phaser.GameObjects.Image;
  private roomOwner = '';
  private overlay!: Phaser.GameObjects.Graphics;
  private partyGfx!: Phaser.GameObjects.Graphics;
  private furnImg = new Map<string, Phaser.GameObjects.Image>();
  /** The few animated items (fish, water, clock hands, swinging lights) are still drawn live. */
  private liveGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private selectGfx!: Phaser.GameObjects.Graphics;
  private guestImg = new Map<string, Phaser.GameObjects.Image>();
  private bubbleImg = new Map<string, Phaser.GameObjects.Image>();
  /** Rings under a selected guest, a troublemaker or a VIP. */
  private ringGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private debugText = new Map<string, Phaser.GameObjects.Text>();
  private djAvatar!: Phaser.GameObjects.Image;
  private djOwner = '';
  private djRing!: Phaser.GameObjects.Graphics;
  private staffImg = new Map<string, Phaser.GameObjects.Image>();
  private pinch: { dist: number; zoom: number } | null = null;
  private hover: { col: number; row: number } | null = null;
  private downAt: { x: number; y: number; sx: number; sy: number } | null = null;
  private dragging = false;
  private unsub: (() => void)[] = [];

  constructor(
    private readonly game_: Game,
    private readonly interaction: Interaction,
    private readonly cb: SceneCallbacks,
  ) {
    super('club');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#07081a');
    const gl = (this.renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl as WebGLRenderingContext | undefined;
    if (gl) this.maxTexture = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    this.sprites = new SpriteCache(this.textures, this.cfg, 1.5);
    this.floor = this.newImage();
    this.selectGfx = this.add.graphics();
    this.overlay = this.add.graphics().setDepth(DEPTH_UI - 10);
    // Party lights sit above the floor tiles but under furniture and people.
    this.partyGfx = this.add.graphics().setDepth(-1000).setBlendMode(Phaser.BlendModes.ADD);
    this.djAvatar = this.newImage();
    this.djRing = this.add.graphics();
    this.centerCamera();

    this.input.addPointer(1); // a second finger, for pinch zoom
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.startPinch()) return;
      this.downAt = { x: p.x, y: p.y, sx: this.cameras.main.scrollX, sy: this.cameras.main.scrollY };
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.pinch) return this.movePinch();
      const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      this.hover = screenToGrid(w.x, w.y, this.cfg);
      if (this.downAt && p.isDown) {
        const dx = p.x - this.downAt.x;
        const dy = p.y - this.downAt.y;
        if (this.dragging || Math.hypot(dx, dy) > 6) {
          this.dragging = true;
          const z = this.cameras.main.zoom;
          this.cameras.main.setScroll(this.downAt.sx - dx / z, this.downAt.sy - dy / z);
        }
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.pinch) {
        // the last finger to lift ends the pinch; neither counts as a tap
        if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.pinch = null;
        return;
      }
      const wasDrag = this.dragging;
      this.downAt = null;
      this.dragging = false;
      if (wasDrag) return;
      if (p.rightButtonReleased()) {
        this.cancelMode();
        return;
      }
      const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      this.handleClick(w.x, w.y);
    });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => this.zoomAt(this.cameras.main.zoom * (dy > 0 ? 0.9 : 1.1), p.x, p.y));
    this.interaction.zoomBy = (f: number) => {
      const cam = this.cameras.main;
      this.zoomAt(cam.zoom * f, cam.width / 2, cam.height / 2);
    };
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on('keydown-ESC', () => this.cancelMode());
    this.input.keyboard?.on('keydown-R', () => this.rotateMode());
    this.scale.on('resize', () => this.centerCamera());

    this.unsub.push(this.game_.on((e: GameEvent) => this.onGameEvent(e)));
    this.events.once('shutdown', () => this.unsub.forEach((u) => u()));
  }

  /** Zoom while keeping the spot under (sx, sy) still. */
  private zoomAt(zoom: number, sx: number, sy: number): void {
    const cam = this.cameras.main;
    const before = cam.zoom;
    const next = Phaser.Math.Clamp(zoom, 0.4, 2);
    cam.setZoom(next);
    const k = 1 / before - 1 / next;
    cam.setScroll(cam.scrollX + (sx - cam.width / 2) * k, cam.scrollY + (sy - cam.height / 2) * k);
  }

  private startPinch(): boolean {
    const { pointer1: a, pointer2: b } = this.input;
    if (!a.isDown || !b.isDown) return false;
    this.pinch = { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom: this.cameras.main.zoom };
    this.downAt = null;
    this.dragging = false;
    this.hover = null;
    return true;
  }

  private movePinch(): void {
    const { pointer1: a, pointer2: b } = this.input;
    if (!this.pinch || !a.isDown || !b.isDown) return;
    this.zoomAt((this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.dist, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }

  /** Fit the whole room between the HUD and the dock, never zooming in past 1:1. */
  private centerCamera(): void {
    const { cols, rows } = this.game_.state.room;
    const cam = this.cameras.main;
    const roomW = ((cols + rows) * this.cfg.tileW) / 2;
    const roomH = ((cols + rows) * this.cfg.tileH) / 2 + WALL_H;
    // Leave room for the HUD (~110px) and the dock (~96px), as the original framed the club.
    const availH = Math.max(200, cam.height - 210);
    const availW = Math.max(200, cam.width - 120);
    const zoom = Phaser.Math.Clamp(Math.min(availW / roomW, availH / roomH), 0.4, 1.25);
    cam.setZoom(zoom);
    const c = gridToScreen(cols / 2, rows / 2, this.cfg);
    // Shift so the room sits in the band between HUD and dock.
    cam.centerOn(c.x, c.y - WALL_H / 2 + (96 - 110) / 2 / zoom);
  }

  cancelMode(): void {
    if (this.interaction.mode.kind !== 'normal') this.interaction.setMode({ kind: 'normal' });
    else this.interaction.select(null);
  }

  rotateMode(): void {
    const m = this.interaction.mode;
    if (m.kind === 'place' || m.kind === 'move') this.interaction.setMode({ ...m, facing: nextFacing(m.facing) });
  }

  private guestAt(x: number, y: number): Guest | undefined {
    let best: Guest | undefined;
    let bestD = Infinity;
    for (const g of this.game_.sim.guests) {
      const p = gridToScreen(g.x, g.y, this.cfg);
      if (Math.abs(x - p.x) < 14 && y < p.y + 3 && y > p.y - 56) {
        const d = Math.abs(x - p.x) + Math.abs(y - (p.y - 26));
        if (d < bestD) {
          bestD = d;
          best = g;
        }
      }
    }
    return best;
  }

  private handleClick(x: number, y: number): void {
    const m = this.interaction.mode;
    const cell = screenToGrid(x, y, this.cfg);
    if (m.kind === 'place') {
      const r = m.fromInventory ? this.game_.placeStored(m.catalogId, cell.col, cell.row, m.facing) : this.game_.buy(m.catalogId, cell.col, cell.row, m.facing);
      if (r.ok) {
        // Keep placing floor tiles (common in builders); other items return to normal.
        // Stored items stop when none are left.
        const tile = getFurnitureDef(m.catalogId)?.kind === 'dancefloor';
        const more = !m.fromInventory || (this.game_.state.inventory[m.catalogId] ?? 0) > 0;
        if (!tile || !more) this.interaction.setMode({ kind: 'normal' });
        this.cb.onPlaced();
      }
      return;
    }
    if (m.kind === 'post') {
      if (this.game_.setBouncerPost(m.staffId, cell).ok) this.interaction.setMode({ kind: 'normal' });
      return;
    }
    if (m.kind === 'move') {
      const r = this.game_.move(m.furnitureId, cell.col, cell.row, m.facing);
      if (r.ok) {
        this.interaction.setMode({ kind: 'normal' });
        this.cb.onSelectFurniture(m.furnitureId);
      }
      return;
    }
    const guest = this.guestAt(x, y);
    if (m.kind === 'dedicate') {
      if (guest) {
        this.game_.dedicateSong(guest.id);
        this.interaction.setMode({ kind: 'normal' });
      }
      return;
    }
    if (guest) return this.cb.onSelectGuest(guest.id);
    const f = pickFurniture(this.game_.state, x, y, this.cfg) ?? furnitureAt(this.game_.state, cell.col, cell.row);
    if (f) return this.cb.onSelectFurniture(f.id);
    this.cb.onClickEmpty();
  }

  private onGameEvent(e: GameEvent): void {
    if (e.type === 'sale') this.floatText(e.x, e.y, `$${e.paid}`, '#e0102a');
    if (e.type === 'cover') this.floatText(e.x, e.y, `$${e.paid}`, '#e0102a');
    if (e.type === 'bounced') this.floatText(e.x, e.y, 'BOUNCED!', '#ff8a00');
    if (e.type === 'levelUp') {
      this.centerCamera();
    }
  }

  private floatText(gx: number, gy: number, text: string, color: string): void {
    const p = gridToScreen(gx, gy, this.cfg);
    const t = this.add
      .text(p.x, p.y - 62, text, { fontFamily: 'Arial Black, Arial, sans-serif', fontSize: '16px', fontStyle: 'bold', color, stroke: '#ffffff', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(DEPTH_UI);
    this.tweens.add({ targets: t, y: t.y - 34, alpha: 0, duration: 1300, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  /** The room picture, redrawn only when its size, location or sharpness changes. */
  private drawRoom(): void {
    const { room, location } = this.game_.state;
    const b = roomBounds(room, this.cfg);
    const res = Math.min(this.sprites.res, this.maxTexture / Math.max(b.w, b.h));
    const owner = `room:${room.cols}x${room.rows}@${location}`;
    const sprite = this.sprites.still(owner, 'room', b.w, b.h, b.ax, b.ay, (g) => drawRoom(g, room, location, this.cfg), res);
    this.show(this.floor, sprite, 0, 0, DEPTH_FLOOR);
    if (owner !== this.roomOwner) {
      this.sprites.release(this.roomOwner);
      this.roomOwner = owner;
    }
  }

  /** Point an image at a cached picture, touching only what changed. */
  private show(img: Phaser.GameObjects.Image, s: Sprite, x: number, y: number, depth: number): void {
    if (img.texture.key !== s.key) {
      img.setTexture(s.key).setOrigin(s.originX, s.originY).setScale(1 / s.res);
    }
    img.setPosition(x, y);
    if (img.depth !== depth) img.setDepth(depth);
    if (!img.visible) img.setVisible(true);
  }

  private newImage(): Phaser.GameObjects.Image {
    return this.add.image(0, 0, '__DEFAULT');
  }

  /**
   * Re-bake at a new sharpness once a zoom has settled. Returns the old cache,
   * which must stay alive until every image points at the new pictures.
   */
  private refreshSharpness(now: number): SpriteCache | null {
    const zoom = this.cameras.main.zoom;
    if (zoom !== this.lastZoom) {
      this.lastZoom = zoom;
      this.zoomedAt = now;
    }
    const res = zoom <= 0.7 ? 1 : zoom <= 1.05 ? 1.5 : 2;
    if (res === this.sprites.res || now - this.zoomedAt < 250) return null;
    const old = this.sprites;
    this.sprites = new SpriteCache(this.textures, this.cfg, res);
    return old;
  }

  override update(): void {
    const now = Date.now();
    this.game_.tick(now);
    const state = this.game_.state;
    const stale = this.refreshSharpness(now);
    this.drawRoom();
    const pulse = (Math.sin(now / 260) + 1) / 2;
    const playing = isPlaying(state, now);
    this.drawFurniture(state, playing ? pulse : 0.15, now);
    this.drawGuests(now, playing);
    this.drawDj(state, now, playing);
    this.drawStaff(state, now);
    this.drawPartyLights(state, now);
    this.drawOverlay(state);
    stale?.clear();
  }

  /** Sweeping coloured spotlights while a party runs (original effect). */
  private drawPartyLights(state: ClubState, now: number): void {
    const g = this.partyGfx;
    g.clear();
    const def = state.party ? getParty(state.party.id) : undefined;
    if (!def || !partyActive(state, now)) return;
    const { cols, rows } = state.room;
    const t = now / 1000;
    const tw = this.cfg.tileW;
    def.lights.forEach((color, i) => {
      for (let k = 0; k < 2; k++) {
        const ph = i * 2.1 + k * 3.7;
        const col = cols / 2 + (cols / 2 - 1) * Math.sin(t * (0.45 + 0.1 * i) + ph);
        const row = rows / 2 + (rows / 2 - 1) * Math.sin(t * (0.33 + 0.07 * k) + ph * 1.3);
        const p = gridToScreen(col, row, this.cfg);
        const r = tw * (1.1 + 0.25 * Math.sin(t * 2 + ph));
        g.fillStyle(color, 0.16);
        g.fillEllipse(p.x, p.y, r * 2, r);
        g.fillStyle(color, 0.22);
        g.fillEllipse(p.x, p.y, r * 1.1, r * 0.55);
      }
    });
  }

  private drawFurniture(state: ClubState, pulse: number, now: number): void {
    const seen = new Set<string>();
    const selected = this.interaction.selection?.kind === 'furniture' ? this.interaction.selection.id : null;
    const moving = this.interaction.mode.kind === 'move' ? this.interaction.mode.furnitureId : null;
    this.selectGfx.clear();
    for (const f of state.furniture) {
      const def = getFurnitureDef(f.catalogId);
      if (!def) continue;
      seen.add(f.id);
      const { w, h } = footprintSize(f.catalogId, f.facing);
      const flat = def.kind === 'dancefloor';
      const depth = flat ? DEPTH_FLAT + depthFor(f.col, f.row, w, h) : (depthFor(f.col, f.row, w, h) - 1) * 100;
      const alpha = f.id === moving ? 0.35 : 1;
      if (LIVE_STYLES.has(def.art.style)) {
        let g = this.liveGfx.get(f.id);
        if (!g) this.liveGfx.set(f.id, (g = this.add.graphics()));
        g.clear().setDepth(depth);
        drawFurniture(g, def, f.col, f.row, w, h, this.cfg, { pulse, alpha, facing: f.facing });
      } else {
        let img = this.furnImg.get(f.id);
        if (!img) this.furnImg.set(f.id, (img = this.newImage()));
        // Each dance tile pulses slightly out of phase for a lit-floor look.
        const p = flat ? ((Math.sin(now / 300 + (f.col * 1.7 + f.row * 2.3)) + 1) / 2) * pulse + 0.1 : pulse;
        const at = gridToScreen(f.col, f.row, this.cfg);
        this.show(img, this.sprites.furniture(def, w, h, f.facing, Math.min(1, p)), at.x, at.y, depth);
        img.setAlpha(alpha);
      }
      if (f.id === selected) {
        this.selectGfx.setDepth(depth + 0.5);
        drawTileDiamond(this.selectGfx, f.col, f.row, w, h, this.cfg, null, 0, 0xffffff, 0.9);
      }
    }
    prune(this.furnImg, seen);
    prune(this.liveGfx, seen);
  }

  private drawGuests(now: number, playing: boolean): void {
    const seen = new Set<string>();
    const rings = new Set<string>();
    const bubbles = new Set<string>();
    const selected = this.interaction.selection?.kind === 'guest' ? this.interaction.selection.id : null;
    for (const guest of this.game_.sim.guests) {
      seen.add(guest.id);
      let img = this.guestImg.get(guest.id);
      if (!img) this.guestImg.set(guest.id, (img = this.newImage()));
      // Seated guests draw just in front of their seat, or just behind it when
      // the backrest faces the viewer (facing 2/3) so the back hides them.
      const seat = guest.sitting && guest.seatId ? this.game_.state.furniture.find((f) => f.id === guest.seatId) : undefined;
      const seatDef = seat ? getFurnitureDef(seat.catalogId) : undefined;
      let depth = (guest.x + guest.y) * 100 + 50;
      if (seat && seatDef) {
        const fp = footprintSize(seat.catalogId, seat.facing);
        const base = (depthFor(seat.col, seat.row, fp.w, fp.h) - 1) * 100;
        depth = seat.facing >= 2 ? base - 2 : base + 2;
      }
      const p = gridToScreen(guest.x, guest.y, this.cfg);
      const dancing = guest.state === 'DANCING' && playing;
      if (guest.guestClass === 'Celebrity' || guest.state === 'TROUBLEMAKER' || guest.id === selected) {
        rings.add(guest.id);
        let g = this.ringGfx.get(guest.id);
        if (!g) this.ringGfx.set(guest.id, (g = this.add.graphics()));
        g.clear().setDepth(depth - 0.2);
        this.drawRings(g, guest, p, now, guest.id === selected);
      }
      const sprite = this.sprites.avatar(guest.id, guest.appearance, 0.72, {
        phase: ((now + (guest.seed % 1000)) / 900) % 1,
        dancing,
        walking: guest.path.length > 0,
        arms: guest.state === 'DRINKING' ? 'drink' : dancing && guest.seed % 3 === 0 ? 'up' : 'down',
        sitting: guest.sitting,
        seatLift: seatDef ? seatLiftFor(seatDef) : 0,
      });
      this.show(img, sprite, p.x, p.y, depth);
      const icon = bubbleFor(guest, playing);
      if (icon) {
        bubbles.add(guest.id);
        let b = this.bubbleImg.get(guest.id);
        if (!b) this.bubbleImg.set(guest.id, (b = this.newImage()));
        this.show(b, this.sprites.still('bubbles', icon, 26, 30, 13, 13, (g) => drawBubble(g, icon)), p.x + 13, p.y - 74, depth + 0.1);
      }
    }
    prune(this.guestImg, seen, (id) => this.sprites.release(id));
    prune(this.ringGfx, rings);
    prune(this.bubbleImg, bubbles);
  }

  private drawRings(g: Phaser.GameObjects.Graphics, guest: Guest, p: { x: number; y: number }, now: number, selected: boolean): void {
    if (guest.guestClass === 'Celebrity') {
      // gold star halo + sparkle for the VIP
      g.lineStyle(3, 0xffd23f, 0.9);
      g.strokeEllipse(p.x, p.y, 38, 15);
      const tw = (now / 300) % (Math.PI * 2);
      g.fillStyle(0xffd23f, 1);
      g.fillPoints(starPoints(p.x, p.y - 82, 9, 4), true);
      g.fillStyle(0xffffff, 0.8 + 0.2 * Math.sin(tw));
      g.fillCircle(p.x + 14 * Math.cos(tw), p.y - 60 + 6 * Math.sin(tw), 2);
    }
    if (guest.state === 'TROUBLEMAKER') {
      g.lineStyle(2.5, 0xe0102a, 0.5 + 0.4 * Math.abs(Math.sin(now / 180)));
      g.strokeEllipse(p.x, p.y, 34, 14);
    }
    if (selected) {
      g.lineStyle(3, 0x2a7bff, 0.95);
      g.strokeEllipse(p.x, p.y - 40, 32, 32);
    }
  }

  /**
   * Staff in the club: bartenders behind their bar, bouncers in shades at their
   * post. Busy bouncers (escorting someone out) are drawn faded.
   */
  private drawStaff(state: ClubState, now: number): void {
    const seen = new Set<string>();
    for (const s of state.staff) {
      let at: { x: number; y: number; depth: number } | null = null;
      let walking = false;
      if (s.role === 'bouncer' && s.post) {
        const pos = this.game_.sim.bouncerAt(s.id) ?? { x: s.post.col + 0.5, y: s.post.row + 0.5, moving: false };
        walking = pos.moving;
        at = { x: pos.x, y: pos.y, depth: (Math.floor(pos.x) + Math.floor(pos.y) + 1) * 100 + 50 };
      } else if (s.role === 'bartender' && s.barId) {
        const bar = state.furniture.find((f) => f.id === s.barId);
        if (bar) {
          const { w, h } = footprintSize(bar.catalogId, bar.facing);
          // stand along the back edge of the bar
          // stand along the bar's back edge; when that edge faces the viewer, draw in front of the bar
          const spot = backSpot(bar.col, bar.row, w, h, bar.facing);
          const front = bar.facing === 2 || bar.facing === 3;
          at = { ...spot, depth: front ? depthFor(bar.col, bar.row, w, h) * 100 + 10 : (depthFor(bar.col, bar.row, w, h) - 1) * 100 - 1 };
        }
      }
      if (!at) continue;
      seen.add(s.id);
      let img = this.staffImg.get(s.id);
      if (!img) this.staffImg.set(s.id, (img = this.newImage()));
      const p = gridToScreen(at.x, at.y, this.cfg);
      const sprite = this.sprites.avatar(`staff:${s.id}`, staffAppearance(s), 0.74, {
        phase: walking ? (now / 380) % 1 : 0,
        dancing: false,
        walking,
        arms: s.role === 'bartender' ? 'drink' : walking ? 'down' : 'crossed',
        outfit: s.role === 'bouncer' ? 'bouncer' : 'bartender',
      });
      this.show(img, sprite, p.x, p.y, at.depth);
    }
    prune(this.staffImg, seen, (id) => this.sprites.release(`staff:${id}`));
  }

  /** The player avatar stands behind the best DJ booth, in headphones, dancing while a set plays. */
  private drawDj(state: ClubState, now: number, playing: boolean): void {
    const g = this.djRing;
    g.clear();
    // Stand at the best booth (the one that sets the set length); podiums lift the DJ up.
    let booth: (typeof state.furniture)[number] | undefined;
    for (const f of state.furniture) {
      const d = getFurnitureDef(f.catalogId);
      if (d?.kind !== 'dj') continue;
      const cur = booth ? (getFurnitureDef(booth.catalogId)?.djSetMs ?? 0) : -1;
      if ((d.djSetMs ?? 0) > cur) booth = f;
    }
    if (!booth) {
      this.djAvatar.setVisible(false);
      return;
    }
    const { w, h } = footprintSize(booth.catalogId, booth.facing);
    const lift = getFurnitureDef(booth.catalogId)?.art.style === 'podium' ? 12 : 0;
    const spot = backSpot(booth.col, booth.row, w, h, booth.facing);
    const base = gridToScreen(spot.x, spot.y, this.cfg);
    const back = { x: base.x, y: base.y - lift };
    const front = booth.facing === 2 || booth.facing === 3;
    const depth = front ? depthFor(booth.col, booth.row, w, h) * 100 + 10 : (depthFor(booth.col, booth.row, w, h) - 1) * 100 - 1;
    g.setDepth(depth - 0.2);
    if (playing) {
      // blue spotlight ring around the DJ, as in the reference screenshots
      g.lineStyle(3, 0x2a7bff, 0.9);
      g.strokeCircle(back.x, back.y - 58, 24);
    }
    const owner = `dj:${JSON.stringify(state.appearance)}`;
    const sprite = this.sprites.avatar(owner, state.appearance, 0.76, {
      phase: (now / 700) % 1,
      dancing: playing,
      walking: false,
      arms: playing ? 'headphones' : 'down',
      headphones: true,
    });
    this.show(this.djAvatar, sprite, back.x, back.y, depth);
    if (owner !== this.djOwner) {
      // a new look: drop the old one's pictures
      this.sprites.release(this.djOwner);
      this.djOwner = owner;
    }
  }

  private drawOverlay(state: ClubState): void {
    const g = this.overlay;
    g.clear();
    const m = this.interaction.mode;
    if (this.hover && (m.kind === 'place' || m.kind === 'move')) {
      const catalogId = m.kind === 'place' ? m.catalogId : state.furniture.find((f) => f.id === m.furnitureId)?.catalogId;
      const def = catalogId ? getFurnitureDef(catalogId) : undefined;
      if (def && catalogId) {
        const ignore = m.kind === 'move' ? m.furnitureId : undefined;
        const affordable = m.kind === 'move' || (m.fromInventory ? (state.inventory[catalogId] ?? 0) > 0 : state.cash >= def.price);
        const valid = checkPlacement(state, catalogId, this.hover.col, this.hover.row, m.facing, ignore).valid && affordable;
        const { w, h } = footprintSize(catalogId, m.facing);
        drawTileDiamond(g, this.hover.col, this.hover.row, w, h, this.cfg, valid ? 0x3ddc84 : 0xff3d3d, 0.35, valid ? 0x3ddc84 : 0xff3d3d);
        drawFurniture(g, def, this.hover.col, this.hover.row, w, h, this.cfg, { alpha: 0.6, tint: valid ? undefined : 0xff5555, pulse: 0.6, facing: m.facing });
      }
    } else if (m.kind === 'post') {
      const r = tuning.bouncerRadius;
      const { cols, rows } = state.room;
      const area = (c: number, rr: number, color: number, a: number) => {
        const c0 = Math.max(0, c - r);
        const r0 = Math.max(0, rr - r);
        drawTileDiamond(g, c0, r0, Math.min(cols, c + r + 1) - c0, Math.min(rows, rr + r + 1) - r0, this.cfg, color, a, color, 0.9);
      };
      const cur = state.staff.find((s) => s.id === m.staffId)?.post;
      if (cur) area(cur.col, cur.row, 0x7a7f8c, 0.12);
      if (this.hover && this.hover.col >= 0 && this.hover.row >= 0 && this.hover.col < cols && this.hover.row < rows) {
        area(this.hover.col, this.hover.row, 0xff8a00, 0.18);
        drawTileDiamond(g, this.hover.col, this.hover.row, 1, 1, this.cfg, 0xff8a00, 0.5, 0xffffff, 0.9);
      }
    } else if (this.hover && m.kind === 'normal') {
      const { cols, rows } = state.room;
      if (this.hover.col >= 0 && this.hover.row >= 0 && this.hover.col < cols && this.hover.row < rows)
        drawTileDiamond(g, this.hover.col, this.hover.row, 1, 1, this.cfg, null, 0, 0x00e5ff, 0.6);
    }
    this.drawDebug(state);
  }

  private drawDebug(state: ClubState): void {
    const g = this.overlay;
    if (!this.interaction.debug) {
      for (const t of this.debugText.values()) t.destroy();
      this.debugText.clear();
      return;
    }
    for (const k of blockedCells(state)) {
      const [c, r] = k.split(',').map(Number);
      drawTileDiamond(g, c, r, 1, 1, this.cfg, 0xff0000, 0.18, null);
    }
    const seen = new Set<string>();
    for (const guest of this.game_.sim.guests) {
      seen.add(guest.id);
      // path
      if (guest.path.length) {
        g.lineStyle(1, 0xffff00, 0.6);
        const pts = [{ x: guest.x, y: guest.y }, ...guest.path.map((c) => ({ x: c.col + 0.5, y: c.row + 0.5 }))].map((q) => gridToScreen(q.x, q.y, this.cfg));
        g.strokePoints(pts, false);
      }
      let t = this.debugText.get(guest.id);
      if (!t) {
        t = this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '9px', color: '#ffff66', backgroundColor: '#000a' }).setOrigin(0.5).setDepth(DEPTH_UI);
        this.debugText.set(guest.id, t);
      }
      const p = gridToScreen(guest.x, guest.y, this.cfg);
      t.setPosition(p.x, p.y + 8).setText(`${guest.id} ${guest.state.slice(0, 10)} h${Math.round(guest.happiness)} t${Math.round(guest.thirst)}`);
    }
    for (const [id, t] of this.debugText) {
      if (!seen.has(id) && id !== '__hover') {
        t.destroy();
        this.debugText.delete(id);
      }
    }
    if (this.hover) {
      const p = gridToScreen(this.hover.col + 0.5, this.hover.row + 0.5, this.cfg);
      g.fillStyle(0x000000, 0.7);
      g.fillRect(p.x - 22, p.y - 7, 44, 14);
      let t = this.debugText.get('__hover');
      if (!t) {
        t = this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '10px', color: '#0ff' }).setOrigin(0.5).setDepth(DEPTH_UI + 1);
        this.debugText.set('__hover', t);
      }
      seen.add('__hover');
      t.setPosition(p.x, p.y).setText(`${this.hover.col},${this.hover.row}`);
    }
  }
}

/** Five-pointed star polygon. */
function starPoints(cx: number, cy: number, outer: number, inner: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

type BubbleIcon = 'chat' | 'drink' | 'frown' | 'exit' | 'anger';

/** What a guest's speech bubble shows, if anything. */
function bubbleFor(guest: Guest, playing: boolean): BubbleIcon | null {
  if (guest.state === 'TROUBLEMAKER') return 'anger';
  if (guest.state === 'LEAVING') return 'exit';
  if (guest.state === 'QUEUING_FOR_BAR' || guest.state === 'THIRSTY') return 'drink';
  if (moodOf(guest.happiness, tuning.happyThreshold, tuning.unhappyThreshold) === 'unhappy') return 'frown';
  if (guest.state === 'SITTING_OR_SOCIALIZING' || (!playing && guest.state === 'DANCING')) return guest.seed % 2 === 0 ? 'chat' : null;
  return null;
}

/** White speech bubble with a small icon, modelled on the reference screenshots. Centred on (0,0). */
function drawBubble(g: IsoGfx, icon: BubbleIcon): void {
  const x = 0;
  const y = 0;
  g.fillStyle(0xffffff, 0.97);
  g.lineStyle(1.5, 0x15121c, 0.9);
  g.fillCircle(x, y, 9);
  g.strokeCircle(x, y, 9);
  g.fillTriangle(x - 5, y + 6, x + 1, y + 7, x - 7, y + 13);
  switch (icon) {
    case 'chat':
      g.fillStyle(0x3a3c44, 1);
      for (const dy of [-3.5, 0, 3.5]) g.fillRect(x - 5, y + dy - 0.9, 10, 1.8);
      break;
    case 'drink':
      g.fillStyle(0x1fb6ff, 1);
      g.fillTriangle(x - 5, y - 4, x + 5, y - 4, x, y + 2);
      g.fillRect(x - 0.7, y + 1, 1.4, 4);
      g.fillRect(x - 3, y + 4.5, 6, 1.2);
      break;
    case 'frown':
      g.fillStyle(0xe0102a, 1);
      g.fillCircle(x, y, 6);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(x - 2.2, y - 1.5, 1.1);
      g.fillCircle(x + 2.2, y - 1.5, 1.1);
      g.fillRect(x - 2.5, y + 2.2, 5, 1.2);
      break;
    case 'exit':
      g.fillStyle(0xe0102a, 1);
      g.fillRect(x - 4, y - 4, 6, 8);
      g.fillTriangle(x + 1, y - 4, x + 6, y, x + 1, y + 4);
      break;
    case 'anger':
      g.fillStyle(0xe0102a, 1);
      g.fillRect(x - 1.4, y - 6, 2.8, 7.5);
      g.fillCircle(x, y + 4.2, 1.6);
      break;
  }
}

/** Destroy display objects whose owner is gone. */
function prune<T extends Phaser.GameObjects.GameObject>(map: Map<string, T>, keep: Set<string>, gone?: (id: string) => void): void {
  for (const [id, o] of map) {
    if (keep.has(id)) continue;
    o.destroy();
    map.delete(id);
    gone?.(id);
  }
}
