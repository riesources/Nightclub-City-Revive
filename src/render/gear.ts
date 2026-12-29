/** Outline of a gear wheel as unit points (radius 1 at the tooth tips), turned by `phase` teeth. */
export function gear(teeth: number, phase = 0): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = (i + phase) * step;
    for (const [f, r] of [[-0.3, 0.78], [-0.18, 1], [0.18, 1], [0.3, 0.78]] as const) pts.push({ x: Math.cos(a + f * step) * r, y: Math.sin(a + f * step) * r });
  }
  return pts;
}
