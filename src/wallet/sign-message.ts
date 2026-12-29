/**
 * Owner-action message signer — the ONE door for signing a plain message
 * (EIP-191 personal_sign), for either of a person's two accounts:
 *
 *   - "phone": the key made on this phone. This is the ONLY module that signs
 *     a plain message with the device key. Lives in src/wallet/ because it
 *     touches `getSigningKey` (CI import fence; docs/SEC_TRANSFER_STRIDE.md).
 *   - "email": the account that belongs to the email the person signs in
 *     with (SEC-RESET-002 section 13, flow B). Its key is not on the phone:
 *     the sign-in provider signs, and this module is the only caller of the
 *     one function that can ask it to (src/account/signing).
 *
 * One refusal comes first, for both accounts, before any key or provider is
 * touched: the text must be a TAG IT owner-action message
 * (isOwnerActionMessage) — this path cannot be repurposed to sign permits,
 * login challenges or typed data a hostile screen might feed it.
 *
 * Phone account (unchanged): the key must own `expectedSigner` (the address
 * the screen showed). Reading the key triggers the OS biometric / passcode
 * prompt — that prompt IS the "passcode" gate for destructive actions such as
 * recycle.
 *
 * Email account, in this order, each step refusing on its own:
 *   1. one confirmation at a time: while one is open, a second is refused,
 *      so a phone prompt always belongs to exactly one request;
 *   2. the signed-in account must be `expectedSigner`;
 *   3. the registry must name that account as the holder of the item the
 *      message is about. The item is read from the message itself, so the
 *      check follows what is signed and not what a screen says;
 *   4. the request must still be wanted (the person has not left the screen);
 *   5. the phone must unlock (./unlock). No unlock, no signature. Cancel, no
 *      signature. It is asked before every signature, and the prompt's words
 *      are built here from the message, so it names what is signed;
 *   6. the provider signs, and the signature must be that account's over
 *      this exact text (src/account/signing).
 * The server checks the holder and the signature again.
 *
 * Nothing here sends or transfers an item: the email account can only sign
 * the five owner actions and the request to clear a report, which changes
 * nothing by itself (SEC-RESET-002 section 11, flow B).
 */
import { privateKeyToAccount } from "viem/accounts";
import type { Address, Hex } from "viem";
import { getSigningKey } from "./embedded";
import { KeyMismatchError } from "./signer";
import { confirmPhoneUnlock } from "./unlock";
import { emailSignerAddress, signWithEmailAccount, EmailAccountNotReadyError } from "../account/signing";
import { promptForMessage } from "../owner-actions/copy";
import { isOwnerActionMessage, ownerActionTokenId } from "../owner-actions/message";
import { readOnChainAsset } from "../vault/useOnChainOwner";

/** Which of the person's accounts signs. */
export type SigningAccount = "phone" | "email";

export class UnscopedMessageError extends Error {
  constructor() {
    super("Refusing to sign: not a TAG IT owner-action message.");
    this.name = "UnscopedMessageError";
  }
}

/** Neither "phone" nor "email": refused, never guessed. */
export class UnknownAccountError extends Error {
  constructor() {
    super("This can't be confirmed from here. Nothing was changed.");
    this.name = "UnknownAccountError";
  }
}

/** The registry names someone else as the holder of this item. */
export class ItemNotHeldError extends Error {
  constructor() {
    super("Your email account doesn't hold this item, so nothing was changed.");
    this.name = "ItemNotHeldError";
  }
}

/** The holder could not be read. Not knowing is a refusal. */
export class HolderCheckFailedError extends Error {
  constructor() {
    super("We couldn't check who holds this item right now, so nothing was changed. Please try again.");
    this.name = "HolderCheckFailedError";
  }
}

/** A confirmation with the email account is already open. */
export class ConfirmationOpenError extends Error {
  constructor() {
    super("Another confirmation is still open on this phone. Finish or cancel it, then try again. Nothing was changed.");
    this.name = "ConfirmationOpenError";
  }
}

/** The person left before the phone was asked: the request is dropped. */
export class NoLongerWantedError extends Error {
  constructor() {
    super("You left before confirming, so nothing was changed.");
    this.name = "NoLongerWantedError";
  }
}

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** True from the first check of an email-account request until its signature or refusal. */
let emailConfirmationOpen = false;

async function signAsEmailAccount(expectedSigner: Address, message: string, stillWanted: () => boolean): Promise<Hex> {
  if (emailConfirmationOpen) throw new ConfirmationOpenError();
  emailConfirmationOpen = true;
  try {
    const signedIn = emailSignerAddress();
    if (signedIn === null || !sameAddress(signedIn, expectedSigner)) throw new EmailAccountNotReadyError();

    const tokenId = ownerActionTokenId(message);
    const prompt = promptForMessage(message);
    if (tokenId === null || prompt === null) throw new UnscopedMessageError();
    let holder: Address;
    try {
      holder = (await readOnChainAsset(tokenId)).owner;
    } catch {
      throw new HolderCheckFailedError();
    }
    if (typeof holder !== "string" || !sameAddress(holder, signedIn)) throw new ItemNotHeldError();

    if (stillWanted() !== true) throw new NoLongerWantedError();
    await confirmPhoneUnlock(prompt);
    return await signWithEmailAccount(signedIn, message);
  } finally {
    emailConfirmationOpen = false;
  }
}

/**
 * `authPrompt` is shown by the phone key's own prompt. For the email account
 * the prompt's words are built from the message instead. `stillWanted` is
 * asked just before the email account's unlock prompt: when it says no (the
 * person left the confirm screen), nothing is asked and nothing is signed.
 */
export async function signOwnerActionMessage(
  expectedSigner: Address,
  message: string,
  authPrompt: string,
  signAs: SigningAccount = "phone",
  stillWanted: () => boolean = () => true,
): Promise<Hex> {
  if (!isOwnerActionMessage(message)) throw new UnscopedMessageError();
  if (signAs === "email") return signAsEmailAccount(expectedSigner, message, stillWanted);
  if (signAs !== "phone") throw new UnknownAccountError();
  const pk = await getSigningKey(undefined, authPrompt);
  const account = privateKeyToAccount(pk);
  if (account.address.toLowerCase() !== expectedSigner.toLowerCase()) throw new KeyMismatchError();
  return account.signMessage({ message });
}
