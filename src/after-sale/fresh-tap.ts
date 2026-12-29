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
  /** When the check was answered, on this phone's clock. */
  at: number;
  /** What the brand offers; empty until asked, and when it offers nothing. */
  pages: BrandPage[];
}

/** The states a brand's page may be opened for: released or owned. */
const OPENABLE = new Set(["newForSale", "newNotForSale", "owned"]);

/**
 * The tap to remember after a check, or null when there is none: only a tag
 * whose code was checked, on an item that is released or owned, and only
 * when this phone has a value to be known by.
 */
export function freshTapOf(
  outcome: TapOutcome,
  sun: SunData,
  device: string | null,
  now: number,
): FreshTap | null {
  if (outcome.kind !== "tap" || !OPENABLE.has(outcome.state) || outcome.record === null) return null;
  if (device === null || sun.format !== "encrypted" || !sun.picc || !sun.cmac) return null;
  return { record: outcome.record, picc: sun.picc, cmac: sun.cmac, device, name: null, at: now, pages: [] };
}

export const isSameTap = (a: Pick<FreshTap, "picc" | "cmac"> | null, b: Pick<FreshTap, "picc" | "cmac">) =>
  a !== null && a.picc === b.picc && a.cmac === b.cmac;

/** Still inside its ten minutes, by this phone's clock. A clock set back is a no. */
export function stillFresh(tap: Pick<FreshTap, "at"> | null, now: number): boolean {
  return tap !== null && now >= tap.at && now - tap.at < TAP_LIVES_MS;
}

interface FreshTapState {
  tap: FreshTap | null;
  remember: (tap: FreshTap) => void;
  /** Add what was learned later, only if this is still the tap on hand. */
  learn: (tap: Pick<FreshTap, "picc" | "cmac">, more: Partial<Pick<FreshTap, "name" | "pages">>) => void;
}

export const useFreshTap = create<FreshTapState>()((set) => ({
  tap: null,
  remember: (tap) => set({ tap }),
  learn: (tap, more) => set((s) => (isSameTap(s.tap, tap) ? { tap: { ...s.tap!, ...more } } : s)),
}));
