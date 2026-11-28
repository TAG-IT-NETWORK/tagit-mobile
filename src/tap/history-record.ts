import type { ScanRecord } from "../types/challenge";
import type { SunData } from "../types/nfc";
import { RECORD_STATES, TAP_STATES } from "./copy";
import { isAuthentic, type TapOutcome } from "./outcome";

const REGISTRY_NAMES = ["NONE", "MINTED", "BOUND", "ACTIVATED", "CLAIMED", "FLAGGED", "RECYCLED"];

/**
 * One line for the check history on this phone (TAP-T11). PURE.
 *
 * It keeps the verdict as it was shown (`headline`, `tone`), so the history
 * reads the same as the result did. Nothing here is sent anywhere.
 */
export function historyRecordOf(
  outcome: TapOutcome,
  sun: SunData | null,
  at: Date,
  elapsedMs: number,
): ScanRecord {
  const copy = outcome.kind === "tap" ? TAP_STATES[outcome.state] : RECORD_STATES[outcome.state];
  const token = outcome.record !== null && outcome.record.length <= 15 ? Number(outcome.record) : 0;
  return {
    id: `${at.getTime().toString(36)}-${Math.max(0, Math.round(elapsedMs)).toString(36)}`,
    timestamp: at.toISOString(),
    tokenId: Number.isSafeInteger(token) ? token : 0,
    verified: isAuthentic(outcome),
    lifecycleState:
      outcome.stateCode !== null ? (REGISTRY_NAMES[outcome.stateCode] ?? "UNKNOWN") : "UNKNOWN",
    chainName: "Base Sepolia",
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    headline: copy.headline,
    tone: copy.tone,
    productName: outcome.product?.name ?? null,
    sunData: outcome.tagId
      ? { uid: outcome.tagId, ctr: sun?.ctr ?? "", cmac: "" }
      : null,
  };
}

/** How a history line reads. Lines saved by an older build have no headline. */
export function historyWords(record: Pick<ScanRecord, "headline" | "verified">): string {
  if (typeof record.headline === "string" && record.headline.length > 0) return record.headline;
  return record.verified ? TAP_STATES.newNotForSale.headline : "Not confirmed";
}
