import { STATE_DISPLAY_NAMES, LIFECYCLE_STATES } from "../config/constants";
import type { ProvenanceEvent } from "./types";

/**
 * An item's history in the shopper's words. The record names every step twice
 * (the step, and the state it left the item in) and in its own terms; here one
 * step is one line, with the same words as the item's status badge.
 */
export interface HistoryLine {
  key: string;
  icon: "registered" | "tag" | "released" | "owned" | "reported" | "retired" | "moved" | "other";
  text: string;
  /** Unix seconds, when known. */
  timestamp?: number;
}

const ICON_BY_STATE: Record<string, HistoryLine["icon"]> = {
  MINTED: "registered",
  BOUND: "tag",
  ACTIVATED: "released",
  CLAIMED: "owned",
  FLAGGED: "reported",
  RECYCLED: "retired",
};

/** A state by its number in the event's data; undefined when it is not one. */
function stateOf(value: unknown): string | undefined {
  return typeof value === "number" ? LIFECYCLE_STATES[value] : undefined;
}

function lineOf(event: ProvenanceEvent): Pick<HistoryLine, "icon" | "text"> {
  switch (event.type) {
    case "StateChanged": {
      const to = stateOf(event.data?.to);
      if (to === undefined || to === "NONE") break;
      if (to === "CLAIMED" && stateOf(event.data?.from) === "FLAGGED") return { icon: "owned", text: "Report cleared" };
      return { icon: ICON_BY_STATE[to] ?? "other", text: STATE_DISPLAY_NAMES[to] ?? "Record updated" };
    }
    case "AssetMinted":
      return { icon: "registered", text: STATE_DISPLAY_NAMES.MINTED };
    case "TagBound":
      return { icon: "tag", text: STATE_DISPLAY_NAMES.BOUND };
    case "Transfer":
      return { icon: "moved", text: "Given to a new owner" };
  }
  return { icon: "other", text: "Record updated" };
}

/**
 * One line per step, in the order given (oldest first). Events of one step
 * share its transaction: the state it left the item in says it best, so the
 * others are left out. An event with no transaction stands alone.
 */
export function historyLines(events: readonly ProvenanceEvent[]): HistoryLine[] {
  const hasState = new Set(events.filter((e) => e.type === "StateChanged" && e.txHash).map((e) => e.txHash));
  return events
    .filter((e) => e.type === "StateChanged" || !hasState.has(e.txHash))
    .map((e, i) => ({ key: `${e.txHash}-${i}`, ...lineOf(e), ...(e.timestamp ? { timestamp: e.timestamp } : {}) }));
}
