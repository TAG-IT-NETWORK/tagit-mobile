import { LEAN_DEG, glazeBand } from "../glazeBand";

const LEAN = (LEAN_DEG * Math.PI) / 180;

/** The band's corners in the box, when it has moved by `x`. */
function corners(width: number, height: number, x: number) {
  const { band, length, top } = glazeBand(width, height);
  const cx = x + band / 2;
  const cy = top + length / 2;
  return [-1, 1].flatMap((a) =>
    [-1, 1].map((b) => ({
      x: cx + (a * band * Math.cos(LEAN)) / 2 - (b * length * Math.sin(LEAN)) / 2,
      y: cy + (a * band * Math.sin(LEAN)) / 2 + (b * length * Math.cos(LEAN)) / 2,
    })),
  );
}

describe.each([
  ["the photo", 345, 430],
  ["a line of text", 345, 16],
  ["a short line", 90, 14],
])("the glaze over %s", (_name, width, height) => {
  const { from, to } = glazeBand(width, height);

  it("never shows its cut ends", () => {
    const ys = corners(width, height, 0).map((c) => c.y);
    expect(ys.filter((y) => y > 0 && y < height)).toEqual([]);
  });

  it("starts and ends just out of sight", () => {
    const first = Math.max(...corners(width, height, from).map((c) => c.x));
    const last = Math.min(...corners(width, height, to).map((c) => c.x));
    expect(first).toBeCloseTo(0);
    expect(last).toBeCloseTo(width);
  });
});
