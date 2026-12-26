/**
 * The steps of email sign-in, as plain state and two functions, so every
 * rule can be tested without the sign-in provider (SEC-RESET-002 section 13):
 *
 *   - nothing is sent for text that is not an email;
 *   - one code request per 30 seconds, counted from every attempt, sent or not;
 *   - a wrong code leaves the person signed out, on the code step.
 *
 * The provider's calls come in as `deps`. This file imports no provider code.
 * Whether a person IS signed in is never read from this state: the session
 * says that (./session). This state is only where the form stands.
 */
import { ACCOUNT_COPY } from "./copy";
import { isCode, isEmail, normalizeEmail, waitLeftMs } from "./rules";

export type SignInPhase = "email" | "code";

export interface SignInState {
  phase: SignInPhase;
  /** The email a code was last asked for. Held in memory only, until sign-in ends. */
  email: string;
  /** When a code was last asked for (ms), for the 30-second wait. */
  sentAt: number | null;
  /** A request is on its way: the buttons wait. The step shown does not change. */
  busy: boolean;
  error: string | null;
}

export const SIGN_IN_START: SignInState = { phase: "email", email: "", sentAt: null, busy: false, error: null };

export interface SignInDeps {
  /** Asks the provider to email a code. Rejects when it could not. */
  sendCode: (email: string) => Promise<void>;
  /** True only when the provider took the code and a session exists. */
  loginWithCode: (email: string, code: string) => Promise<boolean>;
  now: () => number;
}

/** Shown while a request is on its way. */
export function working(state: SignInState): SignInState {
  return { ...state, busy: true, error: null };
}

/** Back to the email step. The 30-second wait is kept. */
export function changeEmail(state: SignInState): SignInState {
  return { ...state, phase: "email", busy: false, error: null };
}

/**
 * The form after sign-in or sign-out: empty, on the first step. The email is
 * dropped from memory. Only the 30-second wait is kept.
 */
export function cleared(state: SignInState): SignInState {
  return { ...SIGN_IN_START, sentAt: state.sentAt };
}

/**
 * "Send code" and "Send a new code". `from` is the state before the button
 * was pressed: on a refusal the person stays on the step they were on.
 */
export async function requestCode(from: SignInState, rawEmail: string, deps: SignInDeps): Promise<SignInState> {
  const stay: SignInState = { ...from, busy: false };
  const email = normalizeEmail(rawEmail);
  if (!isEmail(email)) return { ...stay, error: ACCOUNT_COPY.error.badEmail };

  const wait = waitLeftMs(from.sentAt, deps.now());
  if (wait > 0) return { ...stay, error: ACCOUNT_COPY.signIn.resendWait(Math.ceil(wait / 1000)) };

  // The wait counts from the attempt: a request that failed here may still
  // have reached the provider.
  const sentAt = deps.now();
  try {
    await deps.sendCode(email);
  } catch {
    return { ...stay, sentAt, error: ACCOUNT_COPY.error.couldNotSend };
  }
  return { phase: "code", email, sentAt, busy: false, error: null };
}

/**
 * "Sign in" on the code step. A wrong code changes nothing but the message.
 * `signedIn` is true only when the provider took the code; the form is then
 * cleared.
 */
export async function submitCode(
  from: SignInState,
  rawCode: string,
  deps: SignInDeps,
): Promise<{ state: SignInState; signedIn: boolean }> {
  if (from.phase !== "code" || from.email === "") return { state: changeEmail(from), signedIn: false };
  const stay: SignInState = { ...from, busy: false };
  const code = rawCode.trim();
  if (!isCode(code)) return { state: { ...stay, error: ACCOUNT_COPY.error.badCode }, signedIn: false };

  let accepted = false;
  try {
    accepted = (await deps.loginWithCode(from.email, code)) === true;
  } catch {
    accepted = false;
  }
  if (!accepted) return { state: { ...stay, error: ACCOUNT_COPY.error.wrongCode }, signedIn: false };
  return { state: cleared(from), signedIn: true };
}
