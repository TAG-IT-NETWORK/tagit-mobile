/**
 * Every word the result screen shows (TAP-T11).
 *
 * TAP_STATES, RECORD_STATES and WEB_COPY are a MIRROR of the shopper page's
 * table (tagit-dashboard apps/verify/src/lib/consumer-copy.ts): the same
 * states and the same words, so a product reads the same in the app and on
 * the web. Change the words THERE first, then regenerate this file's mirror
 * and src/tap/__tests__/web-copy.golden.json; the test in
 * src/tap/__tests__/copy.test.ts fails when the two differ.
 *
 * One word per thing: tag (not chip or NFC), check (not verify or scan),
 * record (not token or twin), owner (not wallet or holder), brand (not
 * issuer), authentic (the verdict word).
 *
 * APP_COPY holds the few lines only the app needs.
 */

export type Tone = "ok" | "warn" | "bad" | "neutral";

/** The 12 situations a tap can end in (PRD-TAP-001 section 2.2). */
export type TapStateKey =
  | "newForSale"
  | "newNotForSale"
  | "owned"
  | "notReleased"
  | "reported"
  | "retired"
  | "checkFailed"
  | "linkUsed"
  | "noProduct"
  | "ourSide"
  | "linkIncomplete"
  | "privateItem";

export interface StateCopy {
  tone: Tone;
  headline: string;
  line: string;
}

export const TAP_STATES: Record<TapStateKey, StateCopy> = {
  "newForSale": {
    "tone": "ok",
    "headline": "Authentic",
    "line": "Checked just now with the brand's record"
  },
  "newNotForSale": {
    "tone": "ok",
    "headline": "Authentic",
    "line": "Checked just now with the brand's record"
  },
  "owned": {
    "tone": "ok",
    "headline": "Authentic",
    "line": "This item has a registered owner"
  },
  "notReleased": {
    "tone": "warn",
    "headline": "Not released for sale yet",
    "line": "The tag is real, but the brand has not released this item"
  },
  "reported": {
    "tone": "bad",
    "headline": "Reported lost or stolen",
    "line": "Please don't buy this item"
  },
  "retired": {
    "tone": "neutral",
    "headline": "Retired",
    "line": "This item was recycled and its record is closed"
  },
  "checkFailed": {
    "tone": "bad",
    "headline": "We couldn't verify this tag",
    "line": "It didn't pass our check, so we can't confirm this product is authentic"
  },
  "linkUsed": {
    "tone": "warn",
    "headline": "This check has expired",
    "line": "Each tap makes a one-time link, and this one was already used"
  },
  "noProduct": {
    "tone": "warn",
    "headline": "Tag not linked to a product",
    "line": "This is a real TAG IT tag, but no product is registered to it yet"
  },
  "ourSide": {
    "tone": "warn",
    "headline": "We couldn't finish the check",
    "line": "Something went wrong on our side. Your product may be fine"
  },
  "linkIncomplete": {
    "tone": "warn",
    "headline": "This link is incomplete",
    "line": "Tap the tag again to get a fresh link"
  },
  "privateItem": {
    "tone": "ok",
    "headline": "Authentic",
    "line": "The owner keeps this item's details private"
  }
};

/**
 * What a tap result comes to, in one of six words. A MIRROR of the web
 * page's TAP_RESULT_KIND (pinned by web-copy.golden.json): only a tag that
 * did not pass is "failed"; a check that could not be made is "unknown", a
 * used link is "stale", a tag with no product is "notApplicable".
 */
export type ResultKind =
  | "verified"
  | "failed"
  | "unknown"
  | "stale"
  | "conflicting"
  | "notApplicable";

export const TAP_RESULT_KIND: Record<TapStateKey, ResultKind> = {
  newForSale: "verified",
  newNotForSale: "verified",
  owned: "verified",
  privateItem: "verified",
  checkFailed: "failed",
  ourSide: "unknown",
  linkIncomplete: "unknown",
  linkUsed: "stale",
  reported: "conflicting",
  retired: "conflicting",
  notReleased: "notApplicable",
  noProduct: "notApplicable",
};

/**
 * True when the tap left the shopper without an answer about the item: the
 * tag did not pass, no check could be made, or the check is an old one. Those
 * screens offer another way to get service.
 */
export function tapGaveNoAnswer(state: TapStateKey): boolean {
  const kind = TAP_RESULT_KIND[state];
  return kind === "failed" || kind === "unknown" || kind === "stale";
}

/**
 * What the brand's record says when NO tag was checked (a look-up by number,
 * or the developer demo). Never the words of a passed check.
 */
export type RecordStateKey =
  | "registered"
  | "notReleased"
  | "reported"
  | "retired"
  | "privateItem"
  | "noRecord"
  | "notLoaded"
  | "notANumber";

export const RECORD_STATES: Record<RecordStateKey, StateCopy> = {
  "registered": {
    "tone": "neutral",
    "headline": "Registered product",
    "line": "This is the brand's record for this item. To check the product in your hand, tap its tag"
  },
  "notReleased": {
    "tone": "warn",
    "headline": "Not released for sale yet",
    "line": "The brand has registered this item but has not released it"
  },
  "reported": {
    "tone": "bad",
    "headline": "Reported lost or stolen",
    "line": "Please don't buy this item"
  },
  "retired": {
    "tone": "neutral",
    "headline": "Retired",
    "line": "This item was recycled and its record is closed"
  },
  "privateItem": {
    "tone": "neutral",
    "headline": "Private item",
    "line": "The owner keeps this item's details private. To check the product in your hand, tap its tag"
  },
  "noRecord": {
    "tone": "neutral",
    "headline": "No record with this number",
    "line": "No product is registered under this number"
  },
  "notLoaded": {
    "tone": "warn",
    "headline": "We couldn't load this record",
    "line": "Something went wrong on our side. Please try again"
  },
  "notANumber": {
    "tone": "warn",
    "headline": "This link is incomplete",
    "line": "A record number is a whole number, like 58"
  }
};

