import type { AssetSummary } from "./types";

/**
 * What a page already has for an item, so it opens with something to show
 * (PURE, unit-tested).
 */

/** The item as it stands in a saved My items list, whichever account's. */
export function knownItem(
  byOwner: Record<string, { assets: AssetSummary[] } | undefined>,
  tokenId: string,
): AssetSummary | null {
  for (const entry of Object.values(byOwner)) {
    const found = entry?.assets.find((a) => a.tokenId === tokenId);
    if (found) return found;
  }
  return null;
}

/**
 * Answers kept while the app runs, so an item opened again has something to
 * show. They are only ever shown: what a person may do waits for an answer of
 * this visit (useVault.ts). The oldest make room for new ones.
 */
export class SeenAnswers<T> {
  private readonly answers = new Map<string, T>();
  /** When each item was last changed from this phone, this session. */
  private readonly changes = new Map<string, number>();
  /** The latest request of each item still on its way. */
  private readonly asked = new Map<string, number>();
  private requests = 0;
  constructor(private readonly max = 50) {}

  /** What is kept, unless the item was changed (`changedAt`) after it was. */
  get(tokenId: string, changedAt?: number): T | null {
    if (changedAt !== undefined && changedAt > (this.changes.get(tokenId) ?? 0)) return null;
    return this.answers.get(tokenId) ?? null;
  }

  /**
   * A request starts. A change made here drops what was kept from before it,
   * and every later request still asks past copies older than it (`after`).
   */
  ask(tokenId: string, changedAt?: number): { request: number; after: number | undefined } {
    if (changedAt !== undefined && changedAt > (this.changes.get(tokenId) ?? 0)) {
      this.changes.set(tokenId, changedAt);
      this.answers.delete(tokenId);
    }
    const request = ++this.requests;
    this.asked.set(tokenId, request);
    return { request, after: this.changes.get(tokenId) };
  }

  /** Keep an answer, unless a newer request for the same item has started since. */
  keep(tokenId: string, answer: T, request: number): void {
    if (this.asked.get(tokenId) !== request) return;
    this.asked.delete(tokenId);
    this.answers.delete(tokenId);
    this.answers.set(tokenId, answer);
    if (this.answers.size > this.max) this.answers.delete(this.answers.keys().next().value as string);
  }
}
