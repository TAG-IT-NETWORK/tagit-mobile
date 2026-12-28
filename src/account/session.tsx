/**
 * Email sign-in: the one file in this app that talks to the sign-in provider
 * (SEC-RESET-002 section 13, flows A and B). The import rules in CI and in
 * src/account/__tests__/fence.test.ts keep it that way.
 *
 * What it does:
 *   - signs a person in with an email and the 6-digit code the provider
 *     emails. No password, no link, no other sign-in method;
 *   - reads the address of the person's email account from the signed-in
 *     session and keeps only that address on the phone (./kept);
 *   - signs out: the address leaves the phone at once and the session ends;
 *   - (flow B) while a person is signed in, hands ./signing one thing: a way
 *     to ask the provider for a signature by that person's account, in one
 *     form only (`personal_sign`). It is taken back on sign-out.
 *
 * What it does not do: it decides nothing about what is signed, sends nothing
 * and moves nothing. What may be signed (an owner-action message, after the
 * phone unlock) is decided in ./signing and in the app's one signing door, in
 * src/wallet. This file never asks the provider to send or transfer. The
 * key made on this phone (src/wallet) is not read, written or touched from
 * here.
 *
 * The decisions are plain functions in ./rules, ./kept and ./signing, with
 * tests. This file only joins them to the provider's hooks.
 *
 * The email is held by the provider. It is handed to the screens that show it
 * (Profile, sign-in) through `useEmailAccount`, and it never goes to
 * api.tagit.network: no module that calls our servers reads this context.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { PrivyProvider, useEmbeddedEthereumWallet, useLoginWithEmail, usePrivy } from "@privy-io/expo";
import type { Address } from "viem";
import { PRIVY_APP_ID, PRIVY_CLIENT_ID } from "../config/env";
import { beginSignOut, forgetAddress, keepAddress, signOutSettled, signOutStillPending } from "./kept";
import { codeAccepted, keptAddressStep, sessionAddress, sessionEmail, signingWallet, type SessionUser } from "./rules";
import { offerEmailSigner } from "./signing";
import { useAccountStore } from "./store";

export interface EmailAccount {
  /** False in a build without the sign-in ids: every way in stays hidden. */
  available: boolean;
  /** The provider has loaded and the stored session was restored or found absent. */
  ready: boolean;
  signedIn: boolean;
  /** The provider reported an error, such as not being reachable at launch. */
  unreachable: boolean;
  /** Signed in, and the account is being made. */
  settingUp: boolean;
  /** Signed in, and making the account failed. `retrySetup` tries again. */
  setupFailed: boolean;
  /** For display only. Never sent to our servers, never logged. */
  email: string | null;
  /** Asks the provider to email a code. Rejects when it could not. */
  sendCode: (email: string) => Promise<void>;
  /** True only when the provider took the code and a session exists. */
  loginWithCode: (email: string, code: string) => Promise<boolean>;
  /** The address leaves the phone at once; the session ends. This phone's own key is not touched. */
  signOut: () => Promise<void>;
  retrySetup: () => void;
}

const refuse = () => Promise.reject(new Error("Email sign-in is not available in this build"));

const UNAVAILABLE: EmailAccount = {
  available: false,
  ready: false,
  signedIn: false,
  unreachable: false,
  settingUp: false,
  setupFailed: false,
  email: null,
  sendCode: refuse,
  loginWithCode: refuse,
  signOut: () => Promise.resolve(),
  retrySetup: () => undefined,
};

const EmailAccountContext = createContext<EmailAccount>(UNAVAILABLE);

/** The email account, for the screens that sign in, sign out or show the email. */
export function useEmailAccount(): EmailAccount {
  return useContext(EmailAccountContext);
}

