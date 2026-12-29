/**
 * Asking the brand to clear a report, from start to end (SEC-RESET-002
 * section 11, flow B). Plain functions, no React, so the rules are tested:
 *
 *   1. the tap: the item's OWN tag, checked on this phone just now;
 *   2. the holder's account signs a text that names the item, the reason, the
 *      chain, the registry and the server;
 *   3. it is sent. No tap, no signature: nothing is sent.
 *
 * The server checks all of it again and decides. A request clears nothing:
 * only the brand can.
 */
import type { Address } from "viem";
import type { AccountKind } from "../account/accounts";
import { stillFresh } from "../after-sale/fresh-tap";
import type { TapOutcome } from "../tap/outcome";
import type { SunData } from "../types/nfc";
import type { ClearRequestView, SubmitClearRequest } from "./api";
import { CLEAR_TAP_PROBLEM } from "./copy";
import { clearRequestMessage, type ClearReason } from "./message";
import { STATE } from "./rules";
import { GENERIC_ERROR, friendlyError } from "./run";

/** A tap of the item's tag, kept in memory until the request is sent. */
export interface ClearTap {
  picc: string;
  cmac: string;
  device: string;
  /** When the tag was read, on this phone's clock. */
  at: number;
}

/**
 * The tap to send with the request, or why this one cannot be used. The check
 * has just told the server which phone tapped; without this phone's value it
 * could not know, so there is no tap to send.
 */
export function clearTapOf(
  outcome: TapOutcome,
  sun: SunData,
  device: string | null,
  tokenId: string,
  at: number,
): { ok: true; tap: ClearTap } | { ok: false; error: string } {
  const no = (why: keyof typeof CLEAR_TAP_PROBLEM) => ({ ok: false as const, error: CLEAR_TAP_PROBLEM[why] });
  if (outcome.kind !== "tap" || outcome.record === null) return no("not-read");
  if (outcome.record !== tokenId) return no("other-item");
  if (outcome.state !== "reported") return no("not-reported");
  if (device === null || sun.format !== "encrypted" || !sun.picc || !sun.cmac) return no("not-read");
  return { ok: true, tap: { picc: sun.picc, cmac: sun.cmac, device, at } };
}

export interface ClearRequestInput {
  tokenId: string;
  reason: ClearReason;
  owner: Address;
  account: AccountKind;
  tap: ClearTap;
  prompt: string;
}

export interface ClearRequestSteps {
  sign: (owner: Address, message: string, prompt: string, account: AccountKind, stillWanted: () => boolean) => Promise<string>;
  submit: (request: SubmitClearRequest) => Promise<ClearRequestView>;
  now: () => number;
  stillWanted: () => boolean;
  onPhase: (phase: "signing" | "submitting") => void;
}

export type ClearRequestOutcome =
  | { ok: true; view: ClearRequestView }
  /** `tapAgain`: this tap can no longer be used, so the person starts from the tag. */
  | { ok: false; error: string; tapAgain: boolean };

const TAP_IS_OVER = new Set(["TAP_WINDOW_CLOSED", "TAG_NOT_THIS_ITEM", "TAP_CODE_INVALID"]);

const TAP_OVER = "This works for ten minutes after a tap, on the phone that tapped. Tap the item's tag again.";

