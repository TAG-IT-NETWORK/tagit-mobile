import type { RecordStateKey, TapStateKey } from "./copy";

/**
 * What a check ended in (TAP-T11). PURE: no network, no React, unit-tested.
 *
 * Two kinds, and the difference is the whole point:
 *
 *   tap     a tag's code was checked by the server. Only this kind may ever
 *           say "Authentic".
 *   record  no tag was checked; this is what the brand's record says about
 *           an item number (the developer demo, or an answer the server did
 *           not sign). It uses the record words, never the words of a passed
 *           check.
 *
 * Answers are read STRICTLY. Anything this code does not recognise is "we
 * couldn't finish the check", never a pass, and never a crash: a field that
 * is missing or of the wrong type is simply not there.
 */

export interface TapProduct {
  name: string | null;
  brand: string | null;
  image: string | null;
  origin: string | null;
}

interface OutcomeBase {
  /** The item's record number, when the answer named one. */
  record: string | null;
  /** The registry's state number for the item (1 to 6), when known. */
  stateCode: number | null;
  product: TapProduct | null;
  /** The tag's id as the server read it. */
  tagId: string | null;
  /** How many times this tag has been checked (its own counter). */
  timesChecked: number | null;
  /** The display price, only while the item is for sale. */
  price: string | null;
}

export type TapOutcome =
  | (OutcomeBase & { kind: "tap"; state: TapStateKey; again: boolean })
  | (OutcomeBase & { kind: "record"; state: RecordStateKey });

const STATE = { MINTED: 1, BOUND: 2, ACTIVATED: 3, CLAIMED: 4, FLAGGED: 5, RECYCLED: 6 } as const;

const EMPTY: OutcomeBase = {
  record: null,
  stateCode: null,
  product: null,
  tagId: null,
  timesChecked: null,
  price: null,
};

/** A tap outcome that carries nothing but its state. */
export function bareTap(state: TapStateKey): TapOutcome {
  return { ...EMPTY, kind: "tap", state, again: false };
}

/**
 * Characters that must never reach the screen from a server text: control
 * characters, zero-width characters and the ones that reorder text. Built
 * from code points (no property escapes: the app's JavaScript engine is not
 * relied on for them, and an escape typed here could be lost in an editor).
 */
const HIDDEN_RANGES: Array<[number, number]> = [
  [0x0000, 0x001f],
  [0x007f, 0x009f],
  [0x00ad, 0x00ad],
  [0x200b, 0x200f],
  [0x2028, 0x202f],
  [0x2060, 0x206f],
  [0xfeff, 0xfeff],
];
const HIDDEN = new RegExp(
  `[${HIDDEN_RANGES.map(([from, to]) => {
    const hex = (n: number) => `\\u${n.toString(16).padStart(4, "0")}`;
    return from === to ? hex(from) : `${hex(from)}-${hex(to)}`;
  }).join("")}]`,
  "g",
);

function text(value: unknown, max = 120): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(HIDDEN, "").trim().slice(0, max);
  return clean.length > 0 ? clean : null;
}

/** Only an https address is ever handed to the image view. */
function imageUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  return /^https:\/\/[^\s"'<>\\]+$/.test(value) ? value : null;
}

function recordNumber(value: unknown): string | null {
  const s = typeof value === "number" && Number.isInteger(value) ? String(value) : value;
  return typeof s === "string" && /^[1-9]\d{0,29}$/.test(s) ? s : null;
}

function stateNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6
    ? value
    : null;
}

function counter(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffff
    ? value
    : null;
}

function tagId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.replace(/^0x/i, "").replace(/[:\s]/g, "").toUpperCase();
  return /^[0-9A-F]{8,20}$/.test(hex) ? hex : null;
}

function productOf(asset: Record<string, unknown>): TapProduct | null {
  const product: TapProduct = {
    name: text(asset.name),
    brand: text(asset.brand, 80),
    image: imageUrl(asset.image),
    origin: text(asset.origin, 60),
  };
  return product.name || product.brand || product.image ? product : null;
}

/** Which tap state an item in this registry state is in, before the listing is known. */
function tapStateOfItem(stateCode: number | null): TapStateKey {
  if (stateCode === STATE.FLAGGED) return "reported";
  if (stateCode === STATE.RECYCLED) return "retired";
  if (stateCode === STATE.MINTED || stateCode === STATE.BOUND) return "notReleased";
  if (stateCode === STATE.CLAIMED) return "owned";
  if (stateCode === STATE.ACTIVATED) return "newNotForSale";
  return "noProduct";
}

