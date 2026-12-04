import {
  APP_COPY,
  RECORD_STATES,
  TAP_STATES,
  WEB_COPY,
  tapGaveNoAnswer,
  type StateCopy,
  type Tone,
} from "./copy";
import { glyphFor, type GlyphName } from "./glyph";
import { isAuthentic, type TapOutcome, type TapProduct } from "./outcome";

/**
 * What the result screen shows for an outcome, as plain data (TAP-T11).
 * PURE, so every screen is pinned by a snapshot test without rendering
 * anything: the component only lays this out.
 *
 * Order, top to bottom: the verdict, the product, the price and Buy button,
 * what to do, and last a CLOSED drawer of technical values. Every label in
 * that drawer says what the value really is; nothing made up on the phone is
 * shown as if the server had checked it.
 */

export interface ViewSection {
  title: string | null;
  /** Numbered steps or plain paragraphs. */
  style: "steps" | "text";
  items: Array<{ title: string | null; body: string }>;
}

export interface ResultView {
  tone: Tone;
  /** The mark on the verdict's seal (the web page's mark for the same state). */
  glyph: GlyphName;
  headline: string;
  line: string;
  /** A small line above the verdict when no tag was checked. */
  notice: string | null;
  /** A line under the verdict for a link opened again. */
  note: string | null;
  chips: string[];
  product: (TapProduct & { name: string }) | null;
  /** Shown under the product when the result has one but its details did not come. */
  productNote: string | null;
  buy: { label: string; hint: string; record: string } | null;
  /**
   * "Ask about this item": offered only where the product itself is on
   * screen, so a private item, or one whose details are still loading, is
   * never handed to the assistant from here. Answers explain the record;
   * they never repeat or replace the verdict above.
   */
  ask: { label: string; record: string } | null;
  sections: ViewSection[];
  technical: { title: string; rows: Array<{ label: string; value: string }> };
  footer: string;
  /** The button at the bottom. */
  action: string;
}

export const REGISTRY_STATE_WORDS: Record<number, string> = {
  1: "Registered",
  2: "Tag attached",
  3: "Released for sale",
  4: "Owned",
  5: "Reported",
  6: "Retired",
};

function chipsFor(outcome: TapOutcome): string[] {
  const chips = WEB_COPY.chips;
  if (outcome.kind === "record") {
    switch (outcome.state) {
      case "notReleased":
        return [chips.notReleased];
      case "reported":
        return [chips.reported];
      case "retired":
        return [chips.retired];
      case "registered":
        return outcome.stateCode === 4
          ? [chips.owned]
          : outcome.price
            ? [chips.isNew, chips.forSale]
            : [chips.isNew];
      default:
        return [];
    }
  }
  switch (outcome.state) {
    case "newForSale":
      return [chips.isNew, chips.forSale];
    case "newNotForSale":
      return [chips.isNew];
    case "owned":
      return [chips.owned];
    case "notReleased":
      return [chips.notReleased];
    case "reported":
      return [chips.reported];
    case "retired":
      return [chips.retired];
    default:
      return [];
  }
}

const text = (title: string | null, ...bodies: string[]): ViewSection => ({
  title,
  style: "text",
  items: bodies.map((body) => ({ title: null, body })),
});

function sectionsFor(outcome: TapOutcome): ViewSection[] {
  const sections = stateSections(outcome);
  // A tap that gave no answer is never the end of the road for a return,
  // warranty help or a repair: the brand's normal way still stands. The web
  // page says the same, in the same words.
  if (outcome.kind === "tap" && tapGaveNoAnswer(outcome.state)) {
    sections.push(text(WEB_COPY.otherWay.title, WEB_COPY.otherWay.body));
  }
  return sections;
}

function stateSections(outcome: TapOutcome): ViewSection[] {
  if (outcome.kind === "record") {
    if (outcome.state === "reported") {
      return [
        text(WEB_COPY.reported.meaningTitle, ...WEB_COPY.reported.meaning),
        { title: WEB_COPY.reported.doTitle, style: "steps", items: WEB_COPY.reported.steps.map((body) => ({ title: null, body })) },
      ];
    }
    return [];
  }
  switch (outcome.state) {
    case "newForSale":
    case "newNotForSale":
      return [text(null, WEB_COPY.status.newTitle)];
    case "owned":
      return [text(WEB_COPY.status.secondHandTitle, WEB_COPY.status.secondHandBody)];
    case "notReleased":
      return [text(null, WEB_COPY.status.notReleasedTip)];
    case "reported":
      return [
        text(null, WEB_COPY.status.tagIsRealNote),
        text(WEB_COPY.reported.meaningTitle, ...WEB_COPY.reported.meaning),
        { title: WEB_COPY.reported.doTitle, style: "steps", items: WEB_COPY.reported.steps.map((body) => ({ title: null, body })) },
      ];
    case "retired":
      return [text(null, WEB_COPY.status.tagIsRealNote)];
    case "checkFailed":
      return [
        { title: WEB_COPY.checkFailed.doTitle, style: "steps", items: WEB_COPY.checkFailed.steps.map((s) => ({ title: s.title, body: s.body })) },
        text(null, WEB_COPY.checkFailed.why),
      ];
    case "linkUsed":
      return [
        text(WEB_COPY.linkUsed.againTitle, WEB_COPY.linkUsed.againBody),
        text(WEB_COPY.linkUsed.whyTitle, ...WEB_COPY.linkUsed.why),
      ];
    case "noProduct":
      return [text(null, WEB_COPY.status.noProductTip)];
    case "ourSide":
      return [text(null, WEB_COPY.ourSide.tip)];
    case "linkIncomplete":
      return [text(null, WEB_COPY.linkIncomplete.tip)];
    case "privateItem":
      return [];
  }
}

