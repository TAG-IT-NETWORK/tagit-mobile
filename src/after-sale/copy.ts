import type { BrandPage } from "./api";

/**
 * Words for the brand's own pages. The title, the four buttons, `opens` and
 * `later` are the web tap page's own (tagit-dashboard apps/verify
 * consumer-copy.ts, COPY.afterSale): one button, one name, wherever it shows.
 */
export const BRAND_PAGE_COPY = {
  title: "Need something for this product?",
  buttons: {
    return: "Start a return",
    warranty: "Check warranty",
    repair: "Book a repair",
    shop: "Shop again",
  } satisfies Record<BrandPage, string>,
  opens: "These open the brand's own site.",
  opensOne: "Opens the brand's own site.",
  later: "That didn't open just now. Try again in a moment, or ask the brand directly.",
  tapAgain: "This works for ten minutes after a tap, on the phone that tapped. Tap the tag again.",
  notOffered: "The brand doesn't offer this here. You can always ask the brand directly.",
  tooMany: "That was a lot of tries. Wait a few minutes, then tap the tag again.",
  /** On an agent's screen, above its button. */
  justTapped: "You just tapped",
  /** A tap whose item has no name to show. */
  thisItem: "this item",
} as const;

/** What to say when a button did not open anything. */
export function problemText(kind: "tap-again" | "not-offered" | "too-many" | "later"): string {
  switch (kind) {
    case "tap-again":
      return BRAND_PAGE_COPY.tapAgain;
    case "not-offered":
      return BRAND_PAGE_COPY.notOffered;
    case "too-many":
      return BRAND_PAGE_COPY.tooMany;
    case "later":
      return BRAND_PAGE_COPY.later;
  }
}
