import { ACCOUNT_COPY } from "../copy";
import {
  SIGN_IN_START,
  changeEmail,
  cleared,
  requestCode,
  submitCode,
  working,
  type SignInDeps,
  type SignInState,
} from "../flow";

function deps(over: Partial<SignInDeps> = {}) {
  let clock = 1_000_000;
  const d = {
    sendCode: jest.fn(async (_email: string) => {}),
    loginWithCode: jest.fn(async (_email: string, _code: string) => true),
    now: () => clock,
    ...over,
  };
  return { d, tick: (ms: number) => (clock += ms) };
}

describe("asking for a code", () => {
  it("sends nothing for text that is not an email", async () => {
    const { d } = deps();
    const next = await requestCode(SIGN_IN_START, "not an email", d);
    expect(d.sendCode).not.toHaveBeenCalled();
    expect(next).toEqual({ ...SIGN_IN_START, error: ACCOUNT_COPY.error.badEmail });
  });

  it("asks the provider for the email, trimmed and in lower case, and moves to the code step", async () => {
    const { d } = deps();
    const next = await requestCode(SIGN_IN_START, "  Shopper@Example.com ", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(d.sendCode).toHaveBeenCalledWith("shopper@example.com");
    expect(next).toEqual({ phase: "code", email: "shopper@example.com", sentAt: 1_000_000, busy: false, error: null });
  });

  it("stays on the email step, signed out, when the code could not be sent", async () => {
    const { d } = deps({ sendCode: jest.fn(async () => Promise.reject(new Error("offline"))) });
    const next = await requestCode(SIGN_IN_START, "shopper@example.com", d);
    expect(next.phase).toBe("email");
    expect(next.email).toBe("");
    expect(next.error).toBe(ACCOUNT_COPY.error.couldNotSend);
  });

  it("counts the 30 seconds from every attempt, sent or not", async () => {
    const { d, tick } = deps({ sendCode: jest.fn(async () => Promise.reject(new Error("timeout"))) });
    const failed = await requestCode(SIGN_IN_START, "shopper@example.com", d);
    expect(failed.sentAt).toBe(1_000_000);

    tick(5_000);
    const again = await requestCode(failed, "shopper@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(again.error).toBe(ACCOUNT_COPY.signIn.resendWait(25));
  });

  it("allows one request per 30 seconds, for any email", async () => {
    const { d, tick } = deps();
    const first = await requestCode(SIGN_IN_START, "shopper@example.com", d);

    tick(10_000);
    const tooSoon = await requestCode(first, "shopper@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(tooSoon.error).toBe(ACCOUNT_COPY.signIn.resendWait(20));

    // Going back to the email step does not reset the wait.
    const other = await requestCode(changeEmail(tooSoon), "someone.else@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(other.phase).toBe("email");

    tick(20_000);
    const again = await requestCode(first, "shopper@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(2);
    expect(again.error).toBeNull();
  });

  it("asking for a new code keeps the person on the code step, whatever happens", async () => {
    const onCode: SignInState = { phase: "code", email: "shopper@example.com", sentAt: 1_000_000, busy: false, error: null };
    // While the request is on its way, only `busy` changes: the step stays.
    expect(working(onCode)).toEqual({ ...onCode, busy: true });

    const waiting = deps();
    expect((await requestCode(onCode, onCode.email, waiting.d)).phase).toBe("code");

    const failing = deps({ sendCode: jest.fn(async () => Promise.reject(new Error("offline"))) });
    failing.tick(31_000);
    const failed = await requestCode(onCode, onCode.email, failing.d);
    expect(failed.phase).toBe("code");
    expect(failed.busy).toBe(false);
  });
});

describe("signing in with the code", () => {
  const onCodeStep: SignInState = { phase: "code", email: "shopper@example.com", sentAt: 1_000_000, busy: false, error: null };

  it("does not ask the provider about text that is not a 6-digit code", async () => {
    const { d } = deps();
    for (const bad of ["", "12345", "abcdef", "1234567"]) {
      expect(await submitCode(onCodeStep, bad, d)).toEqual({
        state: { ...onCodeStep, error: ACCOUNT_COPY.error.badCode },
        signedIn: false,
      });
    }
    expect(d.loginWithCode).not.toHaveBeenCalled();
  });

  it("a wrong code fails: the person stays signed out, on the code step", async () => {
    const wrong = { state: { ...onCodeStep, error: ACCOUNT_COPY.error.wrongCode }, signedIn: false };

    const refused = deps({ loginWithCode: jest.fn(async () => false) });
    expect(await submitCode(onCodeStep, "000000", refused.d)).toEqual(wrong);

    const threw = deps({ loginWithCode: jest.fn(async () => Promise.reject(new Error("invalid code"))) });
    expect(await submitCode(onCodeStep, "000000", threw.d)).toEqual(wrong);

    // Anything but a plain yes from the provider is a no.
    const odd = deps({ loginWithCode: jest.fn(async () => "yes" as unknown as boolean) });
    expect(await submitCode(onCodeStep, "000000", odd.d)).toEqual(wrong);
  });

  it("the right code signs in, with the email the code was sent to, and empties the form", async () => {
    const { d } = deps();
    const next = await submitCode(onCodeStep, " 123456 ", d);
    expect(d.loginWithCode).toHaveBeenCalledWith("shopper@example.com", "123456");
    expect(next).toEqual({ state: { ...SIGN_IN_START, sentAt: 1_000_000 }, signedIn: true });
  });

  it("checks no code when there is no email to check it for", async () => {
    const { d } = deps();
    expect((await submitCode(SIGN_IN_START, "123456", d)).signedIn).toBe(false);
    expect((await submitCode({ ...onCodeStep, email: "" }, "123456", d)).signedIn).toBe(false);
    expect(d.loginWithCode).not.toHaveBeenCalled();
  });
});

describe("the form after sign-in or sign-out", () => {
  it("drops the email and the message, and keeps the 30-second wait", () => {
    const used: SignInState = { phase: "code", email: "shopper@example.com", sentAt: 1_000_000, busy: true, error: "x" };
    expect(cleared(used)).toEqual({ phase: "email", email: "", sentAt: 1_000_000, busy: false, error: null });
  });
});