/** Which record state an item in this registry state is in. */
export function recordStateOfItem(stateCode: number | null): RecordStateKey {
  if (stateCode === STATE.FLAGGED) return "reported";
  if (stateCode === STATE.RECYCLED) return "retired";
  if (stateCode === STATE.MINTED || stateCode === STATE.BOUND) return "notReleased";
  if (stateCode === STATE.ACTIVATED || stateCode === STATE.CLAIMED) return "registered";
  return "noRecord";
}

const asObject = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * Read the shopper server's answer to a tap (GET /api/verify).
 *
 *   400                      the link is incomplete
 *   200, no item, no tag     the tag's code did not pass
 *   200, bound: false        a real tag with no product
 *   200, tapLink "used"      a link that was already opened
 *   200, an item             by the item's state; "again" for a reopened link
 *   anything else            we couldn't finish the check
 */
export function outcomeFromShopperServer(status: number, body: unknown): TapOutcome {
  if (status === 400) return bareTap("linkIncomplete");
  const answer = asObject(body);
  if (status !== 200 || answer === null) return bareTap("ourSide");
  // An answer with an error text is never a result, whatever else it carries.
  if (typeof answer.error === "string") return bareTap("ourSide");
  if (typeof answer.verified !== "boolean") return bareTap("ourSide");

  const seen = { tagId: tagId(answer.uid), timesChecked: counter(answer.tapCounter) };

  if (answer.tapLink === "used") return { ...bareTap("linkUsed"), ...seen };
  const asset = asObject(answer.asset);
  if (asset === null) {
    // A real tag that belongs to no product says so with `bound: false`.
    if (answer.bound === false) return { ...bareTap("noProduct"), ...seen };
    // Nothing but a refusal: the tag's code did not pass.
    if (answer.verified === false && answer.bound === undefined) return bareTap("checkFailed");
    return bareTap("ourSide");
  }
  // An item is only ever shown for a link the server opened: fresh, or again.
  if (answer.tapLink !== "fresh" && answer.tapLink !== "again") return bareTap("ourSide");

  const stateCode = stateNumber(asset.stateCode);
  const record = recordNumber(asset.tokenId);
  if (stateCode === null || record === null) return bareTap("ourSide");
  const state = tapStateOfItem(stateCode);
  // "Authentic" needs the server's own yes as well as a state that allows it.
  if ((state === "newNotForSale" || state === "owned") && answer.verified !== true) {
    return bareTap("ourSide");
  }
  return {
    kind: "tap",
    state,
    again: answer.tapLink === "again",
    record,
    stateCode,
    product: state === "noProduct" ? null : productOf(asset),
    ...seen,
    price: null,
  };
}

/** The refusals of the app's own check route that are about the tag, not about us. */
const TAG_REFUSALS = new Set(["CMAC_INVALID", "TAG_NOT_THIS_ITEM"]);

/**
 * Read the app-tier check's answer (POST /api/v1/verify), used for a tag that
 * shows its id in the clear.
 *
 * That route signs a proof only when it really checked the tag's code and
 * found the tag registered to the item (`proof.scheme` is then a name). When
 * it did not, it still returns the item's public state with `scheme: null`:
 * that is a RECORD, and is shown as one. A build that treated it as a passed
 * check would call any made-up code authentic.
 */
export function outcomeFromAppCheck(status: number, body: unknown): TapOutcome {
  const answer = asObject(body);
  if (answer === null) return bareTap("ourSide");
  if (status !== 200) {
    const code = typeof answer.error === "string" ? answer.error : answer.code;
    return bareTap(typeof code === "string" && TAG_REFUSALS.has(code) ? "checkFailed" : "ourSide");
  }
  const asset = asObject(answer.asset);
  if (asset === null) return bareTap("ourSide");
  const stateCode = stateNumber(asset.stateCode);
  const record = recordNumber(asset.tokenId);
  if (stateCode === null || record === null) return bareTap("ourSide");

  const proof = asObject(answer.proof);
  const signed = typeof proof?.scheme === "string" && proof.scheme.length > 0;
  const base = {
    record,
    stateCode,
    product: productOf(asset),
    tagId: null,
    timesChecked: signed ? counter(proof?.counter) : null,
    price: null,
  };
  if (!signed) return { ...base, kind: "record", state: recordStateOfItem(stateCode) };
  const state = tapStateOfItem(stateCode);
  if ((state === "newNotForSale" || state === "owned") && answer.verified !== true) {
    return bareTap("ourSide");
  }
  return { ...base, kind: "tap", state, again: false, product: state === "noProduct" ? null : base.product };
}

