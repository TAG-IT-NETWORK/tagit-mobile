import { brandAddress } from "./link";

/**
 * The app's two questions about a brand's own pages (tagit-services
 * /api/v1/app/after-sale; SEC-RESET-002 section 11, flow A). No React; the
 * network is handed in, so every answer is unit-tested. Nothing here throws.
 *
 * Both send the raw tap, the item and this phone's value. The server checks
 * all of it itself: the tag's code, that it is the newest tap, opened by this
 * phone, in the last ten minutes, and that the item is released or owned.
 * This phone decides nothing except, at the very end, whether the address
 * that came back is one it will open (link.ts).
 */

export type BrandPage = "return" | "warranty" | "repair" | "shop";
/** In the order the buttons show. */
export const BRAND_PAGES: readonly BrandPage[] = ["return", "warranty", "repair", "shop"];

/** A tap this phone just made, as the server wants it back. */
export interface RawTap {
  record: string;
  picc: string;
  cmac: string;
  /** This phone's value (device.ts). */
  device: string;
}

export interface AfterSaleDeps {
  fetch: typeof fetch;
  /** https://api.tagit.network */
  apiUrl: string;
  /** The app-tier key header. */
  appHeaders: Record<string, string>;
  timeoutMs?: number;
}

export const AFTER_SALE_TIMEOUT_MS = 8_000;

async function post(
  deps: AfterSaleDeps,
  path: string,
  body: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? AFTER_SALE_TIMEOUT_MS);
  try {
    const res = await deps.fetch(`${deps.apiUrl}/api/v1/app/after-sale/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...deps.appHeaders },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const answer: unknown = await res.json().catch(() => null);
    return {
      status: res.status,
      body: typeof answer === "object" && answer !== null ? (answer as Record<string, unknown>) : {},
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const sent = (tap: RawTap) => ({
  picc: tap.picc,
  cmac: tap.cmac,
  tokenId: tap.record,
  device: tap.device,
});

/** Which pages the item's brand offers. Any doubt is none: the result stands without buttons. */
export async function fetchBrandPages(tap: RawTap, deps: AfterSaleDeps): Promise<BrandPage[]> {
  const got = await post(deps, "offered", sent(tap));
  if (got === null || got.status !== 200) return [];
  const { actions, shop } = got.body;
  const named: unknown[] = Array.isArray(actions) ? actions : [];
  return BRAND_PAGES.filter((page) => (page === "shop" ? shop === true : named.includes(page)));
}

export type OpenAnswer =
  /** An address on the brand's own list, ready to open. */
  | { kind: "go"; url: string }
  /** Too long ago, a newer tap, or another phone. */
  | { kind: "tap-again" }
  /** The brand has no such page, or the item is not one it can be opened for. */
  | { kind: "not-offered" }
  | { kind: "too-many" }
  | { kind: "later" };

/** Ask for one page's address. Only ever called when a button is pressed. */
export async function askForBrandPage(tap: RawTap, page: BrandPage, deps: AfterSaleDeps): Promise<OpenAnswer> {
  const got = await post(deps, "open", { ...sent(tap), action: page });
  if (got === null) return { kind: "later" };
  if (got.status === 200) {
    const url = brandAddress(got.body.url, got.body.domains);
    return url === null ? { kind: "later" } : { kind: "go", url };
  }
  if (got.status === 429) return { kind: "too-many" };
  if (got.body.error === "TAP_WINDOW_CLOSED" || got.body.error === "TAG_NOT_THIS_ITEM") {
    return { kind: "tap-again" };
  }
  if (got.body.error === "AFTER_SALE_NOT_OFFERED" || got.body.error === "ITEM_NOT_VERIFIED") {
    return { kind: "not-offered" };
  }
  return { kind: "later" };
}
