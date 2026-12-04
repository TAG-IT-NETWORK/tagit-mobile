/**
 * Profile → What this phone stores. Every line must stay true to the code:
 *   - item key: src/wallet (the phone's secure storage, this device only);
 *   - checks: src/services/history.ts (last 20 ScanRecords);
 *   - Ask: src/chat/store.ts (newest 60 messages per conversation);
 *   - items list: src/vault store (per-owner cache);
 *   - settings: src/settings/store.ts.
 * Change this file when any of those changes.
 */
export const PHONE_DATA = {
  // No promise about deleting the app: on an iPhone, secure-storage entries
  // can outlive the app being deleted.
  intro: "Everything below stays on this phone.",
  stored: [
    {
      icon: "key-outline",
      title: "The key that shows your items are yours",
      body: "Kept in this phone's secure storage. It never leaves the phone.",
    },
    {
      icon: "time-outline",
      title: "Your last 20 checks",
      body: "For each: the item, its name, the result, when, and the reading from its tag.",
    },
    {
      icon: "chatbubbles-outline",
      title: "Your Ask conversations",
      body: "The newest messages of each conversation.",
    },
    {
      icon: "cube-outline",
      title: "A copy of your items list",
      body: "So My items opens quickly, even without a connection.",
    },
    {
      icon: "settings-outline",
      title: "Your settings",
      body: "Such as vibration on or off.",
    },
  ],
  sentTitle: "What goes to our servers",
  sent: [
    "When you check a product: the reading from its tag, so the brand's record can answer.",
    "When you open My items: which items this phone's key owns, so the list can be shown.",
    "When you ask a question: your question, recent messages of that conversation and the item's record number, so an AI service can answer from the record.",
  ],
  more: "More in our",
  privacyLink: "privacy policy",
  privacyUrl: "https://www.tagit.network/privacy",
} as const satisfies {
  stored: ReadonlyArray<{ icon: "key-outline" | "time-outline" | "chatbubbles-outline" | "cube-outline" | "settings-outline"; title: string; body: string }>;
  [k: string]: unknown;
};