/**
 * Read an item's public record (GET /api/v1/assets/:id) as a RECORD outcome:
 * for the developer demo, where no tag is involved at all.
 */
export function outcomeFromRecord(status: number, body: unknown): TapOutcome {
  const none = (state: RecordStateKey): TapOutcome => ({ ...EMPTY, kind: "record", state });
  if (status === 404) return none("noRecord");
  const answer = asObject(body);
  if (status !== 200 || answer === null) return none("notLoaded");
  const record = recordNumber(answer.tokenId);
  if (record === null) return none("notLoaded");
  if (answer.restricted === true) return { ...none("privateItem"), record };
  const stateCode = stateNumber(answer.stateCode);
  if (stateCode === null) return none("notLoaded");
  const listing = listingOf(answer);
  return {
    kind: "record",
    state: recordStateOfItem(stateCode),
    record,
    stateCode,
    product: productOf({ ...answer, ...(asObject(answer.product) ?? {}), image: answer.image }),
    tagId: null,
    timesChecked: null,
    price: stateCode === STATE.ACTIVATED && listing.kind === "listed" ? listing.price : null,
  };
}

export type Listing =
  | { kind: "listed"; price: string }
  | { kind: "not-listed" }
  /** A public record that was read and says nothing about a sale: never priced. */
  | { kind: "unpriced" }
  | { kind: "private" }
  /** Not read, or not understood: the item may be private for all we know. */
  | { kind: "unknown" };

/** A display price exactly as the server formats one: "$1,250.00". */
const PRICE_RE = /^\$\d{1,3}(,\d{3})*(\.\d{2})?$/;

/** What an item's public record says about its listing. Strict; unknown when in doubt. */
export function listingOf(body: unknown): Listing {
  const answer = asObject(body);
  if (answer === null) return { kind: "unknown" };
  if (answer.restricted === true) return { kind: "private" };
  const price = asObject(answer.price);
  const saleState = price?.saleState ?? answer.saleState;
  if (saleState === "listed") {
    const display = price?.display;
    return typeof display === "string" && PRICE_RE.test(display)
      ? { kind: "listed", price: display }
      : { kind: "unknown" };
  }
  if (saleState === "not_for_sale" || saleState === "sold") return { kind: "not-listed" };
  // Only a public record names the item's state; a private one leaves it out.
  if (saleState === undefined && typeof answer.stateCode === "number") return { kind: "unpriced" };
  return { kind: "unknown" };
}

/**
 * The record number to ask the listing for, or null when this outcome is not
 * one a listing can refine. An outcome that needs its listing is not final
 * yet: it may still turn out to be a private item, so nothing about its
 * product may be SAVED before the listing has answered.
 */
export function listingNeededFor(outcome: TapOutcome): string | null {
  if (outcome.kind !== "tap" || outcome.record === null) return null;
  return outcome.state === "newNotForSale" || outcome.state === "owned" ? outcome.record : null;
}

/**
 * Add what the item's record says about its listing to a finished tap.
 *
 * It can only ever refine a result that already passed: a new item becomes
 * "for sale" with its price, and an item whose owner keeps it private shows
 * no details. It never turns a warning into a pass, and it never touches a
 * record outcome or a reopened link's verdict.
 */
export function withListing(outcome: TapOutcome, listing: Listing): TapOutcome {
  if (outcome.kind !== "tap") return outcome;
  if (outcome.state !== "newNotForSale" && outcome.state !== "owned") return outcome;
  if (listing.kind === "private") {
    return { ...outcome, state: "privateItem", product: null, price: null };
  }
  if (outcome.state === "newNotForSale" && listing.kind === "listed") {
    return { ...outcome, state: "newForSale", price: listing.price };
  }
  return outcome;
}

/**
 * The result after one retry.
 *
 * The first try got no answer (it timed out, or the network failed), so it is
 * not known whether the server opened the one-time link. If the second try
 * is told "this link was already used", that was most likely our own first
 * try. Saying "this check has expired" about a product that may be perfectly
 * fine would be wrong: it is our side that could not finish.
 */
export function afterRetry(second: TapOutcome): TapOutcome {
  return second.kind === "tap" && second.state === "linkUsed" ? bareTap("ourSide") : second;
}

/** True when the outcome is a check that passed. */
export function isAuthentic(outcome: TapOutcome): boolean {
  return (
    outcome.kind === "tap" &&
    (outcome.state === "newForSale" ||
      outcome.state === "newNotForSale" ||
      outcome.state === "owned" ||
      outcome.state === "privateItem")
  );
}
