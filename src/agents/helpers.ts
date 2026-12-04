/**
 * The shopper's agents (PURE, unit-tested): five helpers for what people do
 * with a thing after they buy it — return it, use its warranty, get it
 * repaired, buy from the brand again, or sell it on.
 *
 * Today the four service agents answer from the item's record through Ask,
 * and say plainly what they cannot do yet: open the brand's own page. That
 * hand-off exists on the web tap page (tagit-services after-sale, brand-saved
 * links on confirmed domains) and comes to the app after its security review.
 *
 * The selling agent never sells on its own: it opens the item's page, where
 * the owner sets the price and confirms on this phone (agent actions that
 * change anything are blocked until SEC-RESET-002 is signed off).
 *
 * Words follow the app's rules: plain English, no chain or token terms, no
 * claim that a tag proves a product genuine, no claim that a warranty moves
 * with the item.
 */
export type AgentId = "return" | "warranty" | "repair" | "shopping" | "selling";

export interface AgentHelper {
  id: AgentId;
  name: string;
  icon: "arrow-undo-outline" | "shield-outline" | "construct-outline" | "bag-handle-outline" | "pricetag-outline";
  /** One line on the agents list. */
  line: string;
  /** What the agent does, on its own screen. */
  about: string;
  /** The question the agent asks Ask about the picked item; null for selling. */
  question: string | null;
  /** What it will do and does not do yet: said plainly, never implied. */
  soon: string | null;
  /** Only items the user owns can be picked. */
  ownedOnly: boolean;
}

export const AGENTS: readonly AgentHelper[] = [
  {
    id: "return",
    name: "Return agent",
    icon: "arrow-undo-outline",
    line: "How to return an item",
    about: "Pick an item. The agent explains how a return works for it, from the brand's record.",
    question: "How do I return this item?",
    soon: "Coming next: start the return on the brand's own site, right from here.",
    ownedOnly: false,
  },
  {
    id: "warranty",
    name: "Warranty agent",
    icon: "shield-outline",
    line: "What an item's warranty covers",
    about: "Pick an item. The agent explains its warranty from the brand's record. Each brand's own policy decides what is covered.",
    question: "What warranty does this item have, and how do I use it?",
    soon: "Coming next: open the brand's warranty page, right from here.",
    ownedOnly: false,
  },
  {
    id: "repair",
    name: "Repair agent",
    icon: "construct-outline",
    line: "Getting an item repaired",
    about: "Pick an item. The agent explains how to get it repaired, from the brand's record.",
    question: "How can I get this item repaired?",
    soon: "Coming next: book a repair on the brand's own site, right from here.",
    ownedOnly: false,
  },
  {
    id: "shopping",
    name: "Shopping agent",
    icon: "bag-handle-outline",
    line: "Buying from the brand again",
    about: "Pick an item. The agent tells you more about it and where the brand sells it.",
    question: "Where can I buy this again, or something like it from the same brand?",
    soon: "Coming next: open the brand's own store, right from here.",
    ownedOnly: false,
  },
  {
    id: "selling",
    name: "Selling agent",
    icon: "pricetag-outline",
    line: "Selling an item you own",
    about: "Pick an item you own. Its page opens at the selling options. You set the price and confirm on this phone: the agent never sells on its own.",
    question: null,
    soon: null,
    ownedOnly: true,
  },
];

export const AGENTS_COPY = {
  tabTitle: "Agents",
  title: "Agents",
  line: "Helpers for the things you own and check.",
  pickTitle: "Pick an item",
  emptyTitle: "No items yet",
  emptyLine: "Check a product, and it shows here.",
  emptyOwnedLine: "Items you own show here.",
  emptyAction: "Check a product",
} as const;

export function agentById(id: string): AgentHelper | undefined {
  return AGENTS.find((a) => a.id === id);
}
