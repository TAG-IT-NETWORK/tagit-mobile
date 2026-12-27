/**
 * Signing with the email account (SEC-RESET-002 section 13, flow B).
 *
 * While a person is signed in, the session file (./session, the only file
 * that talks to the sign-in provider) hands this module one thing: a way to
 * ask the provider for a signature by that person's account. This module
 * keeps it to itself and lets it be used for one kind of text only, a TAG IT
 * owner-action message, by one caller: the app's one door for signing a
 * message, in src/wallet. That door asks the phone to unlock first.
 * The import rules in CI and in ./__tests__/fence.test.ts keep it that way.
 *
 * The rules here, each with a test:
 *   - text that is not an owner-action message is refused before the
 *     provider is asked for anything;
 *   - with nobody signed in, or signed in as a different account, nothing is
 *     signed;
 *   - what comes back must be a signature that this very account made over
 *     this very text. Anything else is thrown away;
 *   - a signature that arrives after the person signed out, or after
 *     another account signed in, is thrown away;
 *   - the provider gets a bounded time to answer. After that the request is
 *     given up, and an answer that comes later is never handed out.
 *
 * No React, no provider code, no request of its own, and nothing is stored.
 * This module cannot send or transfer anything: it can only return a
 * signature over an owner-action message.
 */
import { getAddress, recoverMessageAddress, type Address, type Hex } from "viem";
import { isOwnerActionMessage } from "../owner-actions/message";

/** Asks the sign-in provider for a signature over this text by the signed-in account. */
export type PersonalSign = (text: string) => Promise<unknown>;

interface Offer {
  address: Address;
  personalSign: PersonalSign;
}

/** The signed-in account's signing handle. Never exported, never stored. */
let current: Offer | null = null;

/** Counts sign-outs, so a signature asked for before one is not handed out after it. */
let signOuts = 0;

/** How long the provider may take to answer before the request is given up. */
export const PROVIDER_WAIT_MS = 60_000;

/**
 * Nobody is signed in, the session is still loading, or the signed-in
 * account is not the one asked for.
 */
export class EmailAccountNotReadyError extends Error {
  constructor() {
    super("Your email account isn't ready on this phone. Try again in a moment, or sign in again from Profile. Nothing was changed.");
    this.name = "EmailAccountNotReadyError";
  }
}

/** The text is not an owner-action message. The provider is not asked. */
export class NotAnOwnerActionError extends Error {
  constructor() {
    super("This can't be confirmed from here. Nothing was changed.");
    this.name = "NotAnOwnerActionError";
  }
}

/** The provider failed, or what it gave back is not this account's signature over this text. */
export class EmailSignatureError extends Error {
  constructor() {
    super("We couldn't confirm this with your email account. Nothing was changed. Please try again.");
    this.name = "EmailSignatureError";
  }
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** 65 bytes, as hex: what a signature by an account looks like. */
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;

/**
 * Called by the session file, and by nothing else, while a person is signed
 * in. Returns the function that takes this offer back. An address that is
 * not an address is not accepted.
 */
export function offerEmailSigner(address: string, personalSign: PersonalSign): () => void {
  let checked: Address;
  try {
    checked = getAddress(address);
  } catch {
    return () => undefined;
  }
  const offer: Offer = { address: checked, personalSign };
  current = offer;
  return () => {
    if (current === offer) current = null;
  };
}

/** Sign-out: the handle leaves at once, whoever offered it. */
export function withdrawEmailSigner(): void {
  current = null;
  signOuts += 1;
}

/** The provider's answer, or a refusal once it has taken too long. */
function answerInTime(asked: Promise<unknown>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const tooLong = setTimeout(() => reject(new EmailSignatureError()), PROVIDER_WAIT_MS);
    asked.then(
      (answer) => {
        clearTimeout(tooLong);
        resolve(answer);
      },
      (error) => {
        clearTimeout(tooLong);
        reject(error);
      },
    );
  });
}

/** The account that can sign right now, or null when nobody is signed in. */
export function emailSignerAddress(): Address | null {
  return current === null ? null : current.address;
}

/**
 * A signature over an owner-action message by the signed-in email account,
 * which must be `expected`. Called by the signing door in src/wallet only, after
 * its own checks and the phone unlock.
 */
export async function signWithEmailAccount(expected: Address, message: string): Promise<Hex> {
  if (!isOwnerActionMessage(message)) throw new NotAnOwnerActionError();
  const offer = current;
  if (offer === null || !same(offer.address, expected)) throw new EmailAccountNotReadyError();
  const signOutsBefore = signOuts;

  let answer: unknown;
  try {
    answer = await answerInTime(offer.personalSign(message));
  } catch {
    // The provider's own words are not shown to the person.
    throw new EmailSignatureError();
  }
  if (typeof answer !== "string" || !SIGNATURE.test(answer)) throw new EmailSignatureError();
  const signature = answer as Hex;

  let signer: Address;
  try {
    signer = await recoverMessageAddress({ message, signature });
  } catch {
    throw new EmailSignatureError();
  }
  if (!same(signer, offer.address)) throw new EmailSignatureError();

  // Signed out, or signed in as someone else, while the provider was answering.
  // The same account offered again (the session file does that when the
  // provider refreshes its own record) is still the same account.
  const now = current;
  if (signOuts !== signOutsBefore || now === null || !same(now.address, offer.address)) throw new EmailAccountNotReadyError();
  return signature;
}
