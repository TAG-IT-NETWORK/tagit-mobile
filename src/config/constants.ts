/** Lifecycle states matching TAGITCore.sol and tagit-services verify.ts */
export const LIFECYCLE_STATES = [
  "NONE",
  "MINTED",
  "BOUND",
  "ACTIVATED",
  "CLAIMED",
  "FLAGGED",
  "RECYCLED",
] as const;

export type LifecycleState = (typeof LIFECYCLE_STATES)[number];

/** Display names for lifecycle states */
export const STATE_DISPLAY_NAMES: Record<string, string> = {
  // The shopper's words, the same as the check result (src/tap/view.ts
  // REGISTRY_STATE_WORDS); the enum names stay in code only.
  NONE: "Not registered",
  MINTED: "Registered",
  BOUND: "Tag attached",
  ACTIVATED: "Released for sale",
  CLAIMED: "Owned",
  FLAGGED: "Reported",
  RECYCLED: "Retired",
  UNKNOWN: "Unknown",
};

/**
 * Colors per lifecycle state, from the shopper page's palette (see
 * src/theme/colors.ts): text colours that pass AA on white and on their tint.
 */
export const STATE_COLORS: Record<string, string> = {
  NONE: "#4A5363",      // muted
  MINTED: "#0B63BE",    // brand blue (link)
  BOUND: "#0A5FB5",     // brand blue, stronger
  ACTIVATED: "#0B7A45", // ok green
  CLAIMED: "#2F3745",   // body ink: owned is neutral, as on the web
  FLAGGED: "#A3231B",   // bad red
  RECYCLED: "#4A5363",  // muted
  UNKNOWN: "#4A5363",
};

/** Shorten an address for display: 0x1234...abcd */
export function shortenAddress(addr: string): string {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

/** Shorten a hash for display */
export function shortenHash(hash: string): string {
  if (hash.length < 16) return hash;
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

/** Format a Unix timestamp for display */
export function formatTimestamp(ts: number): string {
  if (ts === 0) return "N/A";
  return new Date(ts * 1000).toLocaleString();
}
