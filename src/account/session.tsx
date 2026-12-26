/**
 * Email sign-in: the one file in this app that talks to the sign-in provider
 * (SEC-RESET-002 section 13, flow A). The import rule in CI and in
 * src/account/__tests__/fence.test.ts keeps it that way.
 *
 * What it does:
 *   - signs a person in with an email and the 6-digit code the provider
 *     emails. No password, no link, no other sign-in method;
 *   - reads the address of the person's email account from the signed-in
 *     session and keeps only that address on the phone (./store);
 *   - signs out: the session ends and the kept address is removed.
 *
 * What it does not do: it signs nothing, sends nothing and moves nothing. It
 * never asks the provider for a signing handle. The key made on this phone
 * (src/wallet) is not read, written or touched from here.
 *
 * The email is held by the provider. It is handed to the screens that show it
 * (Profile, sign-in) through `useEmailAccount`, and it never goes to
 * api.tagit.network: no module that calls our servers reads this context.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { PrivyProvider, useEmbeddedEthereumWallet, useLoginWithEmail, usePrivy } from "@privy-io/expo";
import { PRIVY_APP_ID, PRIVY_CLIENT_ID } from "../config/env";
import { sessionAddress, sessionEmail, type SessionUser } from "./rules";
import { useAccountStore } from "./store";

export interface EmailAccount {
  /** False in a build without the sign-in ids: every way in stays hidden. */
  available: boolean;
  /** The provider has loaded and the stored session was restored or found absent. */
  ready: boolean;
  signedIn: boolean;
  /** Signed in, but the account's address is not there yet. */
  settingUp: boolean;
  /** For display only. Never sent to our servers, never logged. */
  email: string | null;
  /** Asks the provider to email a code. Rejects when it could not. */
  sendCode: (email: string) => Promise<void>;
  /** True only when the provider took the code and a session exists. */
  loginWithCode: (email: string, code: string) => Promise<boolean>;
  /** Ends the session and removes the kept address. This phone's own key is not touched. */
  signOut: () => Promise<void>;
}

const refuse = () => Promise.reject(new Error("Email sign-in is not available in this build"));

const UNAVAILABLE: EmailAccount = {
  available: false,
  ready: false,
  signedIn: false,
  settingUp: false,
  email: null,
  sendCode: refuse,
  loginWithCode: refuse,
  signOut: () => Promise.resolve(),
};

const EmailAccountContext = createContext<EmailAccount>(UNAVAILABLE);

/** The email account, for the screens that sign in, sign out or show the email. */
export function useEmailAccount(): EmailAccount {
  return useContext(EmailAccountContext);
}

function Session({ children }: { children: React.ReactNode }) {
  const { user, isReady, error, logout } = usePrivy();
  const { sendCode, loginWithCode } = useLoginWithEmail();
  // Used for one thing only: making the account for a person who has none.
  const { create } = useEmbeddedEthereumWallet();
  const setAddress = useAccountStore((s) => s.setAddress);
  const clear = useAccountStore((s) => s.clear);

  const session = (user ?? null) as unknown as SessionUser | null;
  const address = sessionAddress(session);
  const email = sessionEmail(session);
  const signedIn = isReady && user !== null;

  // Keep only the address, and only the one the signed-in session carries.
  // A provider that cannot be reached at launch reports an error and keeps
  // the session: the kept address then stays, so My items still opens.
  useEffect(() => {
    if (!isReady) return;
    if (user) {
      if (address) setAddress(address);
      return;
    }
    if (!error) clear();
  }, [isReady, user, address, error, setAddress, clear]);

  // A person who signs in here before ever buying has no account yet: make
  // it, once per person per launch. The same one path covers a sign-in that
  // was cut off before the account was made.
  const triedFor = useRef<string | null>(null);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!isReady || userId === null || address !== null) return;
    if (triedFor.current === userId) return;
    triedFor.current = userId;
    void create().catch(() => undefined);
  }, [isReady, userId, address, create]);

  const send = useCallback(
    async (to: string) => {
      const result = await sendCode({ email: to });
      if (!result || result.success !== true) throw new Error("The code was not sent");
    },
    [sendCode],
  );

  const login = useCallback(
    async (withEmail: string, code: string) => {
      const signed = await loginWithCode({ email: withEmail, code });
      return signed != null;
    },
    [loginWithCode],
  );

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      clear();
    }
  }, [logout, clear]);

  const value = useMemo<EmailAccount>(
    () => ({
      available: true,
      ready: isReady,
      signedIn,
      settingUp: signedIn && address === null,
      email: signedIn ? email : null,
      sendCode: send,
      loginWithCode: login,
      signOut,
    }),
    [isReady, signedIn, address, email, send, login, signOut],
  );

  return <EmailAccountContext.Provider value={value}>{children}</EmailAccountContext.Provider>;
}

/**
 * Wraps the app. Email only: the provider's app has no other sign-in method
 * switched on for this client, and this file calls no other.
 */
export function AccountProvider({ children }: { children: React.ReactNode }) {
  if (!PRIVY_APP_ID || !PRIVY_CLIENT_ID) {
    return <EmailAccountContext.Provider value={UNAVAILABLE}>{children}</EmailAccountContext.Provider>;
  }
  return (
    <PrivyProvider appId={PRIVY_APP_ID} clientId={PRIVY_CLIENT_ID}>
      <Session>{children}</Session>
    </PrivyProvider>
  );
}
