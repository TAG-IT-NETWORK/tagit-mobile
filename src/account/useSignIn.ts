/**
 * The sign-in screen's state: the steps in ./flow, wired to the provider's
 * calls from ./session. Held in memory only, and outside the screen, so
 * leaving the screen and coming back does not reset the 30-second wait.
 *
 * The email typed here lives in memory until sign-in ends. It is not stored.
 */
import { useCallback, useMemo } from "react";
import { create } from "zustand";
import { SIGN_IN_START, changeEmail, requestCode, sending, submitCode, verifying, type SignInDeps, type SignInState } from "./flow";
import { useEmailAccount } from "./session";

const useSignInStore = create<{ state: SignInState }>(() => ({ state: SIGN_IN_START }));

const put = (state: SignInState) => useSignInStore.setState({ state });

/** Back to the first step, after sign-out. The 30-second wait is kept. */
export function resetSignIn(): void {
  put({ ...SIGN_IN_START, sentAt: useSignInStore.getState().state.sentAt });
}

export function useSignIn() {
  const account = useEmailAccount();
  const state = useSignInStore((s) => s.state);

  const deps = useMemo<SignInDeps>(
    () => ({ sendCode: account.sendCode, loginWithCode: account.loginWithCode, now: Date.now }),
    [account.sendCode, account.loginWithCode],
  );

  const askForCode = useCallback(
    async (rawEmail: string) => {
      const from = useSignInStore.getState().state;
      if (from.phase === "sending" || from.phase === "verifying") return;
      put(sending(from));
      put(await requestCode(from, rawEmail, deps));
    },
    [deps],
  );

  const submit = useCallback(
    async (rawCode: string) => {
      const from = useSignInStore.getState().state;
      if (from.phase !== "code") return;
      put(verifying(from));
      put(await submitCode(from, rawCode, deps));
    },
    [deps],
  );

  const back = useCallback(() => put(changeEmail(useSignInStore.getState().state)), []);

  return { state, askForCode, submit, back };
}
