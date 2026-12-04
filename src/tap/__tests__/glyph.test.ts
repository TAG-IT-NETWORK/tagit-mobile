import { RECORD_STATES, TAP_STATES, type RecordStateKey, type TapStateKey } from "../copy";
import { GLYPH_STROKES, RECORD_GLYPH, TAP_GLYPH } from "../glyph";

describe("the mark on a verdict's seal", () => {
  it("has a mark for every tap state and every record state", () => {
    expect(Object.keys(TAP_GLYPH).sort()).toEqual(Object.keys(TAP_STATES).sort());
    expect(Object.keys(RECORD_GLYPH).sort()).toEqual(Object.keys(RECORD_STATES).sort());
  });

  it("carries the tick exactly where the verdict is good news", () => {
    for (const key of Object.keys(TAP_GLYPH) as TapStateKey[]) {
      expect(TAP_GLYPH[key] === "check").toBe(TAP_STATES[key].tone === "ok");
    }
  });

  it("never carries the tick when no tag was checked", () => {
    for (const key of Object.keys(RECORD_GLYPH) as RecordStateKey[]) {
      expect(RECORD_GLYPH[key]).not.toBe("check");
    }
  });

  it("mirrors the web page's marks (tap-result.tsx STATE_GLYPH)", () => {
    expect(TAP_GLYPH).toEqual({
      newForSale: "check",
      newNotForSale: "check",
      owned: "check",
      privateItem: "check",
      notReleased: "clock",
      reported: "alert",
      retired: "info",
      checkFailed: "cross",
      linkUsed: "clock",
      noProduct: "info",
      ourSide: "alert",
      linkIncomplete: "alert",
    });
  });

  it("knows the length of each stroke it draws on", () => {
    const check = Math.hypot(5, 5) + Math.hypot(9, 10.5);
    expect(GLYPH_STROKES.check[0]!.length).toBeCloseTo(check, 1);
    expect(GLYPH_STROKES.cross[0]!.length).toBeCloseTo(Math.hypot(10, 10), 1);
    expect(GLYPH_STROKES.clock[0]!.length).toBeCloseTo(2 * Math.PI * 8, 1);
  });
});
