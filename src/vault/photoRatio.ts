/**
 * The shape of a product photo's box (PURE, unit-tested).
 *
 * Photos are shown whole, never cropped: a pair of glasses is wide, a jar of
 * cream is square, a bottle is tall. The box takes the photo's own shape
 * within limits, so a wide photo gets a wide box instead of a square one that
 * cuts off both ends, and an extreme shape still leaves a usable box (the
 * photo is then fitted inside it with a little space around).
 */

/** Widest box: 3:2. */
export const PHOTO_RATIO_MAX = 1.5;
/** Tallest box: 4:5. */
export const PHOTO_RATIO_MIN = 0.8;

/** Width ÷ height for the box of a photo of this size; square until it is known. */
export function photoBoxRatio(width: number | undefined, height: number | undefined): number {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 1;
  }
  return Math.min(PHOTO_RATIO_MAX, Math.max(PHOTO_RATIO_MIN, width / height));
}

/** Box shapes of photos already seen, so a photo shown again does not jump. */
const known = new Map<string, number>();
const KNOWN_MAX = 200;

/** Remember a loaded photo's box shape; returns it. */
export function rememberPhotoRatio(uri: string, width: number, height: number): number {
  const ratio = photoBoxRatio(width, height);
  known.delete(uri);
  known.set(uri, ratio);
  if (known.size > KNOWN_MAX) known.delete(known.keys().next().value as string);
  return ratio;
}

/** The box shape of a photo seen before, or square. */
export function knownPhotoRatio(uri: string | undefined): number {
  return (uri !== undefined && known.get(uri)) || 1;
}