/** The server's answer in words, and whether a new tap is needed. */
function refusal(e: unknown): { error: string; tapAgain: boolean } {
  if (!(e instanceof Error) || e.name !== "OwnerActionsApiError") {
    // No answer at all. It may have arrived: never "nothing was sent".
    return { error: "We didn't get an answer, so your request may or may not have been sent. Check the item's page in a moment.", tapAgain: true };
  }
  const code = e.message;
  if (TAP_IS_OVER.has(code)) {
    return { error: TAP_OVER, tapAgain: true };
  }
  if (code === "CLEAR_REQUEST_OPEN") return { error: "The brand already has your request. You'll see their answer on the item's page.", tapAgain: false };
  if (code === "ITEM_NOT_REPORTED") return { error: CLEAR_TAP_PROBLEM["not-reported"], tapAgain: false };
  switch ((e as { statusCode?: number }).statusCode ?? 0) {
    case 400:
      return { error: "This couldn't be confirmed. Check that this phone sets its date and time by itself, then try again.", tapAgain: false };
    case 403:
      return { error: "Only the account that holds this item can do this.", tapAgain: false };
    case 429:
      return { error: "That was a lot of tries. Please wait a while, then try again.", tapAgain: false };
    default:
      return { error: "We couldn't finish this just now. Check the item's page in a moment, then try again.", tapAgain: true };
  }
}

/**
 * Sign, then send. Nothing is sent without a signature in hand, and nobody is
 * asked to unlock the phone for a tap the server would not take any more.
 */
export async function performClearRequest(input: ClearRequestInput, steps: ClearRequestSteps): Promise<ClearRequestOutcome> {
  if (!stillFresh(input.tap, steps.now())) return { ok: false, error: TAP_OVER, tapAgain: true };
  steps.onPhase("signing");
  const timestamp = steps.now();
  let signature: string;
  try {
    const message = clearRequestMessage(input.tokenId, input.reason, timestamp);
    signature = await steps.sign(input.owner, message, input.prompt, input.account, steps.stillWanted);
  } catch (e) {
    return { ok: false, error: friendlyError(e), tapAgain: false };
  }
  if (typeof signature !== "string" || !signature) return { ok: false, error: GENERIC_ERROR, tapAgain: false };
  steps.onPhase("submitting");
  try {
    const { picc, cmac, device } = input.tap;
    const view = await steps.submit({
      tokenId: input.tokenId,
      reason: input.reason,
      owner: input.owner,
      signature,
      timestamp,
      picc,
      cmac,
      device,
    });
    return { ok: true, view };
  } catch (e) {
    return { ok: false, ...refusal(e) };
  }
}

/** What a reported item's page says, and whether it offers to ask. */
export interface ReportedNotice {
  text: string;
  canAsk: boolean;
}

const day = (iso: string | null): string => (iso === null ? "" : ` on ${new Date(iso).toLocaleDateString()}`);

/**
 * For the holder of a REPORTED item only; null for every other state. When it
 * is not known how the last request stands, nothing is offered: the page
 * would not know whether one is already waiting.
 */
export function reportedNotice(
  stateCode: number,
  isOwner: boolean,
  request: ClearRequestView | null | undefined,
): ReportedNotice | null {
  if (!isOwner || stateCode !== STATE.FLAGGED) return null;
  const reported = "This item is reported. Only the brand can clear that.";
  if (request === undefined) return { text: reported, canAsk: false };
  if (request === null) return { text: reported, canAsk: true };
  switch (request.status) {
    case "open":
      return { text: `You asked the brand to clear the report${day(request.createdAt)}. They haven't answered yet.`, canAsk: false };
    case "declined":
      return { text: `The brand declined your request${day(request.decidedAt)}, so the item stays reported. You can ask them why, or ask again here.`, canAsk: true };
    default:
      // Cleared or closed, and reported again since.
      return { text: reported, canAsk: true };
  }
}

/** The latest request in one word, for the item's list of recent actions. */
export function clearRequestLabel(request: ClearRequestView, stateCode: number): string {
  if (request.status === "declined") return "Declined";
  if (request.status === "closed") return "Closed";
  if (request.status === "cleared") return "Cleared";
  // The brand has cleared it when the item is no longer reported, even while
  // the server's own list is a few minutes behind.
  if (stateCode === STATE.RECYCLED) return "Closed";
  const holding: number[] = [STATE.BOUND, STATE.ACTIVATED, STATE.CLAIMED];
  return holding.includes(stateCode) ? "Cleared" : "Waiting";
}
