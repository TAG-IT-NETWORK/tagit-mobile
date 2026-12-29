/**
 * The last look at a brand's address before this phone opens it (PURE,
 * unit-tested; SEC-RESET-002 section 11, flow A step 4).
 *
 * The server only ever sends an address the brand has saved, held to the
 * brand's own list of web domains, and sends that list with it. This phone
 * checks the two against each other again: https, no user name, password or
 * port, and a host that is on the list or a name under it. Anything else is
 * not opened, whatever sent it.
 *
 * Read with a pattern and not with `URL`: the app's JavaScript engine has no
 * full version of it (`hostname` throws). The pattern is strict on purpose.
 * The host ends at the first "/", "?" or "#", and may hold nothing but a
 * plain lower-case name, so "https://brand.example@evil.example/" and a
 * backslash, which some browsers read as "/", have no way through.
 */

export const MAX_ADDRESS = 700;

const NAME = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const HOST = new RegExp(`^(?:${NAME}\\.)+[a-z]{2,63}$`);

/** Spaces, control characters, a backslash, and anything outside plain ASCII. */
const NOT_IN_AN_ADDRESS = /[^\x21-\x5b\x5d-\x7e]/;

export function brandAddress(raw: unknown, domains: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_ADDRESS) return null;
  if (NOT_IN_AN_ADDRESS.test(raw) || !raw.startsWith("https://")) return null;
  const host = raw.slice("https://".length).split(/[/?#]/, 1)[0] ?? "";
  if (!HOST.test(host)) return null;
  if (!Array.isArray(domains)) return null;
  const onList = domains.some(
    (d) => typeof d === "string" && HOST.test(d) && (host === d || host.endsWith(`.${d}`)),
  );
  return onList ? raw : null;
}
