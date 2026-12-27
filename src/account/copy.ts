/**
 * Words for email sign-in and the two accounts. Plain English: no chain,
 * token or protocol terms (src/account/__tests__/copy.test.ts holds the list).
 *
 * The privacy lines say only what this app's code does: it sends the email
 * to the sign-in provider and to nobody else, and it keeps the account's
 * address, not the email. They make no statement about other systems.
 * Change them when the code changes.
 */
export const ACCOUNT_COPY = {
  /** The marks on items and on Profile. */
  label: {
    phone: "This phone",
    email: "Email account",
  },

  signIn: {
    title: "Sign in with email",
    lead: "Use the email you gave when you bought an item. Your items will show in My items.",
    emailLabel: "Email",
    emailPlaceholder: "you@example.com",
    sendCode: "Send code",
    codeLead: (email: string) => `We sent a 6-digit code to ${email}.`,
    codeLabel: "Code",
    codePlaceholder: "123456",
    submit: "Sign in",
    resend: "Send a new code",
    resendWait: (seconds: number) =>
      seconds === 1 ? "You can ask for a new code in 1 second." : `You can ask for a new code in ${seconds} seconds.`,
    changeEmail: "Use a different email",
    privacy:
      "We use your email only to sign you in. It goes to our sign-in provider, Privy, which keeps it. This app does not send it to TAG IT's servers.",
    privacyLink: "Privacy policy",
    done: "You are signed in.",
    openItems: "Open My items",
    signingIn: "Signing you in…",
    settingUp: "Setting up your account…",
    setupFailed: "We couldn't finish setting up your account.",
    tryAgain: "Try again",
    unavailable: "Email sign-in is not part of this build.",
  },

  error: {
    badEmail: "That doesn't look like an email address.",
    badCode: "Enter the 6-digit code from the email.",
    wrongCode: "That code didn't work. Check it, or ask for a new one.",
    couldNotSend: "We couldn't send the code. Check your connection and try again.",
  },

  profile: {
    section: "Account",
    signIn: "Sign in with email",
    signedOutNote: "Sign in to see the items you bought with your email.",
    emailRow: "Email",
    settingUp: "Setting up your account…",
    setupFailed: "Couldn't finish setting up. Try again",
    keptRow: "Email account",
    checking: "Checking…",
    unreachable: "Can't reach sign-in",
    unreachableNote:
      "We can't reach the sign-in service right now. Your items are shown from this phone's copy.",
    signOut: "Sign out",
    signOutTitle: "Sign out?",
    signOutBody:
      "The items of your email account leave this phone's list. They stay yours and come back when you sign in again.",
    signOutConfirm: "Sign out",
    cancel: "Cancel",
  },

  items: {
    phoneKeyError:
      "We couldn't open this phone's secure storage, so items kept with this phone's key are not shown.",
    retry: "Tap to retry",
  },

  /** Managing an item the email account holds (report, list, take off sale, recycle). */
  manage: {
    signInFirst: "Sign in with your email to manage this item.",
    signedWith: "This is confirmed with your email account.",
  },

  onboarding: {
    subtitle:
      "My items keeps the things you own. Sign in with the email you buy with, or keep everything on this phone.",
    withEmail: "Sign in with email",
    onThisPhone: "Set up on this phone only",
  },
} as const;
