import { stillFresh, type FreshTap } from "../after-sale/fresh-tap";
import { LIFECYCLE_STATES } from "../config/constants";

/**
 * What the item page shows for the brand's own pages (return, warranty,
 * repair, shop). It only decides what is on screen: which pages there are,
 * and whether one opens, is the server's answer to a tap of the item's tag
 * (src/after-sale), the same as on the check result.
 */
export type ItemServicesView =
  /** Not for an item in this state, or one its owner keeps private. */
  | { kind: "hidden" }
  /** This phone just tapped this item, and its brand offers pages. */
  | { kind: "ready"; tap: FreshTap }
  /** This phone just tapped this item, and there are no pages: none offered, or no answer (yet). */
  | { kind: "tapped" }
  /** Say how to get them: tap the item's tag. */
  | { kind: "tap-first" };

/** The states a brand's page can be opened for: released or owned. */
const OPEN_STATES = new Set(["ACTIVATED", "CLAIMED"]);

/** Whether an item like this can have the brand's pages at all: released or owned, and not kept private. */
export function canHaveServices(item: { stateCode: number; restricted?: boolean }): boolean {
  // A private item's brand page would tell what its owner hides (fresh-tap.ts).
  return item.restricted !== true && OPEN_STATES.has(LIFECYCLE_STATES[item.stateCode] ?? "");
}

export function itemServicesView(
  tap: FreshTap | null,
  item: { tokenId: string; stateCode: number; restricted?: boolean },
  now: number,
): ItemServicesView {
  if (!canHaveServices(item)) return { kind: "hidden" };
  if (tap === null || tap.record !== item.tokenId || !stillFresh(tap, now)) return { kind: "tap-first" };
  return tap.pages.length > 0 ? { kind: "ready", tap } : { kind: "tapped" };
}

export const ITEM_SERVICES_COPY = {
  tapFirst:
    "Return, warranty, repair or shop again: tap this item's tag first. What its brand offers then shows here for ten minutes.",
  tapButton: "Tap its tag",
  tapped: "You just tapped this item. If its brand offers a return, warranty, repair or shop page, it shows here.",
} as const;
