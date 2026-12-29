import { create } from "zustand";
import type { SunData } from "../types/nfc";
import type { TapOutcome } from "../tap/outcome";
import type { BrandPage, RawTap } from "./api";

/**
 * The tap this phone made last, for as long as the brand's own pages can be
 * opened from it. IN MEMORY ONLY, on purpose (SEC-RESET-002 section 11, flow
 * A): it is gone when the app closes, and nothing about a page that was
 * opened is written anywhere on the phone.
 */

/** The server's own rule; here it only decides whether to show a button. */
export const TAP_LIVES_MS = 10 * 60 * 1000;

export interface FreshTap extends RawTap {
  /** What to call the item on an agent's screen; null when its owner keeps it private. */
  name: string | null;
  /** When the check began, on this phone's clock: never later than the server's own count. */
  at: number;
  /** What the brand offers; empty until asked, and when it offers nothing. */
  pages: BrandPage[];
}

/**
 * The states a brand's page may be opened for: released or owned. An item
 * whose owner keeps it private is not one of them, as on the web tap page:
 * the brand's address would tell what the owner hides.
 */
const OPENABLE = new Set(["newForSale", "newNotForSale", "owned"]);

/**
 * The tap to remember after a check, or null when there is none: only a tag
 * whose code was checked, on an item that is released or owned, and only
 * when this phone has a value to be known by. `outcome` is the FINAL one, with
 * the item's record read: before that a private item looks like any other.
 */
export function freshTapOf(
  outcome: TapOutcome,
  sun: SunData,
  device: string | null,
  now: number,
): FreshTap | null {
  if (outcome.kind !== "tap" || !OPENABLE.has(outcome.state) || outcome.record === null) return null;
  if (device === null || sun.format !== "encrypted" || !sun.picc || !sun.cmac) return null;
  return { record: outcome.record, picc: sun.picc, cmac: sun.cmac, device, name: outcome.product?.name ?? null, at: now, pages: [] };
}

export const isSameTap = (a: Pick<FreshTap, "picc" | "cmac"> | null, b: Pick<FreshTap, "picc" | "cmac">) =>
  a !== null && a.picc === b.picc && a.cmac === b.cmac;

/** Still inside its ten minutes, by this phone's clock. A clock set back is a no. */
export function stillFresh(tap: Pick<FreshTap, "at"> | null, now: number): boolean {
  return tap !== null && now >= tap.at && now - tap.at < TAP_LIVES_MS;
}

interface FreshTapState {
  tap: FreshTap | null;
  /** Counts the tag checks this phone has started; the last one is the one that counts. */
  turn: number;
}

export const useFreshTap = create<FreshTapState>()(() => ({ tap: null, turn: 0 }));

/** What a check hands over when it is done. */
export interface TapResult {
  /** The final outcome, with the item's record read. */
  outcome: TapOutcome;
  /** False when that record could not be read: nobody knows then if the item is private. */
  recordRead: boolean;
  /** This phone's value, as it was sent with the check. */
  device: string | null;
}

/**
 * Call when a tag check STARTS; call what it returns when the check is done.
 *
 * The tap on hand is dropped at once, so a tap that does not pass never leaves
 * the one before it behind. And a check answers only for its own turn: when a
 * slow one ends after a newer one has started, it changes nothing.
 */
export function startTap(
  sun: SunData,
  startedAt: number,
  askPages: (tap: FreshTap) => Promise<BrandPage[]>,
): (result: TapResult) => void {
  const turn = useFreshTap.getState().turn + 1;
  useFreshTap.setState({ tap: null, turn });
  const mine = () => useFreshTap.getState().turn === turn;

  return ({ outcome, recordRead, device }) => {
    const tap = recordRead ? freshTapOf(outcome, sun, device, startedAt) : null;
    if (tap === null || !mine()) return;
    useFreshTap.setState({ tap });
    askPages(tap).then(
      (pages) => {
        if (mine()) useFreshTap.setState({ tap: { ...tap, pages } });
      },
      () => {}, // no answer: nothing is offered
    );
  };
}
