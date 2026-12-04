export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

// iOS-HIG-aligned ramp anchored on a 17pt body (SF "Body"). Every screen
// imports from here, so this block rescales the whole app.
export const fontSize = {
  xs: 13, // captions, pills, badges, meta
  sm: 15, // secondary/supporting body
  md: 17, // DEFAULT BODY — matches iOS SF "Body" 17pt
  lg: 21, // card titles / section headers
  xl: 25, // screen titles
  xxl: 31, // large headings
  hero: 42, // hero/display numerals
} as const;

/**
 * The web page's two shadows (tailwind.config.ts `card` and `action`), as
 * native styles: iOS draws the shadow, Android its elevation.
 */
export const shadow = {
  /** A card that sits just above the page. */
  card: {
    shadowColor: "#0B0F17",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  /** The main action: a shadow in its own colour under it. */
  action: {
    shadowColor: "#0B72D9",
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
} as const;