function technicalRows(outcome: TapOutcome): Array<{ label: string; value: string }> {
  const t = WEB_COPY.technical;
  const rows: Array<{ label: string; value: string }> = [];
  if (outcome.record) rows.push({ label: t.recordNumber, value: outcome.record });
  if (outcome.stateCode !== null && Object.prototype.hasOwnProperty.call(REGISTRY_STATE_WORDS, outcome.stateCode)) {
    rows.push({ label: t.recordState, value: REGISTRY_STATE_WORDS[outcome.stateCode]! });
  }
  // Only what the SERVER read from the tag: never a value put together on the phone.
  if (outcome.tagId) rows.push({ label: t.tagId, value: outcome.tagId });
  if (outcome.timesChecked !== null) {
    rows.push({ label: t.timesChecked, value: outcome.timesChecked.toLocaleString("en-US") });
  }
  rows.push({ label: t.network, value: t.networkValue });
  return rows;
}

/**
 * `detailsPending`: the verdict is in, but whether the owner keeps this item
 * private is not known yet. Until it is, the product block is left out: a
 * private item's name must not flash on screen first.
 */
export function resultView(
  outcome: TapOutcome,
  options: { detailsPending?: boolean } = {},
): ResultView {
  const pending = options.detailsPending === true;
  const copy: StateCopy = outcome.kind === "tap" ? TAP_STATES[outcome.state] : RECORD_STATES[outcome.state];
  const again = outcome.kind === "tap" && outcome.again;
  // A reopened link is an earlier check: it must not read "checked just now".
  const line =
    again && (outcome.state === "newForSale" || outcome.state === "newNotForSale")
      ? WEB_COPY.repeat.line
      : copy.line;

  const showsProduct =
    outcome.product !== null ||
    (outcome.record !== null && (isAuthentic(outcome) || outcome.kind === "record") && outcome.state !== "privateItem" && outcome.state !== "noRecord" && outcome.state !== "notLoaded" && outcome.state !== "notANumber");
  const product = showsProduct && !pending
    ? {
        name: outcome.product?.name ?? WEB_COPY.product.fallbackName,
        brand: outcome.product?.brand ?? null,
        image: outcome.product?.image ?? null,
        origin: outcome.product?.origin ?? null,
      }
    : null;

  // Buying is offered only for a NEW item that is for sale: after a passed
  // check, or from a record that says so. Never under a warning.
  const canBuy =
    outcome.price !== null &&
    outcome.record !== null &&
    ((outcome.kind === "tap" && outcome.state === "newForSale") ||
      (outcome.kind === "record" && outcome.state === "registered" && outcome.stateCode === 3));

  return {
    tone: copy.tone,
    glyph: glyphFor(outcome),
    headline: copy.headline,
    line,
    notice: outcome.kind === "record" ? APP_COPY.noTagChecked : null,
    note: again ? APP_COPY.repeatNote : null,
    chips: pending ? [] : chipsFor(outcome),
    product,
    productNote:
      outcome.kind === "tap" && outcome.state === "privateItem"
        ? null
        : product !== null && outcome.product === null
          ? WEB_COPY.status.detailsUnavailable
          : null,
    buy: canBuy
      ? { label: APP_COPY.buyButton(outcome.price!), hint: APP_COPY.buyOpensWeb, record: outcome.record! }
      : null,
    ask: product !== null && outcome.record !== null ? { label: APP_COPY.askButton, record: outcome.record } : null,
    sections: pending ? [] : sectionsFor(outcome),
    technical: { title: WEB_COPY.technical.title, rows: technicalRows(outcome) },
    footer: WEB_COPY.honestStatus,
    action: WEB_COPY.actions.backHome,
  };
}

/** What the checking state shows while the answer is on its way. */
export function checkingView(retrying: boolean) {
  return {
    title: WEB_COPY.checking.title,
    line: retrying ? WEB_COPY.checking.slow : WEB_COPY.checking.usual,
    steps: [...WEB_COPY.checking.steps],
  };
}

/**
 * How many of the checking frame's three steps really finished, as on the web
 * page (tap-page.ts `progress.done`): all three when the tag passed and led to
 * an item record; only "Reading the tag" when the tag was read but the check
 * went no further. A look-up by number read no tag, so it ticks none. Steps
 * that did not finish are never shown ticked.
 */
export function stepsDoneFor(outcome: TapOutcome): 0 | 1 | 3 {
  if (outcome.kind === "record") return 0;
  switch (outcome.state) {
    case "newForSale":
    case "newNotForSale":
    case "owned":
    case "privateItem":
    case "notReleased":
    case "reported":
    case "retired":
      return 3;
    default:
      return 1;
  }
}
