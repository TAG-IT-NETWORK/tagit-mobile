import type { RecordStateKey, TapStateKey } from "./copy";
import type { TapOutcome } from "./outcome";

/**
 * The mark a verdict's seal carries. PURE.
 *
 * Tap states are a MIRROR of the web page's STATE_GLYPH (tagit-dashboard
 * apps/verify/src/components/tap-result.tsx), so the same result carries the
 * same mark in the app and on the web.
 */
export type GlyphName = "check" | "alert" | "cross" | "info" | "clock";

export const TAP_GLYPH: Record<TapStateKey, GlyphName> = {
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
};

/**
 * A record that no tag checked never carries the tick: only a passed tap
 * may. Its marks are "info", "clock" and "alert".
 */
export const RECORD_GLYPH: Record<RecordStateKey, GlyphName> = {
  registered: "info",
  notReleased: "clock",
  reported: "alert",
  retired: "info",
  privateItem: "info",
  noRecord: "info",
  notLoaded: "alert",
  notANumber: "alert",
};

export function glyphFor(outcome: TapOutcome): GlyphName {
  return outcome.kind === "tap" ? TAP_GLYPH[outcome.state] : RECORD_GLYPH[outcome.state];
}

/**
 * The strokes of each mark on a 24-unit box (the web page's ICON_PATHS),
 * one entry per stroke with its length, so a stroke can be drawn on by
 * moving its dash. Lengths are measured from the path data.
 */
export const GLYPH_STROKES: Record<GlyphName, Array<{ d: string; length: number }>> = {
  check: [{ d: "M5 12.5 10 17.5 19 7", length: 20.9 }],
  alert: [
    { d: "M12 6v7.5", length: 7.5 },
    { d: "M12 17.5v.5", length: 0.5 },
  ],
  cross: [
    { d: "M7 7l10 10", length: 14.15 },
    { d: "M17 7 7 17", length: 14.15 },
  ],
  info: [
    { d: "M12 11v6", length: 6 },
    { d: "M12 7v.5", length: 0.5 },
  ],
  clock: [
    { d: "M12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16", length: 50.27 },
    { d: "M12 8v4.5l3 1.5", length: 7.85 },
  ],
};
