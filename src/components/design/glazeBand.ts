/** How far the glaze's band of light leans. */
export const LEAN_DEG = 14;

/**
 * The leaning band of light for a box of this size (PURE, unit-tested): long
 * enough that its cut ends never show, even in a thin bar, and the way it
 * travels, from just out of sight on the left to just out of sight on the
 * right.
 */
export function glazeBand(width: number, height: number): { band: number; length: number; top: number; from: number; to: number } {
  const sin = Math.sin((LEAN_DEG * Math.PI) / 180);
  const cos = Math.cos((LEAN_DEG * Math.PI) / 180);
  const band = Math.max(width * 0.7, 60);
  const length = (height + band * sin) / cos + 2;
  // Half of what the leaning band covers from left to right.
  const reach = (band * cos + length * sin) / 2;
  return { band, length, top: (height - length) / 2, from: -reach - band / 2, to: width + reach - band / 2 };
}
