/**
 * Email account: the rules that need no network and no native module, so they
 * can be tested on their own (SEC-RESET-002 section 13, flow A).
 *
 * Nothing in this file signs, sends or stores anything.
 */
import { getAddress, type Address } from "viem";

/** One code request per 30 seconds: nobody floods an inbox from this app. */
export const RESEND_WAIT_MS = 30_000;

/** The form the sign-in provider files an email under: trimmed, lower case. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** A cheap shape check before anything is sent. The provider decides the rest. */
export function isEmail(value: string): boolean {
  return value.length <= 254 && EMAIL.test(value);
}

/** The code the provider emails: six digits. */
export function isCode(value: string): boolean {
  return /^[0-9]{6}$/.test(value);
}

/** How long until a new code may be asked for. 0 = now. */
export function waitLeftMs(lastSentAt: number | null, now: number): number {
  if (lastSentAt === null) return 0;
  return Math.max(0, lastSentAt + RESEND_WAIT_MS - now);
}

/**
 * The part of the provider's user record this app reads. Kept structural, so
 * these readers do not depend on the provider's package and can be tested
 * with plain objects.
 */
export interface SessionUser {
  linked_accounts?: ReadonlyArray<Record<string, unknown>> | null;
}

/** The email the person signed in with, for display. Null when there is none. */
export function sessionEmail(user: SessionUser | null | undefined): string | null {
  for (const account of user?.linked_accounts ?? []) {
    if (account.type === "email" && typeof account.address === "string" && account.address) {
      return account.address;
    }
  }
  return null;
}

/**
 * The address of the email account: the account the provider made for this
 * person, the one the tap page registers a bought item to. A person can have
 * more than one; the first one made (lowest index) is the account, as on the
 * tap page. Null when the session has none yet, or when what it carries is
 * not an address.
 */
export function sessionAddress(user: SessionUser | null | undefined): Address | null {
  let best: { index: number; address: string } | null = null;
  for (const account of user?.linked_accounts ?? []) {
    if (account.type !== "wallet") continue;
    if (account.wallet_client_type !== "privy") continue;
    if (account.chain_type !== "ethereum") continue;
    if (typeof account.address !== "string") continue;
    const index = typeof account.wallet_index === "number" ? account.wallet_index : Number.MAX_SAFE_INTEGER;
    if (best === null || index < best.index) best = { index, address: account.address };
  }
  if (best === null) return null;
  try {
    return getAddress(best.address);
  } catch {
    return null;
  }
}
