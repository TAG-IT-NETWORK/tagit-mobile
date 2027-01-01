import { stillFresh, type FreshTap } from "../after-sale/fresh-tap";
import { LIFECYCLE_STATES } from "../config/constants";

/**
 * What the item page shows for the brand's own pages (return, warranty,
 * repair, shop). It only decides what is on screen: which pages there are,
 * and whether one opens, is the server's answer to a tap of the item's tag
 * (src/after-sale), the same as on the check result.
 */
export type ItemServicesView =
  /** Not for an item in this state. */
  | { kind: "hidden" }
  /** This phone just tapped this item, and its brand offers pages. */
  | { kind: "ready"; tap: FreshTap }
  /** Say how to get them: tap the item's tag. */
  | { kind: "tap-first" };

/** The states a brand's page can be opened for: released or owned. */
const OPEN_STATES = new Set(["ACTIVATED", "CLAIMED"]);

export function itemServicesView(
  tap: FreshTap | null,
  item: { tokenId: string; stateCode: number },
  now: number,
): ItemServicesView {
  if (!OPEN_STATES.has(LIFECYCLE_STATES[item.stateCode] ?? "")) return { kind: "hidden" };
  if (tap !== null && tap.record === item.tokenId && tap.pages.length > 0 && stillFresh(tap, now)) {
    return { kind: "ready", tap };
  }
  return { kind: "tap-first" };
}

export const ITEM_SERVICES_COPY = {
  tapFirst:
    "Return, warranty, repair or shop again: tap this item's tag first. What its brand offers then shows here for ten minutes.",
  tapButton: "Tap its tag",
} as const;
