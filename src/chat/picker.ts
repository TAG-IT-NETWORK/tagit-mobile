/**
 * What the Ask tab offers to ask about (PURE: unit-tested).
 *
 *   just checked  items this phone checked lately, newest first, each once
 *   your items    the items the wallet on this phone owns
 *
 * A check line is offered only when it named an item AND its result showed
 * that item's name: a private item, or a failed check, has no name saved
 * (see src/tap/history-record.ts) and is not offered.
 */
import type { ScanRecord } from "../types/challenge";
import { gridImageUri } from "../vault/display";
import { isRetired } from "../vault/filter";
import type { AssetSummary } from "../vault/types";
import { ASK_COPY } from "./copy";

export type AskTone = "ok" | "warn" | "bad" | "neutral";

export interface AskChoice {
  record: string;
  title: string;
  subtitle: string;
  tone: AskTone | null;
  image: string | null;
  source: "checked" | "owned";
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", or a date. */
export function timeAgo(iso: string, now: Date): string {
  const then = new Date(iso);
  const ms = now.getTime() - then.getTime();
  if (!Number.isFinite(ms)) return "earlier";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function checkedChoices(records: ScanRecord[], now: Date, max = 3): AskChoice[] {
  const seen = new Set<string>();
  const out: AskChoice[] = [];
  for (const r of records) {
    if (!Number.isSafeInteger(r.tokenId) || r.tokenId <= 0) continue;
    const name = typeof r.productName === "string" ? r.productName.trim() : "";
    if (!name) continue;
    const record = String(r.tokenId);
    if (seen.has(record)) continue;
    seen.add(record);
    out.push({
      record,
      title: name,
      subtitle: ASK_COPY.checkedAgo(timeAgo(r.timestamp, now)),
      tone: r.tone ?? null,
      image: null,
      source: "checked",
    });
    if (out.length >= max) break;
  }
  return out;
}

/** Owned items not already offered above, newest change first. */
export function ownedChoices(assets: AssetSummary[], skip: ReadonlySet<string>, max = 8): AskChoice[] {
  return assets
    // Retired items are not offered: they left the owner's everyday list.
    .filter((a) => /^\d+$/.test(a.tokenId) && !skip.has(a.tokenId) && !isRetired(a))
    .slice()
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, max)
    .map((a) => ({
      record: a.tokenId,
      title: a.name?.trim() || ASK_COPY.itemFallback(a.tokenId),
      subtitle: ASK_COPY.recordLine(a.tokenId),
      tone: null,
      image: gridImageUri(a) ?? null,
      source: "owned" as const,
    }));
}
