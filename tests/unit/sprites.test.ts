import { afterEach, describe, expect, it, vi } from 'vitest';
import { FURNITURE } from '../../src/data/furnitureCatalog';
import { DEFAULT_ISO } from '../../src/render/isoProjection';
import { roomBounds } from '../../src/render/roomArt';
import { DANCE_FRAMES, LIVE_STYLES, avatarFrame, drawingLog } from '../../src/render/spriteCache';

afterEach(() => vi.useRealTimers());

describe('cached pictures', () => {
  it('every item whose picture depends on the clock is drawn live, and only those', () => {
    vi.useFakeTimers();
    const at = (t: number) => {
      vi.setSystemTime(t);
      return FURNITURE.map((f) => drawingLog(f, DEFAULT_ISO, 0.5));
    };
    const a = at(new Date(2026, 0, 1, 3, 10).getTime());
    const b = at(new Date(2026, 0, 1, 7, 41, 13, 370).getTime());
    const moving = new Set(FURNITURE.filter((_f, i) => a[i] !== b[i]).map((f) => f.art.style));
    expect(moving).toEqual(new Set(LIVE_STYLES));
  });

  it('standing people need one frame, dancers a fixed number', () => {
    const base = { dancing: false, walking: false, arms: 'down' as const };
    const keys = (p: object) => new Set(Array.from({ length: 200 }, (_, i) => avatarFrame({ ...base, ...p, phase: i / 200 }).key)).size;
    expect(keys({})).toBe(1);
    expect(keys({ dancing: true })).toBe(DANCE_FRAMES);
    expect(avatarFrame({ ...base, phase: 0 }).key).not.toBe(avatarFrame({ ...base, phase: 0, arms: 'drink' }).key);
  });

  it('the room picture covers the walls and the street', () => {
    const b = roomBounds({ cols: 10, rows: 12 }, DEFAULT_ISO);
    expect(b.ax).toBeGreaterThan(0);
    expect(b.ay).toBeGreaterThan(96);
    expect(b.w).toBeGreaterThan(b.ax);
    expect(b.h).toBeGreaterThan(b.ay);
  });
});
