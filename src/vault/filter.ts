/**
 * Pure client-side search/filter over the owned-assets list. The backend has
 * no search/filter query params and a vault holds tens of assets at most, so
 * filtering happens on-device against the already-fetched list.
 */
import { LIFECYCLE_STATES, type LifecycleState } from "../config/constants";
import type { AssetSummary } from "./types";

export type StateFilter = LifecycleState | "ALL";

/** NFC-normalize + lowercase so decomposed metadata matches keyboard input. */
function norm(s: string): string {
  return s.normalize("NFC").toLowerCase();
}

/**
 * Case-insensitive match on the title the card actually displays (name, or
 * the "Item 47" fallback for unnamed items) or the record number. A leading "#"
 * targets the token id only ("#43"); a bare query matches either ("43",
 * "rolex").
 */
export function matchesQuery(asset: AssetSummary, query: string): boolean {
  const q = norm(query.trim());
  if (!q) return true;
  if (q.startsWith("#")) {
    const idQuery = q.slice(1);
    return idQuery.length > 0 && asset.tokenId.toLowerCase().includes(idQuery);
  }
  if (asset.tokenId.toLowerCase().includes(q)) return true;
  // Same fallback AssetCard renders — users search what they see.
  return norm(asset.name ?? `Item ${asset.tokenId}`).includes(q);
}

/**
 * A recycled item is retired for good. It stays its owner's on record (the
 * token is not burned), but it leaves the everyday list: "All" shows the
 * items still in use, and the Retired chip shows the rest.
 */
export function isRetired(asset: Pick<AssetSummary, "lifecycleState">): boolean {
  return asset.lifecycleState === "RECYCLED";
}

/** The items still in use: everything but the retired ones. */
export function inUse<T extends Pick<AssetSummary, "lifecycleState">>(assets: T[]): T[] {
  return assets.filter((a) => !isRetired(a));
}

/** True when the asset's lifecycle state passes the chip filter. "All" leaves retired items out. */
export function matchesState(asset: AssetSummary, filter: StateFilter): boolean {
  return filter === "ALL" ? !isRetired(asset) : asset.lifecycleState === filter;
}

/** Apply both the free-text query and the state chip to the asset list. */
export function filterAssets<T extends AssetSummary>(
  assets: T[],
  query: string,
  state: StateFilter,
): T[] {
  return assets.filter((a) => matchesState(a, state) && matchesQuery(a, query));
}

/**
 * Distinct lifecycle states present in the list, in canonical lifecycle order
 * — drives the filter chips so only states the user actually holds appear.
 */
export function availableStates(assets: AssetSummary[]): LifecycleState[] {
  const present = new Set(assets.map((a) => a.lifecycleState));
  return LIFECYCLE_STATES.filter((s) => present.has(s));
}
