/**
 * The steps of email sign-in, as plain state and two functions, so every
 * rule can be tested without the sign-in provider (SEC-RESET-002 section 13):
 *
 *   - nothing is sent for text that is not an email;
 *   - one code request per 30 seconds;
 *   - a wrong code leaves the person signed out, on the code step.
 *
 * The provider's calls come in as `deps`. This file imports no provider code.
 */
import { ACCOUNT_COPY } from "./copy";
import { isCode, isEmail, normalizeEmail, waitLeftMs } from "./rules";

export type SignInPhase = "email" | "sending" | "code" | "verifying" | "done";

export interface SignInState {
  phase: SignInPhase;
  /** The email a code was last asked for. Held in memory only. */
  email: string;
  /** When the last code was asked for (ms), for the 30-second wait. */
  sentAt: number | null;
  error: string | null;
}

export const SIGN_IN_START: SignInState = { phase: "email", email: "", sentAt: null, error: null };

export interface SignInDeps {
  /** Asks the provider to email a code. Rejects when it could not. */
  sendCode: (email: string) => Promise<void>;
  /** True only when the provider took the code and a session exists. */
  loginWithCode: (email: string, code: string) => Promise<boolean>;
  now: () => number;
}

/** Shown while the request is on its way. */
export function sending(state: SignInState): SignInState {
  return { ...state, phase: "sending", error: null };
}

/** Shown while the code is being checked. */
export function verifying(state: SignInState): SignInState {
  return { ...state, phase: "verifying", error: null };
}

/** Back to the email step. The 30-second wait is kept. */
export function changeEmail(state: SignInState): SignInState {
  return { ...state, phase: "email", error: null };
}

/**
 * "Send code" and "Send a new code". `from` is the state before the button
 * was pressed: on a refusal the person stays on the step they were on.
 */
export async function requestCode(from: SignInState, rawEmail: string, deps: SignInDeps): Promise<SignInState> {
  const stay: SignInPhase = from.phase === "code" || from.phase === "verifying" ? "code" : "email";
  const email = normalizeEmail(rawEmail);
  if (!isEmail(email)) return { ...from, phase: stay, error: ACCOUNT_COPY.error.badEmail };

  const wait = waitLeftMs(from.sentAt, deps.now());
  if (wait > 0) {
    return { ...from, phase: stay, error: ACCOUNT_COPY.signIn.resendWait(Math.ceil(wait / 1000)) };
  }

  try {
    await deps.sendCode(email);
  } catch {
    return { ...from, phase: stay, error: ACCOUNT_COPY.error.couldNotSend };
  }
  return { phase: "code", email, sentAt: deps.now(), error: null };
}

/** "Sign in" on the code step. A wrong code changes nothing but the message. */
export async function submitCode(from: SignInState, rawCode: string, deps: SignInDeps): Promise<SignInState> {
  if (from.email === "") return { ...from, phase: "email", error: null };
  const code = rawCode.trim();
  if (!isCode(code)) return { ...from, phase: "code", error: ACCOUNT_COPY.error.badCode };

  let accepted = false;
  try {
    accepted = await deps.loginWithCode(from.email, code);
  } catch {
    accepted = false;
  }
  if (!accepted) return { ...from, phase: "code", error: ACCOUNT_COPY.error.wrongCode };
  return { ...from, phase: "done", error: null };
}
