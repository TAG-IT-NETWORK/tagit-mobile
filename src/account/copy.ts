/**
 * Words for email sign-in and the two accounts. Plain English: no chain,
 * token or protocol terms (src/account/__tests__/copy.test.ts holds the list).
 *
 * The privacy lines say what the code does: the email goes to the sign-in
 * provider only, and this app keeps the account's address, not the email.
 * Change them when that changes.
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
      "We use your email only to sign you in. Our sign-in provider, Privy, keeps it. TAG IT's servers do not store it.",
    privacyLink: "Privacy policy",
    done: "You are signed in.",
    openItems: "Open My items",
    settingUp: "Setting up your account…",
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
    signOut: "Sign out",
    signOutTitle: "Sign out?",
    signOutBody:
      "The items of your email account leave this phone's list. They stay yours and come back when you sign in again.",
    signOutConfirm: "Sign out",
    cancel: "Cancel",
  },

  onboarding: {
    subtitle:
      "My items keeps the things you own. Sign in with the email you buy with, or keep everything on this phone.",
    withEmail: "Sign in with email",
    onThisPhone: "Set up on this phone only",
  },
} as const;
