/**
 * Phone unlock before a signature by the email account (SEC-RESET-002
 * section 13, flow B).
 *
 * The key made on this phone sits behind the phone's own unlock: reading it
 * shows the Face ID, fingerprint or passcode prompt (./embedded). The email
 * account's key is not on the phone, so nothing would ask. This asks, before
 * every signature by that account. No unlock, no signature. Cancel, no
 * signature. A phone with no screen lock at all cannot confirm anything, so
 * it gets no signature either.
 *
 * Unlike the phone key's prompt, this check is made by the app and is not
 * bound to the key: a residual the threat model names.
 *
 * Called by ./sign-message and by nothing else (CI import rule, and
 * src/account/__tests__/fence.test.ts).
 */
import { authenticateAsync } from "expo-local-authentication";

export type UnlockOutcome = "unlocked" | "cancelled" | "no-screen-lock" | "failed";

const CANCELLED = ["user_cancel", "system_cancel", "app_cancel"];
const NO_SCREEN_LOCK = ["not_enrolled", "passcode_not_set"];

/**
 * What the phone's answer means. Unlocked only when it says so in so many
 * words: `success` is exactly true and no error came with it. Anything else,
 * including an answer this app does not know, is not an unlock.
 */
export function unlockOutcome(answer: unknown): UnlockOutcome {
  if (typeof answer !== "object" || answer === null) return "failed";
  const { success, error } = answer as { success?: unknown; error?: unknown };
  if (success === true && (error === undefined || error === null)) return "unlocked";
  if (success === true) return "failed";
  if (typeof error !== "string") return "failed";
  if (CANCELLED.includes(error)) return "cancelled";
  if (NO_SCREEN_LOCK.includes(error)) return "no-screen-lock";
  return "failed";
}

export class UnlockCancelledError extends Error {
  constructor() {
    super("You cancelled, so nothing was changed.");
    this.name = "UnlockCancelledError";
  }
}

export class NoScreenLockError extends Error {
  constructor() {
    super("Set a screen lock on this phone first (a passcode, Face ID or fingerprint), then try again. Nothing was changed.");
    this.name = "NoScreenLockError";
  }
}

export class UnlockFailedError extends Error {
  constructor() {
    super("This phone couldn't confirm it's you, so nothing was changed. Please try again.");
    this.name = "UnlockFailedError";
  }
}

const DEFAULT_REASON = "Confirm it's you";

/**
 * Shows the phone's own unlock prompt, with the passcode as a way through
 * when there is no Face ID or fingerprint. Returns only after an unlock;
 * every other outcome throws. It is asked every time: nothing is remembered
 * from one signature to the next.
 */
export async function confirmPhoneUnlock(reason: string): Promise<void> {
  let answer: unknown;
  try {
    answer = await authenticateAsync({
      promptMessage: reason.trim() ? reason : DEFAULT_REASON,
      cancelLabel: "Cancel",
      disableDeviceFallback: false,
      requireConfirmation: true,
      // Android: whatever unlocks this phone's screen counts, face unlock
      // included, with the PIN, pattern or password as the way through.
      // "strong" together with that way through does not work on Android 9
      // and 10, so it would lock those phones out.
      biometricsSecurityLevel: "weak",
    });
  } catch {
    throw new UnlockFailedError();
  }
  const outcome = unlockOutcome(answer);
  if (outcome === "unlocked") return;
  if (outcome === "cancelled") throw new UnlockCancelledError();
  if (outcome === "no-screen-lock") throw new NoScreenLockError();
  throw new UnlockFailedError();
}
