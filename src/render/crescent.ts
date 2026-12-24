/** Outline of a crescent moon, horns to the upper right. */
export function crescent(x: number, y: number, r: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const tilt = -0.5;
  for (let i = 0; i <= 14; i++) {
    const a = tilt + Math.PI * (0.35 + (1.3 * i) / 14);
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
  }
  const [last, first] = [pts[pts.length - 1], pts[0]];
  const bow = { x: x - Math.cos(tilt) * r * 0.62, y: y - Math.sin(tilt) * r * 0.62 };
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    pts.push({ x: (1 - t) ** 2 * last.x + 2 * (1 - t) * t * bow.x + t * t * first.x, y: (1 - t) ** 2 * last.y + 2 * (1 - t) * t * bow.y + t * t * first.y });
  }
  return pts;
}
