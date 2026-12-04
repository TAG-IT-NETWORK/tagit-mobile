/** Screen copy per owner action — one place, so the panel, the screen and the
 *  navigator title never disagree. */
import type { OwnerActionKind } from "./message";
import { RECYCLE_GRACE_HOURS } from "./message";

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
      "The item is marked as reported. Anyone who taps its tag sees that, it can't be sold, and the brand reviews your report. Only the brand can clear it — you can't undo this from the app.",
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
      "Your item shows as for sale, at your price, to anyone who taps its tag. When a buyer pays, the item passes to them and the money is paid to you. You can take it off sale any time before it sells.",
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
    blurb: `Recycling retires the item for good: its tag will show it as retired, and it leaves My items. To protect you, it happens after ${RECYCLE_GRACE_HOURS} hours; you can cancel from the item's page until then.`,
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

/** Compose the server's `reason` string from a chip + optional note. */
export function composeReason(chip: string, note: string): string {
  const n = note.trim();
  if (!n) return chip;
  return chip === "other" ? n : `${chip}: ${n}`;
}
