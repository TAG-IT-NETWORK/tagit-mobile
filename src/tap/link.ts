import type { SunData } from "../types/nfc";

/**
 * A tap link that opened the app (TAP-T12). PURE: unit-tested.
 *
 * When the app is installed, the phone hands it the address a tag wrote
 * instead of opening the browser. That address comes from outside the app,
 * so it is read as strictly as anything a stranger could type:
 *
 *   - https only, on one of OUR hosts, with no port, user name or password;
 *   - only the two tap paths: /sun, and /01/… (the product-code form);
 *   - exactly the tag's two values, in the shapes a tag writes them: `picc`
 *     (32 hex characters) and `cmac` (16 hex characters).
 *
 * Anything else is not a tap link and is ignored: the app simply opens as it
 * was. A link that passes only ever STARTS A CHECK and shows its result. It
 * cannot buy, transfer, sign or change anything.
 */

/** The hosts whose tap links belong to this app. Keep in step with app.json. */
export const TAP_LINK_HOSTS: readonly string[] = ["verify.tagit.network"];

const PICC_RE = /^[0-9A-Fa-f]{32}$/;
const CMAC_RE = /^[0-9A-Fa-f]{16}$/;
/** /01/<product code>/21/<serial>, the only form of the /01 path a tag carries. */
const GS1_PATH_RE = /^\/01\/\d{8,14}\/21\/[A-Za-z0-9._\-]{1,40}\/?$/;

/** One value for a key, or null when it is missing or given more than once. */
function single(params: URLSearchParams, key: string): string | null {
  const all = params.getAll(key);
  return all.length === 1 ? (all[0] as string) : null;
}

export function parseTapLink(raw: unknown): SunData | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 600) return null;
  // No hidden characters, spaces or back-slashes anywhere in the address.
  if (/[\s\\]/.test(raw) || /[^\x21-\x7e]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "" || url.port !== "") return null;
  if (!TAP_LINK_HOSTS.includes(url.hostname.toLowerCase())) return null;
  // The address must really start with the host we read: nothing sits between.
  if (!raw.toLowerCase().startsWith(`https://${url.hostname.toLowerCase()}/`)) return null;
  if (url.hash !== "") return null;

  const path = url.pathname;
  if (path !== "/sun" && !GS1_PATH_RE.test(path)) return null;

  const params = url.searchParams;
  const keys = [...params.keys()];
  if (keys.length !== 2) return null;
  const picc = single(params, "picc");
  const cmac = single(params, "cmac");
  if (picc === null || cmac === null) return null;
  if (!PICC_RE.test(picc) || !CMAC_RE.test(cmac)) return null;

  return {
    uid: "",
    picc: picc.toUpperCase(),
    ctr: "",
    cmac: cmac.toUpperCase(),
    tokenId: 0,
    rawUrl: `https://${url.hostname.toLowerCase()}${path}?picc=${picc.toUpperCase()}&cmac=${cmac.toUpperCase()}`,
    format: "encrypted",
  };
}

/**
 * Decides which incoming addresses start a check, once each.
 *
 * The phone can hand the same address over twice (as the one the app was
 * opened with, and again as an event). A tap link is one-time: checking it
 * twice would show "this check has expired" for a real product. So an
 * address that was just handled is not handled again.
 */
export function createTapLinkGate(): (raw: unknown) => SunData | null {
  let last: string | null = null;
  return (raw) => {
    const sun = parseTapLink(raw);
    if (sun === null) return null;
    if (sun.rawUrl === last) return null;
    last = sun.rawUrl;
    return sun;
  };
}
