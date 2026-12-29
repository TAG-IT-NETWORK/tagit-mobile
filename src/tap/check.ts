import type { SunData } from "../types/nfc";
import {
  afterRetry,
  bareTap,
  listingOf,
  outcomeFromAppCheck,
  outcomeFromRecord,
  outcomeFromShopperServer,
  type Listing,
  type TapOutcome,
} from "./outcome";

/**
 * One check, start to finish (TAP-T11). No React; the network and the clock
 * are handed in, so the time limit and the retry are unit-tested.
 *
 *   - every request has {@link CHECK_TIMEOUT_MS} to answer;
 *   - a try that got no usable answer (time ran out, the network failed, or
 *     the server said it could not finish) is made ONCE more, never twice;
 *   - nothing here throws: the worst result is "we couldn't finish the check".
 */

export const CHECK_TIMEOUT_MS = 8_000;
const BASE_SEPOLIA = 84532;

export interface CheckDeps {
  fetch: typeof fetch;
  /** https://verify.tagit.network */
  verifierUrl: string;
  /** https://api.tagit.network */
  apiUrl: string;
  /** The app-tier key header for the app's own check route. */
  appHeaders: Record<string, string>;
  /**
   * This phone's value (src/after-sale/device.ts): which phone opened the
   * link, so the brand's own pages can open on it and on no other. Null or
   * absent: the tap is checked all the same.
   */
  device?: string | null;
  timeoutMs?: number;
  /** Told when a second try starts, so the screen can say it is still checking. */
  onRetry?: () => void;
}

type Got = { status: number; body: unknown } | null;

/** One request with a time limit. Null for "no answer": timed out, or failed. */
async function ask(deps: CheckDeps, url: string, init: RequestInit = {}): Promise<Got> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? CHECK_TIMEOUT_MS);
  try {
    const res = await deps.fetch(url, { ...init, signal: controller.signal });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // Not JSON: the status alone decides.
    }
    return { status: res.status, body };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const hex = (value: string) => (value.startsWith("0x") ? value : `0x${value}`);

/** One try of the check for this tag. */
async function tryOnce(sun: SunData, deps: CheckDeps): Promise<TapOutcome | null> {
  if (sun.format === "encrypted") {
    const got = await ask(
      deps,
      `${deps.verifierUrl}/api/verify?picc=${encodeURIComponent(sun.picc)}&cmac=${encodeURIComponent(sun.cmac)}`,
      {
        headers: {
          Accept: "application/json",
          ...(deps.device ? { "x-tagit-app-device": deps.device } : {}),
        },
      },
    );
    return got === null ? null : outcomeFromShopperServer(got.status, got.body);
  }
  // A tag that shows its id in the clear: the app's own check route.
  const got = await ask(deps, `${deps.apiUrl}/api/v1/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...deps.appHeaders },
    body: JSON.stringify({
      tokenId: sun.tokenId,
      nfcPayload: { uid: hex(sun.uid), cmac: hex(sun.cmac), counter: sun.ctr ? parseInt(sun.ctr, 16) || 0 : 0 },
    }),
  });
  return got === null ? null : outcomeFromAppCheck(got.status, got.body);
}

const unfinished = (outcome: TapOutcome | null): boolean =>
  outcome === null || (outcome.kind === "tap" && outcome.state === "ourSide");

/** Check a tag that was just read. Never throws. */
export async function checkTag(sun: SunData, deps: CheckDeps): Promise<TapOutcome> {
  if (!sun.cmac || (sun.format === "encrypted" ? !sun.picc : !sun.uid)) {
    return bareTap("linkIncomplete");
  }
  try {
    const first = await tryOnce(sun, deps);
    if (!unfinished(first)) return first as TapOutcome;
    deps.onRetry?.();
    const second = await tryOnce(sun, deps);
    if (second === null) return bareTap("ourSide");
    return afterRetry(second);
  } catch {
    return bareTap("ourSide");
  }
}

function recordUrl(deps: CheckDeps, record: string): string {
  return `${deps.apiUrl}/api/v1/assets/${encodeURIComponent(record)}?chainId=${BASE_SEPOLIA}`;
}

/**
 * What the brand's record says about an item number, with no tag involved
 * (the developer demo). One retry, like a check. Never throws.
 */
export async function lookUpRecord(record: string, deps: CheckDeps): Promise<TapOutcome> {
  if (!/^[1-9]\d{0,29}$/.test(record)) return outcomeFromRecord(404, null);
  try {
    let got = await ask(deps, recordUrl(deps, record), { headers: { Accept: "application/json" } });
    if (got === null || got.status >= 500) {
      deps.onRetry?.();
      got = await ask(deps, recordUrl(deps, record), { headers: { Accept: "application/json" } });
    }
    return got === null ? outcomeFromRecord(0, null) : outcomeFromRecord(got.status, got.body);
  } catch {
    return outcomeFromRecord(0, null);
  }
}

/**
 * Whether an item is for sale, and at what price. Asked AFTER the result is
 * on screen and only for an item that passed. "unknown" on any failure: the
 * result stands without a price.
 */
export async function loadListing(record: string, deps: CheckDeps): Promise<Listing> {
  if (!/^[1-9]\d{0,29}$/.test(record)) return { kind: "unknown" };
  try {
    const got = await ask(deps, recordUrl(deps, record), { headers: { Accept: "application/json" } });
    if (got === null || got.status !== 200) return { kind: "unknown" };
    return listingOf(got.body);
  } catch {
    return { kind: "unknown" };
  }
}

/** Where "Buy now" goes: the item's page on the shopper site, which holds the checkout. */
export function checkoutUrl(verifierUrl: string, record: string): string | null {
  if (!/^[1-9]\d{0,29}$/.test(record)) return null;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(verifierUrl)) return null;
  return `${verifierUrl}/asset/${record}`;
}
