/** Screen copy per owner action — one place, so the panel, the screen and the
 *  navigator title never disagree. */
import type { ClearReason, OwnerActionKind, OwnerActionParams, SignedKind } from "./message";
import { RECYCLE_GRACE_HOURS, REQUEST_CLEAR, ownerActionKindOf, ownerActionTokenId } from "./message";

export type ReasonChip = { label: string; value: string };

export interface OwnerActionCopy {
  title: string;
  /** Short line under the button on the asset page. */
  hint: string;
  /** What happens, shown on the confirm screen. */
  blurb: string;
  icon: "alert-circle-outline" | "pricetag-outline" | "close-circle-outline" | "leaf-outline" | "arrow-undo-outline";
  tone: "warning" | "primary" | "neutral" | "success";
  confirmLabel: string;
  /** Reason chips (flag / recycle) — first is preselected. */
  reasons?: ReasonChip[];
  /** Whether the free-text note is required when the chip is "Other". */
  needsPrice?: boolean;
  doneTitle: string;
}

export const ACTION_COPY: Record<OwnerActionKind, OwnerActionCopy> = {
  flag: {
    title: "Report lost or stolen",
    hint: "Everyone who taps its tag will see it is reported",
    blurb:
      "The item is marked as reported. Anyone who taps its tag sees that, it can't be sold, and the brand reviews your report. Only the brand can clear it. If you find it, you can ask them to from here.",
    icon: "alert-circle-outline",
    tone: "warning",
    confirmLabel: "Report this item",
    reasons: [
      { label: "Lost", value: "lost" },
      { label: "Stolen", value: "stolen" },
      { label: "Suspected counterfeit", value: "suspected counterfeit" },
      { label: "Other", value: "other" },
    ],
    doneTitle: "Item reported",
  },
  list: {
    title: "List for sale",
    hint: "Set your price",
    blurb:
      "Your item is listed for sale at your price. When a buyer pays, the item passes to them and the money is paid to you. You can take it off sale any time before it sells.",
    icon: "pricetag-outline",
    tone: "primary",
    confirmLabel: "List at this price",
    needsPrice: true,
    doneTitle: "Listed for sale",
  },
  delist: {
    title: "Remove from sale",
    hint: "Take it off sale",
    blurb: "It comes off sale right away. You can list it again later.",
    icon: "close-circle-outline",
    tone: "neutral",
    confirmLabel: "Take off sale",
    doneTitle: "Taken off sale",
  },
  recycle: {
    title: "Recycle",
    hint: "Retire the item for good",
    blurb: `Recycling retires the item for good: its tag will show it as retired. It stays yours on record, out of sight under Retired in My items. To protect you, it happens after ${RECYCLE_GRACE_HOURS} hours; you can cancel from the item's page until then.`,
    icon: "leaf-outline",
    tone: "success",
    confirmLabel: "Schedule recycling",
    reasons: [
      { label: "End of life", value: "end of life" },
      { label: "Damaged", value: "damaged beyond repair" },
      { label: "Dropped at a recycling bin", value: "dropped at a recycling bin" },
      { label: "Other", value: "other" },
    ],
    doneTitle: "Recycling scheduled",
  },
  "cancel-recycle": {
    title: "Cancel recycling",
    hint: "Keep the item",
    blurb: "Cancels the recycling. The item stays in My items exactly as it is.",
    icon: "arrow-undo-outline",
    tone: "neutral",
    confirmLabel: "Cancel recycling",
    doneTitle: "Recycling cancelled",
  },
};

/**
 * Asking the brand to clear a report (SEC-RESET-002 section 11, flow B). It
 * is a request: nothing here may read as if the owner clears it alone.
 */
export const CLEAR_COPY = {
  title: "Ask to clear the report",
  /** The button on a reported item's page. */
  offer: "Found it? Ask the brand to clear the report",
  offerHint: "You'll need the item in your hand",
  blurb:
    "We ask the brand to clear the report. Nothing changes until they answer, and the item stays yours. They may contact you first in their own way.",
  reasonLabel: "What happened?",
  reasons: [
    { label: "Found it", value: "found-it" },
    { label: "Got it back", value: "got-it-back" },
    { label: "Reported by mistake", value: "reported-by-mistake" },
  ] satisfies ReadonlyArray<{ label: string; value: ClearReason }>,
  tapLine: "First, tap the item's tag, so the brand can see you have it with you.",
  tapButton: "Tap the item's tag",
  tapReading: "Hold the top of your phone on the tag…",
  tapStop: "Stop",
  tapChecking: "Checking the tag…",
  tapDone: "Tag checked. Now send your request.",
  confirmButton: "Ask the brand",
  sentTitle: "Request sent",
  sentLine: "The brand will answer. You'll see it on the item's page.",
  noReader: "This phone can't read tags, so this can't be sent from here.",
} as const;

/** What to say when a tap cannot be used for the request. */
export const CLEAR_TAP_PROBLEM = {
  "other-item": "That tag belongs to another item. Tap the tag on this one.",
  "not-reported": "This item isn't reported any more. There is nothing to clear.",
  "not-read": "We couldn't check that tag. Hold the top of your phone on it and try again.",
} as const;

/** Compose the server's `reason` string from a chip + optional note. */
export function composeReason(chip: string, note: string): string {
  const n = note.trim();
  if (!n) return chip;
  return chip === "other" ? n : `${chip}: ${n}`;
}

/** What a person filled in on the confirm screen. */
export interface ActionForm {
  chip: string;
  note: string;
  price: string;
}

/**
 * The params sent and signed for an action, from the form. This is all an
 * action can carry: nothing here names an account, and a retire asks for
 * nothing but a reason and "self" (the 24-hour wait is the server's, and no
 * param shortens it).
 */
export function actionParams(action: OwnerActionKind, form: ActionForm): OwnerActionParams {
  switch (action) {
    case "flag":
      return { reason: composeReason(form.chip, form.note) };
    case "recycle":
      return { reason: composeReason(form.chip, form.note), method: "self" };
    case "list":
      return { priceUsdc: form.price.trim() };
    case "delist":
      return form.note.trim() ? { reason: form.note.trim() } : {};
    default:
      return {};
  }
}

/** The line the phone's unlock prompt shows for an action on an item. */
export function actionPrompt(action: SignedKind, tokenId: string): string {
  const title = action === REQUEST_CLEAR ? CLEAR_COPY.title : ACTION_COPY[action].title;
  return `${title} — item ${tokenId}`;
}

/**
 * The same line, built from a message that is about to be signed, so the
 * prompt names what is signed and not what a screen says. Null for text that
 * is not an owner-action message.
 */
export function promptForMessage(message: string): string | null {
  const action = ownerActionKindOf(message);
  const tokenId = ownerActionTokenId(message);
  return action === null || tokenId === null ? null : actionPrompt(action, tokenId);
}
