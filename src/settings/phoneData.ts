/**
 * Profile → What this phone stores. Every line must stay true to the code:
 *   - item key: src/wallet (the phone's secure storage, this device only);
 *   - checks: src/services/history.ts (last 20 ScanRecords);
 *   - Ask: src/chat/store.ts (newest 60 messages per conversation);
 *   - items list: src/vault store (per-owner cache);
 *   - settings: src/settings/store.ts;
 *   - the random number: src/after-sale/device.ts (only its SHA-256 is sent);
 *     the last tap (src/after-sale/fresh-tap.ts) is in memory only, so it is
 *     not on this list;
 *   - email sign-in: src/account (the provider's session in secure storage,
 *     and the email account's address in src/account/store.ts; never the email).
 * Change this file when any of those changes.
 */
export const PHONE_DATA = {
  // No promise about deleting the app: on an iPhone, secure-storage entries
  // can outlive the app being deleted.
  intro: "These are kept on this phone:",
  stored: [
    {
      icon: "key-outline",
      title: "The key that shows your items are yours",
      body: "Kept in this phone's secure storage. It never leaves the phone.",
    },
    {
      icon: "mail-outline",
      title: "Your sign-in, if you sign in with email",
      body: "Kept in this phone's secure storage by our sign-in provider, Privy. The app also keeps the address of your email account. The app does not send your email to our servers.",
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
    {
      icon: "dice-outline",
      title: "A random number the app made",
      body: "It lets a brand's page open only on the phone that tapped the tag. It is not made from anything about you or this phone, and the number itself never leaves the phone.",
    },
  ],
  sentTitle: "What goes to our servers",
  sent: [
    "When you check a product: the reading from its tag, so the brand's record can answer, and a scrambled form of the app's random number. If the check passes, both go once more with the item's record number, to see which of the brand's pages you can open.",
    "When you open a brand's page from the app: the same three again, and which page you asked for. The brand's site gets none of them, at most a random reference.",
    "When you open My items: the public address of this phone's key, and of your email account if you are signed in, so the list can be shown.",
    "When you sign in with email: your email and the code go to Privy, our sign-in provider. The app does not send them to our servers.",
    "When you ask a question: your question, recent messages of that conversation and the item's record number, so an AI service can answer from the record.",
  ],
  more: "More in our",
  privacyLink: "privacy policy",
  privacyUrl: "https://www.tagit.network/privacy",
} as const satisfies {
  stored: ReadonlyArray<{ icon: "key-outline" | "mail-outline" | "time-outline" | "chatbubbles-outline" | "cube-outline" | "settings-outline" | "dice-outline"; title: string; body: string }>;
  [k: string]: unknown;
};