function Session({ children }: { children: React.ReactNode }) {
  const { user, isReady, error, logout } = usePrivy();
  const { sendCode, loginWithCode } = useLoginWithEmail();
  // Used for two things only: making the account for a person who has none
  // (`create`), and finding the signed-in person's own account (`wallets`).
  const { create, wallets } = useEmbeddedEthereumWallet();
  const signOutPending = useAccountStore((s) => s.signOutPending);

  const session = (user ?? null) as unknown as SessionUser | null;
  const userId = user?.id ?? null;
  // The account made a moment ago, until the session itself carries it.
  const [made, setMade] = useState<{ userId: string; address: Address } | null>(null);
  const address = sessionAddress(session) ?? (made !== null && made.userId === userId ? made.address : null);
  const signedIn = isReady && userId !== null && !signOutPending;

  const step = keptAddressStep({
    ready: isReady,
    hasUser: userId !== null,
    address,
    hasError: error !== null,
    signOutPending,
  });
  const stepKey = step.do === "set" ? `set:${step.address}` : step.do === "forget" ? `forget:${step.signedOut}` : step.do;
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    const now = stepRef.current;
    if (now.do === "set") keepAddress(now.address);
    else if (now.do === "forget") {
      forgetAddress();
      if (now.signedOut) signOutSettled();
    } else if (now.do === "endSession") void logout();
    // "wait" and "keep" touch nothing.
  }, [stepKey, logout]);

  // Flow B. While a person is signed in, ./signing is offered one thing: a way
  // to ask the provider for a signature by this person's account. Leaving this
  // effect takes the offer back. What may be signed is not decided here.
  const wallet = signingWallet(signedIn, address, wallets);
  useEffect(() => {
    if (wallet === null) return;
    return offerEmailSigner(wallet.address, async (text) =>
      (await wallet.getProvider()).request({ method: "personal_sign", params: [text, wallet.address] }),
    );
  }, [wallet]);

  // A person who signs in here before ever buying has no account yet: make
  // it, once per sign-in. A failure is shown, with a way to try again.
  const [setup, setSetup] = useState<"idle" | "working" | "failed">("idle");
  const makeAccount = useCallback(
    (forUser: string) => {
      setSetup("working");
      create().then(
        (result) => {
          const created = sessionAddress(result.user as unknown as SessionUser);
          if (created) setMade({ userId: forUser, address: created });
          setSetup(created ? "idle" : "failed");
        },
        () => setSetup("failed"),
      );
    },
    [create],
  );
  const triedFor = useRef<string | null>(null);
  const signedInAs = signedIn ? userId : null;
  useEffect(() => {
    if (signedInAs === null) {
      triedFor.current = null;
      setSetup("idle");
      setMade(null);
      return;
    }
    if (address !== null || triedFor.current === signedInAs) return;
    triedFor.current = signedInAs;
    makeAccount(signedInAs);
  }, [signedInAs, address, makeAccount]);

  const retrySetup = useCallback(() => {
    if (signedInAs !== null && address === null) makeAccount(signedInAs);
  }, [signedInAs, address, makeAccount]);

  const send = useCallback(
    async (to: string) => {
      const result = await sendCode({ email: to });
      if (!result || result.success !== true) throw new Error("The code was not sent");
    },
    [sendCode],
  );

  const login = useCallback(
    async (withEmail: string, code: string) => {
      // A new sign-in replaces a sign-out that was still waiting, but only
      // if it succeeds: after a wrong code the old session must still end.
      const wasPending = useAccountStore.getState().signOutPending;
      if (wasPending) signOutSettled();
      let accepted = false;
      try {
        accepted = codeAccepted(await loginWithCode({ email: withEmail, code }));
      } finally {
        if (!accepted && wasPending) signOutStillPending();
      }
      return accepted;
    },
    [loginWithCode],
  );

  const signOut = useCallback(async () => {
    beginSignOut();
    await logout();
  }, [logout]);

  const value = useMemo<EmailAccount>(
    () => ({
      available: true,
      ready: isReady,
      signedIn,
      unreachable: error !== null,
      settingUp: signedIn && address === null && setup !== "failed",
      setupFailed: signedIn && address === null && setup === "failed",
      email: signedIn ? sessionEmail(session) : null,
      sendCode: send,
      loginWithCode: login,
      signOut,
      retrySetup,
    }),
    [isReady, signedIn, error, address, setup, session, send, login, signOut, retrySetup],
  );

  return <EmailAccountContext.Provider value={value}>{children}</EmailAccountContext.Provider>;
}

/**
 * If the provider's kit fails while it starts or runs, the app carries on
 * without email sign-in: this phone's key, My items and the tap check do not
 * depend on it. An error from the app itself is thrown again from the
 * fallback and reaches the app's own error screen.
 */
class ProviderBoundary extends React.Component<{ children: React.ReactNode; fallback: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * Wraps the app. Email only: this file calls no other sign-in method.
 */
export function AccountProvider({ children }: { children: React.ReactNode }) {
  const without = <EmailAccountContext.Provider value={UNAVAILABLE}>{children}</EmailAccountContext.Provider>;
  if (!PRIVY_APP_ID || !PRIVY_CLIENT_ID) return without;
  return (
    <ProviderBoundary fallback={without}>
      <PrivyProvider appId={PRIVY_APP_ID} clientId={PRIVY_CLIENT_ID}>
        <Session>{children}</Session>
      </PrivyProvider>
    </ProviderBoundary>
  );
}
