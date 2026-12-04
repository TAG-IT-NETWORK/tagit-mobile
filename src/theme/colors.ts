/**
 * The app's colours are the shopper page's colours (verify.tagit.network,
 * tagit-dashboard apps/verify/tailwind.config.ts), so a product reads and
 * looks the same in the app and on the web. Change them there first.
 *
 * Contrast on white, computed there (WCAG 2.1): text 19.2, textSecondary
 * 12.0, textMuted 7.8, accent (link blue) 5.9, success 5.4, warning 7.4,
 * error 7.5. `brand` is a FILL (white text on it is 4.8:1); blue text uses
 * `accent`. `field` (3.1:1) is for borders that have to be seen.
 *
 * Token names are kept from the earlier palette, so every screen picks the
 * new colours up without being touched.
 */
export const colors = {
  // ---- Surfaces ------------------------------------------------------
  bg: "#FFFFFF",
  surface: "#F5F6F8", // wells, inputs, quiet panels
  surfaceLight: "#EEF0F3", // pressed rows, nested wells
  border: "#E3E6EB", // hairlines and card outlines
  borderStrong: "#C9CFD9",
  field: "#8A94A3", // a text field's border, the ring's resting track

  // ---- Text ----------------------------------------------------------
  text: "#0B0F17", // ink
  textSecondary: "#2F3745", // body
  textMuted: "#4A5363",
  textInverse: "#FFFFFF", // on brand, ink and tone fills

  // ---- Interactive ---------------------------------------------------
  primary: "#0B0F17", // ink: strong text, dark fills
  brand: "#0B72D9", // the main action's fill, spinners, the Tap button
  brandStrong: "#0A5FB5", // pressed brand fill
  primaryDim: "#0B72D9", // kept for older screens: the accent FILL
  accent: "#0B63BE", // links, the active tab, selected — blue TEXT
  accentDim: "#EAF3FC", // tint behind a selected row

  // ---- Tones (verdicts and notes) -----------------------------------
  success: "#0B7A45",
  successDim: "#E9F6EF",
  successLine: "#BFE3CF",
  warning: "#7A4B00",
  warningDim: "#FFF4D6",
  warningLine: "#F0D48A",
  error: "#A3231B",
  errorDim: "#FDEEEE",
  errorLine: "#F3C2BF",

  // ---- Verification --------------------------------------------------
  verified: "#0B7A45",
  unverified: "#A3231B",
} as const;

export type ToneName = "ok" | "warn" | "bad" | "neutral" | "brand";

/**
 * One set of colours per verdict, as on the web page (stage.module.css):
 * `rgb` tints the wash and the halo, `text` is the headline, `sealA`/`sealB`
 * are the seal's two ends (white mark on them: 3.8:1 or better).
 */
export const tones: Record<
  ToneName,
  { rgb: [number, number, number]; text: string; sealA: string; sealB: string; bg: string; line: string }
> = {
  ok: { rgb: [11, 122, 69], text: "#0B7A45", sealA: "#129656", sealB: "#0A6E3E", bg: "#E9F6EF", line: "#BFE3CF" },
  warn: { rgb: [122, 75, 0], text: "#7A4B00", sealA: "#A86A06", sealB: "#6F4400", bg: "#FFF4D6", line: "#F0D48A" },
  bad: { rgb: [163, 35, 27], text: "#A3231B", sealA: "#C93A30", sealB: "#96201A", bg: "#FDEEEE", line: "#F3C2BF" },
  neutral: { rgb: [11, 15, 23], text: "#0B0F17", sealA: "#2C3545", sealB: "#0B0F17", bg: "#F5F6F8", line: "#E3E6EB" },
  brand: { rgb: [11, 114, 217], text: "#0B63BE", sealA: "#2A88E6", sealB: "#0A5FB5", bg: "#EAF3FC", line: "#BBD7F3" },
};

/** `rgba()` of a tone at an opacity. */
export function toneRgba(tone: ToneName, alpha: number): string {
  const [r, g, b] = tones[tone].rgb;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
