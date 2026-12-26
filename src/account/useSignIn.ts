/**
 * The sign-in form's state: the steps in ./flow, wired to the provider's
 * calls from ./session. Held in memory only, and outside the screen, so
 * leaving the screen and coming back does not reset the 30-second wait.
 *
 * The email typed here lives in memory until sign-in ends, and is dropped
 * then. It is not stored. Whether a person is signed in is never read from
 * here: `useEmailAccount().signedIn` says that.
 */
import { useCallback, useMemo } from "react";
import { create } from "zustand";
import { SIGN_IN_START, changeEmail, cleared, requestCode, submitCode, working, type SignInDeps, type SignInState } from "./flow";
import { useEmailAccount } from "./session";

const useSignInStore = create<{ state: SignInState }>(() => ({ state: SIGN_IN_START }));

const now = () => useSignInStore.getState().state;
const put = (state: SignInState) => useSignInStore.setState({ state });

/** An empty form on the first step, after sign-out. The 30-second wait is kept. */
export function resetSignIn(): void {
  put(cleared(now()));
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
      const from = now();
      if (from.busy) return;
      put(working(from));
      put(await requestCode(from, rawEmail, deps));
    },
    [deps],
  );

  /** Resolves true when the provider took the code. */
  const submit = useCallback(
    async (rawCode: string) => {
      const from = now();
      if (from.busy || from.phase !== "code") return false;
      put(working(from));
      const result = await submitCode(from, rawCode, deps);
      put(result.state);
      return result.signedIn;
    },
    [deps],
  );

  const back = useCallback(() => put(changeEmail(now())), []);

  return { state, askForCode, submit, back };
}