/** The fixed phrases shared with the web page. */
export const WEB_COPY = {
  "checking": {
    "title": "Checking your product…",
    "usual": "This usually takes a second or two.",
    "slow": "Still checking. This can take a few seconds.",
    "steps": [
      "Reading the tag",
      "Confirming it's authentic",
      "Finding the product record"
    ],
    "retry": "Try again"
  },
  "chips": {
    "isNew": "New",
    "forSale": "For sale",
    "owned": "Owned",
    "notReleased": "Not released yet",
    "reported": "Reported",
    "retired": "Retired"
  },
  "product": {
    "fallbackName": "This product"
  },
  "status": {
    "newTitle": "New. No one has registered it yet.",
    "secondHandTitle": "Buying it second-hand?",
    "secondHandBody": "Ask the seller to transfer it to you in the TAG IT app. Only the real owner can do that.",
    "notReleasedTip": "If someone is selling it, ask the brand before you buy.",
    "noProductTip": "If you bought this product, ask the seller or the brand about it.",
    "tagIsRealNote": "The tag is real. The warning is about this item.",
    "detailsUnavailable": "We couldn't load this product's details just now. The result above still stands.",
    "detailsPrivate": "The owner keeps this item's details private."
  },
  "actions": {
    "tryAgain": "Try again",
    "backHome": "Check another product"
  },
  "reported": {
    "meaningTitle": "What this means",
    "meaning": [
      "This item was reported lost or stolen.",
      "The report is under review. This warning stays until it is closed."
    ],
    "doTitle": "What to do",
    "steps": [
      "Don't buy it or accept it as payment.",
      "If someone offered it to you, tell us where you saw it. It helps the owner get it back."
    ]
  },
  "checkFailed": {
    "doTitle": "What to do",
    "steps": [
      {
        "title": "Tap the tag again",
        "body": "Hold the top of your phone on the tag for a second."
      },
      {
        "title": "Same result twice?",
        "body": "Treat the product as unverified. A copied or damaged tag fails this check."
      },
      {
        "title": "Tell the seller or the brand",
        "body": "An honest seller will want to know, and so will we."
      }
    ],
    "why": "Every authentic tag makes a new secret code on each tap. This one didn't pass."
  },
  "linkUsed": {
    "againTitle": "Tap the tag again",
    "againBody": "Hold the top of your phone on the tag to get a fresh check.",
    "whyTitle": "Why links expire",
    "why": [
      "A copied link, a screenshot or a forwarded message can't pass as a real check.",
      "Only a new tap on the real tag counts. It takes a second."
    ]
  },
  "repeat": {
    "line": "Checked with the brand's record"
  },
  "linkIncomplete": {
    "tip": "Hold the top of your phone on the tag for a second."
  },
  "ourSide": {
    "tip": "If it keeps happening, wait a minute and tap the tag again."
  },
  "otherWay": {
    "title": "Need a return, warranty help or a repair?",
    "body": "You can still ask the brand directly, the way you normally would. A tag we couldn't check doesn't change your rights with the brand."
  },
  "technical": {
    "title": "Technical details",
    "recordNumber": "Record number",
    "timesChecked": "Times this tag was checked",
    "network": "Network",
    "networkValue": "Base Sepolia (test network)",
    "tagId": "Tag ID",
    "recordState": "Record state"
  },
  "buy": {
    "buttonNoPrice": "Buy now"
  },
  "honestStatus": "Pilot version. Records are kept on a public test network, and the system has not completed an external security audit."
} as const;

/** Lines only the app shows. */
export const APP_COPY = {
  /** Same shape as the web button: "Buy now · $49.50". */
  buyButton: (price: string) => `${WEB_COPY.buy.buttonNoPrice} · ${price}`,
  buyOpensWeb: "Opens the secure checkout in your browser.",
  buyCouldNotOpen: "We couldn't open the checkout. Try again in a moment.",
  /** The same link opened once more: the result is an earlier check. */
  repeatNote: "You checked this a short while ago. Tap the tag again for a fresh check.",
  /** Above a result that came from the record alone. */
  noTagChecked: "No tag was checked. This is what the brand's record says.",
  recordNumber: (record: string) => `Record ${record}`,
  screenTitle: "Product check",
  /** Under a result whose product is shown: opens Ask on this item. */
  askButton: "Ask about this item",
  // ── The Tap tab's first screen ──
  homeLabel: "Product check",
  homeTitle: "Check a product",
  homeLine: "Hold the top of your phone near the tag. The answer takes a second.",
  homeLineReading: "Hold the top of your phone on the tag…",
  homeStart: "Start a check",
  homeCancel: "Cancel",
  homeNoReader: "This phone can't read tags.",
  recentTitle: "Recent checks",
  recentAll: "See all",
  recentEmpty: "Your checks will show here.",
} as const;
