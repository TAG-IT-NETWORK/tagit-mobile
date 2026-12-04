/**
 * Every word the Ask screens show. Plain English, one word per thing, as in
 * src/tap/copy.ts: item (not asset or token), record, check, tag.
 *
 * THE ONE RULE (ASK project): a tap is the only check. Answers explain an
 * item's record; nothing here may suggest the assistant checked the item or
 * its tag.
 */
export const ASK_COPY = {
  tabTitle: "Ask",
  pickTitle: "Ask about an item",
  pickLine: "Pick an item and ask anything about it. Answers come from the brand's record for that item.",
  justChecked: "Just checked",
  yourItems: "Your items",
  general: "Ask a general question",
  generalLine: "About TAG IT, tags and checks",
  emptyTitle: "Check an item first",
  /** Over the suggestions in an item's empty conversation. */
  chatTitle: "What would you like to know?",
  emptyLine: "Hold your phone near an item's tag. Then you can ask about it here.",
  emptyAction: "Check a product",
  change: "Change",
  newChat: "New chat",
  /** Fixed, under the item at the top of a conversation. */
  recordNote: "Answers explain this item's record. Only a tap on its tag checks the tag.",
  generalTitle: "Ask TAG IT",
  generalNote: "Pick an item to get answers about it.",
  placeholder: "Ask about this item…",
  placeholderGeneral: "Ask a question…",
  itemFallback: (record: string) => `Item ${record}`,
  recordLine: (record: string) => `Record ${record}`,
  loadingItem: "Loading the item…",
  itemNotLoaded: "We couldn't load this item's details. You can still ask about it.",
  noAnswer: "No answer arrived. Please ask again.",
  stop: "Stop",
  busyElsewhere: "Another answer is still on its way.",
  suggestionsItem: [
    "What is this item?",
    "Walk me through its history",
    "What does its current status mean?",
    "Who made it, and where?",
  ],
  suggestionsGeneral: [
    "How does checking a product work?",
    "What can I do with an item I own?",
    "What does “Reported lost or stolen” mean?",
  ],
  checkedAgo: (ago: string) => `Checked ${ago}`,
} as const;
