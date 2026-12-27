/**
 * One owner action from start to end: build the message, have the holder's
 * account sign it, send it. Plain functions, no React, so the order can be
 * tested: nothing is sent unless a signature came back, and a refusal or a
 * cancel at the signing step ends the action there.
 *
 * The signer and the sender are passed in by ./hooks (the real ones) and by
 * the tests (stand-ins). Which account signs is part of the input: "phone"
 * for the key made on this phone, "email" for the email account
 * (SEC-RESET-002 section 13, flow B). The message is the same for both.
 */
import type { Address } from "viem";
import type { AccountKind } from "../account/accounts";
import type { OwnerActionView, SubmitOwnerActionRequest } from "./api";
import { ownerActionMessage, type OwnerActionKind, type OwnerActionParams } from "./message";

export interface OwnerActionInput {
  tokenId: string;
  action: OwnerActionKind;
  params: OwnerActionParams;
  /** The address of the account that holds the item and signs. */
  owner: Address;
  /** Which of the person's accounts that address is. */
  account: AccountKind;
  /** Shown on the phone's unlock prompt. */
  prompt: string;
}

export interface OwnerActionSteps {
  sign: (owner: Address, message: string, prompt: string, account: AccountKind, stillWanted: () => boolean) => Promise<string>;
  submit: (request: SubmitOwnerActionRequest) => Promise<OwnerActionView>;
  now: () => number;
  /** False once the person has left the confirm screen. Asked by the signer before the phone's prompt. */
  stillWanted: () => boolean;
  onPhase: (phase: "signing" | "submitting") => void;
}

export type OwnerActionOutcome = { ok: true; view: OwnerActionView } | { ok: false; error: string };

// Errors from the signing door carry words written for the person. API
// validation and ownership errors are plain English from the server. Anything
// else, the sign-in provider's own errors included, is replaced with one
// general line so nothing internal reaches the screen.
const FRIENDLY = new Set([
  "NoWalletError",
  "KeyInvalidatedError",
  "KeyMismatchError",
  "UnscopedMessageError",
  "UnknownAccountError",
  "ItemNotHeldError",
  "HolderCheckFailedError",
  "UnlockCancelledError",
  "NoScreenLockError",
  "UnlockFailedError",
  "ConfirmationOpenError",
  "NoLongerWantedError",
  "EmailAccountNotReadyError",
  "EmailSignatureError",
  "NotAnOwnerActionError",
]);

export const GENERIC_ERROR = "Could not confirm the action. Please try again.";

export function friendlyError(e: unknown): string {
  if (e instanceof Error && FRIENDLY.has(e.name)) return e.message;
  if (e instanceof Error && e.name === "OwnerActionsApiError") {
    const status = (e as { statusCode?: number }).statusCode ?? 0;
    if (status === 403) return "Only the account that holds this item can do this.";
    if (status === 429) return "Too many actions in a minute — please wait and try again.";
    if (status === 400 || status === 404) return e.message;
    return "The network is busy right now — please try again in a moment.";
  }
  return GENERIC_ERROR;
}

/**
 * Sign, then send. The send happens only with a signature in hand: when the
 * signing step refuses, fails or is cancelled, the action stops and nothing
 * reaches the server.
 */
export async function performOwnerAction(input: OwnerActionInput, steps: OwnerActionSteps): Promise<OwnerActionOutcome> {
  steps.onPhase("signing");
  const timestamp = steps.now();
  const message = ownerActionMessage(input.tokenId, input.action, input.params, timestamp);
  let signature: string;
  try {
    signature = await steps.sign(input.owner, message, input.prompt, input.account, steps.stillWanted);
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
  if (typeof signature !== "string" || !signature) return { ok: false, error: GENERIC_ERROR };
  steps.onPhase("submitting");
  try {
    const view = await steps.submit({
      tokenId: input.tokenId,
      action: input.action,
      params: input.params,
      owner: input.owner,
      signature,
      timestamp,
    });
    return { ok: true, view };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
